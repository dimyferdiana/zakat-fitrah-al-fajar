BEGIN;
-- Active entry points write via the audited allocation/payment operations.
-- Old registration forms are not routed; their source tables are archives.
DROP POLICY IF EXISTS "qurban_shares_insert_admin_petugas_active" ON public.qurban_shares;
DROP POLICY IF EXISTS "qurban_shares_update_admin_petugas_active" ON public.qurban_shares;
DROP POLICY IF EXISTS "qurban_registrations_insert_admin_petugas_active" ON public.qurban_registrations;
DROP POLICY IF EXISTS "qurban_registrations_update_admin_petugas_active" ON public.qurban_registrations;
DROP POLICY IF EXISTS "qurban_registrations_delete_admin_petugas_active" ON public.qurban_registrations;
DROP POLICY IF EXISTS "qurban_participants_insert_admin_petugas_active" ON public.qurban_participants;
DROP POLICY IF EXISTS "qurban_participants_update_admin_petugas_active" ON public.qurban_participants;
DROP POLICY IF EXISTS "qurban_participants_delete_admin_petugas_active" ON public.qurban_participants;
CREATE TABLE public.qurban_legacy_registration_links (
 registration_id uuid PRIMARY KEY REFERENCES public.qurban_registrations(id) ON DELETE RESTRICT,
 animal_id uuid UNIQUE NOT NULL REFERENCES public.qurban_animals(id) ON DELETE RESTRICT,
 source_version text NOT NULL, reason text NOT NULL, actor_id uuid NOT NULL REFERENCES auth.users(id), reviewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.qurban_legacy_participant_links (
 participant_id uuid PRIMARY KEY REFERENCES public.qurban_participants(id) ON DELETE RESTRICT,
 share_id uuid UNIQUE NOT NULL REFERENCES public.qurban_shares(id) ON DELETE RESTRICT,
 contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT,
 source_version text NOT NULL, reason text NOT NULL, actor_id uuid NOT NULL REFERENCES auth.users(id), reviewed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.qurban_legacy_registration_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qurban_legacy_participant_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qurban_legacy_registration_links, public.qurban_legacy_participant_links FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.qurban_legacy_queue_v1(p_page integer DEFAULT 1,p_page_size integer DEFAULT 20) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_page<1 OR p_page_size NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.qurban_registrations), 'data',COALESCE(jsonb_agg(t.item ORDER BY t.created_at,t.id),'[]'::jsonb)) INTO result
 FROM (SELECT r.id,r.created_at,jsonb_build_object('id',r.id,'no_qurban',r.no_qurban,'nama',r.nama,'alamat',r.alamat,'tanggal',r.tanggal,'jenis',r.jenis,'nominal',r.nominal,'biaya_perawatan',r.biaya_perawatan,'sumber_hewan',r.sumber_hewan,'status',r.status,'version',md5(to_jsonb(r)::text),'animal_id',l.animal_id,'participants',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'nama',p.nama,'urutan',p.urutan,'version',md5(to_jsonb(p)::text),'share_id',pl.share_id,'contact_id',pl.contact_id) ORDER BY p.urutan) FROM public.qurban_participants p LEFT JOIN public.qurban_legacy_participant_links pl ON pl.participant_id=p.id WHERE p.qurban_registration_id=r.id),'[]'::jsonb)) item
 FROM public.qurban_registrations r LEFT JOIN public.qurban_legacy_registration_links l ON l.registration_id=r.id ORDER BY r.created_at,r.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t;
 RETURN result;
END $$;

CREATE FUNCTION public.qurban_legacy_review_v1(p_request uuid,p_registration uuid,p_registration_version text,p_animal uuid,p_participant uuid,p_participant_version text,p_share uuid,p_contact uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; reg public.qurban_registrations%ROWTYPE; part public.qurban_participants%ROWTYPE; a public.qurban_animals%ROWTYPE; s public.qurban_shares%ROWTYPE; existing uuid; mapped uuid; resolved_contact uuid;
BEGIN
 r:=public.contact_operation_begin('qurban_legacy_review',p_request,jsonb_build_object('registration',p_registration,'registration_version',p_registration_version,'animal',p_animal,'participant',p_participant,'participant_version',p_participant_version,'share',p_share,'contact',p_contact,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF length(btrim(coalesce(p_reason,'')))<3 OR (p_participant IS NULL)<>(p_share IS NULL) OR (p_participant IS NULL AND p_contact IS NOT NULL) THEN RAISE EXCEPTION 'VALIDATION_ERROR: review'; END IF;
 SELECT * INTO reg FROM public.qurban_registrations WHERE id=p_registration FOR UPDATE;
 IF NOT FOUND OR md5(to_jsonb(reg)::text) IS DISTINCT FROM p_registration_version THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 SELECT * INTO a FROM public.qurban_animals WHERE id=p_animal FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_ANIMAL_NOT_FOUND'; END IF;
 IF a.jenis<>reg.jenis THEN RAISE EXCEPTION 'QURBAN_LEGACY_ANIMAL_MISMATCH'; END IF;
 SELECT animal_id INTO existing FROM public.qurban_legacy_registration_links WHERE registration_id=p_registration;
 IF FOUND AND existing<>p_animal THEN RAISE EXCEPTION 'QURBAN_LEGACY_ALREADY_REVIEWED'; END IF;
 IF EXISTS(SELECT 1 FROM public.qurban_legacy_registration_links WHERE animal_id=p_animal AND registration_id<>p_registration) THEN RAISE EXCEPTION 'QURBAN_LEGACY_ALREADY_REVIEWED'; END IF;
 INSERT INTO public.qurban_legacy_registration_links(registration_id,animal_id,source_version,reason,actor_id) VALUES(p_registration,p_animal,p_registration_version,btrim(p_reason),auth.uid()) ON CONFLICT(registration_id) DO NOTHING;
 IF p_participant IS NOT NULL THEN
  SELECT * INTO part FROM public.qurban_participants WHERE id=p_participant AND qurban_registration_id=p_registration FOR UPDATE;
  IF NOT FOUND OR md5(to_jsonb(part)::text) IS DISTINCT FROM p_participant_version THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
  SELECT * INTO s FROM public.qurban_shares WHERE id=p_share FOR UPDATE;
  IF NOT FOUND OR s.animal_id<>p_animal OR s.urutan<>part.urutan THEN RAISE EXCEPTION 'QURBAN_LEGACY_SHARE_MISMATCH'; END IF;
  IF EXISTS(SELECT 1 FROM public.qurban_legacy_participant_links WHERE (participant_id=p_participant AND (share_id<>p_share OR contact_id IS NOT NULL)) OR (share_id=p_share AND participant_id<>p_participant)) THEN RAISE EXCEPTION 'QURBAN_LEGACY_ALREADY_REVIEWED'; END IF;
  resolved_contact:=COALESCE(p_contact,s.contact_id);
  IF resolved_contact IS NOT NULL THEN
   SELECT contact_id INTO mapped FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=s.muzakki_id::text AND status='linked';
   IF mapped IS DISTINCT FROM resolved_contact THEN RAISE EXCEPTION 'QURBAN_SOURCE_REVIEW_REQUIRED'; END IF;
  END IF;
  IF p_contact IS NOT NULL THEN
   IF mapped IS DISTINCT FROM p_contact OR NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_contact AND active) OR NOT EXISTS(SELECT 1 FROM public.muzakki WHERE id=s.muzakki_id AND aktif AND jenis_identitas='individu' AND identitas_terverifikasi) THEN RAISE EXCEPTION 'QURBAN_SOURCE_REVIEW_REQUIRED'; END IF;
   IF s.contact_id IS NOT NULL AND s.contact_id<>p_contact THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_MISMATCH'; END IF;
   UPDATE public.qurban_shares SET contact_id=p_contact,event_id=a.event_id,legacy_source_context=jsonb_build_object('registration_id',reg.id,'participant_id',part.id,'source_name',part.nama,'registration_name',reg.nama,'reason',btrim(p_reason)) WHERE id=s.id;
  ELSE
   UPDATE public.qurban_shares SET legacy_source_context=jsonb_build_object('registration_id',reg.id,'participant_id',part.id,'source_name',part.nama,'registration_name',reg.nama,'reason',btrim(p_reason)) WHERE id=s.id;
  END IF;
  INSERT INTO public.qurban_legacy_participant_links(participant_id,share_id,contact_id,source_version,reason,actor_id) VALUES(part.id,s.id,resolved_contact,p_participant_version,btrim(p_reason),auth.uid())
  ON CONFLICT(participant_id) DO UPDATE SET contact_id=EXCLUDED.contact_id,reason=EXCLUDED.reason,actor_id=EXCLUDED.actor_id,reviewed_at=now();
 END IF;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'qurban_legacy_review',resolved_contact,'qurban_v1',btrim(p_reason),jsonb_build_object('registration_id',p_registration,'animal_id',p_animal,'participant_id',p_participant,'share_id',p_share,'contact_id',resolved_contact));
 RETURN public.contact_operation_finish('qurban_legacy_review',p_request,jsonb_build_object('registration_id',p_registration,'animal_id',p_animal,'participant_id',p_participant,'share_id',p_share,'contact_id',resolved_contact));
END $$;
REVOKE ALL ON FUNCTION public.qurban_legacy_queue_v1(integer,integer),public.qurban_legacy_review_v1(uuid,uuid,text,uuid,uuid,text,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_legacy_queue_v1(integer,integer),public.qurban_legacy_review_v1(uuid,uuid,text,uuid,uuid,text,uuid,uuid,text) TO authenticated;
COMMIT;
