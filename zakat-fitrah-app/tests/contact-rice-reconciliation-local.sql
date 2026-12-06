BEGIN;
DO $$ DECLARE actor uuid:='00000000-0000-4000-8000-000000000201'; person uuid:='00000000-0000-4000-8000-000000000202'; item jsonb; before_cash numeric; after_cash numeric; BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 SELECT COALESCE(sum(amount_rp),0) INTO before_cash FROM public.account_ledger_entries;
 UPDATE public.accounts SET is_active=false WHERE account_name='KAS';
 item:=public.zakat_intake_create_v1(gen_random_uuid(),'beras',jsonb_build_object('tahun_zakat_id','00000000-0000-4000-8000-000000000203','muzakki_id',person,'kategori','zakat_fitrah_beras','jumlah_beras_kg',5,'tanggal','2026-01-01','konteks_zakat',jsonb_build_object('jumlah_jiwa',2,'cakupan','keluarga','penanggung_jawab_contact_id',null,'anggota','[]'::jsonb)));
 SELECT COALESCE(sum(amount_rp),0) INTO after_cash FROM public.account_ledger_entries;
 IF before_cash<>after_cash OR EXISTS(SELECT 1 FROM public.account_ledger_entries WHERE source_pemasukan_beras_id=(item->>'id')::uuid) OR (item->>'jumlah_beras_kg')::numeric<>5 THEN RAISE EXCEPTION 'Beras memengaruhi kas atau jumlahnya berubah'; END IF;
 UPDATE public.accounts SET is_active=true WHERE account_name='KAS';
 INSERT INTO public.account_ledger_entries(account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,source_pemasukan_beras_id,created_by) VALUES('00000000-0000-4000-8000-000000000221','IN',6.25,0,6.25,'2026-01-01','00000000-0000-4000-8000-000000000223',actor);
 BEGIN
  UPDATE public.pemasukan_beras SET jumlah_beras_kg=3 WHERE id='00000000-0000-4000-8000-000000000223';
  RAISE EXCEPTION 'Catatan lama tidak terlindungi';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  DELETE FROM public.pemasukan_beras WHERE id='00000000-0000-4000-8000-000000000223';
  RAISE EXCEPTION 'Penghapusan catatan lama tidak terlindungi';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF (SELECT jumlah_beras_kg FROM public.pemasukan_beras WHERE id='00000000-0000-4000-8000-000000000223')<>2.5 OR NOT EXISTS(SELECT 1 FROM public.account_ledger_entries WHERE source_pemasukan_beras_id='00000000-0000-4000-8000-000000000223' AND amount_rp=6.25) THEN RAISE EXCEPTION 'Data lama berubah'; END IF;
END $$;
ROLLBACK;
