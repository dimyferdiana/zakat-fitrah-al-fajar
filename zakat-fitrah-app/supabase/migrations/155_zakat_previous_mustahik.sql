BEGIN;

-- Review reuses the existing program record so past distributions keep their identity.
CREATE FUNCTION public.zakat_review_previous_mustahik_v1(p_request uuid,p_source uuid,p_contact uuid,p_previous_year integer,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; source public.mustahik%ROWTYPE; updated public.mustahik%ROWTYPE; cat uuid; members integer;
BEGIN
 r:=public.contact_operation_begin('zakat_previous_mustahik',p_request,jsonb_build_object('source',p_source,'contact',p_contact,'previous_year',p_previous_year,'data',p_data));
 IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_previous_year IS NULL OR NOT EXISTS(SELECT 1 FROM public.distribusi_zakat d JOIN public.tahun_zakat t ON t.id=d.tahun_zakat_id WHERE d.mustahik_id=p_source AND t.tahun_masehi=p_previous_year) THEN RAISE EXCEPTION 'SOURCE_NOT_IN_PREVIOUS_YEAR'; END IF;
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'VALIDATION_ERROR: program'; END IF;
 BEGIN cat:=(p_data->>'kategori_id')::uuid; members:=(p_data->>'jumlah_anggota')::integer; EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION 'VALIDATION_ERROR: program'; END;
 IF cat IS NULL OR members IS NULL OR members<1 OR NOT EXISTS(SELECT 1 FROM public.kategori_mustahik WHERE id=cat) THEN RAISE EXCEPTION 'VALIDATION_ERROR: program'; END IF;
 SELECT * INTO source FROM public.mustahik WHERE id=p_source FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF source.contact_id IS NOT NULL AND source.contact_id IS DISTINCT FROM p_contact THEN RAISE EXCEPTION 'PROGRAM_ALREADY_LINKED'; END IF;
 IF source.contact_id IS NULL THEN
  PERFORM public.zakat_register_mustahik_v1((md5('previous-mustahik:'||p_request::text))::uuid,p_contact,p_data,p_source);
 ELSE
  PERFORM public.zakat_ensure_legacy_person(p_contact);
 END IF;
 UPDATE public.mustahik SET kategori_id=cat,jumlah_anggota=members,catatan=NULLIF(btrim(p_data->>'catatan'),''),is_active=true,is_data_lama=true,updated_at=now() WHERE id=p_source RETURNING * INTO updated;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,before_value,after_value) VALUES(auth.uid(),'mustahik_previous_year_reviewed',p_contact,'zakat_v1',to_jsonb(source),to_jsonb(updated));
 RETURN public.contact_operation_finish('zakat_previous_mustahik',p_request,to_jsonb(updated));
END $$;
REVOKE ALL ON FUNCTION public.zakat_review_previous_mustahik_v1(uuid,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_review_previous_mustahik_v1(uuid,uuid,uuid,integer,jsonb) TO authenticated;
COMMIT;
