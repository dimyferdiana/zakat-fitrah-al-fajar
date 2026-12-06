DO $$
DECLARE actor uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); event_id uuid:=gen_random_uuid(); coupon uuid:=gen_random_uuid(); missing uuid:=gen_random_uuid(); row_data jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(actor,actor::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(actor,actor::text||'@example.test','Dokumen Backfill Uji','admin',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 INSERT INTO public.contacts(id,full_name) VALUES(c,'Nama Kontak Sekarang');
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(event_id,'Event Backfill Uji','2027-01-01');
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,contact_id,recipient_name_snapshot,expires_at) VALUES
  (coupon,event_id,'mustahik',c,c,'Nama Saat Terbit',now()+interval '1 day'),(missing,event_id,'mustahik',c,c,'Nama Saat Terbit',now()+interval '1 day');
 SELECT to_jsonb(q) INTO row_data FROM public.qurban_coupons q WHERE id=coupon;
 INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data) VALUES(coupon,'corrected',actor,'Diverifikasi',row_data);
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(actor,'qurban_coupon_corrected',c,'qurban_coupon_identity_v1','Diverifikasi',jsonb_build_object('coupon',row_data,'preview',jsonb_build_object('target_name','Nama Ketika Dikoreksi')));
 SELECT to_jsonb(q) INTO row_data FROM public.qurban_coupons q WHERE id=missing;
 INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data) VALUES(missing,'corrected',actor,'Audit hilang',row_data);
 PERFORM set_config('test.coupon_id',coupon::text,true); PERFORM set_config('test.missing_id',missing::text,true);
END $$;
