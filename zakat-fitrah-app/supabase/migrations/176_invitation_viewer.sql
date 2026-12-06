BEGIN;
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='public.user_invitations'::regclass AND contype='c' AND pg_get_constraintdef(oid) ~* '\mrole\M' LOOP
  EXECUTE format('ALTER TABLE public.user_invitations DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE public.user_invitations ADD CONSTRAINT user_invitations_role_supported CHECK(role IN('admin','petugas','viewer'));
CREATE OR REPLACE FUNCTION public.contact_invitation_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.contact_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=NEW.contact_id AND active) THEN RAISE EXCEPTION 'INACTIVE_OR_MISSING_CONTACT'; END IF;
  IF NEW.email IS NULL OR NEW.email<>lower(btrim(NEW.email)) OR NEW.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(NEW.email)>254 THEN RAISE EXCEPTION 'INVALID_EMAIL'; END IF;
  IF NEW.role NOT IN('admin','petugas','viewer') OR NEW.token_hash !~ '^[0-9a-f]{64}$' OR NEW.expires_at<=now() OR NEW.expires_at>now()+interval '24 hours 1 minute' OR NEW.used_at IS NOT NULL OR NEW.revoked_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=NEW.created_by AND role::text='admin' AND is_active) THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
 ELSE
  IF ROW(NEW.contact_id,NEW.email,NEW.role,NEW.token_hash,NEW.expires_at,NEW.created_by,NEW.created_at) IS DISTINCT FROM ROW(OLD.contact_id,OLD.email,OLD.role,OLD.token_hash,OLD.expires_at,OLD.created_by,OLD.created_at) THEN RAISE EXCEPTION 'IMMUTABLE_INVITATION'; END IF;
 END IF;
 RETURN NEW;
END $$;
COMMIT;
