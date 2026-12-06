BEGIN;
CREATE FUNCTION public.contact_correction_impact_internal_v1(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('id',c.id,'name',c.full_name,'version',c.version,'impact',public.contact_status_impact_v1(c.id),
 'transaction_refs',public.contact_correction_zakat_refs_internal_v1(c.id),
 'documents',(SELECT count(*) FROM public.zakat_document_versions d WHERE (d.source_table<>'distribusi_zakat' AND d.person_id IN(SELECT s.source_id::uuid FROM public.contact_source_mappings s WHERE s.contact_id=c.id AND s.status='linked' AND s.source_system='legacy' AND s.source_table='muzakki')) OR (d.source_table='distribusi_zakat' AND d.person_id IN(SELECT id FROM public.mustahik WHERE contact_id=c.id))),
 'source_ids',(SELECT COALESCE(jsonb_agg(s.source_id ORDER BY s.source_id),'[]'::jsonb) FROM public.contact_source_mappings s WHERE s.contact_id=c.id AND s.status='linked')) FROM public.contacts c WHERE c.id=p_id;
$$;

CREATE FUNCTION public.contact_family_correction_preview_v1(p_relation uuid,p_replace uuid,p_target uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.contact_family_relationships%ROWTYPE; target public.contacts%ROWTYPE; other_id uuid; result jsonb;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO f FROM public.contact_family_relationships WHERE id=p_relation AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'RELATION_NOT_ACTIVE'; END IF;
 IF p_replace IS NULL OR p_replace NOT IN(f.contact_id,f.related_contact_id) THEN RAISE EXCEPTION 'VALIDATION_ERROR: relation'; END IF;
 other_id:=CASE WHEN p_replace=f.contact_id THEN f.related_contact_id ELSE f.contact_id END;
 SELECT * INTO target FROM public.contacts WHERE id=p_target AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 IF p_target IN(p_replace,other_id) THEN RAISE EXCEPTION 'VALIDATION_ERROR: same_contact'; END IF;
 result:=jsonb_build_object('relation',to_jsonb(f),'replace_id',p_replace,'target_id',p_target,'old_contact',public.contact_correction_impact_internal_v1(p_replace),'new_contact',public.contact_correction_impact_internal_v1(p_target),
  'already_exists',EXISTS(SELECT 1 FROM public.contact_family_relationships x WHERE x.active AND LEAST(x.contact_id,x.related_contact_id)=LEAST(other_id,p_target) AND GREATEST(x.contact_id,x.related_contact_id)=GREATEST(other_id,p_target) AND lower(x.relationship)=lower(f.relationship)),
  'note','Hanya hubungan keluarga yang dikoreksi. Akun, program, transaksi dan dokumen tetap pada sumber masing-masing.');
 RETURN result||jsonb_build_object('version',md5(result::text));
END $$;

CREATE FUNCTION public.contact_family_correct_v1(p_request uuid,p_relation uuid,p_replace uuid,p_target uuid,p_expected text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; preview jsonb; oldrow public.contact_family_relationships%ROWTYPE; newrow public.contact_family_relationships%ROWTYPE;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 r:=public.contact_operation_begin('family_correction',p_request,jsonb_build_object('relation',p_relation,'replace',p_replace,'target',p_target,'expected',p_expected,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_relation IS NULL OR p_replace IS NULL OR p_target IS NULL OR p_expected IS NULL OR COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: correction'; END IF;
 SELECT * INTO oldrow FROM public.contact_family_relationships WHERE id=p_relation FOR UPDATE;
 IF NOT FOUND OR NOT oldrow.active THEN RAISE EXCEPTION 'RELATION_NOT_ACTIVE'; END IF;
 PERFORM 1 FROM public.contacts WHERE id IN(oldrow.contact_id,oldrow.related_contact_id,p_target) ORDER BY id FOR UPDATE;
 preview:=public.contact_family_correction_preview_v1(p_relation,p_replace,p_target);
 IF preview->>'version'<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF (preview->>'already_exists')::boolean THEN RAISE EXCEPTION 'RELATION_ALREADY_EXISTS'; END IF;
 UPDATE public.contact_family_relationships SET active=false,version=version+1 WHERE id=oldrow.id;
 INSERT INTO public.contact_family_relationships(contact_id,related_contact_id,relationship,responsible_contact_id)
 VALUES(CASE WHEN oldrow.contact_id=p_replace THEN p_target ELSE oldrow.contact_id END,CASE WHEN oldrow.related_contact_id=p_replace THEN p_target ELSE oldrow.related_contact_id END,oldrow.relationship,CASE WHEN oldrow.responsible_contact_id=p_replace THEN p_target ELSE oldrow.responsible_contact_id END) RETURNING * INTO newrow;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'family_corrected',p_replace,'family_correction_v1',btrim(p_reason),to_jsonb(oldrow),jsonb_build_object('relation',to_jsonb(newrow),'preview',preview));
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'family_corrected',p_target,'family_correction_v1',btrim(p_reason),to_jsonb(oldrow),to_jsonb(newrow));
 RETURN public.contact_operation_finish('family_correction',p_request,to_jsonb(newrow));
END $$;
REVOKE ALL ON FUNCTION public.contact_correction_impact_internal_v1(uuid),public.contact_family_correction_preview_v1(uuid,uuid,uuid),public.contact_family_correct_v1(uuid,uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_family_correction_preview_v1(uuid,uuid,uuid),public.contact_family_correct_v1(uuid,uuid,uuid,uuid,text,text) TO authenticated;
COMMIT;
