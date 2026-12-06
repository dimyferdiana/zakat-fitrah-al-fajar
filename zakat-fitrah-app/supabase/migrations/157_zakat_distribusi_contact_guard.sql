BEGIN;
-- Existing distributions remain readable and can be corrected without changing their recipient.
CREATE FUNCTION public.zakat_guard_distribution_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.mustahik_id IS NOT DISTINCT FROM OLD.mustahik_id THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.mustahik m JOIN public.contacts c ON c.id=m.contact_id WHERE m.id=NEW.mustahik_id AND m.is_active AND c.active) THEN
  RAISE EXCEPTION 'Penerima harus aktif dan terhubung ke Kontak aktif. Tinjau data mustahik terlebih dahulu.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zakat_guard_distribution_contact BEFORE INSERT OR UPDATE OF mustahik_id ON public.distribusi_zakat FOR EACH ROW EXECUTE FUNCTION public.zakat_guard_distribution_contact();
REVOKE ALL ON FUNCTION public.zakat_guard_distribution_contact() FROM PUBLIC,anon,authenticated;
COMMIT;
