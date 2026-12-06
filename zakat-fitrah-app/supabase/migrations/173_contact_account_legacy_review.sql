BEGIN;

-- Hash only the review-relevant account state; never expose Auth credentials.
CREATE FUNCTION public.contact_account_version_internal_v1(p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
 SELECT md5(jsonb_build_object(
  'auth',(SELECT jsonb_build_object('id',a.id,'email',a.email,'email_confirmed_at',a.email_confirmed_at,'banned_until',a.banned_until,'deleted_at',a.deleted_at) FROM auth.users a WHERE a.id=p_user),
  'profile',(SELECT jsonb_build_object('id',u.id,'role',u.role,'active',u.is_active,'email',u.email,'name',u.nama_lengkap) FROM public.users u WHERE u.id=p_user),
  'customer',(SELECT jsonb_build_object('id',c.id,'person_id',c.person_id,'active',c.is_active,'paused',c.access_paused,'mapping',s.contact_id,'mapping_status',s.status) FROM public.loan_customers c LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=c.person_id::text WHERE c.auth_user_id=p_user),
  'link',(SELECT jsonb_build_object('id',l.id,'contact_id',l.contact_id) FROM public.contact_account_links l WHERE l.auth_user_id=p_user AND l.active)
 )::text)
$$;
CREATE FUNCTION public.contact_account_review_detail_v1(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE r jsonb;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('auth_user_id',a.id,'email',a.email,'email_confirmed',a.email_confirmed_at IS NOT NULL,
  'profile_role',u.role,'profile_active',u.is_active,'profile_name',u.nama_lengkap,
  'customer_id',c.id,'customer_active',c.is_active,'customer_person_id',c.person_id,'customer_contact_id',s.contact_id,
  'linked_contact_id',l.contact_id,'source_version',public.contact_account_version_internal_v1(a.id)) INTO r
 FROM auth.users a LEFT JOIN public.users u ON u.id=a.id
 LEFT JOIN public.loan_customers c ON c.auth_user_id=a.id
 LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=c.person_id::text AND s.status='linked'
 LEFT JOIN public.contact_account_links l ON l.auth_user_id=a.id AND l.active
 WHERE a.id=p_user;
 IF r IS NULL THEN RAISE EXCEPTION 'ACCOUNT_NOT_FOUND'; END IF;
 RETURN r;
END $$;

CREATE FUNCTION public.contact_account_link_legacy_v1(p_request uuid,p_user uuid,p_contact uuid,p_expected text,p_role text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE result jsonb; a auth.users%ROWTYPE; u public.users%ROWTYPE; c public.contacts%ROWTYPE;
 customer public.loan_customers%ROWTYPE; customer_contact uuid; item public.contact_account_links%ROWTYPE; profile_created boolean:=false;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.users WHERE id=auth.uid() AND is_active AND role::text='admin' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 result:=public.contact_operation_begin('account_link_legacy',p_request,jsonb_build_object('user',p_user,'contact',p_contact,'expected',p_expected,'role',p_role,'reason',p_reason));
 IF result IS NOT NULL THEN RETURN result; END IF;
 IF p_user IS NULL OR p_contact IS NULL OR p_expected IS NULL OR COALESCE(length(btrim(p_reason)),0)=0 OR (p_role IS NOT NULL AND p_role NOT IN('admin','petugas','viewer')) THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT * INTO a FROM auth.users WHERE id=p_user FOR UPDATE;
 IF NOT FOUND OR a.email IS NULL OR length(btrim(a.email))=0 OR a.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'ACCOUNT_NOT_AVAILABLE'; END IF;
 SELECT * INTO u FROM public.users WHERE id=p_user FOR UPDATE;
 SELECT * INTO customer FROM public.loan_customers WHERE auth_user_id=p_user FOR UPDATE;
 IF customer.id IS NOT NULL THEN
  SELECT s.contact_id INTO customer_contact FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=customer.person_id::text AND s.status='linked' FOR SHARE;
  IF customer_contact IS NULL THEN RAISE EXCEPTION 'CUSTOMER_IDENTITY_REVIEW_REQUIRED'; END IF;
  IF customer_contact<>p_contact THEN RAISE EXCEPTION 'CUSTOMER_CONTACT_MISMATCH'; END IF;
 END IF;
 SELECT * INTO c FROM public.contacts WHERE id=p_contact AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 IF public.contact_account_version_internal_v1(p_user)<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM public.contact_account_links WHERE active AND (auth_user_id=p_user OR contact_id=p_contact)) THEN RAISE EXCEPTION 'ACCOUNT_OR_CONTACT_ALREADY_LINKED'; END IF;
 IF EXISTS(SELECT 1 FROM public.loan_customers lc JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=lc.person_id::text AND s.status='linked' WHERE s.contact_id=p_contact AND lc.auth_user_id IS NOT NULL AND lc.auth_user_id<>p_user) THEN RAISE EXCEPTION 'CONTACT_HAS_OTHER_ACCOUNT'; END IF;
 IF EXISTS(SELECT 1 FROM public.contact_invitation_operations WHERE contact_id=p_contact AND status='pending') OR EXISTS(SELECT 1 FROM public.contact_customer_account_operations WHERE contact_id=p_contact AND status='pending') OR EXISTS(SELECT 1 FROM public.contact_invitation_operations WHERE id::text=a.raw_app_meta_data->>'contact_invitation_operation' AND status<>'completed') OR EXISTS(SELECT 1 FROM public.contact_customer_account_operations WHERE id::text=a.raw_app_meta_data->>'contact_customer_operation' AND status<>'completed') THEN RAISE EXCEPTION 'ACCOUNT_OPERATION_PENDING'; END IF;
 IF u.id IS NOT NULL OR customer.id IS NOT NULL THEN
  IF p_role IS NOT NULL THEN RAISE EXCEPTION 'PROFILE_ALREADY_EXISTS'; END IF;
 ELSE
  IF p_role IS NULL THEN RAISE EXCEPTION 'PROFILE_ROLE_REQUIRED'; END IF;
  IF EXISTS(SELECT 1 FROM public.users WHERE lower(email)=lower(btrim(a.email))) THEN RAISE EXCEPTION 'ACCOUNT_EMAIL_CONFLICT'; END IF;
 END IF;
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(p_user,p_contact,auth.uid(),btrim(p_reason)) RETURNING * INTO item;
 IF u.id IS NULL AND customer.id IS NULL THEN
  INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(p_user,lower(btrim(a.email)),c.full_name,p_role::public.user_role,true);
  profile_created:=true;
 END IF;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'account_link_legacy',p_contact,'account_review_v1',btrim(p_reason),jsonb_build_object('auth_user_id',p_user,'link_id',item.id,'profile_created',profile_created,'role',p_role,'customer_id',customer.id));
 RETURN public.contact_operation_finish('account_link_legacy',p_request,jsonb_build_object('auth_user_id',p_user,'contact_id',p_contact,'link_id',item.id,'profile_created',profile_created));
END $$;

-- Existing profiles remain unaffected. A newly inserted application profile
-- must have a current link by commit, including service/dashboard writes.
CREATE FUNCTION public.contact_profile_requires_link_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.users WHERE id=NEW.id) AND NOT EXISTS(SELECT 1 FROM public.contact_account_links l JOIN public.contacts c ON c.id=l.contact_id AND c.active WHERE l.auth_user_id=NEW.id AND l.active) THEN RAISE EXCEPTION 'ACCOUNT_CONTACT_LINK_REQUIRED'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER contact_profile_requires_link AFTER INSERT ON public.users DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.contact_profile_requires_link_v1();
REVOKE ALL ON FUNCTION public.contact_account_version_internal_v1(uuid),public.contact_account_review_detail_v1(uuid),public.contact_account_link_legacy_v1(uuid,uuid,uuid,text,text,text),public.contact_profile_requires_link_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_account_review_detail_v1(uuid),public.contact_account_link_legacy_v1(uuid,uuid,uuid,text,text,text) TO authenticated;
COMMIT;
