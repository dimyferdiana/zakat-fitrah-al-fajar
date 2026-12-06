BEGIN;
-- New program relationships must be created through the reviewed Contact workflow.
-- Existing unlinked recipients remain available and their program attributes may be edited.
CREATE OR REPLACE FUNCTION public.zakat_guard_mustahik_identity() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' AND current_user IN ('authenticated','anon','service_role') THEN
  RAISE EXCEPTION 'Gunakan pendaftaran Kontak untuk membuat mustahik.' USING ERRCODE='42501';
 END IF;
 IF TG_OP='UPDATE' AND current_user IN ('authenticated','anon','service_role') AND
    (NEW.contact_id IS DISTINCT FROM OLD.contact_id OR NEW.orang_id IS DISTINCT FROM OLD.orang_id) THEN
  RAISE EXCEPTION 'Gunakan peninjauan Kontak untuk mengubah hubungan mustahik.' USING ERRCODE='42501';
 END IF;
 IF TG_OP='UPDATE' AND OLD.contact_id IS NOT NULL AND NEW.orang_id IS DISTINCT FROM OLD.orang_id THEN
  RAISE EXCEPTION 'Hubungan mustahik yang sudah terhubung memerlukan koreksi khusus.' USING ERRCODE='42501';
 END IF;
 IF TG_OP='UPDATE' AND OLD.contact_id IS NOT NULL AND ROW(NEW.nama,NEW.alamat,NEW.no_telp) IS DISTINCT FROM ROW(OLD.nama,OLD.alamat,OLD.no_telp)
 AND NOT (pg_trigger_depth()>1 AND EXISTS(SELECT 1 FROM public.contacts c WHERE c.id=OLD.contact_id AND ROW(NEW.nama,NEW.alamat,NEW.no_telp) IS NOT DISTINCT FROM ROW(c.full_name,COALESCE(c.address,''),c.phone))) THEN
  RAISE EXCEPTION 'Identitas telah terhubung; gunakan editor Kontak' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
-- The old definer function would otherwise bypass the direct-write trigger.
REVOKE ALL ON FUNCTION public.person_map_mustahik(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
