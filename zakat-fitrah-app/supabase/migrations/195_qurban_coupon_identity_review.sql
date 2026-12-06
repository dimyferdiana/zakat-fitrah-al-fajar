BEGIN;

-- Append-only versions preserve the original coupon and every reviewed link.
CREATE TABLE public.qurban_coupon_identity_versions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 coupon_id uuid NOT NULL REFERENCES public.qurban_coupons(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('baseline','mapped','corrected')),
 actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 reason text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(), data jsonb NOT NULL
);
CREATE INDEX qurban_coupon_identity_versions_coupon_idx ON public.qurban_coupon_identity_versions(coupon_id,id);
ALTER TABLE public.qurban_coupon_identity_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qurban_coupon_identity_versions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.qurban_coupon_identity_versions TO authenticated;
CREATE POLICY qurban_coupon_identity_versions_staff ON public.qurban_coupon_identity_versions FOR SELECT TO authenticated USING(public.loan_is_staff());

CREATE FUNCTION public.qurban_coupon_review_queue_v1(p_event uuid,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_event IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.qurban_coupons c WHERE c.event_id=p_event),
 'data',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at,t.id) FROM (
  SELECT c.id,c.event_id,c.coupon_number,c.token,c.recipient_type,c.recipient_id,c.qurban_share_id,c.entitlement_id,c.contact_id,c.status,c.expires_at,c.redeemed_at,c.redeemed_by,c.created_at,
   coalesce(c.recipient_name_snapshot, CASE c.recipient_type WHEN 'mustahik' THEN (SELECT m.nama FROM public.mustahik m WHERE m.id=c.recipient_id) ELSE (SELECT m.nama_kk FROM public.muzakki m WHERE m.id=c.recipient_id) END,'Identitas belum diketahui') AS source_name,
   (SELECT current_contact.full_name FROM public.contacts current_contact WHERE current_contact.id=c.contact_id) AS current_contact_name,
   md5(to_jsonb(c)::text) AS version,
   (SELECT count(*) FROM public.qurban_coupon_identity_versions v WHERE v.coupon_id=c.id) AS identity_versions
  FROM public.qurban_coupons c WHERE c.event_id=p_event ORDER BY c.created_at,c.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size
 ) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.qurban_coupon_identity_history_v1(p_coupon uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF NOT EXISTS(SELECT 1 FROM public.qurban_coupons WHERE id=p_coupon) THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_FOUND'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',v.id,'action',v.action,'actor_id',v.actor_id,'reason',v.reason,'recorded_at',v.recorded_at,
  'contact_id',v.data->>'contact_id','entitlement_id',v.data->>'entitlement_id','recipient_id',v.data->>'recipient_id',
  'contact_name',(SELECT c.full_name FROM public.contacts c WHERE c.id::text=v.data->>'contact_id')) ORDER BY v.id),'[]'::jsonb)
 INTO result FROM public.qurban_coupon_identity_versions v WHERE v.coupon_id=p_coupon;
 RETURN result;
END $$;

-- Preview is computed from current rows. No association is inferred from a name.
CREATE FUNCTION public.qurban_coupon_identity_preview_v1(p_coupon uuid,p_target_contact uuid,p_target_entitlement uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.qurban_coupons%ROWTYPE; target public.contacts%ROWTYPE; e public.qurban_distribution_entitlements%ROWTYPE;
 result jsonb; category text; known_source boolean:=false; target_used integer:=0; already_counted boolean:=false;
BEGIN
 PERFORM public.contact_require_staff();
 SELECT * INTO c FROM public.qurban_coupons WHERE id=p_coupon;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_FOUND'; END IF;
 SELECT * INTO target FROM public.contacts WHERE id=p_target_contact AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_CONTACT_NOT_FOUND'; END IF;
 category:=CASE c.recipient_type WHEN 'muzakki' THEN 'pengurban' ELSE 'mustahik' END;
 IF c.qurban_share_id IS NOT NULL THEN
  IF p_target_entitlement IS NOT NULL THEN RAISE EXCEPTION 'QURBAN_SHARE_IS_NOT_DISTRIBUTION'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.qurban_shares s JOIN public.qurban_animals a ON a.id=s.animal_id
   WHERE s.id=c.qurban_share_id AND s.muzakki_id=c.recipient_id AND a.event_id=c.event_id AND s.contact_id=p_target_contact) INTO known_source;
 ELSE
  SELECT * INTO e FROM public.qurban_distribution_entitlements WHERE id=p_target_entitlement;
  IF NOT FOUND OR e.event_id<>c.event_id OR e.contact_id<>p_target_contact OR e.category<>category THEN RAISE EXCEPTION 'QURBAN_ENTITLEMENT_MISMATCH'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.qurban_coupons cp WHERE cp.id=c.id AND (cp.contact_id=p_target_contact OR
    (cp.recipient_type='mustahik' AND EXISTS(SELECT 1 FROM public.mustahik m WHERE m.id=cp.recipient_id AND m.contact_id=p_target_contact)) OR
    (cp.recipient_type='muzakki' AND (EXISTS(SELECT 1 FROM public.qurban_shares s WHERE s.muzakki_id=cp.recipient_id AND s.event_id=cp.event_id AND s.contact_id=p_target_contact) OR EXISTS(SELECT 1 FROM public.contact_source_mappings sm WHERE sm.source_system='legacy' AND sm.source_table='muzakki' AND sm.source_id=cp.recipient_id::text AND sm.status='linked' AND sm.contact_id=p_target_contact))))) INTO known_source;
  SELECT count(*) INTO target_used FROM public.qurban_coupons cp WHERE cp.event_id=e.event_id AND cp.status IN ('active','redeemed') AND cp.qurban_share_id IS NULL AND
    (cp.entitlement_id=e.id OR (cp.entitlement_id IS NULL AND cp.recipient_type=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END AND
     (cp.recipient_id=coalesce(e.mustahik_id,e.contact_id) OR (e.category='mustahik' AND EXISTS(SELECT 1 FROM public.mustahik m WHERE m.id=cp.recipient_id AND m.contact_id=e.contact_id)) OR
      (e.category='pengurban' AND EXISTS(SELECT 1 FROM public.qurban_shares s WHERE s.contact_id=e.contact_id AND s.event_id=e.event_id AND s.muzakki_id=cp.recipient_id)) OR
      EXISTS(SELECT 1 FROM public.contact_source_mappings sm WHERE sm.source_system='legacy' AND sm.source_table=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END AND sm.source_id=cp.recipient_id::text AND sm.status='linked' AND sm.contact_id=e.contact_id))));
  SELECT EXISTS(SELECT 1 FROM public.qurban_coupons cp WHERE cp.id=c.id AND cp.event_id=e.event_id AND cp.status IN ('active','redeemed') AND cp.qurban_share_id IS NULL AND
    (cp.entitlement_id=e.id OR (cp.entitlement_id IS NULL AND cp.recipient_type=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END AND
     (cp.recipient_id=coalesce(e.mustahik_id,e.contact_id) OR (e.category='mustahik' AND EXISTS(SELECT 1 FROM public.mustahik m WHERE m.id=cp.recipient_id AND m.contact_id=e.contact_id)) OR
      (e.category='pengurban' AND EXISTS(SELECT 1 FROM public.qurban_shares s WHERE s.contact_id=e.contact_id AND s.event_id=e.event_id AND s.muzakki_id=cp.recipient_id)) OR
      EXISTS(SELECT 1 FROM public.contact_source_mappings sm WHERE sm.source_system='legacy' AND sm.source_table=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END AND sm.source_id=cp.recipient_id::text AND sm.status='linked' AND sm.contact_id=e.contact_id))))) INTO already_counted;
 END IF;
 result:=jsonb_build_object('coupon_id',c.id,'event_id',c.event_id,'number',c.coupon_number,'token',c.token,'status',c.status,'expires_at',c.expires_at,'redeemed_at',c.redeemed_at,'redeemed_by',c.redeemed_by,
  'old_contact_id',c.contact_id,'old_name',c.recipient_name_snapshot,'old_entitlement_id',c.entitlement_id,'source_type',c.recipient_type,'source_id',c.recipient_id,'share_id',c.qurban_share_id,
  'target_contact_id',target.id,'target_name',target.full_name,'target_contact_version',target.version,'target_entitlement_id',p_target_entitlement,'category',category,
  'target_quota',CASE WHEN c.qurban_share_id IS NULL THEN e.approved_quota END,'target_used',target_used,'already_counted',already_counted,'known_source',known_source,
  'target_share_ids',CASE WHEN c.qurban_share_id IS NULL THEN to_jsonb(e.paid_share_ids) END,
  'target_entitlement_version',CASE WHEN c.qurban_share_id IS NULL THEN md5(to_jsonb(e)::text) END,
  'coupon_version',md5(to_jsonb(c)::text));
 RETURN result||jsonb_build_object('version',md5(result::text));
END $$;

CREATE FUNCTION public.qurban_coupon_identity_apply_v1(p_request uuid,p_coupon uuid,p_target_contact uuid,p_target_entitlement uuid,p_expected text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prior jsonb; preview jsonb; c public.qurban_coupons%ROWTYPE; result jsonb; action_type text; source_entitlement uuid;
BEGIN
 prior:=public.contact_operation_begin('qurban_coupon_identity',p_request,jsonb_build_object('coupon',p_coupon,'target',p_target_contact,'entitlement',p_target_entitlement,'expected',p_expected,'reason',p_reason));
 IF prior IS NOT NULL THEN RETURN prior; END IF;
 IF p_coupon IS NULL OR p_target_contact IS NULL OR p_expected IS NULL OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR: alasan'; END IF;
 -- Match issuance/cancellation order: lock both source and target entitlements before coupon.
 SELECT entitlement_id INTO source_entitlement FROM public.qurban_coupons WHERE id=p_coupon;
 PERFORM 1 FROM public.qurban_distribution_entitlements WHERE id IN (p_target_entitlement,source_entitlement) ORDER BY id FOR UPDATE;
 SELECT * INTO c FROM public.qurban_coupons WHERE id=p_coupon FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_FOUND'; END IF;
 IF c.entitlement_id IS DISTINCT FROM source_entitlement THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 preview:=public.qurban_coupon_identity_preview_v1(p_coupon,p_target_contact,p_target_entitlement);
 IF preview->>'version'<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF c.qurban_share_id IS NOT NULL AND NOT (preview->>'known_source')::boolean THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_REVIEW_REQUIRED'; END IF;
 IF c.entitlement_id IS NULL AND c.contact_id IS NULL AND NOT (preview->>'known_source')::boolean THEN RAISE EXCEPTION 'QURBAN_SOURCE_REVIEW_REQUIRED'; END IF;
 IF c.qurban_share_id IS NULL AND c.status IN ('active','redeemed') AND NOT (preview->>'already_counted')::boolean AND (preview->>'target_used')::integer >= (preview->>'target_quota')::integer THEN RAISE EXCEPTION 'QURBAN_QUOTA_EXCEEDED'; END IF;
 IF c.contact_id IS NOT DISTINCT FROM p_target_contact AND c.entitlement_id IS NOT DISTINCT FROM p_target_entitlement THEN RAISE EXCEPTION 'VALIDATION_ERROR: no_change'; END IF;
 action_type:=CASE WHEN c.contact_id IS NULL AND c.entitlement_id IS NULL THEN 'mapped' ELSE 'corrected' END;
 IF NOT EXISTS(SELECT 1 FROM public.qurban_coupon_identity_versions WHERE coupon_id=c.id) THEN
  INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data) VALUES(c.id,'baseline',auth.uid(),btrim(p_reason),to_jsonb(c));
 END IF;
 UPDATE public.qurban_coupons SET contact_id=p_target_contact,entitlement_id=p_target_entitlement WHERE id=c.id RETURNING to_jsonb(qurban_coupons.*) INTO result;
 INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data) VALUES(c.id,action_type,auth.uid(),btrim(p_reason),result);
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'qurban_coupon_'||action_type,p_target_contact,'qurban_coupon_identity_v1',btrim(p_reason),to_jsonb(c),jsonb_build_object('coupon',result,'preview',preview));
 RETURN public.contact_operation_finish('qurban_coupon_identity',p_request,result);
END $$;

REVOKE ALL ON FUNCTION public.qurban_coupon_review_queue_v1(uuid,integer,integer),public.qurban_coupon_identity_history_v1(uuid),public.qurban_coupon_identity_preview_v1(uuid,uuid,uuid),public.qurban_coupon_identity_apply_v1(uuid,uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_coupon_review_queue_v1(uuid,integer,integer),public.qurban_coupon_identity_history_v1(uuid),public.qurban_coupon_identity_preview_v1(uuid,uuid,uuid),public.qurban_coupon_identity_apply_v1(uuid,uuid,uuid,uuid,text,text) TO authenticated;
COMMIT;
