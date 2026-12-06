BEGIN;

-- Keep the application profile aligned when an account is attached to a
-- different contact. This trigger only fires through protected server paths.
CREATE FUNCTION public.contact_account_link_profile_sync_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.active AND current_setting('contact.account_correction',true)='on' THEN
  UPDATE public.users u SET nama_lengkap=c.full_name,address=c.address,phone=c.phone,updated_at=now()
  FROM public.contacts c WHERE c.id=NEW.contact_id AND u.id=NEW.auth_user_id AND ROW(u.nama_lengkap,u.address,u.phone) IS DISTINCT FROM ROW(c.full_name,c.address,c.phone);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_account_link_profile_sync AFTER INSERT ON public.contact_account_links FOR EACH ROW EXECUTE FUNCTION public.contact_account_link_profile_sync_v1();

CREATE FUNCTION public.contact_correction_zakat_refs_internal_v1(p_contact uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH legacy AS (SELECT source_id::uuid id FROM public.contact_source_mappings WHERE contact_id=p_contact AND source_system='legacy' AND source_table='muzakki' AND status='linked'),
 refs AS (
  SELECT 'pembayaran'::text kind,id FROM public.pembayaran_zakat WHERE muzakki_id IN(SELECT id FROM legacy)
  UNION ALL SELECT 'pemasukan_uang',id FROM public.pemasukan_uang WHERE muzakki_id IN(SELECT id FROM legacy)
  UNION ALL SELECT 'pemasukan_beras',id FROM public.pemasukan_beras WHERE muzakki_id IN(SELECT id FROM legacy)
  UNION ALL SELECT 'distribusi',d.id FROM public.distribusi_zakat d JOIN public.mustahik m ON m.id=d.mustahik_id WHERE m.contact_id=p_contact
 ) SELECT jsonb_build_object('total',(SELECT count(*) FROM refs),'examples',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.kind,r.id) FROM (SELECT * FROM refs ORDER BY kind,id LIMIT 30) r),'[]'::jsonb));
$$;

CREATE FUNCTION public.contact_account_correction_preview_v1(p_user uuid,p_target uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE l public.contact_account_links%ROWTYPE; oldc public.contacts%ROWTYPE; newc public.contacts%ROWTYPE; result jsonb;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM public.contact_account_links WHERE auth_user_id=p_user AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'ACCOUNT_NOT_LINKED'; END IF;
 SELECT * INTO oldc FROM public.contacts WHERE id=l.contact_id;
 SELECT * INTO newc FROM public.contacts WHERE id=p_target AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 IF l.contact_id=p_target THEN RAISE EXCEPTION 'VALIDATION_ERROR: same_contact'; END IF;
 SELECT jsonb_build_object('user_id',p_user,'link_id',l.id,'old_contact',jsonb_build_object('id',oldc.id,'name',oldc.full_name,'version',oldc.version,'impact',public.contact_status_impact_v1(oldc.id)),
  'new_contact',jsonb_build_object('id',newc.id,'name',newc.full_name,'version',newc.version,'impact',public.contact_status_impact_v1(newc.id)),
  'documents',jsonb_build_object('old',(SELECT count(*) FROM public.zakat_document_versions d WHERE d.person_id IN(SELECT s.source_id::uuid FROM public.contact_source_mappings s WHERE s.contact_id=oldc.id AND s.status='linked' AND s.source_system='legacy' AND s.source_table='muzakki') OR (d.source_table='distribusi_zakat' AND d.person_id IN(SELECT id FROM public.mustahik WHERE contact_id=oldc.id))),
   'new',(SELECT count(*) FROM public.zakat_document_versions d WHERE d.person_id IN(SELECT s.source_id::uuid FROM public.contact_source_mappings s WHERE s.contact_id=newc.id AND s.status='linked' AND s.source_system='legacy' AND s.source_table='muzakki') OR (d.source_table='distribusi_zakat' AND d.person_id IN(SELECT id FROM public.mustahik WHERE contact_id=newc.id)))),
  'source_ids',jsonb_build_object('old',(SELECT COALESCE(jsonb_agg(s.source_id ORDER BY s.source_id),'[]'::jsonb) FROM public.contact_source_mappings s WHERE s.contact_id=oldc.id AND s.status='linked'), 'new',(SELECT COALESCE(jsonb_agg(s.source_id ORDER BY s.source_id),'[]'::jsonb) FROM public.contact_source_mappings s WHERE s.contact_id=newc.id AND s.status='linked')),
  'transaction_refs',jsonb_build_object('old',public.contact_correction_zakat_refs_internal_v1(oldc.id),'new',public.contact_correction_zakat_refs_internal_v1(newc.id)),
  'target_reserved',EXISTS(SELECT 1 FROM public.contact_account_links WHERE contact_id=newc.id AND active),
  'target_customer_conflict',EXISTS(SELECT 1 FROM public.loan_customers lc JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=lc.person_id::text AND s.status='linked' WHERE s.contact_id=newc.id AND lc.auth_user_id IS NOT NULL AND lc.auth_user_id<>p_user),
  'customer_conflict',EXISTS(SELECT 1 FROM public.loan_customers lc LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=lc.person_id::text AND s.status='linked' WHERE lc.auth_user_id=p_user AND s.contact_id IS DISTINCT FROM newc.id),
  'note','Hanya tautan akun dan identitas profil akun yang berubah. Transaksi, dokumen dan hubungan keluarga tetap pada sumber masing-masing.') INTO result;
 RETURN result||jsonb_build_object('version',md5(result::text));
END $$;

CREATE FUNCTION public.contact_account_correct_v1(p_request uuid,p_user uuid,p_target uuid,p_expected text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE r jsonb; preview jsonb; l public.contact_account_links%ROWTYPE; newlink public.contact_account_links%ROWTYPE; previous_flag text;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 r:=public.contact_operation_begin('account_correction',p_request,jsonb_build_object('user',p_user,'target',p_target,'expected',p_expected,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_user IS NULL OR p_target IS NULL OR p_expected IS NULL OR COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: correction'; END IF;
 SELECT * INTO l FROM public.contact_account_links WHERE auth_user_id=p_user AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ACCOUNT_NOT_LINKED'; END IF;
 PERFORM 1 FROM public.contacts WHERE id IN(l.contact_id,p_target) ORDER BY id FOR UPDATE;
 preview:=public.contact_account_correction_preview_v1(p_user,p_target);
 IF preview->>'version'<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF (preview->>'target_reserved')::boolean OR (preview->>'target_customer_conflict')::boolean THEN RAISE EXCEPTION 'ACCOUNT_OR_CONTACT_ALREADY_LINKED'; END IF;
 IF (preview->>'customer_conflict')::boolean THEN RAISE EXCEPTION 'CUSTOMER_CONTACT_MISMATCH'; END IF;
 IF EXISTS(SELECT 1 FROM public.contact_invitation_operations WHERE contact_id IN(l.contact_id,p_target) AND status='pending') OR EXISTS(SELECT 1 FROM public.contact_customer_account_operations WHERE contact_id IN(l.contact_id,p_target) AND status='pending') THEN RAISE EXCEPTION 'ACCOUNT_OPERATION_PENDING'; END IF;
 UPDATE public.contact_account_links SET active=false,ended_by=auth.uid(),ended_at=now(),ended_reason=btrim(p_reason) WHERE id=l.id;
 previous_flag:=current_setting('contact.account_correction',true);
 PERFORM set_config('contact.account_correction','on',true);
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(p_user,p_target,auth.uid(),btrim(p_reason)) RETURNING * INTO newlink;
 PERFORM set_config('contact.account_correction',COALESCE(previous_flag,''),true);
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'account_link_corrected',l.contact_id,'account_correction_v1',btrim(p_reason),jsonb_build_object('user_id',p_user,'old_link_id',l.id,'contact_id',l.contact_id),jsonb_build_object('user_id',p_user,'new_link_id',newlink.id,'contact_id',p_target,'preview',preview));
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'account_link_corrected',p_target,'account_correction_v1',btrim(p_reason),jsonb_build_object('user_id',p_user,'old_contact_id',l.contact_id),jsonb_build_object('user_id',p_user,'new_link_id',newlink.id));
 RETURN public.contact_operation_finish('account_correction',p_request,jsonb_build_object('user_id',p_user,'old_contact_id',l.contact_id,'new_contact_id',p_target,'link_id',newlink.id));
END $$;
REVOKE ALL ON FUNCTION public.contact_account_link_profile_sync_v1(),public.contact_correction_zakat_refs_internal_v1(uuid),public.contact_account_correction_preview_v1(uuid,uuid),public.contact_account_correct_v1(uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_account_correction_preview_v1(uuid,uuid),public.contact_account_correct_v1(uuid,uuid,uuid,text,text) TO authenticated;
COMMIT;
