BEGIN;
CREATE TABLE public.contact_invitation_operations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 invitation_id uuid NOT NULL UNIQUE REFERENCES public.user_invitations(id) ON DELETE RESTRICT,
 contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','needs_review')),
 auth_user_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status<>'completed' OR auth_user_id IS NOT NULL)
);
CREATE UNIQUE INDEX contact_invitation_operation_reserved ON public.contact_invitation_operations(contact_id) WHERE status='pending';
ALTER TABLE public.contact_invitation_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_invitation_operations FROM PUBLIC,anon,authenticated;

-- Only the trusted Edge Function can present token hashes to these functions.
-- No password, raw token or session credential is stored here.
CREATE FUNCTION public.contact_invitation_begin_v1(p_hash text,p_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE i public.user_invitations%ROWTYPE; o public.contact_invitation_operations%ROWTYPE; existing uuid; email_normal text:=lower(btrim(p_email));
BEGIN
 SELECT * INTO i FROM public.user_invitations WHERE token_hash=p_hash FOR UPDATE;
 IF NOT FOUND OR i.email IS DISTINCT FROM email_normal THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
 IF i.contact_id IS NULL THEN RAISE EXCEPTION 'LEGACY_INVITATION_REVIEW_REQUIRED'; END IF;
 SELECT * INTO o FROM public.contact_invitation_operations WHERE invitation_id=i.id FOR UPDATE;
 IF FOUND AND o.status='completed' THEN RETURN jsonb_build_object('status','completed','user_id',o.auth_user_id); END IF;
 IF i.used_at IS NOT NULL OR i.revoked_at IS NOT NULL OR i.expires_at<=now() THEN RAISE EXCEPTION 'INVITATION_NOT_AVAILABLE'; END IF;
 PERFORM 1 FROM public.users WHERE id=i.created_by AND is_active AND role::text='admin' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVITER_NO_LONGER_AUTHORIZED'; END IF;
 PERFORM 1 FROM public.contacts WHERE id=i.contact_id AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 IF o.status='needs_review' THEN RAISE EXCEPTION 'INVITATION_NEEDS_REVIEW'; END IF;
 IF EXISTS(SELECT 1 FROM public.contact_account_links WHERE contact_id=i.contact_id AND active) OR EXISTS(
  SELECT 1 FROM public.loan_customers c JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=c.person_id::text AND s.status='linked'
  WHERE s.contact_id=i.contact_id AND c.auth_user_id IS NOT NULL
 ) THEN RAISE EXCEPTION 'CONTACT_HAS_ACCOUNT'; END IF;
 IF o.id IS NULL THEN
  IF EXISTS(SELECT 1 FROM public.contact_invitation_operations WHERE contact_id=i.contact_id AND status='pending') THEN RAISE EXCEPTION 'CONTACT_OPERATION_PENDING'; END IF;
  IF EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=email_normal) THEN RAISE EXCEPTION 'ACCOUNT_ALREADY_EXISTS'; END IF;
  INSERT INTO public.contact_invitation_operations(invitation_id,contact_id) VALUES(i.id,i.contact_id) RETURNING * INTO o;
 END IF;
 SELECT id INTO existing FROM auth.users WHERE lower(email)=email_normal AND raw_app_meta_data->>'contact_invitation_operation'=o.id::text;
 IF existing IS NULL AND EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=email_normal) THEN RAISE EXCEPTION 'ACCOUNT_ALREADY_EXISTS'; END IF;
 RETURN jsonb_build_object('status',CASE WHEN existing IS NULL THEN 'pending' ELSE 'auth_created' END,'operation_id',o.id,'user_id',existing);
END $$;

CREATE FUNCTION public.contact_invitation_finish_v1(p_hash text,p_email text,p_operation uuid,p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE i public.user_invitations%ROWTYPE; o public.contact_invitation_operations%ROWTYPE; c public.contacts%ROWTYPE; a auth.users%ROWTYPE;
BEGIN
 SELECT * INTO i FROM public.user_invitations WHERE token_hash=p_hash FOR UPDATE;
 IF NOT FOUND OR i.email IS DISTINCT FROM lower(btrim(p_email)) OR i.contact_id IS NULL THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
 SELECT * INTO o FROM public.contact_invitation_operations WHERE invitation_id=i.id AND id=p_operation FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'OPERATION_NOT_FOUND'; END IF;
 IF o.status='completed' THEN RETURN jsonb_build_object('status','completed','user_id',o.auth_user_id); END IF;
 IF o.status<>'pending' OR i.used_at IS NOT NULL OR i.revoked_at IS NOT NULL OR i.expires_at<=now() THEN RAISE EXCEPTION 'INVITATION_NOT_AVAILABLE'; END IF;
 PERFORM 1 FROM public.users WHERE id=i.created_by AND is_active AND role::text='admin' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVITER_NO_LONGER_AUTHORIZED'; END IF;
 SELECT * INTO c FROM public.contacts WHERE id=i.contact_id AND active FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 SELECT * INTO a FROM auth.users WHERE id=p_user AND lower(email)=i.email AND raw_app_meta_data->>'contact_invitation_operation'=o.id::text FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'AUTH_OPERATION_MISMATCH'; END IF;
 IF EXISTS(SELECT 1 FROM public.users WHERE id=a.id OR lower(email)=i.email) OR EXISTS(SELECT 1 FROM public.contact_account_links WHERE active AND (contact_id=i.contact_id OR auth_user_id=a.id)) OR EXISTS(
  SELECT 1 FROM public.loan_customers lc JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=lc.person_id::text AND s.status='linked'
  WHERE s.contact_id=i.contact_id AND lc.auth_user_id IS NOT NULL
 ) THEN RAISE EXCEPTION 'ACCOUNT_OR_CONTACT_CONFLICT'; END IF;
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES(a.id,i.email,c.full_name,i.role::public.user_role,true);
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(a.id,c.id,i.created_by,'Penerimaan undangan');
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value)
 VALUES(i.created_by,'account_invitation_accepted',c.id,'invitation_v1','Penerimaan undangan',jsonb_build_object('auth_user_id',a.id,'invitation_id',i.id,'operation_id',o.id,'role',i.role));
 UPDATE public.user_invitations SET used_at=now() WHERE id=i.id;
 UPDATE public.contact_invitation_operations SET status='completed',auth_user_id=a.id,updated_at=now() WHERE id=o.id;
 RETURN jsonb_build_object('status','completed','user_id',a.id);
END $$;

CREATE FUNCTION public.contact_invitation_operations_v1(p_page integer DEFAULT 1,p_page_size integer DEFAULT 25)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.contact_invitation_operations),'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC,t.id) FROM (SELECT o.id,o.invitation_id,o.contact_id,o.status,o.auth_user_id,i.email,i.expires_at,i.revoked_at,(SELECT a.id FROM auth.users a WHERE lower(a.email)=i.email AND a.raw_app_meta_data->>'contact_invitation_operation'=o.id::text LIMIT 1) AS pending_auth_user_id,o.created_at,o.updated_at FROM public.contact_invitation_operations o JOIN public.user_invitations i ON i.id=o.invitation_id ORDER BY o.created_at DESC,o.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.contact_invitation_review_v1(p_operation uuid,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.contact_invitation_operations%ROWTYPE; i public.user_invitations%ROWTYPE;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT * INTO i FROM public.user_invitations WHERE id=(SELECT invitation_id FROM public.contact_invitation_operations WHERE id=p_operation) FOR UPDATE;
 SELECT * INTO o FROM public.contact_invitation_operations WHERE id=p_operation FOR UPDATE;
 IF NOT FOUND OR o.status<>'pending' THEN RAISE EXCEPTION 'OPERATION_NOT_PENDING'; END IF;
 IF i.revoked_at IS NULL AND i.expires_at>now() THEN RAISE EXCEPTION 'INVITATION_STILL_ACTIVE'; END IF;
 UPDATE public.contact_invitation_operations SET status='needs_review',updated_at=now() WHERE id=o.id;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'account_invitation_review',o.contact_id,'invitation_v1',p_reason,jsonb_build_object('operation_id',o.id,'invitation_id',o.invitation_id,'status','needs_review'));
END $$;
REVOKE ALL ON FUNCTION public.contact_invitation_begin_v1(text,text),public.contact_invitation_finish_v1(text,text,uuid,uuid),public.contact_invitation_operations_v1(integer,integer),public.contact_invitation_review_v1(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_invitation_begin_v1(text,text),public.contact_invitation_finish_v1(text,text,uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.contact_invitation_operations_v1(integer,integer),public.contact_invitation_review_v1(uuid,text) TO authenticated;
COMMIT;
