BEGIN;
-- A keyed proof binds a retry to its original password without storing the
-- password or an unkeyed password hash. Proofs are never returned to clients.
ALTER TABLE public.contact_invitation_operations ADD COLUMN credential_binding text CHECK(credential_binding IS NULL OR credential_binding ~ '^[0-9a-f]{64}$');
ALTER TABLE public.contact_customer_account_operations ADD COLUMN credential_binding text CHECK(credential_binding IS NULL OR credential_binding ~ '^[0-9a-f]{64}$');
CREATE FUNCTION public.contact_invitation_begin_bound_v1(p_hash text,p_email text,p_binding text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; op public.contact_invitation_operations%ROWTYPE;
BEGIN
 IF p_binding IS NULL OR p_binding !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'INVALID_REQUEST_BINDING'; END IF;
 result:=public.contact_invitation_begin_v1(p_hash,p_email);
 SELECT o.* INTO op FROM public.contact_invitation_operations o JOIN public.user_invitations i ON i.id=o.invitation_id WHERE i.token_hash=p_hash FOR UPDATE OF o;
 IF NOT FOUND THEN RAISE EXCEPTION 'OPERATION_NOT_FOUND'; END IF;
 IF op.credential_binding IS NULL THEN UPDATE public.contact_invitation_operations SET credential_binding=p_binding WHERE id=op.id;
 ELSIF op.credential_binding<>p_binding THEN RAISE EXCEPTION 'REQUEST_MISMATCH'; END IF;
 RETURN result;
END $$;
CREATE FUNCTION public.contact_customer_account_begin_bound_v1(p_customer uuid,p_email text,p_binding text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; op public.contact_customer_account_operations%ROWTYPE;
BEGIN
 IF p_binding IS NULL OR p_binding !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'INVALID_REQUEST_BINDING'; END IF;
 result:=public.contact_customer_account_begin_v1(p_customer,p_email);
 SELECT * INTO op FROM public.contact_customer_account_operations WHERE customer_id=p_customer AND actor_id=auth.uid() AND email=lower(btrim(p_email)) AND status IN('pending','completed') ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'OPERATION_NOT_FOUND'; END IF;
 IF op.credential_binding IS NULL THEN UPDATE public.contact_customer_account_operations SET credential_binding=p_binding WHERE id=op.id;
 ELSIF op.credential_binding<>p_binding THEN RAISE EXCEPTION 'REQUEST_MISMATCH'; END IF;
 RETURN result;
END $$;
-- Binding is internal to trusted Edge handlers; the older primitives remain
-- available to trusted service code for staged compatibility, not browsers.
REVOKE ALL ON FUNCTION public.contact_invitation_begin_bound_v1(text,text,text),public.contact_customer_account_begin_bound_v1(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_invitation_begin_bound_v1(text,text,text) TO service_role;
-- Customer creation requires the actor's authenticated session and mode.
GRANT EXECUTE ON FUNCTION public.contact_customer_account_begin_bound_v1(uuid,text,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.contact_customer_account_begin_v1(uuid,text) FROM authenticated;
CREATE OR REPLACE FUNCTION public.contact_customer_account_operations_v1(p_page integer DEFAULT 1,p_page_size integer DEFAULT 25) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE r jsonb; BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.contact_customer_account_operations),'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC,t.id) FROM (SELECT o.id,o.customer_id,o.contact_id,o.actor_id,o.email,o.status,o.auth_user_id,o.created_at,o.updated_at,(SELECT a.id FROM auth.users a WHERE lower(a.email)=o.email AND a.raw_app_meta_data->>'contact_customer_operation'=o.id::text LIMIT 1) AS pending_auth_user_id FROM public.contact_customer_account_operations o ORDER BY o.created_at DESC,o.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO r; RETURN r;
END $$;
COMMIT;
