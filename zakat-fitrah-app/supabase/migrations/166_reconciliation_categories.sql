BEGIN;
-- A reconciliation can add or subtract. Ordinary cash entries remain positive.
ALTER TABLE public.account_ledger_entries DROP CONSTRAINT IF EXISTS account_ledger_entries_amount_rp_check;
ALTER TABLE public.account_ledger_entries ADD CONSTRAINT account_ledger_entries_amount_rp_check CHECK (CASE WHEN entry_type::text='REKONSILIASI' THEN amount_rp<>0 ELSE amount_rp>0 END);
ALTER TABLE public.rekonsiliasi ADD COLUMN kategori text;
ALTER TABLE public.rekonsiliasi ADD CONSTRAINT rekonsiliasi_kategori_valid CHECK (kategori IS NULL OR kategori IN ('zakat_fitrah','zakat_maal','infak','fidyah'));
CREATE FUNCTION public.rekonsiliasi_guard_category() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' AND NEW.kategori IS NULL THEN RAISE EXCEPTION 'Pilih kategori rekonsiliasi.' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND NEW.kategori IS DISTINCT FROM OLD.kategori THEN
  IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  IF NEW.kategori IS NULL THEN RAISE EXCEPTION 'Pilih kategori rekonsiliasi.' USING ERRCODE='23514'; END IF;
  INSERT INTO public.contact_audit(actor_id,action,source,before_value,after_value) VALUES(auth.uid(),'reconciliation_category','zakat',jsonb_build_object('id',OLD.id,'kategori',OLD.kategori),jsonb_build_object('id',NEW.id,'kategori',NEW.kategori));
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER rekonsiliasi_guard_category BEFORE INSERT OR UPDATE OF kategori ON public.rekonsiliasi FOR EACH ROW EXECUTE FUNCTION public.rekonsiliasi_guard_category();
REVOKE ALL ON FUNCTION public.rekonsiliasi_guard_category() FROM PUBLIC,anon,authenticated;

-- Return totals only, without exposing admin-only notes or individual records.
CREATE FUNCTION public.rekonsiliasi_summary_v1(p_year uuid,p_start date DEFAULT NULL,p_end date DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.loan_has_active_legacy_profile() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_year IS NULL OR (p_start IS NOT NULL AND p_end IS NOT NULL AND p_start>p_end) THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 SELECT COALESCE(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO result FROM (
  SELECT tanggal,jenis,kategori,sum(CASE WHEN jenis::text='uang' THEN jumlah_uang_rp ELSE jumlah_beras_kg END) AS jumlah,count(*) AS jumlah_catatan
  FROM public.rekonsiliasi WHERE tahun_zakat_id=p_year AND (p_start IS NULL OR tanggal>=p_start) AND (p_end IS NULL OR tanggal<=p_end)
  GROUP BY tanggal,jenis,kategori
 ) x;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.rekonsiliasi_summary_v1(uuid,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rekonsiliasi_summary_v1(uuid,date,date) TO authenticated;

CREATE FUNCTION public.rekonsiliasi_set_category_v1(p_id uuid,p_expected text,p_category text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.rekonsiliasi%ROWTYPE;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_category IS NULL OR p_category NOT IN ('zakat_fitrah','zakat_maal','infak','fidyah') THEN RAISE EXCEPTION 'Pilih kategori rekonsiliasi.' USING ERRCODE='23514'; END IF;
 SELECT * INTO r FROM public.rekonsiliasi WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF r.kategori IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'VERSION_CONFLICT'; END IF;
 UPDATE public.rekonsiliasi SET kategori=p_category WHERE id=p_id RETURNING * INTO r;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.rekonsiliasi_set_category_v1(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rekonsiliasi_set_category_v1(uuid,text,text) TO authenticated;

-- Keep the rate in each receipt snapshot; later configuration edits do not rewrite it.
-- Rice amounts in these snapshots are kilograms and use the rice percentage.
CREATE FUNCTION public.zakat_snapshot_rate_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cfg public.hak_amil_configs%ROWTYPE; is_rice boolean;
BEGIN
 IF NEW.pemasukan_uang_id IS NULL AND NEW.pemasukan_beras_id IS NULL THEN RETURN NEW; END IF;
 is_rice:=NEW.pemasukan_beras_id IS NOT NULL;
 IF TG_OP='UPDATE' AND NEW.kategori IS NOT DISTINCT FROM OLD.kategori AND NEW.pemasukan_uang_id IS NOT DISTINCT FROM OLD.pemasukan_uang_id AND NEW.pemasukan_beras_id IS NOT DISTINCT FROM OLD.pemasukan_beras_id THEN
  NEW.persen_hak_amil:=OLD.persen_hak_amil;
  NEW.basis_mode:=OLD.basis_mode;
 ELSE
  SELECT * INTO cfg FROM public.hak_amil_configs WHERE tahun_zakat_id=NEW.tahun_zakat_id;
  NEW.basis_mode:=COALESCE(cfg.basis_mode,'net_after_reconciliation'::public.hak_amil_basis_mode);
  NEW.persen_hak_amil:=CASE WHEN is_rice THEN COALESCE(cfg.persen_beras,0) WHEN NEW.kategori::text='zakat_fitrah' THEN COALESCE(cfg.persen_zakat_fitrah,12.5) WHEN NEW.kategori::text='zakat_maal' THEN COALESCE(cfg.persen_zakat_maal,12.5) WHEN NEW.kategori::text='infak' THEN COALESCE(cfg.persen_infak,20) WHEN NEW.kategori::text='fidyah' THEN COALESCE(cfg.persen_fidyah,0) ELSE 0 END;
 END IF;
 NEW.nominal_basis:=CASE WHEN NEW.basis_mode::text='gross_before_reconciliation' THEN NEW.total_bruto ELSE NEW.total_neto END;
 NEW.nominal_hak_amil:=round(NEW.nominal_basis*NEW.persen_hak_amil/100,CASE WHEN is_rice THEN 2 ELSE 0 END);
 RETURN NEW;
END $$;
CREATE TRIGGER zakat_snapshot_rate_guard BEFORE INSERT OR UPDATE ON public.hak_amil_snapshots FOR EACH ROW EXECUTE FUNCTION public.zakat_snapshot_rate_guard();
REVOKE ALL ON FUNCTION public.zakat_snapshot_rate_guard() FROM PUBLIC,anon,authenticated;
COMMIT;
