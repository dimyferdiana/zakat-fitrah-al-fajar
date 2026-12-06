BEGIN;
-- This fixture represents customer links that existed before the new guard.
ALTER TABLE public.loan_customers DISABLE TRIGGER contact_customer_account_guard;
DO $$
DECLARE
 actor uuid:='00000000-0000-4000-8000-000000000201';
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); viewer uuid:=gen_random_uuid(); pending_user uuid:=gen_random_uuid();
 person uuid:=gen_random_uuid(); pending_person uuid:=gen_random_uuid(); c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid();
 l uuid; data jsonb; item jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(a,a::text||'@example.test'),(b,b::text||'@example.test'),(viewer,viewer::text||'@example.test'),(pending_user,pending_user::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES(actor,actor) ON CONFLICT DO NOTHING;
 INSERT INTO auth.sessions(id,user_id) VALUES(viewer,viewer),(a,a);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES
  (a,a::text||'@example.test','Pengurus dan nasabah sintetis','petugas',true),
  (viewer,viewer::text||'@example.test','Viewer sintetis','viewer',true);
 INSERT INTO public.contacts(id,full_name) VALUES(c1,'Kontak satu sintetis'),(c2,'Kontak dua sintetis');
 INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi)
  VALUES(person,'Nasabah sintetis','Nasabah sintetis','Alamat sintetis','individu',true);
 INSERT INTO public.contact_source_mappings(source_system,source_table,source_id,source_version,source_kind,status,contact_id)
  VALUES('legacy','muzakki',person::text,'fixture','individual','linked',c1);
 INSERT INTO public.loan_customers(person_id,auth_user_id,created_by) VALUES(person,a,actor);
 INSERT INTO public.muzakki(id,nama_kk,alamat) VALUES(pending_person,'Nasabah belum ditinjau','Alamat sintetis');
 INSERT INTO public.loan_customers(person_id,auth_user_id,created_by) VALUES(pending_person,pending_user,actor);
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(a,c2,actor,'Uji ketidaksesuaian');
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(b,c1,actor,'Uji konflik') RETURNING id INTO l;
 BEGIN
  INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(gen_random_uuid(),c1,actor,'Uji duplikasi');
  RAISE EXCEPTION 'Tautan ganda diterima';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(a,c1,actor,'Uji duplikasi akun');
  RAISE EXCEPTION 'Akun ganda diterima';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 data:=public.contact_account_inventory_v1(1,100);
 SELECT v INTO item FROM jsonb_array_elements(data->'data') v WHERE v->>'auth_user_id'=a::text;
 IF item->>'staff_role'<>'petugas' OR item->>'customer_contact_id'<>c1::text OR NOT (item->'flags' ? 'customer_contact_mismatch') OR NOT (item->'flags' ? 'multiple_accounts') THEN RAISE EXCEPTION 'Konflik pengurus/nasabah tidak ditemukan: %',item; END IF;
 SELECT v INTO item FROM jsonb_array_elements(data->'data') v WHERE v->>'auth_user_id'=b::text;
 IF NOT (item->'flags' ? 'multiple_accounts') OR NOT (item->'flags' ? 'profile_missing') THEN RAISE EXCEPTION 'Konflik atau profil hilang tidak ditemukan: %',item; END IF;
 SELECT v INTO item FROM jsonb_array_elements(data->'data') v WHERE v->>'auth_user_id'=pending_user::text;
 IF NOT (item->'flags' ? 'customer_identity_unreviewed') OR NOT (item->'flags' ? 'account_unlinked') THEN RAISE EXCEPTION 'Nasabah belum dipetakan tidak ditemukan: %',item; END IF;
 UPDATE public.contact_account_links SET active=false,ended_by=actor,ended_at=now(),ended_reason='Tinjauan sintetis' WHERE id=l;
 IF NOT EXISTS(SELECT 1 FROM public.contact_audit WHERE contact_id=c1 AND action='account_link_ended' AND reason='Tinjauan sintetis') THEN RAISE EXCEPTION 'Audit penghentian tautan hilang'; END IF;
 data:=public.contact_account_inventory_v1(1,100);
 SELECT v INTO item FROM jsonb_array_elements(data->'data') v WHERE v->>'auth_user_id'=a::text;
 IF item->'flags' ? 'multiple_accounts' THEN RAISE EXCEPTION 'Konflik tidak diperbarui'; END IF;
 SELECT v INTO item FROM jsonb_array_elements(data->'data') v WHERE v->>'auth_user_id'=b::text;
 IF NOT (item->'flags' ? 'account_unlinked') THEN RAISE EXCEPTION 'Akun tanpa tautan tidak ditandai'; END IF;
 IF has_table_privilege('authenticated','public.contact_account_links','SELECT') OR has_table_privilege('authenticated','public.contact_account_links','INSERT') THEN RAISE EXCEPTION 'Tabel tautan dapat diakses langsung'; END IF;
 IF has_function_privilege('anon','public.contact_account_inventory_v1(integer,integer)','EXECUTE') THEN RAISE EXCEPTION 'Inventaris dapat diakses anonim'; END IF;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 BEGIN PERFORM public.contact_account_inventory_v1(); RAISE EXCEPTION 'Viewer mengakses inventaris'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a::text,'session_id',a::text)::text,true);
 BEGIN PERFORM public.contact_account_inventory_v1(); RAISE EXCEPTION 'Petugas mengakses inventaris akun'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO public.loan_session_modes(session_id,user_id,mode) VALUES(a,a,'customer');
 BEGIN PERFORM public.contact_account_inventory_v1(); RAISE EXCEPTION 'Mode nasabah mengakses inventaris akun'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
