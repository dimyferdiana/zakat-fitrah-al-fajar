BEGIN;
INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES('00000000-0000-4000-8000-000000000801','00000000-0000-4000-8000-000000000205','kambing','RLS-TEST',1000000);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qurban_registrations,public.qurban_participants,public.qurban_shares TO authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","session_id":"00000000-0000-4000-8000-000000000201"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE n integer; result jsonb;
BEGIN
 BEGIN
  INSERT INTO public.qurban_shares(animal_id,muzakki_id,urutan,nominal) VALUES('00000000-0000-4000-8000-000000000801','00000000-0000-4000-8000-000000000202',1,1000000);
  RAISE EXCEPTION 'insert langsung share seharusnya ditolak';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.qurban_shares SET nominal=1 WHERE id='00000000-0000-4000-8000-000000000207'; GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'update langsung share seharusnya ditolak'; END IF;
 BEGIN
  INSERT INTO public.qurban_registrations(no_qurban,tanggal,nama,alamat,no_hp,jenis,sumber_hewan,nominal) VALUES('','2026-06-01','Lama','Uji','','kambing','beli',1000);
  RAISE EXCEPTION 'insert registrasi lama seharusnya ditolak';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 result:=public.qurban_assign_payment_v1(gen_random_uuid(),'00000000-0000-4000-8000-000000000205','00000000-0000-4000-8000-000000000801','00000000-0000-4000-8000-000000000202',1,1000000,'lunas','Uji petugas');
 IF result->>'status_pembayaran'<>'lunas' THEN RAISE EXCEPTION 'alokasi petugas gagal'; END IF;
 result:=public.qurban_update_payment_v1(gen_random_uuid(),(result->>'id')::uuid,'lunas','belum_bayar','Koreksi petugas');
 IF result->>'payment_note'<>'Koreksi petugas' THEN RAISE EXCEPTION 'pembaruan pembayaran petugas gagal'; END IF;
END $$;
ROLLBACK;
