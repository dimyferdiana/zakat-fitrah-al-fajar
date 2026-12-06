BEGIN;
CREATE TABLE public.contact_staff_recovery (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id), operation_id uuid NOT NULL, actor_id uuid NOT NULL REFERENCES auth.users(id),
 kind text NOT NULL CHECK(kind IN('email','password')), status text NOT NULL CHECK(status IN('pending','failed','completed')),
 new_email text, updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.contact_staff_recovery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_staff_recovery FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.loan_session_valid() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=auth.uid() AND s.id::text=auth.jwt()->>'session_id' AND (s.not_after IS NULL OR s.not_after>now()))
 AND NOT EXISTS(SELECT 1 FROM public.users WHERE id=auth.uid() AND NOT is_active)
 AND NOT EXISTS(SELECT 1 FROM public.loan_customers WHERE auth_user_id=auth.uid() AND access_paused)
 AND NOT EXISTS(SELECT 1 FROM public.contact_staff_recovery WHERE user_id=auth.uid() AND status IN('pending','failed'));
$$;
CREATE FUNCTION public.contact_staff_recovery_begin_v1(p_user uuid,p_operation uuid,p_kind text,p_email text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE u public.users%ROWTYPE; old public.contact_staff_recovery%ROWTYPE; email_normal text:=lower(btrim(p_email));
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_user IS NULL OR p_user=auth.uid() OR p_operation IS NULL OR p_kind NOT IN('email','password') OR (p_kind='email' AND (email_normal IS NULL OR length(email_normal)>254 OR email_normal !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')) OR (p_kind='password' AND p_email IS NOT NULL) THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT * INTO u FROM public.users WHERE id=p_user AND is_active FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'ACCOUNT_NOT_ACTIVE'; END IF;
 IF EXISTS(SELECT 1 FROM public.loan_customers WHERE auth_user_id=p_user) THEN RAISE EXCEPTION 'CUSTOMER_RECOVERY_REQUIRED'; END IF;
 SELECT * INTO old FROM public.contact_staff_recovery WHERE user_id=p_user FOR UPDATE;
 IF old.status='pending' AND (old.operation_id<>p_operation OR old.actor_id<>auth.uid() OR old.kind<>p_kind OR old.new_email IS DISTINCT FROM email_normal) THEN RAISE EXCEPTION 'RECOVERY_PENDING'; END IF;
 IF old.status='pending' THEN RETURN p_user; END IF;
 INSERT INTO public.contact_staff_recovery(user_id,operation_id,actor_id,kind,status,new_email) VALUES(p_user,p_operation,auth.uid(),p_kind,'pending',email_normal)
 ON CONFLICT(user_id) DO UPDATE SET operation_id=EXCLUDED.operation_id,actor_id=EXCLUDED.actor_id,kind=EXCLUDED.kind,status='pending',new_email=EXCLUDED.new_email,updated_at=now();
 DELETE FROM auth.sessions WHERE user_id=p_user;
 INSERT INTO public.loan_audit(actor_id,action,details) VALUES(auth.uid(),'staff_recovery_started',jsonb_build_object('user_id',p_user,'operation',p_operation,'kind',p_kind));
 RETURN p_user;
END $$;
CREATE FUNCTION public.contact_staff_recovery_finish_v1(p_user uuid,p_operation uuid,p_success boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE op public.contact_staff_recovery%ROWTYPE; actual_email text;
BEGIN
 IF p_success IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT * INTO op FROM public.contact_staff_recovery WHERE user_id=p_user AND operation_id=p_operation AND status='pending' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RECOVERY_NOT_PENDING'; END IF;
 PERFORM 1 FROM public.users WHERE id=op.actor_id AND is_active AND role::text='admin' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RECOVERY_ADMIN_NO_LONGER_ACTIVE'; END IF;
 SELECT email INTO actual_email FROM auth.users WHERE id=p_user FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'ACCOUNT_NOT_FOUND'; END IF;
 IF p_success AND op.kind='email' AND lower(actual_email) IS DISTINCT FROM op.new_email THEN RAISE EXCEPTION 'AUTH_EMAIL_NOT_UPDATED'; END IF;
 DELETE FROM auth.sessions WHERE user_id=p_user;
 IF p_success AND op.kind='email' THEN UPDATE public.users SET email=actual_email,updated_at=now() WHERE id=p_user; END IF;
 UPDATE public.contact_staff_recovery SET status=CASE WHEN p_success THEN 'completed' ELSE 'failed' END,updated_at=now() WHERE user_id=p_user;
 INSERT INTO public.loan_audit(actor_id,action,details) VALUES(op.actor_id,CASE WHEN p_success THEN 'staff_recovery_completed' ELSE 'staff_recovery_failed' END,jsonb_build_object('user_id',p_user,'operation',p_operation,'kind',op.kind));
END $$;
CREATE FUNCTION public.contact_guard_staff_email_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF OLD.email IS DISTINCT FROM NEW.email AND EXISTS(SELECT 1 FROM public.users WHERE id=NEW.id) AND NOT EXISTS(SELECT 1 FROM public.contact_staff_recovery WHERE user_id=NEW.id AND kind='email' AND status='pending') AND NOT EXISTS(SELECT 1 FROM public.loan_customers WHERE auth_user_id=NEW.id AND access_paused AND recovery_state='pending') THEN RAISE EXCEPTION 'ADMIN_RECOVERY_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_guard_staff_email BEFORE UPDATE OF email ON auth.users FOR EACH ROW EXECUTE FUNCTION public.contact_guard_staff_email_v1();
CREATE FUNCTION public.contact_staff_recovery_status_v1(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('status',status,'operation_id',operation_id,'kind',kind,'actor_id',actor_id,'updated_at',updated_at) INTO r FROM public.contact_staff_recovery WHERE user_id=p_user;
 RETURN COALESCE(r,'null'::jsonb);
END $$;
CREATE FUNCTION public.contact_staff_recovery_abort_v1(p_user uuid,p_operation uuid,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 UPDATE public.contact_staff_recovery SET status='failed',updated_at=now() WHERE user_id=p_user AND operation_id=p_operation AND status='pending';
 IF NOT FOUND THEN RAISE EXCEPTION 'RECOVERY_NOT_PENDING'; END IF;
 INSERT INTO public.loan_audit(actor_id,action,details) VALUES(auth.uid(),'staff_recovery_reviewed',jsonb_build_object('user_id',p_user,'operation',p_operation,'reason',btrim(p_reason)));
END $$;
REVOKE ALL ON FUNCTION public.contact_staff_recovery_begin_v1(uuid,uuid,text,text),public.contact_staff_recovery_finish_v1(uuid,uuid,boolean),public.contact_guard_staff_email_v1(),public.contact_staff_recovery_status_v1(uuid),public.contact_staff_recovery_abort_v1(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_staff_recovery_begin_v1(uuid,uuid,text,text),public.contact_staff_recovery_status_v1(uuid),public.contact_staff_recovery_abort_v1(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.contact_staff_recovery_finish_v1(uuid,uuid,boolean) TO service_role;
COMMIT;
