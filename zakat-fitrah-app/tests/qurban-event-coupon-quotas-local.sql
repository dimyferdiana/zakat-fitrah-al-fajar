BEGIN;
DO $$
DECLARE actor uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); first_event uuid:=gen_random_uuid(); second_event uuid:=gen_random_uuid(); cow uuid:=gen_random_uuid(); goat uuid:=gen_random_uuid(); share_id uuid; result jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(actor,actor::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor::text||'@example.test','Admin Uji','admin',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',actor)::text,true);
 INSERT INTO public.contacts(id,full_name) VALUES(person,'Uji Kuota A'),(other,'Uji Kuota B');
 INSERT INTO public.qurban_events(id,nama,tanggal,kupon_sapi_per_bagian,kupon_kambing,kupon_mustahik) VALUES
   (first_event,'Event A','2099-06-01',7,4,2),(second_event,'Event B','2099-06-01',9,6,3);
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES(cow,first_event,'sapi','SAPI-A',7000000),(goat,first_event,'kambing','KAMBING-A',2000000);
 share_id:=(public.qurban_assign_contact_share_v1(gen_random_uuid(),first_event,cow,person,1,1000000)->>'id')::uuid;
 UPDATE public.qurban_shares SET status_pembayaran='lunas' WHERE id=share_id;
 share_id:=(public.qurban_assign_contact_share_v1(gen_random_uuid(),first_event,goat,person,1,2000000)->>'id')::uuid;
 UPDATE public.qurban_shares SET status_pembayaran='lunas' WHERE id=share_id;
 result:=public.qurban_set_entitlement_v1(gen_random_uuid(),first_event,person,'pengurban');
 IF (result->>'default_quota')::int<>11 THEN RAISE EXCEPTION 'Kuota sapi/kambing event tidak digunakan'; END IF;
 result:=public.qurban_set_entitlement_v1(gen_random_uuid(),second_event,other,'mustahik');
 IF (result->>'default_quota')::int<>3 THEN RAISE EXCEPTION 'Kuota mustahik event tidak digunakan'; END IF;
 UPDATE public.qurban_events SET kupon_sapi_per_bagian=8 WHERE id=first_event;
 IF (SELECT approved_quota FROM public.qurban_distribution_entitlements WHERE event_id=first_event AND contact_id=person AND category='pengurban')<>11 THEN RAISE EXCEPTION 'Hak lama berubah saat konfigurasi diubah'; END IF;
END $$;
ROLLBACK;
