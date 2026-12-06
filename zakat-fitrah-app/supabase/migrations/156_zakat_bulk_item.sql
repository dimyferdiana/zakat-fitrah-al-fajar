BEGIN;
-- One durable request per sender and category: retry cannot create a second receipt item.
CREATE FUNCTION public.zakat_bulk_item_v1(p_batch uuid,p_person uuid,p_year uuid,p_kind text,p_category text,p_amount numeric,p_date date,p_receipt text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE request_id uuid; prior jsonb; contact uuid; person uuid; inserted uuid; kas uuid; payload jsonb;
BEGIN
 IF p_batch IS NULL OR p_person IS NULL OR p_year IS NULL OR p_date IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_amount='NaN'::numeric OR COALESCE(length(btrim(p_receipt)),0) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: bulk'; END IF;
 IF p_kind IS NULL OR p_category IS NULL OR (p_kind='uang' AND p_category NOT IN ('zakat_fitrah_uang','maal_penghasilan_uang','infak_sedekah_uang')) OR (p_kind='beras' AND p_category NOT IN ('zakat_fitrah_beras','maal_beras','infak_sedekah_beras')) OR p_kind NOT IN ('uang','beras') THEN RAISE EXCEPTION 'VALIDATION_ERROR: category'; END IF;
 request_id:=(md5('zakat-bulk:'||p_batch::text||':'||p_person::text||':'||p_kind||':'||p_category))::uuid;
 payload:=jsonb_build_object('batch',p_batch,'person',p_person,'year',p_year,'kind',p_kind,'category',p_category,'amount',p_amount,'date',p_date,'receipt',p_receipt);
 prior:=public.contact_operation_begin('zakat_bulk_item',request_id,payload); IF prior IS NOT NULL THEN RETURN prior; END IF;
 SELECT contact_id INTO contact FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=p_person::text AND status='linked';
 IF contact IS NULL THEN RAISE EXCEPTION 'LEGACY_REVIEW_REQUIRED'; END IF;
 person:=public.zakat_ensure_legacy_person(contact); IF person<>p_person THEN RAISE EXCEPTION 'SOURCE_REVIEW_REQUIRED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tahun_zakat WHERE id=p_year) THEN RAISE EXCEPTION 'VALIDATION_ERROR: year'; END IF;
 IF p_kind='uang' THEN
  SELECT id INTO kas FROM public.accounts WHERE account_name='KAS' AND account_channel='kas' AND is_active FOR SHARE;
  IF kas IS NULL THEN RAISE EXCEPTION 'Akun default KAS aktif tidak ditemukan'; END IF;
  INSERT INTO public.pemasukan_uang(tahun_zakat_id,muzakki_id,kategori,akun,account_id,jumlah_uang_rp,tanggal,catatan,created_by) VALUES(p_year,p_person,p_category::public.pemasukan_uang_kategori,'kas',kas,p_amount,p_date,'Bulk #'||p_receipt,auth.uid()) RETURNING id INTO inserted;
  INSERT INTO public.account_ledger_entries(account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,notes,source_pemasukan_uang_id,created_by)
   VALUES(kas,'IN',p_amount,0,p_amount,p_date,'Bulk #'||p_receipt,inserted,auth.uid());
 ELSE
  INSERT INTO public.pemasukan_beras(tahun_zakat_id,muzakki_id,kategori,jumlah_beras_kg,tanggal,catatan,created_by) VALUES(p_year,p_person,p_category::public.pemasukan_beras_kategori,p_amount,p_date,'Bulk #'||p_receipt,auth.uid()) RETURNING id INTO inserted;
 END IF;
 RETURN public.contact_operation_finish('zakat_bulk_item',request_id,jsonb_build_object('id',inserted));
END $$;
REVOKE ALL ON FUNCTION public.zakat_bulk_item_v1(uuid,uuid,uuid,text,text,numeric,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_bulk_item_v1(uuid,uuid,uuid,text,text,numeric,date,text) TO authenticated;
COMMIT;
