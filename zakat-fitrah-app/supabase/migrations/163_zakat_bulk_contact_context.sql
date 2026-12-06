BEGIN;
-- Compatibility with installations whose distribution table predates the generic amount/operator columns.
-- Existing historical rows are not rewritten; readers can use the original typed amount.
ALTER TABLE public.distribusi_zakat ADD COLUMN IF NOT EXISTS jumlah numeric(15,2), ADD COLUMN IF NOT EXISTS petugas_distribusi uuid REFERENCES public.users(id);
-- Existing permissive policies in some installations allow every active account to write.
-- Restrictive policies keep existing read policies and require the active staff mode for writes.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['mustahik','pembayaran_zakat','pemasukan_uang','pemasukan_beras','distribusi_zakat'] LOOP
  EXECUTE format('CREATE POLICY zakat_contact_staff_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.loan_is_staff())',t);
  EXECUTE format('CREATE POLICY zakat_contact_staff_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.loan_is_staff()) WITH CHECK (public.loan_is_staff())',t);
  EXECUTE format('CREATE POLICY zakat_contact_admin_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (public.loan_is_admin())',t);
 END LOOP;
END $$;
-- Serialize new recipient/year pairs so API clients cannot bypass the duplicate check.
-- Existing rows remain correctable without changing their recipient or year.
CREATE OR REPLACE FUNCTION public.zakat_guard_distribution_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.loan_is_staff() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND NEW.mustahik_id IS NOT DISTINCT FROM OLD.mustahik_id AND NEW.tahun_zakat_id IS NOT DISTINCT FROM OLD.tahun_zakat_id AND (OLD.status::text IN ('pending','selesai') OR NEW.status::text NOT IN ('pending','selesai')) THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.mustahik m JOIN public.contacts c ON c.id=m.contact_id WHERE m.id=NEW.mustahik_id AND m.is_active AND c.active) THEN RAISE EXCEPTION 'Penerima harus aktif dan terhubung ke Kontak aktif. Tinjau data mustahik terlebih dahulu.' USING ERRCODE='23514'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('zakat-distribution:'||NEW.tahun_zakat_id::text||':'||NEW.mustahik_id::text,0));
 IF NEW.status::text IN ('pending','selesai') AND EXISTS(SELECT 1 FROM public.distribusi_zakat d WHERE d.mustahik_id=NEW.mustahik_id AND d.tahun_zakat_id=NEW.tahun_zakat_id AND d.status::text IN ('pending','selesai') AND d.id IS DISTINCT FROM NEW.id) THEN RAISE EXCEPTION 'Mustahik ini sudah menerima zakat fitrah di tahun ini.' USING ERRCODE='23505'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER zakat_guard_distribution_contact ON public.distribusi_zakat;
CREATE TRIGGER zakat_guard_distribution_contact BEFORE INSERT OR UPDATE OF mustahik_id,tahun_zakat_id,status ON public.distribusi_zakat FOR EACH ROW EXECUTE FUNCTION public.zakat_guard_distribution_contact();
-- Aggregate all authorized rows on the server rather than truncating stock at the API page limit.
CREATE FUNCTION public.zakat_stok_summary_v1(p_year uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
DECLARE rice_in numeric; money_in numeric; rice_out numeric; money_out numeric;
BEGIN
 IF p_year IS NULL OR NOT public.get_current_user_is_active() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT COALESCE(sum(jumlah_beras_kg) FILTER (WHERE jenis_zakat::text='beras'),0),COALESCE(sum(jumlah_uang_rp) FILTER (WHERE jenis_zakat::text='uang'),0) INTO rice_in,money_in FROM public.pembayaran_zakat WHERE tahun_zakat_id=p_year;
 SELECT rice_in+COALESCE(sum(jumlah_beras_kg),0) INTO rice_in FROM public.pemasukan_beras WHERE tahun_zakat_id=p_year AND kategori::text='zakat_fitrah_beras';
 SELECT money_in+COALESCE(sum(jumlah_uang_rp),0) INTO money_in FROM public.pemasukan_uang WHERE tahun_zakat_id=p_year AND kategori::text='zakat_fitrah_uang';
 SELECT COALESCE(sum(COALESCE(jumlah_beras_kg,jumlah,0)) FILTER (WHERE jenis_distribusi::text='beras'),0),COALESCE(sum(COALESCE(jumlah_uang_rp,jumlah,0)) FILTER (WHERE jenis_distribusi::text='uang'),0) INTO rice_out,money_out FROM public.distribusi_zakat WHERE tahun_zakat_id=p_year AND status::text='selesai';
 RETURN jsonb_build_object('total_pemasukan_beras',rice_in,'total_pemasukan_uang',money_in,'total_distribusi_beras',rice_out,'total_distribusi_uang',money_out,'sisa_beras',rice_in-rice_out,'sisa_uang',money_in-money_out);
END $$;
REVOKE ALL ON FUNCTION public.zakat_stok_summary_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_stok_summary_v1(uuid) TO authenticated;
CREATE FUNCTION public.zakat_eligible_mustahik_v1(p_year uuid,p_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_year IS NULL OR p_ids IS NULL OR cardinality(p_ids)>100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: recipients'; END IF;
 SELECT COALESCE(jsonb_agg(m.id),'[]'::jsonb) INTO result FROM public.mustahik m JOIN public.contacts c ON c.id=m.contact_id
 WHERE m.id=ANY(p_ids) AND m.is_active AND c.active AND NOT EXISTS(SELECT 1 FROM public.distribusi_zakat d WHERE d.mustahik_id=m.id AND d.tahun_zakat_id=p_year AND d.status::text IN ('pending','selesai'));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.zakat_eligible_mustahik_v1(uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_eligible_mustahik_v1(uuid,uuid[]) TO authenticated;
-- Version 2 records coverage for each zakat-fitrah item and preserves a stable result per batch item.
CREATE FUNCTION public.zakat_bulk_item_v2(p_batch uuid,p_person uuid,p_year uuid,p_kind text,p_category text,p_amount numeric,p_date date,p_receipt text,p_context jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE request_id uuid; prior jsonb; contact uuid; person uuid; inserted uuid; kas uuid; payload jsonb; basis public.hak_amil_basis_mode; hak_category public.hak_amil_kategori; percentage numeric;
BEGIN
 IF p_batch IS NULL OR p_person IS NULL OR p_year IS NULL OR p_date IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_amount='NaN'::numeric OR COALESCE(length(btrim(p_receipt)),0) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: bulk'; END IF;
 IF p_kind IS NULL OR p_category IS NULL OR (p_kind='uang' AND p_category NOT IN ('zakat_fitrah_uang','maal_penghasilan_uang','infak_sedekah_uang')) OR (p_kind='beras' AND p_category NOT IN ('zakat_fitrah_beras','maal_beras','infak_sedekah_beras')) OR p_kind NOT IN ('uang','beras') THEN RAISE EXCEPTION 'VALIDATION_ERROR: category'; END IF;
 IF p_category LIKE 'zakat_fitrah_%' AND (p_context IS NULL OR jsonb_typeof(p_context)<>'object') THEN RAISE EXCEPTION 'VALIDATION_ERROR: konteks zakat fitrah'; END IF;
 IF p_category NOT LIKE 'zakat_fitrah_%' AND p_context IS NOT NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR: konteks'; END IF;
 request_id:=(md5('zakat-bulk-v2:'||p_batch::text||':'||p_person::text||':'||p_kind||':'||p_category))::uuid;
 payload:=jsonb_build_object('batch',p_batch,'person',p_person,'year',p_year,'kind',p_kind,'category',p_category,'amount',p_amount,'date',p_date,'receipt',p_receipt,'context',p_context);
 prior:=public.contact_operation_begin('zakat_bulk_item_v2',request_id,payload); IF prior IS NOT NULL THEN RETURN prior; END IF;
 SELECT contact_id INTO contact FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=p_person::text AND status='linked';
 IF contact IS NULL THEN RAISE EXCEPTION 'LEGACY_REVIEW_REQUIRED'; END IF;
 person:=public.zakat_ensure_legacy_person(contact); IF person<>p_person THEN RAISE EXCEPTION 'SOURCE_REVIEW_REQUIRED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tahun_zakat WHERE id=p_year) THEN RAISE EXCEPTION 'VALIDATION_ERROR: year'; END IF;
 IF p_kind='uang' THEN
  SELECT id INTO kas FROM public.accounts WHERE account_name='KAS' AND account_channel='kas' AND is_active FOR SHARE;
  IF kas IS NULL THEN RAISE EXCEPTION 'Akun default KAS aktif tidak ditemukan'; END IF;
  INSERT INTO public.pemasukan_uang(tahun_zakat_id,muzakki_id,kategori,akun,account_id,jumlah_uang_rp,tanggal,catatan,konteks_zakat,created_by) VALUES(p_year,p_person,p_category::public.pemasukan_uang_kategori,'kas',kas,p_amount,p_date,'Bulk #'||p_receipt,p_context,auth.uid()) RETURNING id INTO inserted;
  INSERT INTO public.account_ledger_entries(account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,notes,source_pemasukan_uang_id,created_by) VALUES(kas,'IN',p_amount,0,p_amount,p_date,'Bulk #'||p_receipt,inserted,auth.uid());
 ELSE
  INSERT INTO public.pemasukan_beras(tahun_zakat_id,muzakki_id,kategori,jumlah_beras_kg,tanggal,catatan,konteks_zakat,created_by) VALUES(p_year,p_person,p_category::public.pemasukan_beras_kategori,p_amount,p_date,'Bulk #'||p_receipt,p_context,auth.uid()) RETURNING id INTO inserted;
 END IF;
 hak_category:=CASE WHEN p_category LIKE 'zakat_fitrah%' THEN 'zakat_fitrah' WHEN p_category LIKE 'maal%' THEN 'zakat_maal' ELSE 'infak' END;
 percentage:=CASE WHEN hak_category::text='infak' THEN 20 ELSE 12.5 END;
 SELECT basis_mode INTO basis FROM public.hak_amil_configs WHERE tahun_zakat_id=p_year LIMIT 1;
 basis:=COALESCE(basis,'net_after_reconciliation'::public.hak_amil_basis_mode);
 INSERT INTO public.hak_amil_snapshots(tahun_zakat_id,kategori,tanggal,basis_mode,total_bruto,total_rekonsiliasi,total_neto,nominal_basis,persen_hak_amil,nominal_hak_amil,catatan,created_by,pemasukan_uang_id,pemasukan_beras_id)
 VALUES(p_year,hak_category,p_date,basis,p_amount,0,p_amount,p_amount,percentage,round(p_amount*percentage/100),'Bulk #'||p_receipt,auth.uid(),CASE WHEN p_kind='uang' THEN inserted END,CASE WHEN p_kind='beras' THEN inserted END);
 RETURN public.contact_operation_finish('zakat_bulk_item_v2',request_id,jsonb_build_object('id',inserted));
END $$;
REVOKE ALL ON FUNCTION public.zakat_bulk_item_v2(uuid,uuid,uuid,text,text,numeric,date,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_bulk_item_v2(uuid,uuid,uuid,text,text,numeric,date,text,jsonb) TO authenticated;
COMMIT;
