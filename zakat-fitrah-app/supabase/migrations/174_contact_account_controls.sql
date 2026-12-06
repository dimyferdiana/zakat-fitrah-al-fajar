BEGIN;
ALTER TABLE public.contact_account_links ADD COLUMN ended_reason text;

CREATE FUNCTION public.contact_profile_identity_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.contacts%ROWTYPE;
BEGIN
 IF ROW(NEW.nama_lengkap,NEW.address,NEW.phone) IS DISTINCT FROM ROW(OLD.nama_lengkap,OLD.address,OLD.phone) THEN
  SELECT ct.* INTO c FROM public.contact_account_links l JOIN public.contacts ct ON ct.id=l.contact_id WHERE l.auth_user_id=NEW.id AND l.active;
  IF FOUND AND NOT (pg_trigger_depth()>1 AND ROW(NEW.nama_lengkap,NEW.address,NEW.phone) IS NOT DISTINCT FROM ROW(c.full_name,c.address,c.phone)) THEN
   RAISE EXCEPTION 'IDENTITY_MANAGED_BY_CONTACT' USING ERRCODE='42501';
  END IF;
 END IF;
 IF NEW.email IS DISTINCT FROM OLD.email AND NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=NEW.id AND lower(a.email)=lower(NEW.email)) THEN RAISE EXCEPTION 'EMAIL_MUST_MATCH_AUTH' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_profile_identity_guard BEFORE UPDATE OF nama_lengkap,address,phone,email ON public.users FOR EACH ROW EXECUTE FUNCTION public.contact_profile_identity_guard_v1();
CREATE FUNCTION public.contact_profile_sync_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF ROW(NEW.full_name,NEW.address,NEW.phone) IS DISTINCT FROM ROW(OLD.full_name,OLD.address,OLD.phone) THEN
  UPDATE public.users u SET nama_lengkap=NEW.full_name,address=NEW.address,phone=NEW.phone,updated_at=now()
  FROM public.contact_account_links l WHERE l.contact_id=NEW.id AND l.active AND u.id=l.auth_user_id
   AND ROW(u.nama_lengkap,u.address,u.phone) IS DISTINCT FROM ROW(NEW.full_name,NEW.address,NEW.phone);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_profile_sync AFTER UPDATE OF full_name,address,phone ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.contact_profile_sync_v1();
CREATE FUNCTION public.contact_account_self_v1() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; BEGIN
 IF NOT public.loan_has_active_legacy_profile() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('contact_id',c.id,'active',c.active,'full_name',c.full_name,'address',c.address,'phone',c.phone) INTO r FROM public.contact_account_links l JOIN public.contacts c ON c.id=l.contact_id WHERE l.auth_user_id=auth.uid() AND l.active;
 RETURN COALESCE(r,'null'::jsonb);
END $$;
CREATE FUNCTION public.contact_staff_list_v1() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC,t.id),'[]'::jsonb) INTO r FROM (
  SELECT u.id,u.email,COALESCE(c.full_name,u.nama_lengkap) AS nama_lengkap,u.role,u.is_active,u.created_at,u.updated_at,c.id AS contact_id
  FROM public.users u LEFT JOIN public.contact_account_links l ON l.auth_user_id=u.id AND l.active LEFT JOIN public.contacts c ON c.id=l.contact_id
 ) t; RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.contact_status_impact_v1(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; BEGIN
 PERFORM public.contact_require_staff(); IF NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_id) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 WITH legacy AS (SELECT source_id::uuid AS id FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND contact_id=p_id AND status='linked')
 SELECT jsonb_build_object('family',(SELECT count(*) FROM public.contact_family_relationships WHERE active AND (contact_id=p_id OR related_contact_id=p_id)),
 'legacy_sources',(SELECT count(*) FROM legacy),'mustahik',(SELECT count(*) FROM public.mustahik WHERE contact_id=p_id OR orang_id IN(SELECT id FROM legacy)),
 'zakat',(SELECT count(*) FROM public.pembayaran_zakat WHERE muzakki_id IN(SELECT id FROM legacy)),
 'qurban_shares',(SELECT count(*) FROM public.qurban_shares WHERE muzakki_id IN(SELECT id FROM legacy)),
 'loan_customers',(SELECT count(*) FROM public.loan_customers WHERE person_id IN(SELECT id FROM legacy)),
 'linked_accounts',(SELECT count(*) FROM (SELECT auth_user_id FROM public.contact_account_links WHERE contact_id=p_id AND active UNION SELECT auth_user_id FROM public.loan_customers WHERE person_id IN(SELECT id FROM legacy) AND auth_user_id IS NOT NULL) a),
 'note','Kontak nonaktif tidak dapat dipilih untuk hubungan atau transaksi baru pada alur yang sudah terintegrasi. Riwayat tetap tersedia; status program dan akses akun tidak berubah otomatis.') INTO r; RETURN r;
END $$;

CREATE FUNCTION public.contact_account_link_guard_audit_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE who uuid; before_data jsonb; after_data jsonb;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'ACCOUNT_LINK_DELETE_NOT_ALLOWED'; END IF;
 IF TG_OP='INSERT' AND (NOT NEW.active OR NEW.ended_reason IS NOT NULL) THEN RAISE EXCEPTION 'ACCOUNT_LINK_CHANGE_NOT_ALLOWED'; END IF;
 IF TG_OP='UPDATE' AND (ROW(NEW.auth_user_id,NEW.contact_id,NEW.created_by,NEW.created_at,NEW.reason) IS DISTINCT FROM ROW(OLD.auth_user_id,OLD.contact_id,OLD.created_by,OLD.created_at,OLD.reason) OR NOT OLD.active OR NEW.active OR NEW.ended_at IS NULL OR NEW.ended_by IS NULL OR COALESCE(length(btrim(NEW.ended_reason)),0)=0) THEN RAISE EXCEPTION 'ACCOUNT_LINK_CHANGE_NOT_ALLOWED'; END IF;
 who:=COALESCE(auth.uid(),CASE WHEN TG_OP='UPDATE' THEN NEW.ended_by ELSE NEW.created_by END);
 before_data:=CASE WHEN TG_OP='UPDATE' THEN jsonb_build_object('auth_user_id',OLD.auth_user_id,'link_id',OLD.id,'active',OLD.active) ELSE NULL END;
 after_data:=jsonb_build_object('auth_user_id',NEW.auth_user_id,'link_id',NEW.id,'active',NEW.active,'actor_source',CASE WHEN auth.uid() IS NULL THEN 'system' ELSE 'session' END);
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(who,CASE WHEN TG_OP='INSERT' THEN 'account_link_created' ELSE 'account_link_ended' END,NEW.contact_id,'account_link',CASE WHEN TG_OP='INSERT' THEN NEW.reason ELSE NEW.ended_reason END,before_data,after_data);
 RETURN NEW;
END $$;
CREATE TRIGGER contact_account_link_guard_audit BEFORE INSERT OR UPDATE OR DELETE ON public.contact_account_links FOR EACH ROW EXECUTE FUNCTION public.contact_account_link_guard_audit_v1();

CREATE FUNCTION public.contact_revoke_disabled_staff_sessions_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
BEGIN
 IF OLD.is_active AND NOT NEW.is_active THEN DELETE FROM auth.sessions WHERE user_id=NEW.id; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_revoke_disabled_staff_sessions AFTER UPDATE OF is_active ON public.users FOR EACH ROW EXECUTE FUNCTION public.contact_revoke_disabled_staff_sessions_v1();
REVOKE ALL ON FUNCTION public.contact_profile_identity_guard_v1(),public.contact_profile_sync_v1(),public.contact_account_self_v1(),public.contact_staff_list_v1(),public.contact_account_link_guard_audit_v1(),public.contact_revoke_disabled_staff_sessions_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_account_self_v1(),public.contact_staff_list_v1() TO authenticated;
COMMIT;
