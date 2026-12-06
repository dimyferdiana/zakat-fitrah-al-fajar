BEGIN;

CREATE TABLE public.contact_distinct_decisions (
 contact_a uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
 contact_b uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
 reason text NOT NULL CHECK (length(btrim(reason)) > 0),
 actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 decided_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(contact_a,contact_b), CHECK(contact_a < contact_b)
);
ALTER TABLE public.contact_distinct_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_distinct_decisions FROM PUBLIC,anon,authenticated;
CREATE INDEX contact_review_name_idx ON public.contacts (lower(btrim(full_name)),id);

CREATE FUNCTION public.contact_distinct_decide_v1(p_request uuid,p_first uuid,p_second uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; a uuid:=LEAST(p_first,p_second); b uuid:=GREATEST(p_first,p_second); item public.contact_distinct_decisions%ROWTYPE;
BEGIN
 result:=public.contact_operation_begin('distinct_decision',p_request,jsonb_build_object('a',a,'b',b,'reason',p_reason));
 IF result IS NOT NULL THEN RETURN result; END IF;
 IF p_first IS NULL OR p_second IS NULL OR p_first=p_second OR COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: distinct'; END IF;
 PERFORM 1 FROM public.contacts WHERE id IN(a,b) ORDER BY id FOR SHARE;
 IF (SELECT count(*) FROM public.contacts WHERE id IN(a,b))<>2 THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.contacts x JOIN public.contacts y ON y.id=b WHERE x.id=a AND lower(btrim(x.full_name))=lower(btrim(y.full_name))) THEN RAISE EXCEPTION 'CANDIDATE_CHANGED'; END IF;
 INSERT INTO public.contact_distinct_decisions(contact_a,contact_b,reason,actor_id) VALUES(a,b,btrim(p_reason),auth.uid())
 ON CONFLICT(contact_a,contact_b) DO NOTHING RETURNING * INTO item;
 IF item.contact_a IS NULL THEN RAISE EXCEPTION 'ALREADY_REVIEWED'; END IF;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value)
 VALUES(auth.uid(),'distinct_decision',a,'review_v1',btrim(p_reason),jsonb_build_object('other_contact_id',b,'decision','distinct'));
 RETURN public.contact_operation_finish('distinct_decision',p_request,to_jsonb(item));
END $$;

CREATE FUNCTION public.contact_source_get_v1(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 SELECT to_jsonb(t) INTO result FROM (SELECT m.id,m.nama_kk,m.nama_lengkap,m.jenis_identitas,m.identitas_terverifikasi,m.aktif,md5(to_jsonb(m)::text) AS source_version,COALESCE(s.status,'unreviewed') AS status,s.id AS mapping_id,s.contact_id,s.decision,s.reason,s.actor_id,s.decided_at FROM public.muzakki m LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text WHERE m.id=p_id) t;
 IF result IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 RETURN result;
END $$;

CREATE FUNCTION public.contact_issue_queue_v1(p_kind text DEFAULT NULL,p_status text DEFAULT NULL,p_source text DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF (p_kind IS NOT NULL AND p_kind NOT IN('identity','program','account','conflict','duplicate')) OR (p_status IS NOT NULL AND p_status NOT IN('open','resolved')) OR (p_source IS NOT NULL AND p_source NOT IN('muzakki','mustahik','account','contacts')) OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: queue'; END IF;
 WITH account_evidence AS (
  SELECT l.auth_user_id,l.contact_id FROM public.contact_account_links l WHERE l.active
  UNION SELECT lc.auth_user_id,s.contact_id FROM public.loan_customers lc JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=lc.person_id::text AND s.status='linked' WHERE lc.auth_user_id IS NOT NULL
 ), account_conflicts AS (SELECT contact_id FROM account_evidence GROUP BY contact_id HAVING count(DISTINCT auth_user_id)>1), pairs AS (
  SELECT a.id AS a_id,b.id AS b_id FROM public.contacts a JOIN public.contacts b ON a.id<b.id AND lower(btrim(a.full_name))=lower(btrim(b.full_name))
  UNION SELECT contact_a,contact_b FROM public.contact_distinct_decisions
 ), items AS (
  SELECT 'source:'||m.id::text AS id,
   CASE WHEN m.nik IS NOT NULL AND s.status IS DISTINCT FROM 'linked' AND EXISTS(SELECT 1 FROM public.contacts c WHERE c.nik=m.nik) THEN 'conflict' ELSE 'identity' END AS kind,
   CASE WHEN s.status='linked' THEN 'resolved' ELSE 'open' END AS status,'muzakki'::text AS source,
   COALESCE(NULLIF(m.nama_lengkap,''),m.nama_kk) AS label,m.id AS source_id,s.contact_id,NULL::uuid AS other_contact_id,
   s.decision,s.reason,s.actor_id,s.decided_at
  FROM public.muzakki m LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text
  UNION ALL
  SELECT 'failure:'||r.id::text,'conflict',CASE WHEN r.status='resolved' THEN 'resolved' ELSE 'open' END,'muzakki',COALESCE(NULLIF(m.nama_lengkap,''),m.nama_kk,'Sumber tidak tersedia'),m.id,s.contact_id,NULL::uuid,
   r.decision,mr.detail,r.actor_id,r.resolved_at
  FROM public.contact_review_items r LEFT JOIN public.muzakki m ON m.id::text=r.details->>'source_id'
   LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=r.details->>'source_id'
   LEFT JOIN public.contact_migration_results mr ON mr.source_id=m.id AND mr.batch_id::text=r.details->>'batch_id'
  WHERE r.kind='migration_failure'
  UNION ALL
  SELECT 'mustahik:'||m.id::text,CASE WHEN m.contact_id IS NOT NULL AND s.contact_id IS NOT NULL AND m.contact_id<>s.contact_id THEN 'conflict' ELSE 'program' END,CASE WHEN m.contact_id IS NULL OR (s.contact_id IS NOT NULL AND m.contact_id<>s.contact_id) THEN 'open' ELSE 'resolved' END,'mustahik',m.nama,m.id,m.contact_id,NULL::uuid,
   CASE WHEN m.contact_id IS NOT NULL THEN 'linked' ELSE NULL END,a.reason,a.actor_id,a.created_at
  FROM public.mustahik m LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.orang_id::text AND s.status='linked' LEFT JOIN LATERAL (SELECT ca.reason,ca.actor_id,ca.created_at FROM public.contact_audit ca WHERE ca.contact_id=m.contact_id AND ca.action IN('mustahik_program_reviewed','mustahik_registered') AND ca.after_value->>'id'=m.id::text ORDER BY ca.id DESC LIMIT 1) a ON true
  UNION ALL
  SELECT 'account:'||u.id::text,CASE WHEN (c.mapped_contact IS NOT NULL AND l.contact_id IS NOT NULL AND c.mapped_contact<>l.contact_id) OR EXISTS(SELECT 1 FROM account_evidence e JOIN account_conflicts f ON f.contact_id=e.contact_id WHERE e.auth_user_id=u.id) THEN 'conflict' ELSE 'account' END,
   CASE WHEN l.id IS NULL OR (profile.id IS NULL AND c.id IS NULL) OR (c.id IS NOT NULL AND (c.mapped_contact IS NULL OR c.mapped_contact<>l.contact_id)) OR EXISTS(SELECT 1 FROM account_evidence e JOIN account_conflicts f ON f.contact_id=e.contact_id WHERE e.auth_user_id=u.id) THEN 'open' ELSE 'resolved' END,
   'account',COALESCE(u.email,'Email belum tersedia'),u.id,l.contact_id,NULL::uuid,
   CASE WHEN l.id IS NOT NULL THEN 'linked' ELSE NULL END,l.reason,l.created_by,l.created_at
  FROM auth.users u LEFT JOIN public.users profile ON profile.id=u.id LEFT JOIN public.contact_account_links l ON l.auth_user_id=u.id AND l.active
  LEFT JOIN LATERAL (SELECT lc.id,s.contact_id AS mapped_contact FROM public.loan_customers lc LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=lc.person_id::text AND s.status='linked' WHERE lc.auth_user_id=u.id LIMIT 1) c ON true
  WHERE public.loan_is_admin() AND u.deleted_at IS NULL
  UNION ALL
  SELECT 'duplicate:'||p.a_id::text||':'||p.b_id::text,'duplicate',CASE WHEN d.contact_a IS NULL THEN 'open' ELSE 'resolved' END,'contacts',a.full_name||' / '||b.full_name,p.a_id,p.a_id,p.b_id,
   CASE WHEN d.contact_a IS NULL THEN NULL ELSE 'distinct' END,d.reason,d.actor_id,d.decided_at
  FROM pairs p JOIN public.contacts a ON a.id=p.a_id JOIN public.contacts b ON b.id=p.b_id LEFT JOIN public.contact_distinct_decisions d ON d.contact_a=p.a_id AND d.contact_b=p.b_id
 ), filtered AS (SELECT * FROM items WHERE (p_kind IS NULL OR kind=p_kind) AND (p_status IS NULL OR status=p_status) AND (p_source IS NULL OR source=p_source))
 SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.kind,lower(t.label),t.id) FROM (SELECT * FROM filtered ORDER BY kind,lower(label),id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.contact_distinct_decide_v1(uuid,uuid,uuid,text),public.contact_issue_queue_v1(text,text,text,integer,integer),public.contact_source_get_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_distinct_decide_v1(uuid,uuid,uuid,text),public.contact_issue_queue_v1(text,text,text,integer,integer),public.contact_source_get_v1(uuid) TO authenticated;
COMMIT;
