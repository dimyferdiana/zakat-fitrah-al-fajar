BEGIN;
-- Bridge a chosen Contact to the existing donor reference without registering
-- the person as a zakat-program participant. The bridge serializes per Contact.
CREATE FUNCTION public.sedekah_donor_person_v1(p_contact uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 RETURN public.zakat_ensure_legacy_person(p_contact);
END $$;
REVOKE ALL ON FUNCTION public.sedekah_donor_person_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sedekah_donor_person_v1(uuid) TO authenticated;

-- Preserve corrections to historical receipts while requiring every new or
-- changed donor reference to point at an active, reviewed individual.
CREATE FUNCTION public.sedekah_guard_donor_contact_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.donor_id IS NOT DISTINCT FROM OLD.donor_id THEN RETURN NEW; END IF;
 IF NEW.donor_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.muzakki m
  JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text AND s.status='linked'
  JOIN public.contacts c ON c.id=s.contact_id
  WHERE m.id=NEW.donor_id AND m.aktif AND m.jenis_identitas='individu' AND m.identitas_terverifikasi AND c.active
 ) THEN RAISE EXCEPTION 'Pilih Kontak aktif untuk donor; tinjau identitas lama terlebih dahulu.' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sedekah_guard_donor_contact BEFORE INSERT OR UPDATE OF donor_id ON public.bukti_sedekah FOR EACH ROW EXECUTE FUNCTION public.sedekah_guard_donor_contact_v1();
REVOKE ALL ON FUNCTION public.sedekah_guard_donor_contact_v1() FROM PUBLIC,anon,authenticated;
COMMIT;
