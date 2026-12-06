-- Run against migration 194 in a transaction that is rolled back.
DO $$
DECLARE
 staff uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); event_id uuid:=gen_random_uuid(); other_event uuid:=gen_random_uuid();
 contact uuid:=gen_random_uuid(); good uuid:=gen_random_uuid(); manual_id uuid:=gen_random_uuid(); expired uuid:=gen_random_uuid(); cancelled uuid:=gen_random_uuid(); token_good uuid:=gen_random_uuid(); cow uuid:=gen_random_uuid(); legacy_id uuid:=gen_random_uuid(); share jsonb; result jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(staff,staff::text||'@example.test'),(viewer,viewer::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(staff,staff),(viewer,viewer);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(staff,staff::text||'@example.test','Petugas Uji','petugas',true),(viewer,viewer::text||'@example.test','Viewer Uji','viewer',true);
 INSERT INTO public.contacts(id,full_name) VALUES(contact,'Kontak Uji Penebusan');
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(event_id,'Event Uji Penebusan','2027-06-01'),(other_event,'Event Kedua','2027-06-02');
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,contact_id,token,status,expires_at) VALUES
 (good,event_id,'mustahik',contact,contact,token_good,'active',now()+interval '1 day'),
 (manual_id,event_id,'mustahik',contact,contact,gen_random_uuid(),'active',now()+interval '1 day'),
 (expired,event_id,'mustahik',contact,contact,gen_random_uuid(),'active',now()-interval '1 day'),
 (cancelled,event_id,'mustahik',contact,contact,gen_random_uuid(),'cancelled',now()+interval '1 day');
 PERFORM set_config('request.jwt.claim.sub',staff::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',staff::text,'session_id',staff::text)::text,true);
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES(cow,event_id,'sapi','UJI-REDEEM',7000000);
 share:=public.qurban_assign_contact_share_v1(gen_random_uuid(),event_id,cow,contact,1,1000000);
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,qurban_share_id,expires_at) VALUES(legacy_id,event_id,'muzakki',(share->>'muzakki_id')::uuid,(share->>'id')::uuid,now()+interval '1 day');
 BEGIN PERFORM public.qurban_redeem_coupon_v1(other_event,token_good::text,NULL); RAISE EXCEPTION 'event salah diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%WRONG_EVENT%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.qurban_redeem_coupon_v1(event_id,'token tidak valid',NULL); RAISE EXCEPTION 'token tidak valid diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%NOT_FOUND%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.qurban_redeem_coupon_v1(event_id,NULL,expired); RAISE EXCEPTION 'kupon kedaluwarsa diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%EXPIRED%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.qurban_redeem_coupon_v1(event_id,NULL,cancelled); RAISE EXCEPTION 'kupon batal diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%CANCELLED%' THEN RAISE; END IF; END;
 BEGIN PERFORM public.qurban_redeem_coupon_v1(event_id,NULL,legacy_id); RAISE EXCEPTION 'kupon share lama diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%SHARE_COUPON_REVIEW_REQUIRED%' THEN RAISE; END IF; END;
 IF NOT EXISTS(SELECT 1 FROM public.qurban_coupons WHERE id=legacy_id AND status='active') THEN RAISE EXCEPTION 'kupon lama berubah'; END IF;
 result:=public.qurban_redeem_coupon_v1(event_id,token_good::text,NULL);
 IF result->>'status'<>'redeemed' OR result->>'redeemed_by'<>staff::text OR result->>'redeemed_at' IS NULL THEN RAISE EXCEPTION 'pelaku atau waktu salah'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.contact_audit WHERE actor_id=staff AND action='qurban_coupon_redeemed' AND contact_id=contact AND after_value->>'id'=good::text) THEN RAISE EXCEPTION 'audit penebusan tidak tersedia'; END IF;
 BEGIN PERFORM public.qurban_redeem_coupon_v1(event_id,token_good::text,NULL); RAISE EXCEPTION 'penebusan ulang diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ALREADY_REDEEMED%' THEN RAISE; END IF; END;
 result:=public.qurban_redeem_coupon_v1(event_id,NULL,manual_id);
 IF result->>'status'<>'redeemed' OR result->>'redeemed_by'<>staff::text THEN RAISE EXCEPTION 'penebusan manual gagal'; END IF;
 PERFORM set_config('role','authenticated',true);
 BEGIN UPDATE public.qurban_coupons SET status='redeemed',redeemed_by=staff,redeemed_at=now() WHERE id=expired; RAISE EXCEPTION 'update langsung diterima'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('role','none',true);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 BEGIN PERFORM public.qurban_redeem_coupon_v1(event_id,token_good::text,NULL); RAISE EXCEPTION 'viewer dapat menebus'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%FORBIDDEN%' THEN RAISE; END IF; END;
END $$;
