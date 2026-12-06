DO $$
DECLARE admin uuid:=gen_random_uuid(); staff uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); receipt uuid:=gen_random_uuid(); denied boolean; visible integer;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(admin,admin||'@example.test'),(staff,staff||'@example.test'),(viewer,viewer||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(admin,admin),(staff,staff),(viewer,viewer);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(admin,admin||'@example.test','Admin','admin',true),(staff,staff||'@example.test','Petugas','petugas',true),(viewer,viewer||'@example.test','Viewer','viewer',true);
 INSERT INTO public.contacts(id,full_name) VALUES(c,'Donor RLS');
 PERFORM set_config('request.jwt.claim.sub',admin::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin,'session_id',admin)::text,true);
 person:=public.sedekah_donor_person_v1(c);
 INSERT INTO public.bukti_sedekah(id,receipt_number,category,category_key,donor_id,donor_name,donor_address,amount,created_by) VALUES(receipt,'RLS-UJI','Infak','infak',person,'Donor RLS','Alamat Uji',100,admin);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer,'session_id',viewer)::text,true);
 SET LOCAL ROLE authenticated;
 SELECT count(*) INTO visible FROM public.bukti_sedekah WHERE id=receipt;
 IF visible<>0 THEN RAISE EXCEPTION 'Viewer membaca bukti privat'; END IF;
 denied:=false; BEGIN INSERT INTO public.bukti_sedekah(receipt_number,category,category_key,donor_id,donor_name,donor_address,amount,created_by) VALUES('RLS-TOLAK','Infak','infak',person,'Donor RLS','Alamat Uji',100,viewer); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Viewer membuat bukti'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',staff::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',staff,'session_id',staff)::text,true);
 SET LOCAL ROLE authenticated;
 SELECT count(*) INTO visible FROM public.bukti_sedekah WHERE id=receipt;
 IF visible<>1 THEN RAISE EXCEPTION 'Petugas tidak dapat membaca bukti'; END IF;
 DELETE FROM public.bukti_sedekah WHERE id=receipt;
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM public.bukti_sedekah WHERE id=receipt) THEN RAISE EXCEPTION 'Petugas dapat menghapus bukti'; END IF;
END $$;
