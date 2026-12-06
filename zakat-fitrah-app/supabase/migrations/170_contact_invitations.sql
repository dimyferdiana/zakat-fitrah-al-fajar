BEGIN;
ALTER TABLE public.user_invitations ADD COLUMN contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT;
CREATE INDEX user_invitations_contact_idx ON public.user_invitations(contact_id);

-- Old invitations remain readable and revocable. Every new invitation must
-- contain an active contact, normalized email, supported role and expiry.
CREATE FUNCTION public.contact_invitation_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.contact_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=NEW.contact_id AND active) THEN RAISE EXCEPTION 'INACTIVE_OR_MISSING_CONTACT'; END IF;
  IF NEW.email IS NULL OR NEW.email<>lower(btrim(NEW.email)) OR NEW.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(NEW.email)>254 THEN RAISE EXCEPTION 'INVALID_EMAIL'; END IF;
  IF NEW.role NOT IN('admin','petugas') OR NEW.token_hash !~ '^[0-9a-f]{64}$' OR NEW.expires_at<=now() OR NEW.expires_at>now()+interval '24 hours 1 minute' OR NEW.used_at IS NOT NULL OR NEW.revoked_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=NEW.created_by AND role::text='admin' AND is_active) THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
 ELSE
  IF ROW(NEW.contact_id,NEW.email,NEW.role,NEW.token_hash,NEW.expires_at,NEW.created_by,NEW.created_at) IS DISTINCT FROM ROW(OLD.contact_id,OLD.email,OLD.role,OLD.token_hash,OLD.expires_at,OLD.created_by,OLD.created_at) THEN RAISE EXCEPTION 'IMMUTABLE_INVITATION'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_invitation_guard BEFORE INSERT OR UPDATE ON public.user_invitations FOR EACH ROW EXECUTE FUNCTION public.contact_invitation_guard_v1();

CREATE FUNCTION public.contact_invitation_create_v1(p_contact uuid,p_email text,p_role text,p_token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; normalized text:=lower(btrim(p_email));
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.contacts WHERE id=p_contact AND active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_OR_MISSING_CONTACT'; END IF;
 IF EXISTS(SELECT 1 FROM public.users WHERE lower(email)=normalized AND is_active) THEN RAISE EXCEPTION 'ACCOUNT_ALREADY_EXISTS'; END IF;
 INSERT INTO public.user_invitations(contact_id,email,role,token_hash,expires_at,created_by)
 VALUES(p_contact,normalized,p_role,p_token_hash,now()+interval '24 hours',auth.uid())
 RETURNING jsonb_build_object('id',id,'contact_id',contact_id,'email',email,'role',role,'expires_at',expires_at,'created_by',created_by) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.contact_invitation_revoke_v1(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 UPDATE public.user_invitations SET revoked_at=now() WHERE id=p_id AND revoked_at IS NULL AND used_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVITATION_NOT_AVAILABLE'; END IF;
END $$;

-- Existing permissive policies are replaced so a staff account in customer
-- mode does not gain account-management access.
DO $$ DECLARE p record; BEGIN
 FOR p IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='user_invitations' LOOP
  EXECUTE format('DROP POLICY %I ON public.user_invitations',p.policyname);
 END LOOP;
END $$;
CREATE POLICY contact_invitation_select_admin ON public.user_invitations FOR SELECT TO authenticated USING(public.loan_is_admin());
REVOKE INSERT,UPDATE,DELETE ON public.user_invitations FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.contact_invitation_guard_v1(),public.contact_invitation_create_v1(uuid,text,text,text),public.contact_invitation_revoke_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_invitation_create_v1(uuid,text,text,text),public.contact_invitation_revoke_v1(uuid) TO authenticated;
COMMIT;
