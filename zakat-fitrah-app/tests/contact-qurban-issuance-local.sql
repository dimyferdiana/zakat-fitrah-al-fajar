-- Run against migrations 190–193 in a transaction that is rolled back.
DO $$
DECLARE
 actor uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); event_id uuid:=gen_random_uuid();
 cow uuid:=gen_random_uuid(); request_id uuid:=gen_random_uuid(); cancel_request uuid:=gen_random_uuid(); category_id uuid:=gen_random_uuid(); direct_person uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); staff uuid:=gen_random_uuid();
 share jsonb; entitlement jsonb; issued jsonb; retry jsonb; coupon uuid; cancelled jsonb; cnt integer; mustahik jsonb; batch jsonb; batch_result jsonb;
BEGIN
 IF has_table_privilege('authenticated','public.qurban_coupons','INSERT') OR has_table_privilege('authenticated','public.qurban_coupons','DELETE') THEN RAISE EXCEPTION 'akses langsung kupon masih terbuka'; END IF;
 INSERT INTO auth.users(id,email) VALUES(actor,actor::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor::text||'@example.test','Penguji','admin',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 INSERT INTO public.contacts(id,full_name) VALUES(person,'Kontak Uji Kupon');
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(event_id,'Kegiatan Uji Kupon','2027-06-01');
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES(cow,event_id,'sapi','UJI-SAPI',7000000);
 share:=public.qurban_assign_contact_share_v1(gen_random_uuid(),event_id,cow,person,1,1000000);
 UPDATE public.qurban_shares SET status_pembayaran='lunas' WHERE id=(share->>'id')::uuid;
 entitlement:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,person,'pengurban');
 issued:=public.qurban_issue_entitlement_v1(request_id,event_id,(entitlement->>'id')::uuid,5,now()+interval '1 day');
 retry:=public.qurban_issue_entitlement_v1(request_id,event_id,(entitlement->>'id')::uuid,5,(SELECT expires_at FROM public.qurban_coupons WHERE entitlement_id=(entitlement->>'id')::uuid LIMIT 1));
 IF issued IS DISTINCT FROM retry OR (issued->>'count')::integer<>5 THEN RAISE EXCEPTION 'retry penerbitan salah'; END IF;
 BEGIN
   PERFORM public.qurban_issue_entitlement_v1(request_id,event_id,(entitlement->>'id')::uuid,4,now()+interval '1 day');
   RAISE EXCEPTION 'request sama dengan isi berbeda diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%REQUEST_MISMATCH%' THEN RAISE; END IF; END;
 BEGIN
   PERFORM public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()+interval '1 day');
   RAISE EXCEPTION 'kuota terlampaui diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_QUOTA_EXCEEDED%' THEN RAISE; END IF; END;
 coupon:=(issued->'coupon_ids'->>0)::uuid;
 BEGIN
   PERFORM public.qurban_cancel_coupon_v1(gen_random_uuid(),gen_random_uuid(),coupon,'Event salah');
   RAISE EXCEPTION 'pembatalan event salah diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_COUPON_NOT_FOUND%' THEN RAISE; END IF; END;
 BEGIN
   PERFORM public.qurban_cancel_coupon_v1(gen_random_uuid(),event_id,coupon,' ');
   RAISE EXCEPTION 'pembatalan tanpa alasan diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%VALIDATION_ERROR%' THEN RAISE; END IF; END;
 cancelled:=public.qurban_cancel_coupon_v1(cancel_request,event_id,coupon,'Uji pembatalan');
 retry:=public.qurban_cancel_coupon_v1(cancel_request,event_id,coupon,'Uji pembatalan');
 IF cancelled IS DISTINCT FROM retry OR cancelled->>'status'<>'cancelled' THEN RAISE EXCEPTION 'retry pembatalan salah'; END IF;
 PERFORM public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()+interval '1 day');
 SELECT count(*) INTO cnt FROM public.qurban_coupons WHERE entitlement_id=(entitlement->>'id')::uuid AND status='active';
 IF cnt<>5 THEN RAISE EXCEPTION 'penerbitan ulang tidak sesuai'; END IF;
 SELECT id INTO coupon FROM public.qurban_coupons WHERE entitlement_id=(entitlement->>'id')::uuid AND status='active' LIMIT 1;
 PERFORM public.qurban_cancel_coupon_v1(gen_random_uuid(),event_id,coupon,'Koreksi uji');
 INSERT INTO public.qurban_coupons(event_id,recipient_type,recipient_id,qurban_share_id,expires_at)
 VALUES(event_id,'muzakki',(share->>'muzakki_id')::uuid,(share->>'id')::uuid,now()+interval '1 day');
 BEGIN
  PERFORM public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()+interval '1 day');
  RAISE EXCEPTION 'kupon share lama tidak ditinjau';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_LEGACY_SHARE_REVIEW_REQUIRED%' THEN RAISE; END IF; END;
 DELETE FROM public.qurban_coupons WHERE qurban_share_id=(share->>'id')::uuid;
 PERFORM public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()+interval '1 day');
 UPDATE public.qurban_shares SET status_pembayaran='belum_bayar' WHERE id=(share->>'id')::uuid;
 BEGIN
   PERFORM public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()+interval '1 day');
   RAISE EXCEPTION 'bagian belum lunas diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_PAYMENT_OR_ENTITLEMENT_CHANGED%' THEN RAISE; END IF; END;
 INSERT INTO public.kategori_mustahik(id,nama) VALUES(category_id,'Kategori Uji '||category_id::text);
 mustahik:=public.zakat_register_mustahik_v1(gen_random_uuid(),person,jsonb_build_object('kategori_id',category_id,'jumlah_anggota',1));
 entitlement:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,person,'mustahik',2,(mustahik->>'id')::uuid,'Keputusan pengurus');
 issued:=public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,2,now()+interval '1 day');
 IF (issued->>'count')::integer<>2 THEN RAISE EXCEPTION 'penerbitan mustahik salah'; END IF;
 entitlement:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,person,'mustahik',4,(mustahik->>'id')::uuid,'Keputusan pengurus');
 batch:=jsonb_build_array(
   jsonb_build_object('request_id',gen_random_uuid(),'event_id',event_id,'entitlement_id',entitlement->>'id','count',1,'expires_at',now()+interval '1 day'),
   jsonb_build_object('request_id',gen_random_uuid(),'event_id',event_id,'entitlement_id',entitlement->>'id','count',9,'expires_at',now()+interval '1 day'));
 batch_result:=public.qurban_issue_batch_v1(batch);
 IF (SELECT count(*) FROM jsonb_array_elements(batch_result) x WHERE x->>'status'='success')<>1 OR (SELECT count(*) FROM jsonb_array_elements(batch_result) x WHERE x->>'status'='failed' AND x->>'error' LIKE '%QURBAN_QUOTA_EXCEEDED%')<>1 THEN RAISE EXCEPTION 'hasil batch salah: %',batch_result; END IF;
 retry:=public.qurban_issue_batch_v1(batch);
 IF batch_result IS DISTINCT FROM retry THEN RAISE EXCEPTION 'retry batch berbeda'; END IF;
 SELECT count(*) INTO cnt FROM public.qurban_coupons WHERE entitlement_id=(entitlement->>'id')::uuid AND status='active';
 IF cnt<>3 THEN RAISE EXCEPTION 'retry batch menggandakan kupon'; END IF;
 INSERT INTO public.contacts(id,full_name) VALUES(direct_person,'Penerima Langsung');
 entitlement:=public.qurban_set_entitlement_v1(gen_random_uuid(),event_id,direct_person,'mustahik');
 issued:=public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()+interval '1 day');
 IF NOT EXISTS (SELECT 1 FROM public.qurban_coupons WHERE id=(issued->'coupon_ids'->>0)::uuid AND contact_id=direct_person AND recipient_name_snapshot='Penerima Langsung') THEN RAISE EXCEPTION 'identitas Kontak langsung salah'; END IF;
 retry:=public.qurban_recipient_selection_v1(event_id,'Penerima Langsung');
 IF (retry->'data'->0->>'available_quota')::integer<>0 THEN RAISE EXCEPTION 'sisa kuota tidak sesuai'; END IF;
 BEGIN
  PERFORM public.qurban_issue_entitlement_v1(gen_random_uuid(),gen_random_uuid(),(entitlement->>'id')::uuid,1,now()+interval '1 day');
  RAISE EXCEPTION 'event salah diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_EVENT_MISMATCH%' THEN RAISE; END IF; END;
 PERFORM set_config('role','authenticated',true);
 BEGIN
   INSERT INTO public.qurban_coupons(event_id,recipient_type,recipient_id,expires_at) VALUES(event_id,'mustahik',direct_person,now()+interval '1 day');
   RAISE EXCEPTION 'insert langsung dapat melewati RPC';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   UPDATE public.qurban_coupons SET recipient_id=gen_random_uuid() WHERE id=(issued->'coupon_ids'->>0)::uuid;
   RAISE EXCEPTION 'perubahan identitas kupon langsung dapat melewati RPC';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('role','none',true);
 INSERT INTO auth.users(id,email) VALUES(viewer,viewer::text||'@example.test'),(staff,staff::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(viewer,viewer),(staff,staff);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(viewer,viewer::text||'@example.test','Viewer Uji','viewer',true),(staff,staff::text||'@example.test','Petugas Uji','petugas',true);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 BEGIN
  PERFORM public.qurban_issue_batch_v1(batch);
  RAISE EXCEPTION 'viewer dapat menerbitkan';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%FORBIDDEN%' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.qurban_cancel_coupon_v1(gen_random_uuid(),event_id,(issued->'coupon_ids'->>0)::uuid,'Uji');
  RAISE EXCEPTION 'viewer dapat membatalkan';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%FORBIDDEN%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',staff::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',staff::text,'session_id',staff::text)::text,true);
 cancelled:=public.qurban_cancel_coupon_v1(gen_random_uuid(),event_id,(issued->'coupon_ids'->>0)::uuid,'Petugas menguji');
 IF cancelled->>'status'<>'cancelled' THEN RAISE EXCEPTION 'petugas gagal membatalkan'; END IF;
 retry:=public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()+interval '1 day');
 IF (retry->>'count')::integer<>1 THEN RAISE EXCEPTION 'petugas gagal menerbitkan ulang'; END IF;
 UPDATE public.qurban_coupons SET status='redeemed',redeemed_at=now(),redeemed_by=staff WHERE id=(retry->'coupon_ids'->>0)::uuid;
 BEGIN
  PERFORM public.qurban_cancel_coupon_v1(gen_random_uuid(),event_id,(retry->'coupon_ids'->>0)::uuid,'Tidak sah');
  RAISE EXCEPTION 'kupon ditebus dapat dibatalkan';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_COUPON_NOT_ACTIVE%' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.qurban_issue_entitlement_v1(gen_random_uuid(),event_id,(entitlement->>'id')::uuid,1,now()-interval '1 day');
  RAISE EXCEPTION 'tanggal kedaluwarsa lampau diterima';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%VALIDATION_ERROR%' THEN RAISE; END IF; END;
END $$;
