BEGIN;
CREATE FUNCTION public.contact_source_correction_preview_v1(p_source uuid,p_target uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE mapping public.contact_source_mappings%ROWTYPE; target public.contacts%ROWTYPE; person public.muzakki%ROWTYPE; result jsonb;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO mapping FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=p_source::text AND status='linked';
 IF NOT FOUND THEN RAISE EXCEPTION 'SOURCE_NOT_LINKED'; END IF;
 SELECT * INTO person FROM public.muzakki WHERE id=p_source;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 SELECT * INTO target FROM public.contacts WHERE id=p_target AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 IF mapping.contact_id=p_target THEN RAISE EXCEPTION 'VALIDATION_ERROR: same_contact'; END IF;
 result:=jsonb_build_object('mapping',to_jsonb(mapping),'source_version',md5(to_jsonb(person)::text),'source_active',person.aktif,'source_name',person.nama_kk,'target_name',target.full_name,'source_has_nik',person.nik IS NOT NULL,'target_has_nik',target.nik IS NOT NULL,'old_contact',public.contact_correction_impact_internal_v1(mapping.contact_id),'new_contact',public.contact_correction_impact_internal_v1(p_target),
  'target_source_conflict',EXISTS(SELECT 1 FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.status='linked' AND s.contact_id=p_target),
  'target_mustahik_conflict',EXISTS(SELECT 1 FROM public.mustahik m WHERE m.contact_id=p_target) AND EXISTS(SELECT 1 FROM public.mustahik m WHERE m.orang_id=p_source AND m.contact_id=mapping.contact_id),
  'target_muzakki_conflict',EXISTS(SELECT 1 FROM public.zakat_muzakki_contacts z WHERE z.contact_id=p_target) AND EXISTS(SELECT 1 FROM public.zakat_muzakki_contacts z WHERE z.muzakki_id=p_source),
  'inconsistent_mustahik',EXISTS(SELECT 1 FROM public.mustahik m WHERE m.orang_id=p_source AND m.contact_id IS NOT NULL AND m.contact_id<>mapping.contact_id),
  'account_count',(SELECT count(*) FROM public.contact_account_links WHERE contact_id IN(mapping.contact_id,p_target) AND active),
  'loan_count',(SELECT count(*) FROM public.loan_customers WHERE person_id=p_source),
  'guarantor_loan_count',(SELECT count(*) FROM public.loans WHERE guarantor_id=p_source),
  'qurban_count',(SELECT count(*) FROM public.qurban_shares WHERE muzakki_id=p_source),
  'loan_document_count',(SELECT count(*) FROM public.loan_documents d JOIN public.loans l ON l.id=d.loan_id JOIN public.loan_customers lc ON lc.id=l.customer_id WHERE lc.person_id=p_source OR l.guarantor_id=p_source),
  'loan_document_ids',(SELECT COALESCE(jsonb_agg(t.id ORDER BY t.id),'[]'::jsonb) FROM (SELECT d.id FROM public.loan_documents d JOIN public.loans l ON l.id=d.loan_id JOIN public.loan_customers lc ON lc.id=l.customer_id WHERE lc.person_id=p_source OR l.guarantor_id=p_source ORDER BY d.id LIMIT 30) t),
  'qurban_share_ids',(SELECT COALESCE(jsonb_agg(t.id ORDER BY t.id),'[]'::jsonb) FROM (SELECT q.id FROM public.qurban_shares q WHERE q.muzakki_id=p_source ORDER BY q.id LIMIT 30) t),
  'mustahik_ids',(SELECT COALESCE(jsonb_agg(t.id ORDER BY t.id),'[]'::jsonb) FROM (SELECT m.id FROM public.mustahik m WHERE m.orang_id=p_source ORDER BY m.id LIMIT 30) t),
  'account_transfer',(SELECT l.auth_user_id FROM public.contact_account_links l WHERE l.contact_id=mapping.contact_id AND l.active AND EXISTS(SELECT 1 FROM public.loan_customers lc WHERE lc.person_id=p_source AND lc.auth_user_id=l.auth_user_id)),
  'account_conflict',EXISTS(SELECT 1 FROM public.contact_account_links l WHERE l.contact_id=p_target AND l.active) OR EXISTS(SELECT 1 FROM public.contact_account_links l WHERE l.contact_id=mapping.contact_id AND l.active AND NOT EXISTS(SELECT 1 FROM public.loan_customers lc WHERE lc.person_id=p_source AND lc.auth_user_id=l.auth_user_id)) OR EXISTS(SELECT 1 FROM public.loan_customers lc JOIN public.contact_account_links l ON l.auth_user_id=lc.auth_user_id AND l.active WHERE lc.person_id=p_source AND l.contact_id<>mapping.contact_id),
  'note','Sumber dan hubungan program yang menunjuk sumber ini mengikuti Kontak tujuan. ID transaksi dan versi dokumen tetap; nama pada sumber dan Qurban dapat berubah. Kontrak Pinjaman yang terdampak dapat ditandai perlu diperbarui. Akun nasabah yang pasti terhubung ke sumber ikut dipindahkan; hubungan keluarga tetap.');
 RETURN result||jsonb_build_object('version',md5(result::text));
END $$;

CREATE FUNCTION public.contact_source_correct_v1(p_request uuid,p_source uuid,p_target uuid,p_expected text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; preview jsonb; mapping public.contact_source_mappings%ROWTYPE; changed public.contact_source_mappings%ROWTYPE; oldperson public.muzakki%ROWTYPE; m public.mustahik%ROWTYPE; updated_mustahik public.mustahik%ROWTYPE; target public.contacts%ROWTYPE; account public.contact_account_links%ROWTYPE; previous_flag text;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 r:=public.contact_operation_begin('source_correction',p_request,jsonb_build_object('source',p_source,'target',p_target,'expected',p_expected,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_source IS NULL OR p_target IS NULL OR p_expected IS NULL OR COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: correction'; END IF;
 SELECT * INTO mapping FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=p_source::text AND status='linked' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'SOURCE_NOT_LINKED'; END IF;
 PERFORM 1 FROM public.contact_account_links WHERE contact_id IN(mapping.contact_id,p_target) AND active ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.contacts WHERE id IN(mapping.contact_id,p_target) ORDER BY id FOR UPDATE;
 SELECT * INTO oldperson FROM public.muzakki WHERE id=p_source FOR UPDATE;
 PERFORM 1 FROM public.loan_customers WHERE person_id=p_source ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.loans WHERE customer_id IN(SELECT id FROM public.loan_customers WHERE person_id=p_source) OR guarantor_id=p_source ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.loan_documents WHERE loan_id IN(SELECT l.id FROM public.loans l JOIN public.loan_customers lc ON lc.id=l.customer_id WHERE lc.person_id=p_source OR l.guarantor_id=p_source) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.qurban_shares WHERE muzakki_id=p_source ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.mustahik WHERE orang_id=p_source OR contact_id=p_target ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.zakat_muzakki_contacts WHERE muzakki_id=p_source OR contact_id=p_target FOR UPDATE;
 preview:=public.contact_source_correction_preview_v1(p_source,p_target);
 IF preview->>'version'<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF NOT COALESCE((preview->>'source_active')::boolean,false) THEN RAISE EXCEPTION 'SOURCE_INACTIVE'; END IF;
 IF (preview->>'target_source_conflict')::boolean OR (preview->>'target_mustahik_conflict')::boolean OR (preview->>'target_muzakki_conflict')::boolean OR (preview->>'inconsistent_mustahik')::boolean THEN RAISE EXCEPTION 'CORRECTION_CONFLICT'; END IF;
 IF (preview->>'account_conflict')::boolean THEN RAISE EXCEPTION 'CROSS_MODULE_REVIEW_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM public.contact_invitation_operations WHERE contact_id IN(mapping.contact_id,p_target) AND status='pending') OR EXISTS(SELECT 1 FROM public.contact_customer_account_operations WHERE contact_id IN(mapping.contact_id,p_target) AND status='pending') THEN RAISE EXCEPTION 'ACCOUNT_OPERATION_PENDING'; END IF;
 SELECT * INTO target FROM public.contacts WHERE id=p_target AND active;
 UPDATE public.contact_source_mappings SET contact_id=p_target,decision='corrected',reason=btrim(p_reason),actor_id=auth.uid(),decided_at=now() WHERE id=mapping.id;
 IF preview->>'account_transfer' IS NOT NULL THEN
  SELECT * INTO account FROM public.contact_account_links WHERE auth_user_id=(preview->>'account_transfer')::uuid AND contact_id=mapping.contact_id AND active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
  UPDATE public.contact_account_links SET active=false,ended_by=auth.uid(),ended_at=now(),ended_reason=btrim(p_reason) WHERE id=account.id;
  previous_flag:=current_setting('contact.account_correction',true); PERFORM set_config('contact.account_correction','on',true);
  INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES(account.auth_user_id,p_target,auth.uid(),btrim(p_reason));
  PERFORM set_config('contact.account_correction',COALESCE(previous_flag,''),true);
 END IF;
 UPDATE public.zakat_muzakki_contacts SET contact_id=p_target WHERE muzakki_id=p_source AND contact_id=mapping.contact_id;
 FOR m IN SELECT * FROM public.mustahik WHERE orang_id=p_source AND contact_id=mapping.contact_id FOR UPDATE LOOP
  INSERT INTO public.contact_correction_authorizations VALUES(pg_backend_pid(),txid_current(),m.id,m.contact_id,p_target,m.orang_id,m.orang_id);
  UPDATE public.mustahik SET contact_id=p_target,nama=target.full_name,alamat=COALESCE(target.address,''),no_telp=target.phone WHERE id=m.id RETURNING * INTO updated_mustahik;
  DELETE FROM public.contact_correction_authorizations WHERE backend=pg_backend_pid() AND transaction_id=txid_current() AND mustahik_id=m.id;
  INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'source_mustahik_corrected',p_target,'source_correction_v1',btrim(p_reason),to_jsonb(m),to_jsonb(updated_mustahik));
 END LOOP;
 -- The existing synchronization trigger updates only the current identity;
 -- transaction snapshots and document versions remain untouched.
 UPDATE public.contacts SET full_name=full_name WHERE id=p_target;
 SELECT * INTO changed FROM public.contact_source_mappings WHERE id=mapping.id;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'source_corrected',mapping.contact_id,'source_correction_v1',btrim(p_reason),jsonb_build_object('mapping',to_jsonb(mapping),'person',to_jsonb(oldperson)),jsonb_build_object('mapping',to_jsonb(changed),'preview',preview));
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'source_corrected',p_target,'source_correction_v1',btrim(p_reason),to_jsonb(mapping),to_jsonb(changed));
 RETURN public.contact_operation_finish('source_correction',p_request,to_jsonb(changed));
END $$;
REVOKE ALL ON FUNCTION public.contact_source_correction_preview_v1(uuid,uuid),public.contact_source_correct_v1(uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_source_correction_preview_v1(uuid,uuid),public.contact_source_correct_v1(uuid,uuid,uuid,text,text) TO authenticated;
COMMIT;
