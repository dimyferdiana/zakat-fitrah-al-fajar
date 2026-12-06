BEGIN;
CREATE TABLE public.contact_customer_account_operations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES public.loan_customers(id),
 contact_id uuid NOT NULL REFERENCES public.contacts(id), actor_id uuid NOT NULL REFERENCES auth.users(id),
 email text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','completed','needs_review')),
 auth_user_id uuid REFERENCES auth.users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contact_customer_operation_customer_pending ON public.contact_customer_account_operations(customer_id) WHERE status='pending';
CREATE UNIQUE INDEX contact_customer_operation_contact_pending ON public.contact_customer_account_operations(contact_id) WHERE status='pending';
ALTER TABLE public.contact_customer_account_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_customer_account_operations FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.contact_invitation_customer_reservation_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM 1 FROM public.contacts WHERE id=NEW.contact_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.contact_customer_account_operations WHERE contact_id=NEW.contact_id AND status='pending') THEN RAISE EXCEPTION 'CONTACT_OPERATION_PENDING'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_invitation_customer_reservation BEFORE INSERT ON public.contact_invitation_operations FOR EACH ROW EXECUTE FUNCTION public.contact_invitation_customer_reservation_guard();

CREATE FUNCTION public.contact_customer_account_begin_v1(p_customer uuid,p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE c public.loan_customers%ROWTYPE; contact uuid; op public.contact_customer_account_operations%ROWTYPE; u uuid; email_normal text:=lower(btrim(p_email));
BEGIN
 IF NOT public.loan_is_admin() OR NOT public.loan_customer_creation_enabled() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.users WHERE id=auth.uid() AND is_active AND role::text='admin' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF email_normal IS NULL OR length(email_normal)>254 OR email_normal !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'INVALID_EMAIL'; END IF;
 SELECT * INTO c FROM public.loan_customers WHERE id=p_customer AND is_active FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'CUSTOMER_NOT_ACTIVE'; END IF;
 SELECT s.contact_id INTO contact FROM public.contact_source_mappings s JOIN public.muzakki m ON m.id=c.person_id
 WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=c.person_id::text AND s.status='linked' AND m.aktif AND m.jenis_identitas='individu' AND m.identitas_terverifikasi FOR SHARE OF s,m;
 PERFORM 1 FROM public.contacts WHERE id=contact AND active FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'CONTACT_REVIEW_REQUIRED'; END IF;
 SELECT * INTO op FROM public.contact_customer_account_operations WHERE customer_id=c.id AND status='pending' FOR UPDATE;
 IF op.id IS NOT NULL AND (op.actor_id<>auth.uid() OR op.email<>email_normal OR op.contact_id<>contact) THEN RAISE EXCEPTION 'CUSTOMER_OPERATION_PENDING'; END IF;
 IF c.auth_user_id IS NOT NULL THEN
  SELECT * INTO op FROM public.contact_customer_account_operations WHERE customer_id=c.id AND actor_id=auth.uid() AND email=email_normal AND status='completed' AND auth_user_id=c.auth_user_id ORDER BY created_at DESC LIMIT 1;
  IF op.id IS NOT NULL AND op.contact_id=contact AND EXISTS(SELECT 1 FROM public.contact_account_links WHERE active AND contact_id=contact AND auth_user_id=c.auth_user_id) THEN RETURN jsonb_build_object('status','completed','user_id',op.auth_user_id); END IF;
  RAISE EXCEPTION 'CUSTOMER_ALREADY_LINKED';
 END IF;
 IF EXISTS(SELECT 1 FROM public.contact_account_links WHERE contact_id=contact AND active) OR EXISTS(SELECT 1 FROM public.contact_invitation_operations WHERE contact_id=contact AND status='pending') THEN RAISE EXCEPTION 'CONTACT_HAS_ACCOUNT_OR_PENDING'; END IF;
 IF op.id IS NULL THEN
  IF EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=email_normal) THEN RAISE EXCEPTION 'ACCOUNT_ALREADY_EXISTS'; END IF;
  INSERT INTO public.contact_customer_account_operations(customer_id,contact_id,actor_id,email) VALUES(c.id,contact,auth.uid(),email_normal) RETURNING * INTO op;
 END IF;
 SELECT id INTO u FROM auth.users WHERE lower(email)=email_normal AND raw_app_meta_data->>'contact_customer_operation'=op.id::text;
 IF u IS NULL AND EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=email_normal) THEN RAISE EXCEPTION 'ACCOUNT_ALREADY_EXISTS'; END IF;
 RETURN jsonb_build_object('status',CASE WHEN u IS NULL THEN 'pending' ELSE 'auth_created' END,'operation_id',op.id,'user_id',u);
END $$;

CREATE FUNCTION public.contact_customer_account_finish_v1(p_operation uuid,p_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE op public.contact_customer_account_operations%ROWTYPE; c public.loan_customers%ROWTYPE; current_contact uuid;
BEGIN
 IF NOT public.loan_is_admin() OR NOT public.loan_customer_creation_enabled() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.users WHERE id=auth.uid() AND is_active AND role::text='admin' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO c FROM public.loan_customers WHERE id=(SELECT customer_id FROM public.contact_customer_account_operations WHERE id=p_operation) AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CUSTOMER_NOT_ACTIVE'; END IF;
 SELECT * INTO op FROM public.contact_customer_account_operations WHERE id=p_operation AND actor_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'OPERATION_NOT_FOUND'; END IF;
 IF op.status='completed' THEN RETURN jsonb_build_object('status','completed','user_id',op.auth_user_id); END IF;
 SELECT s.contact_id INTO current_contact FROM public.contact_source_mappings s JOIN public.muzakki m ON m.id=c.person_id WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=c.person_id::text AND s.status='linked' AND m.aktif AND m.jenis_identitas='individu' AND m.identitas_terverifikasi FOR SHARE OF s,m;
 PERFORM 1 FROM public.contacts WHERE id=current_contact AND active FOR UPDATE;
 IF NOT FOUND OR current_contact IS DISTINCT FROM op.contact_id OR op.status<>'pending' OR c.auth_user_id IS NOT NULL THEN RAISE EXCEPTION 'CUSTOMER_CONTACT_CHANGED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user AND lower(email)=op.email AND raw_app_meta_data->>'contact_customer_operation'=op.id::text) THEN RAISE EXCEPTION 'AUTH_OPERATION_MISMATCH'; END IF;
 IF EXISTS(SELECT 1 FROM public.contact_account_links WHERE active AND (contact_id=op.contact_id OR auth_user_id=p_user)) THEN RAISE EXCEPTION 'ACCOUNT_OR_CONTACT_CONFLICT'; END IF;
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(p_user,op.contact_id,auth.uid(),'Pembuatan akun nasabah');
 PERFORM public.loan_link_customer_account(c.id,p_user);
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'customer_account_created',op.contact_id,'customer_account_v1','Pembuatan akun nasabah',jsonb_build_object('operation_id',op.id,'customer_id',c.id,'auth_user_id',p_user));
 UPDATE public.contact_customer_account_operations SET status='completed',auth_user_id=p_user,updated_at=now() WHERE id=op.id;
 RETURN jsonb_build_object('status','completed','user_id',p_user);
END $$;

CREATE FUNCTION public.contact_customer_account_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.auth_user_id IS NOT NULL AND (TG_OP='INSERT' OR ROW(NEW.auth_user_id,NEW.person_id) IS DISTINCT FROM ROW(OLD.auth_user_id,OLD.person_id)) AND NOT EXISTS(
  SELECT 1 FROM public.contact_source_mappings s JOIN public.contacts ct ON ct.id=s.contact_id AND ct.active
  JOIN public.contact_account_links l ON l.contact_id=ct.id AND l.auth_user_id=NEW.auth_user_id AND l.active
  WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=NEW.person_id::text AND s.status='linked'
 ) THEN RAISE EXCEPTION 'CUSTOMER_CONTACT_LINK_REQUIRED'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_customer_account_guard BEFORE INSERT OR UPDATE OF auth_user_id,person_id ON public.loan_customers FOR EACH ROW EXECUTE FUNCTION public.contact_customer_account_guard();
CREATE FUNCTION public.contact_customer_account_operations_v1(p_page integer DEFAULT 1,p_page_size integer DEFAULT 25) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE r jsonb; BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.contact_customer_account_operations),'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC,t.id) FROM (SELECT o.*,(SELECT a.id FROM auth.users a WHERE lower(a.email)=o.email AND a.raw_app_meta_data->>'contact_customer_operation'=o.id::text LIMIT 1) AS pending_auth_user_id FROM public.contact_customer_account_operations o ORDER BY o.created_at DESC,o.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO r; RETURN r;
END $$;
CREATE FUNCTION public.contact_customer_account_review_v1(p_operation uuid,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.loan_customers%ROWTYPE; o public.contact_customer_account_operations%ROWTYPE;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 SELECT * INTO c FROM public.loan_customers WHERE id=(SELECT customer_id FROM public.contact_customer_account_operations WHERE id=p_operation) FOR UPDATE;
 SELECT * INTO o FROM public.contact_customer_account_operations WHERE id=p_operation FOR UPDATE;
 IF NOT FOUND OR o.status<>'pending' THEN RAISE EXCEPTION 'OPERATION_NOT_PENDING'; END IF;
 UPDATE public.contact_customer_account_operations SET status='needs_review',updated_at=now() WHERE id=o.id;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'customer_account_review',o.contact_id,'customer_account_v1',p_reason,jsonb_build_object('operation_id',o.id,'customer_id',o.customer_id,'status','needs_review'));
END $$;
REVOKE ALL ON FUNCTION public.contact_invitation_customer_reservation_guard(),public.contact_customer_account_begin_v1(uuid,text),public.contact_customer_account_finish_v1(uuid,uuid),public.contact_customer_account_guard(),public.contact_customer_account_operations_v1(integer,integer),public.contact_customer_account_review_v1(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_customer_account_begin_v1(uuid,text),public.contact_customer_account_finish_v1(uuid,uuid),public.contact_customer_account_operations_v1(integer,integer),public.contact_customer_account_review_v1(uuid,text) TO authenticated;
COMMIT;
