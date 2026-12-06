-- Run with migrations 195–197 applied inside a transaction that is rolled back.
DO $$
DECLARE staff uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); origin uuid:=gen_random_uuid(); target uuid:=gen_random_uuid(); event_id uuid:=gen_random_uuid(); legacy uuid:=gen_random_uuid();
 origin_right jsonb; target_right jsonb; issued jsonb; preview jsonb; docs jsonb; coupon_id uuid; before_fingerprint text;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(staff,staff::text||'@example.test'),(viewer,viewer::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(staff,staff),(viewer,viewer);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(staff,staff::text||'@example.test','Petugas Dokumen Uji','petugas',true),(viewer,viewer::text||'@example.test','Viewer Dokumen Uji','viewer',true);
 PERFORM set_config('request.jwt.claim.sub',staff::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',staff::text,'session_id',staff::text)::text,true);
 INSERT INTO public.contacts(id,full_name) VALUES(origin,'Nama Saat Terbit'),(target,'Nama Saat Koreksi');
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(event_id,'Event Dokumen Uji','2027-06-01');
 origin_right:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,origin,'mustahik',1);
 target_right:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,target,'mustahik',1);
 issued:=public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(origin_right->>'id')::uuid,1,now()+interval '1 day'); coupon_id:=(issued->'coupon_ids'->>0)::uuid;
 UPDATE public.contacts SET full_name='Nama Berubah' WHERE id=origin;
 docs:=public.qurban_coupon_documents_v1(ARRAY[coupon_id]);
 IF docs->0->>'identity_name'<>'Nama Saat Terbit' OR docs->0->>'identity_action'<>'issued' THEN RAISE EXCEPTION 'identitas penerbitan tidak dipertahankan'; END IF;
 before_fingerprint:=docs->0->>'fingerprint';
 preview:=public.qurban_coupon_identity_preview_v1(coupon_id,target,(target_right->>'id')::uuid);
 PERFORM public.qurban_coupon_identity_apply_v1(gen_random_uuid(),coupon_id,target,(target_right->>'id')::uuid,preview->>'version','Koreksi dengan bukti');
 UPDATE public.contacts SET full_name='Nama Kontak Berubah Lagi' WHERE id=target;
 docs:=public.qurban_coupon_documents_v1(ARRAY[coupon_id]);
 IF docs->0->>'identity_name'<>'Nama Saat Koreksi' OR docs->0->>'identity_action'<>'corrected' OR docs->0->>'identity_version' IS NULL OR docs->0->>'fingerprint'=before_fingerprint THEN RAISE EXCEPTION 'identitas koreksi atau versinya salah'; END IF;
 IF (public.qurban_coupon_identity_history_v1(coupon_id)->1->>'contact_name')<>'Nama Saat Koreksi' THEN RAISE EXCEPTION 'riwayat mengikuti nama Kontak terbaru'; END IF;
 -- Simulate an older correction whose name could not be recovered from audit.
 UPDATE public.qurban_coupon_identity_versions SET identity_name=NULL WHERE id=(docs->0->>'identity_version')::bigint;
 docs:=public.qurban_coupon_documents_v1(ARRAY[coupon_id]);
 IF (docs->0->>'verified')::boolean THEN RAISE EXCEPTION 'identitas tanpa bukti dianggap terverifikasi'; END IF;
 preview:=public.qurban_coupon_identity_preview_v1(coupon_id,target,(target_right->>'id')::uuid);
 PERFORM public.qurban_coupon_identity_apply_v1(gen_random_uuid(),coupon_id,target,(target_right->>'id')::uuid,preview->>'version','Tinjau ulang identitas');
 docs:=public.qurban_coupon_documents_v1(ARRAY[coupon_id]);
 IF docs->0->>'identity_name'<>'Nama Kontak Berubah Lagi' OR NOT (docs->0->>'verified')::boolean THEN RAISE EXCEPTION 'peninjauan ulang tidak membuat versi baru'; END IF;
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,expires_at) VALUES(legacy,event_id,'mustahik',gen_random_uuid(),now()+interval '1 day');
 docs:=public.qurban_coupon_documents_v1(ARRAY[legacy]);
 IF (docs->0->>'verified')::boolean OR docs->0->>'identity_name' IS NOT NULL THEN RAISE EXCEPTION 'identitas lama ditebak'; END IF;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 BEGIN PERFORM public.qurban_coupon_documents_v1(ARRAY[coupon_id]); RAISE EXCEPTION 'viewer dapat mengakses dokumen'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%FORBIDDEN%' THEN RAISE; END IF; END;
END $$;
