-- Run after migration 190 in the same transaction; the caller rolls everything back.
DO $$
DECLARE
 actor uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); event_id uuid:=gen_random_uuid();
 cow uuid:=gen_random_uuid(); goat uuid:=gen_random_uuid(); request_id uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid();
 share1 jsonb; share2 jsonb; share3 jsonb; actual jsonb; retry jsonb; listed jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(actor,actor::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor::text||'@example.test','Penguji','admin',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 INSERT INTO public.contacts(id,full_name) VALUES(person,'Kontak Uji Hak');
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(event_id,'Kegiatan Uji Hak','2026-06-01');
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES(cow,event_id,'sapi','UJI-SAPI',7000000),(goat,event_id,'kambing','UJI-KAMBING',2000000);
 share1:=public.qurban_assign_contact_share_v1(gen_random_uuid(),event_id,cow,person,1,1000000);
 share2:=public.qurban_assign_contact_share_v1(gen_random_uuid(),event_id,cow,person,2,1000000);
 share3:=public.qurban_assign_contact_share_v1(gen_random_uuid(),event_id,goat,person,1,2000000);
 UPDATE public.qurban_shares SET status_pembayaran='lunas' WHERE id IN ((share1->>'id')::uuid,(share3->>'id')::uuid);
 actual:=public.qurban_set_entitlement_v1(request_id,event_id,person,'pengurban');
 retry:=public.qurban_set_entitlement_v1(request_id,event_id,person,'pengurban');
 IF actual IS DISTINCT FROM retry OR (actual->>'default_quota')::integer<>8 OR (actual->>'approved_quota')::integer<>8 OR jsonb_array_length(actual->'paid_share_ids')<>2 THEN
   RAISE EXCEPTION 'kuota atau retry tidak sesuai';
 END IF;
 BEGIN
   PERFORM public.qurban_set_entitlement_v1(request_id,event_id,person,'pengurban',9);
   RAISE EXCEPTION 'perubahan isi retry diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%REQUEST_MISMATCH%' THEN RAISE; END IF; END;
 UPDATE public.qurban_shares SET status_pembayaran='lunas' WHERE id=(share2->>'id')::uuid;
 actual:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,person,'pengurban',12);
 IF (actual->>'default_quota')::integer<>13 OR (actual->>'approved_quota')::integer<>12 THEN RAISE EXCEPTION 'penyesuaian kuota salah'; END IF;
 BEGIN
   PERFORM public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,person,'mustahik');
   RAISE EXCEPTION 'kategori ganda diterima tanpa keputusan';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_CATEGORY_DECISION_REQUIRED%' THEN RAISE; END IF; END;
 actual:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,person,'mustahik',2,NULL,'Keputusan pengurus');
 IF (actual->>'default_quota')::integer<>1 OR (actual->>'approved_quota')::integer<>2 THEN RAISE EXCEPTION 'kuota mustahik salah'; END IF;
 listed:=public.qurban_entitlement_list_v1(event_id,'Kontak Uji',1,1);
 IF (listed->>'total')::integer<>2 OR jsonb_array_length(listed->'data')<>1 OR listed->'data'->0->>'contact_id'<>person::text THEN RAISE EXCEPTION 'daftar hak atau paginasi salah'; END IF;
 INSERT INTO auth.users(id,email) VALUES(viewer,viewer::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(viewer,viewer);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(viewer,viewer::text||'@example.test','Viewer Uji','viewer',true);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 BEGIN
   PERFORM public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,person,'mustahik');
   RAISE EXCEPTION 'viewer dapat menetapkan hak';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%FORBIDDEN%' THEN RAISE; END IF; END;
 BEGIN
   PERFORM public.qurban_entitlement_list_v1(event_id);
   RAISE EXCEPTION 'viewer dapat melihat data hak';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%FORBIDDEN%' THEN RAISE; END IF; END;
END $$;
