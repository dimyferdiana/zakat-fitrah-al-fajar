BEGIN;
-- Existing records may be corrected without requiring an historical identity to be mapped.
-- New zakat receipts require a verified, active individual; anonymous non-zakat income remains supported.
CREATE FUNCTION public.zakat_guard_intake_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE required_person boolean;
BEGIN
 IF TG_OP='UPDATE' AND NEW.muzakki_id IS NOT DISTINCT FROM OLD.muzakki_id THEN
  IF TG_TABLE_NAME='pembayaran_zakat' THEN RETURN NEW; END IF;
  IF NEW.kategori IS NOT DISTINCT FROM OLD.kategori THEN RETURN NEW; END IF;
 END IF;
 IF TG_TABLE_NAME='pembayaran_zakat' THEN required_person:=true;
 ELSE required_person:=NEW.kategori::text IN ('zakat_fitrah_uang','zakat_fitrah_beras','maal_penghasilan_uang','maal_beras'); END IF;
 IF NEW.muzakki_id IS NULL THEN
  IF required_person THEN RAISE EXCEPTION 'Pilih Kontak aktif untuk pencatatan zakat.' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.muzakki m JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text AND s.status='linked' JOIN public.contacts c ON c.id=s.contact_id WHERE m.id=NEW.muzakki_id AND m.aktif AND m.jenis_identitas='individu' AND m.identitas_terverifikasi AND c.active) THEN
  RAISE EXCEPTION 'Pilih individu yang terhubung ke Kontak aktif. Tinjau data lama terlebih dahulu.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zakat_guard_payment_contact BEFORE INSERT OR UPDATE OF muzakki_id ON public.pembayaran_zakat FOR EACH ROW EXECUTE FUNCTION public.zakat_guard_intake_contact();
CREATE TRIGGER zakat_guard_money_contact BEFORE INSERT OR UPDATE OF muzakki_id,kategori ON public.pemasukan_uang FOR EACH ROW EXECUTE FUNCTION public.zakat_guard_intake_contact();
CREATE TRIGGER zakat_guard_rice_contact BEFORE INSERT OR UPDATE OF muzakki_id,kategori ON public.pemasukan_beras FOR EACH ROW EXECUTE FUNCTION public.zakat_guard_intake_contact();
REVOKE ALL ON FUNCTION public.zakat_guard_intake_contact() FROM PUBLIC,anon,authenticated;
COMMIT;
