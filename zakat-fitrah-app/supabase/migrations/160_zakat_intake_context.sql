BEGIN;
-- Nullable for historical records and other intake paths; existing transactions are not rewritten.
ALTER TABLE public.pemasukan_uang ADD COLUMN konteks_zakat jsonb;
ALTER TABLE public.pemasukan_beras ADD COLUMN konteks_zakat jsonb;

CREATE FUNCTION public.zakat_validate_intake_context() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE payer uuid; responsible uuid; n integer; item jsonb;
BEGIN
 IF NEW.konteks_zakat IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.konteks_zakat IS NOT DISTINCT FROM OLD.konteks_zakat AND NEW.muzakki_id IS NOT DISTINCT FROM OLD.muzakki_id AND NEW.kategori IS NOT DISTINCT FROM OLD.kategori THEN RETURN NEW; END IF;
 IF NEW.kategori::text NOT IN ('zakat_fitrah_uang','zakat_fitrah_beras') OR jsonb_typeof(NEW.konteks_zakat)<>'object' THEN RAISE EXCEPTION 'Konteks hanya untuk zakat fitrah.' USING ERRCODE='23514'; END IF;
 IF (NEW.konteks_zakat - ARRAY['jumlah_jiwa','cakupan','penanggung_jawab_contact_id','pembayar_contact_id','anggota']) <> '{}'::jsonb THEN RAISE EXCEPTION 'Konteks tidak dikenal.' USING ERRCODE='23514'; END IF;
 BEGIN
  n:=(NEW.konteks_zakat->>'jumlah_jiwa')::integer;
  responsible:=NULLIF(NEW.konteks_zakat->>'penanggung_jawab_contact_id','')::uuid;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION 'Konteks zakat tidak valid.' USING ERRCODE='23514'; END;
 IF n IS NULL OR n<1 OR n>10000 OR NEW.konteks_zakat->>'cakupan' NOT IN ('diri_sendiri','keluarga') OR NEW.konteks_zakat->>'cakupan' IS NULL OR (NEW.konteks_zakat->>'cakupan'='diri_sendiri' AND n<>1) THEN RAISE EXCEPTION 'Jumlah jiwa atau cakupan tidak valid.' USING ERRCODE='23514'; END IF;
 SELECT s.contact_id INTO payer FROM public.contact_source_mappings s JOIN public.contacts c ON c.id=s.contact_id AND c.active WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=NEW.muzakki_id::text AND s.status='linked';
 IF payer IS NULL THEN RAISE EXCEPTION 'Pembayar harus terhubung ke Kontak aktif.' USING ERRCODE='23514'; END IF;
 responsible:=COALESCE(responsible,payer);
 IF NOT EXISTS (SELECT 1 FROM public.contacts WHERE id=responsible AND active) THEN RAISE EXCEPTION 'Penanggung jawab harus Kontak aktif.' USING ERRCODE='23514'; END IF;
 IF jsonb_typeof(NEW.konteks_zakat->'anggota') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.konteks_zakat->'anggota')>n THEN RAISE EXCEPTION 'Daftar nama tidak sesuai jumlah jiwa.' USING ERRCODE='23514'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.konteks_zakat->'anggota') LOOP
  IF jsonb_typeof(item)<>'string' OR length(btrim(item#>>'{}')) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Nama cakupan tidak valid.' USING ERRCODE='23514'; END IF;
 END LOOP;
 NEW.konteks_zakat:=jsonb_build_object('jumlah_jiwa',n,'cakupan',NEW.konteks_zakat->>'cakupan','penanggung_jawab_contact_id',responsible,'pembayar_contact_id',payer,'anggota',NEW.konteks_zakat->'anggota');
 RETURN NEW;
END $$;
CREATE TRIGGER zakat_money_context BEFORE INSERT OR UPDATE OF konteks_zakat,muzakki_id,kategori ON public.pemasukan_uang FOR EACH ROW EXECUTE FUNCTION public.zakat_validate_intake_context();
CREATE TRIGGER zakat_rice_context BEFORE INSERT OR UPDATE OF konteks_zakat,muzakki_id,kategori ON public.pemasukan_beras FOR EACH ROW EXECUTE FUNCTION public.zakat_validate_intake_context();
REVOKE ALL ON FUNCTION public.zakat_validate_intake_context() FROM PUBLIC,anon,authenticated;
COMMIT;
