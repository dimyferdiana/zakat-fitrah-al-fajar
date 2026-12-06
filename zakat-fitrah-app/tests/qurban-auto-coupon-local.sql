BEGIN;
DO $$
DECLARE actor uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); v_event uuid:=gen_random_uuid(); cow uuid:=gen_random_uuid(); goat uuid:=gen_random_uuid(); request_id uuid:=gen_random_uuid(); one jsonb; two jsonb; three jsonb; retry jsonb; total integer; exp timestamptz;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(actor,actor::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor::text||'@example.test','Admin Otomatis','admin',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',actor)::text,true);
 INSERT INTO public.contacts(id,full_name) VALUES(person,'Pengurban Otomatis');
 INSERT INTO public.qurban_events(id,nama,tanggal,kupon_sapi_per_bagian,kupon_kambing) VALUES(v_event,'Event Otomatis','2099-06-01',4,2);
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES(cow,v_event,'sapi','SAPI-AUTO',7000000),(goat,v_event,'kambing','KAMBING-AUTO',2000000);
 one:=public.qurban_assign_payment_v1(request_id,v_event,cow,person,1,1000000,'lunas');
 retry:=public.qurban_assign_payment_v1(request_id,v_event,cow,person,1,1000000,'lunas');
 IF one IS DISTINCT FROM retry THEN RAISE EXCEPTION 'Retry pendaftaran berubah'; END IF;
 SELECT count(*),min(c.expires_at) INTO total,exp FROM public.qurban_coupons c WHERE c.event_id=v_event AND c.contact_id=person;
 IF total<>4 OR exp<>('2099-06-02 00:00:00'::timestamp AT TIME ZONE 'Asia/Jakarta') THEN RAISE EXCEPTION 'Kupon otomatis atau masa berlaku salah: % %',total,exp; END IF;
 two:=public.qurban_assign_payment_v1(gen_random_uuid(),v_event,cow,person,2,1000000,'belum_bayar');
 IF (SELECT count(*) FROM public.qurban_coupons WHERE contact_id=person)<>4 THEN RAISE EXCEPTION 'Bagian belum lunas menerbitkan kupon'; END IF;
 PERFORM public.qurban_update_payment_v1(gen_random_uuid(),(two->>'id')::uuid,'belum_bayar','lunas',NULL);
 three:=public.qurban_assign_payment_v1(gen_random_uuid(),v_event,goat,person,1,2000000,'lunas');
 IF (SELECT count(*) FROM public.qurban_coupons WHERE contact_id=person)<>10 THEN RAISE EXCEPTION 'Total beberapa bagian salah'; END IF;
 BEGIN
  PERFORM public.qurban_set_entitlement_v1(gen_random_uuid(),v_event,person,'pengurban',1);
  RAISE EXCEPTION 'Kuota boleh lebih kecil dari kupon yang terbit';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_QUOTA_BELOW_ISSUED%' THEN RAISE; END IF; END;
 PERFORM public.qurban_set_entitlement_v1(gen_random_uuid(),v_event,person,'pengurban',12,NULL,'Keputusan khusus');
 IF (SELECT approved_quota FROM public.qurban_distribution_entitlements WHERE contact_id=person AND category='pengurban')<>12 THEN RAISE EXCEPTION 'Pengecualian individu gagal'; END IF;
 BEGIN
  PERFORM public.qurban_update_payment_v1(gen_random_uuid(),(one->>'id')::uuid,'lunas','belum_bayar',NULL);
  RAISE EXCEPTION 'Koreksi dengan kupon aktif diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_AUTO_COUPON_REVIEW_REQUIRED%' THEN RAISE; END IF; END;
 IF (SELECT status_pembayaran FROM public.qurban_shares WHERE id=(one->>'id')::uuid)<>'lunas' THEN RAISE EXCEPTION 'Koreksi gagal mengubah pembayaran'; END IF;
 INSERT INTO public.qurban_coupons(event_id,recipient_type,recipient_id,qurban_share_id,expires_at)
 VALUES(v_event,'muzakki',(one->>'muzakki_id')::uuid,(one->>'id')::uuid,'2099-06-02');
 BEGIN
  PERFORM public.qurban_assign_payment_v1(gen_random_uuid(),v_event,cow,person,3,1000000,'lunas');
  RAISE EXCEPTION 'Kupon share lama tidak ditinjau';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_LEGACY_SHARE_REVIEW_REQUIRED%' THEN RAISE; END IF; END;
 IF EXISTS (SELECT 1 FROM public.qurban_shares WHERE animal_id=cow AND urutan=3) THEN RAISE EXCEPTION 'Pendaftaran gagal tersimpan sebagian'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.qurban_coupons WHERE qurban_share_id=(one->>'id')::uuid AND status='active') THEN RAISE EXCEPTION 'Kupon lama berubah'; END IF;
END $$;
ROLLBACK;

