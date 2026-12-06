BEGIN;
-- A transaction-scoped, exact-row authorization is writable only by the
-- correction function. It cannot be forged by authenticated/service clients.
CREATE TABLE public.contact_correction_authorizations (
 backend integer NOT NULL, transaction_id bigint NOT NULL, mustahik_id uuid NOT NULL,
 before_contact uuid, after_contact uuid NOT NULL, before_person uuid, after_person uuid NOT NULL,
 PRIMARY KEY(backend,transaction_id,mustahik_id)
);
ALTER TABLE public.contact_correction_authorizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_correction_authorizations FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.contact_mustahik_correction_allowed_internal_v1(p_id uuid,p_old_contact uuid,p_new_contact uuid,p_old_person uuid,p_new_person uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.contact_correction_authorizations a WHERE a.backend=pg_backend_pid() AND a.transaction_id=txid_current() AND a.mustahik_id=p_id AND a.before_contact IS NOT DISTINCT FROM p_old_contact AND a.after_contact=p_new_contact AND a.before_person IS NOT DISTINCT FROM p_old_person AND a.after_person=p_new_person);
$$;
REVOKE ALL ON FUNCTION public.contact_mustahik_correction_allowed_internal_v1(uuid,uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.contact_mustahik_correction_allowed_internal_v1(uuid,uuid,uuid,uuid,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.person_guard_mustahik_mapping() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF (TG_OP='INSERT' AND NEW.orang_id IS NOT NULL) OR (TG_OP='UPDATE' AND NEW.orang_id IS DISTINCT FROM OLD.orang_id) THEN
  IF NOT public.loan_is_staff() THEN RAISE EXCEPTION 'Akses ditolak' USING ERRCODE='42501'; END IF;
  IF TG_OP='UPDATE' AND OLD.orang_id IS NOT NULL AND NOT public.contact_mustahik_correction_allowed_internal_v1(NEW.id,OLD.contact_id,NEW.contact_id,OLD.orang_id,NEW.orang_id) THEN RAISE EXCEPTION 'Pemetaan yang sudah terverifikasi memerlukan koreksi khusus'; END IF;
  PERFORM 1 FROM public.muzakki WHERE id=NEW.orang_id AND aktif AND jenis_identitas='individu' AND identitas_terverifikasi FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pilih individu aktif yang sudah diverifikasi'; END IF;
  INSERT INTO public.loan_audit(actor_id,action,details) VALUES(auth.uid(),'mustahik_mapped',jsonb_build_object('mustahik_id',NEW.id,'person_id',NEW.orang_id));
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.zakat_guard_mustahik_identity() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE permitted boolean:=false;
BEGIN
 IF TG_OP='INSERT' AND current_user IN('authenticated','anon','service_role') THEN RAISE EXCEPTION 'Gunakan pendaftaran Kontak untuk membuat mustahik.' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' THEN
  IF current_user NOT IN('authenticated','anon','service_role') THEN permitted:=public.contact_mustahik_correction_allowed_internal_v1(NEW.id,OLD.contact_id,NEW.contact_id,OLD.orang_id,NEW.orang_id); END IF;
  IF current_user IN('authenticated','anon','service_role') AND (NEW.contact_id IS DISTINCT FROM OLD.contact_id OR NEW.orang_id IS DISTINCT FROM OLD.orang_id) THEN RAISE EXCEPTION 'Gunakan peninjauan Kontak untuk mengubah hubungan mustahik.' USING ERRCODE='42501'; END IF;
  IF OLD.contact_id IS NOT NULL AND NEW.orang_id IS DISTINCT FROM OLD.orang_id AND NOT permitted THEN RAISE EXCEPTION 'Hubungan mustahik yang sudah terhubung memerlukan koreksi khusus.' USING ERRCODE='42501'; END IF;
  IF OLD.contact_id IS NOT NULL AND ROW(NEW.nama,NEW.alamat,NEW.no_telp) IS DISTINCT FROM ROW(OLD.nama,OLD.alamat,OLD.no_telp)
   AND NOT permitted AND NOT (pg_trigger_depth()>1 AND EXISTS(SELECT 1 FROM public.contacts c WHERE c.id=OLD.contact_id AND ROW(NEW.nama,NEW.alamat,NEW.no_telp) IS NOT DISTINCT FROM ROW(c.full_name,COALESCE(c.address,''),c.phone))) THEN RAISE EXCEPTION 'Identitas telah terhubung; gunakan editor Kontak' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.contact_mustahik_correction_preview_v1(p_mustahik uuid,p_target uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.mustahik%ROWTYPE; c public.contacts%ROWTYPE; person uuid; result jsonb;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.mustahik WHERE id=p_mustahik;
 IF NOT FOUND OR m.contact_id IS NULL THEN RAISE EXCEPTION 'PROGRAM_NOT_LINKED'; END IF;
 SELECT * INTO c FROM public.contacts WHERE id=p_target AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 IF m.contact_id=p_target THEN RAISE EXCEPTION 'VALIDATION_ERROR: same_contact'; END IF;
 SELECT s.source_id::uuid INTO person FROM public.contact_source_mappings s JOIN public.muzakki z ON z.id=s.source_id::uuid AND z.aktif AND z.jenis_identitas='individu' AND z.identitas_terverifikasi WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.status='linked' AND s.contact_id=p_target;
 result:=jsonb_build_object('mustahik',to_jsonb(m),'target_person',person,'old_contact',public.contact_correction_impact_internal_v1(m.contact_id),'new_contact',public.contact_correction_impact_internal_v1(p_target),
  'target_reserved',EXISTS(SELECT 1 FROM public.mustahik x WHERE x.contact_id=p_target AND x.id<>m.id),
  'distribution_count',(SELECT count(*) FROM public.distribusi_zakat WHERE mustahik_id=m.id),
  'document_count',(SELECT count(*) FROM public.zakat_document_versions WHERE source_table='distribusi_zakat' AND person_id=m.id),
  'note','Distribusi dan versi dokumen tetap pada ID mustahik ini. Identitas historis yang tersimpan tidak ditulis ulang; identitas program terkini mengikuti Kontak tujuan.');
 RETURN result||jsonb_build_object('version',md5(result::text));
END $$;

CREATE FUNCTION public.contact_mustahik_correct_v1(p_request uuid,p_mustahik uuid,p_target uuid,p_expected text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; preview jsonb; m public.mustahik%ROWTYPE; changed public.mustahik%ROWTYPE; c public.contacts%ROWTYPE; person uuid;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 r:=public.contact_operation_begin('mustahik_correction',p_request,jsonb_build_object('mustahik',p_mustahik,'target',p_target,'expected',p_expected,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_mustahik IS NULL OR p_target IS NULL OR p_expected IS NULL OR COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: correction'; END IF;
 SELECT * INTO m FROM public.mustahik WHERE id=p_mustahik FOR UPDATE;
 IF NOT FOUND OR m.contact_id IS NULL THEN RAISE EXCEPTION 'PROGRAM_NOT_LINKED'; END IF;
 PERFORM 1 FROM public.contacts WHERE id IN(m.contact_id,p_target) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.distribusi_zakat WHERE mustahik_id=p_mustahik ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.zakat_document_versions WHERE source_table='distribusi_zakat' AND person_id=p_mustahik ORDER BY id FOR UPDATE;
 preview:=public.contact_mustahik_correction_preview_v1(p_mustahik,p_target);
 IF preview->>'version'<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF (preview->>'target_reserved')::boolean THEN RAISE EXCEPTION 'PROGRAM_ALREADY_LINKED'; END IF;
 person:=(preview->>'target_person')::uuid; IF person IS NULL THEN RAISE EXCEPTION 'TARGET_SOURCE_REVIEW_REQUIRED'; END IF;
 SELECT * INTO c FROM public.contacts WHERE id=p_target AND active;
 INSERT INTO public.contact_correction_authorizations VALUES(pg_backend_pid(),txid_current(),m.id,m.contact_id,p_target,m.orang_id,person);
 UPDATE public.mustahik SET contact_id=p_target,orang_id=person,nama=c.full_name,alamat=COALESCE(c.address,''),no_telp=c.phone WHERE id=m.id RETURNING * INTO changed;
 DELETE FROM public.contact_correction_authorizations WHERE backend=pg_backend_pid() AND transaction_id=txid_current() AND mustahik_id=m.id;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'mustahik_corrected',m.contact_id,'mustahik_correction_v1',btrim(p_reason),to_jsonb(m),jsonb_build_object('mustahik',to_jsonb(changed),'preview',preview));
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'mustahik_corrected',p_target,'mustahik_correction_v1',btrim(p_reason),to_jsonb(m),to_jsonb(changed));
 RETURN public.contact_operation_finish('mustahik_correction',p_request,to_jsonb(changed));
END $$;
REVOKE ALL ON FUNCTION public.contact_mustahik_correction_preview_v1(uuid,uuid),public.contact_mustahik_correct_v1(uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_mustahik_correction_preview_v1(uuid,uuid),public.contact_mustahik_correct_v1(uuid,uuid,uuid,text,text) TO authenticated;
COMMIT;
