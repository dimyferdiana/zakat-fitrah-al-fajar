BEGIN;
DO $$
DECLARE actor uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); other_event uuid:=gen_random_uuid(); result jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(actor,actor::text||'@example.test'),(viewer,viewer::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor),(viewer,viewer);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor::text||'@example.test','Admin Uji','admin',true),(viewer,viewer::text||'@example.test','Viewer Uji','viewer',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(e,'Acara Pilihan Uji','2027-06-01'),(other_event,'Acara Lain Uji','2027-06-02');
 INSERT INTO public.contacts(full_name,address) SELECT 'Penerima Uji '||lpad(n::text,3,'0'),'Alamat Uji' FROM generate_series(1,230) n;
 INSERT INTO public.qurban_distribution_entitlements(event_id,contact_id,category,default_quota,approved_quota,created_by,updated_by)
 SELECT e,id,'mustahik',1,1,actor,actor FROM public.contacts WHERE full_name LIKE 'Penerima Uji %';
 result:=public.qurban_recipient_selection_v1(e,NULL,'mustahik',9,25);
 IF (result->>'total')::integer<>230 OR jsonb_array_length(result->'data')<>25 OR result->'data'->0->>'full_name'<>'Penerima Uji 201' THEN RAISE EXCEPTION 'pencarian di luar 200 salah'; END IF;
 result:=public.qurban_recipient_selection_v1(e,'Penerima Uji 229',NULL,1,25);
 IF (result->>'total')::integer<>1 OR result->'data'->0->>'full_name'<>'Penerima Uji 229' THEN RAISE EXCEPTION 'filter pencarian salah'; END IF;
 result:=public.qurban_recipient_selection_v1(other_event,NULL,NULL,1,25);
 IF (result->>'total')::integer<>0 THEN RAISE EXCEPTION 'filter kegiatan salah'; END IF;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 BEGIN PERFORM public.qurban_recipient_selection_v1(e); RAISE EXCEPTION 'viewer dapat mengakses';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%FORBIDDEN%' THEN RAISE; END IF; END;
END $$;
ROLLBACK;
