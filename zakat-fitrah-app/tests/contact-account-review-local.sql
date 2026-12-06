BEGIN;
-- Synthetic profiles below model accounts that existed before this migration.
ALTER TABLE public.users DISABLE TRIGGER contact_profile_requires_link;
ALTER TABLE public.loan_customers DISABLE TRIGGER contact_customer_account_guard;
DO $$ DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); contact uuid:=gen_random_uuid(); BEGIN
 INSERT INTO auth.users(id,email) VALUES(a,'legacy-staff-54@example.test'),(b,'legacy-viewer-54@example.test'),(d,'legacy-dual-54@example.test');
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(a,'legacy-staff-54@example.test','Pengurus lama','petugas',true),(b,'legacy-viewer-54@example.test','Viewer lama','viewer',true),(d,'legacy-dual-54@example.test','Pengurus nasabah','petugas',true);
 INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi) VALUES(person,'Nasabah lama','Nasabah lama','Sintetis','individu',true);
 INSERT INTO public.contacts(id,full_name) VALUES(contact,'Nasabah lama');
 INSERT INTO public.contact_source_mappings(source_system,source_table,source_id,source_version,source_kind,status,contact_id) VALUES('legacy','muzakki',person::text,'fixture','individual','linked',contact);
 INSERT INTO public.loan_customers(person_id,auth_user_id) VALUES(person,d);
END $$;
ALTER TABLE public.users ENABLE TRIGGER contact_profile_requires_link;
ALTER TABLE public.loan_customers ENABLE TRIGGER contact_customer_account_guard;
DO $$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000201'; staff uuid; viewer uuid; dual uuid; dual_contact uuid; newcomer uuid:=gen_random_uuid(); orphan uuid:=gen_random_uuid();
 c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); req uuid:=gen_random_uuid(); detail jsonb; answer jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 SELECT id INTO staff FROM public.users WHERE email='legacy-staff-54@example.test'; SELECT id INTO viewer FROM public.users WHERE email='legacy-viewer-54@example.test';
 SELECT id INTO dual FROM public.users WHERE email='legacy-dual-54@example.test'; SELECT s.contact_id INTO dual_contact FROM public.loan_customers lc JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=lc.person_id::text WHERE lc.auth_user_id=dual;
 INSERT INTO public.contacts(id,full_name) VALUES(c1,'Kontak lama sintetis'),(c2,'Kontak akun baru sintetis');
 INSERT INTO auth.users(id,email) VALUES(newcomer,'new-dashboard-54@example.test'),(orphan,'orphan-54@example.test');
 detail:=public.contact_account_review_detail_v1(staff);
 UPDATE public.users SET nama_lengkap='Pengurus berubah' WHERE id=staff;
 BEGIN PERFORM public.contact_account_link_legacy_v1(gen_random_uuid(),staff,c1,detail->>'source_version',NULL,'Versi lama'); RAISE EXCEPTION 'Versi lama diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%SOURCE_CHANGED%' THEN RAISE; END IF; END;
 UPDATE public.users SET nama_lengkap='Pengurus lama' WHERE id=staff;
 BEGIN PERFORM public.contact_account_link_legacy_v1(gen_random_uuid(),staff,c1,detail->>'source_version','admin','Tidak boleh mengubah role'); RAISE EXCEPTION 'Role lama diubah'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%PROFILE_ALREADY_EXISTS%' THEN RAISE; END IF; END;
 answer:=public.contact_account_link_legacy_v1(req,staff,c1,detail->>'source_version',NULL,'Identitas diperiksa admin');
 IF (answer->>'auth_user_id')::uuid<>staff OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=staff AND role::text='petugas' AND nama_lengkap='Pengurus lama') OR NOT EXISTS(SELECT 1 FROM public.contact_audit WHERE contact_id=c1 AND action='account_link_legacy') THEN RAISE EXCEPTION 'Pemetaan atau data lama tidak sesuai'; END IF;
 IF public.contact_account_link_legacy_v1(req,staff,c1,detail->>'source_version',NULL,'Identitas diperiksa admin')<>answer THEN RAISE EXCEPTION 'Retry pemetaan berubah'; END IF;
 detail:=public.contact_account_review_detail_v1(dual);
 BEGIN PERFORM public.contact_account_link_legacy_v1(gen_random_uuid(),dual,c2,detail->>'source_version',NULL,'Kontak salah'); RAISE EXCEPTION 'Kontak nasabah berbeda diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%CUSTOMER_CONTACT_MISMATCH%' THEN RAISE; END IF; END;
 PERFORM public.contact_account_link_legacy_v1(gen_random_uuid(),dual,dual_contact,detail->>'source_version',NULL,'Pengurus dan nasabah sama');
 IF NOT EXISTS(SELECT 1 FROM public.loan_customers WHERE auth_user_id=dual) OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=dual AND role::text='petugas') THEN RAISE EXCEPTION 'Kemampuan lama berubah'; END IF;
 detail:=public.contact_account_review_detail_v1(newcomer);
 BEGIN PERFORM public.contact_account_link_legacy_v1(gen_random_uuid(),newcomer,c2,detail->>'source_version',NULL,'Profil belum dipilih'); RAISE EXCEPTION 'Profil baru tanpa role diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%PROFILE_ROLE_REQUIRED%' THEN RAISE; END IF; END;
 answer:=public.contact_account_link_legacy_v1(gen_random_uuid(),newcomer,c2,detail->>'source_version','viewer','Akun dibuat di Supabase dan diperiksa');
 IF answer->>'profile_created'<>'true' OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=newcomer AND role::text='viewer' AND nama_lengkap='Kontak akun baru sintetis') THEN RAISE EXCEPTION 'Profil baru tidak selesai'; END IF;
 BEGIN INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(orphan,'orphan-54@example.test','Tanpa tautan','petugas',true); SET CONSTRAINTS contact_profile_requires_link IMMEDIATE; RAISE EXCEPTION 'Profil tanpa Kontak diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%ACCOUNT_CONTACT_LINK_REQUIRED%' THEN RAISE; END IF; END;
 SET CONSTRAINTS contact_profile_requires_link DEFERRED;
 detail:=public.contact_account_review_detail_v1(viewer);
 BEGIN PERFORM public.contact_account_link_legacy_v1(gen_random_uuid(),viewer,c1,detail->>'source_version',NULL,'Konflik sintetis'); RAISE EXCEPTION 'Kontak ganda diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%ACCOUNT_OR_CONTACT_ALREADY_LINKED%' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer::text,'session_id',viewer::text)::text,true);
 BEGIN PERFORM public.contact_account_review_detail_v1(staff); RAISE EXCEPTION 'Viewer mengakses data akun'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
