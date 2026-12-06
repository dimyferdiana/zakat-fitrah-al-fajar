BEGIN;
-- The original source-required check omitted the later rice source column.
ALTER TABLE public.hak_amil_snapshots DROP CONSTRAINT IF EXISTS hak_amil_snapshots_source_required;
ALTER TABLE public.hak_amil_snapshots ADD CONSTRAINT hak_amil_snapshots_source_required CHECK (pembayaran_zakat_id IS NOT NULL OR pemasukan_uang_id IS NOT NULL OR pemasukan_beras_id IS NOT NULL OR rekonsiliasi_id IS NOT NULL);
-- Receipt, ledger entry and snapshot commit together and share one durable request result.
CREATE FUNCTION public.zakat_intake_create_v1(p_request uuid,p_kind text,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prior jsonb; result jsonb; account uuid; person uuid; year_id uuid; amount numeric; ledger_amount numeric; value_per_person numeric; category text; note text; trans_date date; tag uuid; basis public.hak_amil_basis_mode; hak_category public.hak_amil_kategori; percentage numeric; receipt_id uuid; ctx jsonb;
BEGIN
 prior:=public.contact_operation_begin('zakat_intake',p_request,jsonb_build_object('kind',p_kind,'data',p_data)); IF prior IS NOT NULL THEN RETURN prior; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('uang','beras') OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'VALIDATION_ERROR: intake'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_data) k WHERE k NOT IN ('tahun_zakat_id','kategori','akun','account_id','jumlah_uang_rp','jumlah_beras_kg','tanggal','catatan','muzakki_id','tag_id','konteks_zakat')) THEN RAISE EXCEPTION 'VALIDATION_ERROR: field'; END IF;
 BEGIN
  year_id:=(p_data->>'tahun_zakat_id')::uuid; person:=NULLIF(p_data->>'muzakki_id','')::uuid; tag:=NULLIF(p_data->>'tag_id','')::uuid;
  trans_date:=(p_data->>'tanggal')::date; category:=p_data->>'kategori'; note:=NULLIF(btrim(p_data->>'catatan'),''); ctx:=NULLIF(p_data->'konteks_zakat','null'::jsonb);
  amount:=CASE WHEN p_kind='uang' THEN (p_data->>'jumlah_uang_rp')::numeric ELSE (p_data->>'jumlah_beras_kg')::numeric END;
 EXCEPTION WHEN invalid_text_representation OR datetime_field_overflow OR numeric_value_out_of_range THEN RAISE EXCEPTION 'VALIDATION_ERROR: intake'; END;
 IF year_id IS NULL OR trans_date IS NULL OR amount IS NULL OR amount<=0 OR amount='NaN'::numeric OR length(COALESCE(note,''))>255 OR category IS NULL OR (p_kind='uang' AND category NOT IN ('zakat_fitrah_uang','maal_penghasilan_uang','infak_sedekah_uang','fidyah_uang')) OR (p_kind='beras' AND category NOT IN ('zakat_fitrah_beras','maal_beras','infak_sedekah_beras','fidyah_beras')) THEN RAISE EXCEPTION 'VALIDATION_ERROR: intake'; END IF;
 SELECT nilai_beras_kg INTO value_per_person FROM public.tahun_zakat WHERE id=year_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'VALIDATION_ERROR: year'; END IF;
 IF p_kind='uang' THEN
  account:=NULLIF(p_data->>'account_id','')::uuid;
  IF NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=account AND is_active AND ((account_channel='kas' AND p_data->>'akun'='kas') OR (account_channel IN ('bank','qris') AND p_data->>'akun'='bank'))) THEN RAISE EXCEPTION 'VALIDATION_ERROR: account'; END IF;
  ledger_amount:=amount;
  INSERT INTO public.pemasukan_uang(tahun_zakat_id,muzakki_id,kategori,akun,account_id,jumlah_uang_rp,tanggal,catatan,tag_id,konteks_zakat,created_by)
  VALUES(year_id,person,category::public.pemasukan_uang_kategori,(p_data->>'akun')::public.akun_uang,account,amount,trans_date,note,tag,ctx,auth.uid()) RETURNING id,to_jsonb(pemasukan_uang.*) INTO receipt_id,result;
 ELSE
  SELECT id INTO account FROM public.accounts WHERE account_name='KAS' AND is_active ORDER BY id LIMIT 1;
  IF account IS NULL OR value_per_person IS NULL OR value_per_person<=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: account or rice value'; END IF;
  ledger_amount:=amount*value_per_person;
  INSERT INTO public.pemasukan_beras(tahun_zakat_id,muzakki_id,kategori,account_id,jumlah_beras_kg,tanggal,catatan,tag_id,konteks_zakat,created_by)
  VALUES(year_id,person,category::public.pemasukan_beras_kategori,account,amount,trans_date,note,tag,ctx,auth.uid()) RETURNING id,to_jsonb(pemasukan_beras.*) INTO receipt_id,result;
 END IF;
 INSERT INTO public.account_ledger_entries(account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,notes,source_pemasukan_uang_id,source_pemasukan_beras_id,created_by)
 VALUES(account,'IN',ledger_amount,0,ledger_amount,trans_date,note,CASE WHEN p_kind='uang' THEN receipt_id END,CASE WHEN p_kind='beras' THEN receipt_id END,auth.uid());
 hak_category:=CASE WHEN category LIKE 'zakat_fitrah%' THEN 'zakat_fitrah' WHEN category LIKE 'maal%' THEN 'zakat_maal' WHEN category LIKE 'fidyah%' THEN 'fidyah' ELSE 'infak' END;
 percentage:=CASE hak_category::text WHEN 'zakat_fitrah' THEN 12.5 WHEN 'zakat_maal' THEN 12.5 WHEN 'infak' THEN 20 ELSE 0 END;
 SELECT basis_mode INTO basis FROM public.hak_amil_configs WHERE tahun_zakat_id=year_id LIMIT 1;
 basis:=COALESCE(basis,'net_after_reconciliation'::public.hak_amil_basis_mode);
 INSERT INTO public.hak_amil_snapshots(tahun_zakat_id,kategori,tanggal,basis_mode,total_bruto,total_rekonsiliasi,total_neto,nominal_basis,persen_hak_amil,nominal_hak_amil,catatan,created_by,pemasukan_uang_id,pemasukan_beras_id)
 VALUES(year_id,hak_category,trans_date,basis,amount,0,amount,amount,percentage,round(amount*percentage/100),note,auth.uid(),CASE WHEN p_kind='uang' THEN receipt_id END,CASE WHEN p_kind='beras' THEN receipt_id END);
 RETURN public.contact_operation_finish('zakat_intake',p_request,result);
END $$;
REVOKE ALL ON FUNCTION public.zakat_intake_create_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_intake_create_v1(uuid,text,jsonb) TO authenticated;
COMMIT;
