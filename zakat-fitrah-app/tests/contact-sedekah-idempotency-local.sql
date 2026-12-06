DO $$
DECLARE actor uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); contact uuid:=gen_random_uuid(); request uuid:=gen_random_uuid(); result jsonb; retry jsonb; data jsonb; denied boolean;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(actor,actor||'@example.test'),(viewer,viewer||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor),(viewer,viewer);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor||'@example.test','Admin','admin',true),(viewer,viewer||'@example.test','Viewer','viewer',true);
 INSERT INTO public.contacts(id,full_name,address) VALUES(contact,'Donor Retry','Alamat Uji');
 PERFORM set_config('request.jwt.claim.sub',actor::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',actor)::text,true);
 data:=jsonb_build_object('category','Infak','category_key','infak','donor_name','Donor Retry','donor_address','Alamat Uji','donor_phone','','amount',10000,'tanggal','2026-11-28','notes','');
 result:=public.sedekah_receipt_create_v1(request,contact,data);
 retry:=public.sedekah_receipt_create_v1(request,contact,data);
 IF result IS DISTINCT FROM retry OR (SELECT count(*) FROM public.bukti_sedekah WHERE id=(result->>'id')::uuid)<>1 THEN RAISE EXCEPTION 'Retry menggandakan bukti'; END IF;
 IF (SELECT count(*) FROM public.contact_audit WHERE contact_id=contact AND action='sedekah_receipt_created')<>1 THEN RAISE EXCEPTION 'Audit bukti tidak idempoten'; END IF;
 denied:=false; BEGIN PERFORM public.sedekah_receipt_create_v1(request,contact,data||jsonb_build_object('amount',20000)); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%REQUEST_MISMATCH%' THEN denied:=true; ELSE RAISE; END IF; END;
 IF NOT denied THEN RAISE EXCEPTION 'Permintaan berubah diterima'; END IF;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer,'session_id',viewer)::text,true);
 denied:=false; BEGIN PERFORM public.sedekah_receipt_create_v1(gen_random_uuid(),contact,data); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Viewer dapat membuat bukti'; END IF;
END $$;
