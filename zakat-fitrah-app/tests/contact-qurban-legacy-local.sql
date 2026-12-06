BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","session_id":"00000000-0000-4000-8000-000000000201"}',true);
DO $$
DECLARE reg uuid:=gen_random_uuid(); part uuid:=gen_random_uuid(); ev uuid:=gen_random_uuid(); animal uuid:=gen_random_uuid(); share uuid:=gen_random_uuid(); contact uuid:=gen_random_uuid(); person uuid; rv text; pv text; request uuid:=gen_random_uuid(); x jsonb; y jsonb; n text;
BEGIN
 INSERT INTO public.contacts(id,full_name) VALUES(contact,'Peserta Arsip Uji');
 person:=public.zakat_ensure_legacy_person(contact);
 INSERT INTO public.qurban_registrations(id,no_qurban,tanggal,nama,alamat,no_hp,jenis,sumber_hewan,nominal,status) VALUES(reg,'','2026-06-01','Pendaftar Arsip','Alamat Uji','','kambing','beli',1000000,'lunas') RETURNING no_qurban INTO n;
 INSERT INTO public.qurban_participants(id,qurban_registration_id,nama,urutan) VALUES(part,reg,'Peserta Arsip Uji',1);
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(ev,'Arsip Uji','2026-06-01');
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES(animal,ev,'kambing',n,1000000);
 INSERT INTO public.qurban_shares(id,animal_id,muzakki_id,urutan,nominal,status_pembayaran) VALUES(share,animal,person,1,1000000,'lunas');
 IF (public.qurban_legacy_queue_v1(1,10)->>'total')::integer<1 THEN RAISE EXCEPTION 'antrean registrasi tidak tersedia'; END IF;
 SELECT md5(to_jsonb(r)::text) INTO rv FROM public.qurban_registrations r WHERE id=reg;
 SELECT md5(to_jsonb(p)::text) INTO pv FROM public.qurban_participants p WHERE id=part;
 x:=public.qurban_legacy_review_v1(request,reg,rv,animal,part,pv,share,NULL,'sumber diperiksa');
 y:=public.qurban_legacy_review_v1(request,reg,rv,animal,part,pv,share,NULL,'sumber diperiksa');
 IF x IS DISTINCT FROM y OR (SELECT contact_id IS NOT NULL FROM public.qurban_shares WHERE id=share) THEN RAISE EXCEPTION 'review sumber menebak kontak atau retry berbeda'; END IF;
 PERFORM public.qurban_legacy_review_v1(gen_random_uuid(),reg,rv,animal,part,pv,share,contact,'pemetaan identitas diperiksa');
 IF (SELECT contact_id FROM public.qurban_shares WHERE id=share)<>contact OR (SELECT identitas_snapshot IS NOT NULL FROM public.qurban_shares WHERE id=share) THEN RAISE EXCEPTION 'pemetaan atau identitas historis salah'; END IF;
 BEGIN PERFORM public.qurban_legacy_review_v1(gen_random_uuid(),reg,'salah',animal,NULL,NULL,NULL,NULL,'data lama'); RAISE EXCEPTION 'sumber berubah diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%SOURCE_CHANGED%' THEN RAISE; END IF; END;
END $$;
ROLLBACK;
