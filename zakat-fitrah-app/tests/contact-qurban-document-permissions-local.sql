DO $$
DECLARE staff uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); customer_session uuid:=gen_random_uuid(); event_id uuid:=gen_random_uuid(); coupon uuid:=gen_random_uuid(); image_name text:='task87/'||gen_random_uuid()::text||'.jpg'; visible boolean;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(staff,staff::text||'@example.test'),(viewer,viewer::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(staff,staff),(viewer,viewer),(customer_session,staff);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(staff,staff::text||'@example.test','Petugas Dokumen','petugas',true),(viewer,viewer::text||'@example.test','Viewer Dokumen','viewer',true);
 INSERT INTO public.loan_session_modes(session_id,user_id,mode) VALUES(customer_session,staff,'customer');
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(event_id,'Event Izin Dokumen','2027-06-01');
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,recipient_name_snapshot,expires_at) VALUES(coupon,event_id,'mustahik',gen_random_uuid(),'Penerima Uji',now()+interval '1 day');
 INSERT INTO storage.objects(bucket_id,name) VALUES('qurban-photos',image_name);
 IF (SELECT public FROM storage.buckets WHERE id='qurban-photos') THEN RAISE EXCEPTION 'bucket foto Qurban publik'; END IF;
 PERFORM set_config('request.jwt.claim.sub',staff::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',staff::text,'session_id',staff::text)::text,true);
 PERFORM set_config('role','authenticated',true);
 IF NOT EXISTS(SELECT 1 FROM public.qurban_coupons WHERE id=coupon) OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='qurban-photos' AND name=image_name) THEN RAISE EXCEPTION 'petugas tidak dapat mengakses kupon/foto'; END IF;
 IF NOT ((public.qurban_coupon_documents_v1(ARRAY[coupon])->0->>'verified')::boolean) THEN RAISE EXCEPTION 'petugas tidak dapat mengakses dokumen'; END IF;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 IF EXISTS(SELECT 1 FROM public.qurban_coupons WHERE id=coupon) OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='qurban-photos' AND name=image_name) THEN RAISE EXCEPTION 'viewer dapat membaca kupon/foto'; END IF;
 BEGIN PERFORM public.qurban_coupon_documents_v1(ARRAY[coupon]); RAISE EXCEPTION 'viewer dapat mengekspor dokumen'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',staff::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',staff::text,'session_id',customer_session::text)::text,true);
 IF EXISTS(SELECT 1 FROM public.qurban_coupons WHERE id=coupon) OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='qurban-photos' AND name=image_name) THEN RAISE EXCEPTION 'mode nasabah dapat membaca kupon/foto'; END IF;
 BEGIN PERFORM public.qurban_coupon_documents_v1(ARRAY[coupon]); RAISE EXCEPTION 'mode nasabah dapat mengekspor dokumen'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('role','none',true);
 PERFORM set_config('role','anon',true);
 BEGIN
  SELECT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='qurban-photos' AND name=image_name) INTO visible;
  IF visible THEN RAISE EXCEPTION 'anon dapat membaca foto privat'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('role','none',true);
END $$;
