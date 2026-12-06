BEGIN;
DO $$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000201'; contact uuid:=gen_random_uuid(); contact2 uuid:=gen_random_uuid();
 invited uuid:=gen_random_uuid(); wrong uuid:=gen_random_uuid(); inv jsonb; op jsonb; result jsonb; token text:=repeat('f',64); email text:=invited::text||'@example.test';
BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 INSERT INTO public.contacts(id,full_name) VALUES(contact,'Penerima akun sintetis'),(contact2,'Kontak kedua sintetis');
 inv:=public.contact_invitation_create_v1(contact,email,'petugas',token);
 op:=public.contact_invitation_begin_bound_v1(token,email,repeat('a',64));
 IF public.contact_invitation_operations_v1()::text LIKE '%credential_binding%' THEN RAISE EXCEPTION 'Bukti retry undangan terekspos'; END IF;
 IF op->>'status'<>'pending' OR (public.contact_invitation_begin_bound_v1(token,email,repeat('a',64))->>'operation_id')<>(op->>'operation_id') THEN RAISE EXCEPTION 'Retry tidak memakai operasi yang sama'; END IF;
 BEGIN PERFORM public.contact_invitation_begin_bound_v1(token,email,repeat('b',64)); RAISE EXCEPTION 'Retry dengan password berbeda diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%REQUEST_MISMATCH%' THEN RAISE; END IF; END;
 INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES(wrong,'wrong@example.test','{}');
 BEGIN PERFORM public.contact_invitation_finish_v1(token,email,(op->>'operation_id')::uuid,wrong); RAISE EXCEPTION 'Akun tanpa penanda diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%AUTH_OPERATION_MISMATCH%' THEN RAISE; END IF; END;
 INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES(invited,email,jsonb_build_object('contact_invitation_operation',op->>'operation_id'));
 IF (public.contact_invitation_begin_v1(token,email)->>'user_id')::uuid<>invited THEN RAISE EXCEPTION 'Akun setelah respons hilang tidak dipulihkan'; END IF;
 UPDATE public.contacts SET active=false WHERE id=contact;
 BEGIN PERFORM public.contact_invitation_finish_v1(token,email,(op->>'operation_id')::uuid,invited); RAISE EXCEPTION 'Kontak nonaktif diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%INACTIVE_CONTACT%' THEN RAISE; END IF; END;
 IF EXISTS(SELECT 1 FROM public.users WHERE id=invited) THEN RAISE EXCEPTION 'Profil parsial tersimpan'; END IF;
 UPDATE public.contacts SET active=true WHERE id=contact;
 result:=public.contact_invitation_finish_v1(token,email,(op->>'operation_id')::uuid,invited);
 IF result->>'status'<>'completed' OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=invited AND nama_lengkap='Penerima akun sintetis' AND role::text='petugas') OR NOT EXISTS(SELECT 1 FROM public.contact_account_links WHERE auth_user_id=invited AND contact_id=contact AND active) OR NOT EXISTS(SELECT 1 FROM public.user_invitations WHERE id=(inv->>'id')::uuid AND used_at IS NOT NULL) OR NOT EXISTS(SELECT 1 FROM public.contact_audit WHERE contact_id=contact AND action='account_invitation_accepted') THEN RAISE EXCEPTION 'Penyelesaian tidak atomik'; END IF;
 IF (public.contact_invitation_finish_v1(token,email,(op->>'operation_id')::uuid,invited)->>'user_id')::uuid<>invited OR public.contact_invitation_begin_v1(token,email)->>'status'<>'completed' THEN RAISE EXCEPTION 'Retry hasil akhir tidak konsisten'; END IF;
 inv:=public.contact_invitation_create_v1(contact2,'existing@example.test','petugas',repeat('1',64));
 INSERT INTO auth.users(id,email) VALUES(gen_random_uuid(),'existing@example.test');
 BEGIN PERFORM public.contact_invitation_begin_v1(repeat('1',64),'existing@example.test'); RAISE EXCEPTION 'Akun existing diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%ACCOUNT_ALREADY_EXISTS%' THEN RAISE; END IF; END;
 IF has_function_privilege('authenticated','public.contact_invitation_begin_v1(text,text)','EXECUTE') OR has_function_privilege('anon','public.contact_invitation_finish_v1(text,text,uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Operasi internal dapat diakses publik'; END IF;
END $$;
DO $$
DECLARE admin_id uuid:='00000000-0000-4000-8000-000000000201'; inviter uuid:=gen_random_uuid(); target uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); email text:=target::text||'@example.test'; token text:=repeat('2',64); inv jsonb; op jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES(inviter,inviter::text||'@example.test'); INSERT INTO auth.sessions(id,user_id) VALUES(inviter,inviter);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(inviter,inviter::text||'@example.test','Admin undangan sintetis','admin',true);
 INSERT INTO public.contacts(id,full_name) VALUES(c,'Kontak pemeriksaan izin');
 PERFORM set_config('request.jwt.claim.sub',inviter::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',inviter::text,'session_id',inviter::text)::text,true);
 inv:=public.contact_invitation_create_v1(c,email,'petugas',token); op:=public.contact_invitation_begin_v1(token,email);
 INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES(target,email,jsonb_build_object('contact_invitation_operation',op->>'operation_id'));
 PERFORM set_config('request.jwt.claim.sub',admin_id::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id::text,'session_id',admin_id::text)::text,true);
 UPDATE public.users SET role='petugas' WHERE id=inviter;
 BEGIN PERFORM public.contact_invitation_finish_v1(token,email,(op->>'operation_id')::uuid,target); RAISE EXCEPTION 'Undangan dari mantan admin diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%INVITER_NO_LONGER_AUTHORIZED%' THEN RAISE; END IF; END;
 UPDATE public.users SET role='admin' WHERE id=inviter;
 PERFORM public.contact_invitation_revoke_v1((inv->>'id')::uuid);
 BEGIN PERFORM public.contact_invitation_finish_v1(token,email,(op->>'operation_id')::uuid,target); RAISE EXCEPTION 'Undangan dicabut diterima'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%INVITATION_NOT_AVAILABLE%' THEN RAISE; END IF; END;
 PERFORM public.contact_invitation_review_v1((op->>'operation_id')::uuid,'Undangan dibatalkan setelah peninjauan');
 IF NOT EXISTS(SELECT 1 FROM public.contact_invitation_operations WHERE id=(op->>'operation_id')::uuid AND status='needs_review') OR EXISTS(SELECT 1 FROM public.users WHERE id=target) THEN RAISE EXCEPTION 'Status peninjauan atau profil tidak sesuai'; END IF;
END $$;
DO $$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000201'; k text; c uuid; u uuid; token text; email text; op jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 FOREACH k IN ARRAY ARRAY['admin','petugas','viewer'] LOOP
  c:=gen_random_uuid();u:=gen_random_uuid();token:=md5(u::text)||md5('x'||u::text);email:=u::text||'@example.test';
  INSERT INTO public.contacts(id,full_name) VALUES(c,'Penerima '||k);
  PERFORM public.contact_invitation_create_v1(c,email,k,token);
  op:=public.contact_invitation_begin_v1(token,email);
  INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES(u,email,jsonb_build_object('contact_invitation_operation',op->>'operation_id'));
  PERFORM public.contact_invitation_finish_v1(token,email,(op->>'operation_id')::uuid,u);
  IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=u AND role::text=k) OR NOT EXISTS(SELECT 1 FROM public.contact_account_links WHERE auth_user_id=u AND contact_id=c AND active) THEN RAISE EXCEPTION 'Role atau tautan undangan % salah',k; END IF;
 END LOOP;
END $$;
ROLLBACK;
