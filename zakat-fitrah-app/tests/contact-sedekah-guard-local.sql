DO $$
DECLARE actor uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); inactive uuid:=gen_random_uuid(); legacy uuid:=gen_random_uuid(); old_receipt uuid:=gen_random_uuid(); person uuid; receipt uuid:=gen_random_uuid(); denied boolean;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(actor,actor||'@example.test'),(viewer,viewer||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor),(viewer,viewer);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor||'@example.test','Admin Uji','admin',true),(viewer,viewer||'@example.test','Viewer Uji','viewer',true);
 INSERT INTO public.contacts(id,full_name,active) VALUES(c,'Donor Uji',true),(inactive,'Donor Nonaktif',false);
 INSERT INTO public.muzakki(id,nama_kk,alamat) VALUES(legacy,'Donor Lama','Alamat Lama');
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',actor)::text,true);
 -- Simulate a receipt existing before this migration; keep the disabled guard local to this rolled-back fixture.
 ALTER TABLE public.bukti_sedekah DISABLE TRIGGER sedekah_guard_donor_contact;
 INSERT INTO public.bukti_sedekah(id,receipt_number,category,category_key,donor_id,donor_name,donor_address,amount,created_by) VALUES(old_receipt,'UJI-LAMA','Infak','infak',legacy,'Donor Lama','Alamat Lama',100,actor);
 ALTER TABLE public.bukti_sedekah ENABLE TRIGGER sedekah_guard_donor_contact;
 UPDATE public.bukti_sedekah SET amount=200 WHERE id=old_receipt;
 denied:=false; BEGIN INSERT INTO public.bukti_sedekah(receipt_number,category,category_key,donor_id,donor_name,donor_address,amount,created_by) VALUES('UJI-TOLAK','Infak','infak',legacy,'Donor Lama','Alamat Lama',100,actor); EXCEPTION WHEN check_violation THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Donor lama belum ditinjau diterima'; END IF;
 denied:=false; BEGIN PERFORM public.sedekah_donor_person_v1(inactive); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%INACTIVE_CONTACT%' THEN denied:=true; ELSE RAISE; END IF; END;
 IF NOT denied THEN RAISE EXCEPTION 'Kontak nonaktif diterima'; END IF;
 person:=public.sedekah_donor_person_v1(c);
 IF person<>public.sedekah_donor_person_v1(c) OR NOT EXISTS(SELECT 1 FROM public.contact_source_mappings WHERE source_table='muzakki' AND source_id=person::text AND contact_id=c AND status='linked') THEN RAISE EXCEPTION 'Bridge tidak idempoten'; END IF;
 IF EXISTS(SELECT 1 FROM public.zakat_muzakki_contacts WHERE contact_id=c) THEN RAISE EXCEPTION 'Donor otomatis menjadi muzakki'; END IF;
 INSERT INTO public.bukti_sedekah(id,receipt_number,category,category_key,donor_id,donor_name,donor_address,amount,created_by) VALUES(receipt,'UJI-BARU','Infak','infak',person,'Donor Uji','Alamat Uji',100,actor);
 UPDATE public.bukti_sedekah SET donor_id=person WHERE id=old_receipt;
 IF NOT EXISTS(SELECT 1 FROM public.contact_audit WHERE contact_id=c AND action='zakat_person_bridge') THEN RAISE EXCEPTION 'Audit bridge tidak tersedia'; END IF;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer,'session_id',viewer)::text,true);
 denied:=false; BEGIN PERFORM public.sedekah_donor_person_v1(c); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%FORBIDDEN%' THEN denied:=true; ELSE RAISE; END IF; END;
 IF NOT denied THEN RAISE EXCEPTION 'Viewer dapat membuat bridge'; END IF;
END $$;
