BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","session_id":"00000000-0000-4000-8000-000000000201"}',true);
ALTER TABLE public.rekonsiliasi DISABLE TRIGGER rekonsiliasi_guard_category;
INSERT INTO public.rekonsiliasi(id,tahun_zakat_id,jenis,akun,jumlah_uang_rp,tanggal,catatan,created_by) VALUES('00000000-0000-4000-8000-000000000271','00000000-0000-4000-8000-000000000203','uang','kas',-10000,'2026-01-05','Data lama sintetis','00000000-0000-4000-8000-000000000201');
ALTER TABLE public.rekonsiliasi ENABLE TRIGGER rekonsiliasi_guard_category;
DO $$ DECLARE result jsonb; cash_receipt uuid; rice_receipt uuid; bulk_receipt uuid; BEGIN
 BEGIN
  INSERT INTO public.rekonsiliasi(tahun_zakat_id,jenis,akun,jumlah_uang_rp,tanggal,catatan,created_by) VALUES('00000000-0000-4000-8000-000000000203','uang','kas',-1,'2026-01-05','Kategori hilang','00000000-0000-4000-8000-000000000201');
  RAISE EXCEPTION 'Kategori wajib tidak divalidasi';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.rekonsiliasi(tahun_zakat_id,jenis,kategori,jumlah_beras_kg,tanggal,catatan,created_by) VALUES('00000000-0000-4000-8000-000000000203','beras','infak',-2,'2026-01-05','Beras sintetis','00000000-0000-4000-8000-000000000201');
 INSERT INTO public.account_ledger_entries(account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,source_rekonsiliasi_id,created_by) VALUES('00000000-0000-4000-8000-000000000221','REKONSILIASI',-10000,0,0,'2026-01-05','00000000-0000-4000-8000-000000000271','00000000-0000-4000-8000-000000000201');
 BEGIN
  INSERT INTO public.account_ledger_entries(account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,source_rekonsiliasi_id,created_by) VALUES('00000000-0000-4000-8000-000000000221','IN',-1,0,-1,'2026-01-05','00000000-0000-4000-8000-000000000271','00000000-0000-4000-8000-000000000201');
  RAISE EXCEPTION 'Pemasukan kas negatif diterima';
 EXCEPTION WHEN check_violation THEN NULL; END;
 result:=public.rekonsiliasi_summary_v1('00000000-0000-4000-8000-000000000203','2026-01-01','2026-01-31');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result) x WHERE x->>'jenis'='uang' AND x->>'kategori' IS NULL AND (x->>'jumlah')::numeric=-10000) OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result) x WHERE x->>'jenis'='beras' AND x->>'kategori'='infak' AND (x->>'jumlah')::numeric=-2) THEN RAISE EXCEPTION 'Ringkasan kategori atau tanda salah: %',result; END IF;
 PERFORM public.rekonsiliasi_set_category_v1('00000000-0000-4000-8000-000000000271',NULL,'zakat_fitrah');
 IF NOT EXISTS(SELECT 1 FROM public.contact_audit WHERE action='reconciliation_category' AND after_value->>'id'='00000000-0000-4000-8000-000000000271') THEN RAISE EXCEPTION 'Audit kategori tidak dibuat'; END IF;
 BEGIN
  PERFORM public.rekonsiliasi_set_category_v1('00000000-0000-4000-8000-000000000271',NULL,'infak');
  RAISE EXCEPTION 'Konflik kategori tidak ditolak';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'VERSION_CONFLICT' THEN RAISE; END IF; END;
 INSERT INTO public.hak_amil_configs(tahun_zakat_id,persen_zakat_fitrah,persen_beras,basis_mode) VALUES('00000000-0000-4000-8000-000000000203',10,3,'net_after_reconciliation');
 result:=public.zakat_intake_create_v1(gen_random_uuid(),'uang',jsonb_build_object('tahun_zakat_id','00000000-0000-4000-8000-000000000203','muzakki_id','00000000-0000-4000-8000-000000000202','kategori','zakat_fitrah_uang','akun','kas','account_id','00000000-0000-4000-8000-000000000221','jumlah_uang_rp',20000,'tanggal','2026-01-05'));
 cash_receipt:=(result->>'id')::uuid;
 result:=public.zakat_intake_create_v1(gen_random_uuid(),'beras',jsonb_build_object('tahun_zakat_id','00000000-0000-4000-8000-000000000203','muzakki_id','00000000-0000-4000-8000-000000000202','kategori','zakat_fitrah_beras','jumlah_beras_kg',5,'tanggal','2026-01-05'));
 rice_receipt:=(result->>'id')::uuid;
 result:=public.zakat_bulk_item_v2(gen_random_uuid(),'00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000203','beras','zakat_fitrah_beras',10,'2026-01-05','snapshot-bulk',jsonb_build_object('jumlah_jiwa',1,'cakupan','diri_sendiri','penanggung_jawab_contact_id',null,'anggota','[]'::jsonb)); bulk_receipt:=(result->>'id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM public.hak_amil_snapshots WHERE pemasukan_uang_id=cash_receipt AND persen_hak_amil=10 AND nominal_hak_amil=2000) OR NOT EXISTS(SELECT 1 FROM public.hak_amil_snapshots WHERE pemasukan_beras_id=rice_receipt AND persen_hak_amil=3 AND nominal_hak_amil=0.15) OR NOT EXISTS(SELECT 1 FROM public.hak_amil_snapshots WHERE pemasukan_beras_id=bulk_receipt AND persen_hak_amil=3 AND nominal_hak_amil=0.30) THEN RAISE EXCEPTION 'Persentase atau satuan snapshot tidak sesuai konfigurasi'; END IF;
 UPDATE public.hak_amil_configs SET persen_zakat_fitrah=15,persen_beras=20 WHERE tahun_zakat_id='00000000-0000-4000-8000-000000000203';
 UPDATE public.hak_amil_snapshots SET total_bruto=30000,total_neto=30000,persen_hak_amil=99 WHERE pemasukan_uang_id=cash_receipt;
 IF NOT EXISTS(SELECT 1 FROM public.hak_amil_snapshots WHERE pemasukan_uang_id=cash_receipt AND persen_hak_amil=10 AND nominal_hak_amil=3000) THEN RAISE EXCEPTION 'Persentase historis berubah saat koreksi'; END IF;
END $$;
ROLLBACK;
