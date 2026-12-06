BEGIN;
-- A batch and row identify one decision, even across retries or concurrent requests.
CREATE FUNCTION public.zakat_import_contact_row_v1(p_batch uuid,p_row uuid,p_decision text,p_contact uuid,p_data jsonb,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE request_id uuid; prior jsonb; c jsonb; person jsonb; contact_id uuid;
BEGIN
 IF p_batch IS NULL OR p_row IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR: batch'; END IF;
 request_id:=md5('contact-import:'||p_batch::text||':'||p_row::text)::uuid;
 prior:=public.contact_operation_begin('contact_import_row',request_id,jsonb_build_object('batch',p_batch,'row',p_row,'decision',p_decision,'contact',p_contact,'data',p_data,'reason',p_reason));
 IF prior IS NOT NULL THEN RETURN prior; END IF;
 IF p_decision='create' AND p_contact IS NULL AND jsonb_typeof(p_data)='object' THEN
  c:=public.contact_create_v1(md5('contact-import-create:'||p_batch::text||':'||p_row::text)::uuid,p_data,p_reason);
  contact_id:=(c->>'id')::uuid;
 ELSIF p_decision='use' AND p_contact IS NOT NULL AND p_data IS NULL AND p_reason IS NULL THEN contact_id:=p_contact;
 ELSE RAISE EXCEPTION 'VALIDATION_ERROR: decision'; END IF;
 person:=public.zakat_contact_person_v1(md5('contact-import-person:'||p_batch::text||':'||p_row::text)::uuid,contact_id);
 RETURN public.contact_operation_finish('contact_import_row',request_id,jsonb_build_object('batch',p_batch,'row',p_row,'contact_id',contact_id,'muzakki_id',person->>'muzakki_id'));
END $$;

CREATE FUNCTION public.zakat_import_previous_row_v1(p_batch uuid,p_row uuid,p_source uuid,p_contact uuid,p_previous_year integer,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE request_id uuid; prior jsonb; result jsonb;
BEGIN
 IF p_batch IS NULL OR p_row IS NULL OR p_source IS NULL OR p_row<>p_source THEN RAISE EXCEPTION 'VALIDATION_ERROR: batch'; END IF;
 request_id:=md5('previous-import:'||p_batch::text||':'||p_row::text)::uuid;
 prior:=public.contact_operation_begin('previous_import_row',request_id,jsonb_build_object('batch',p_batch,'row',p_row,'source',p_source,'contact',p_contact,'year',p_previous_year,'data',p_data));
 IF prior IS NOT NULL THEN RETURN prior; END IF;
 result:=public.zakat_review_previous_mustahik_v1(md5('previous-import-review:'||p_batch::text||':'||p_row::text)::uuid,p_source,p_contact,p_previous_year,p_data);
 RETURN public.contact_operation_finish('previous_import_row',request_id,result);
END $$;
REVOKE ALL ON FUNCTION public.zakat_import_contact_row_v1(uuid,uuid,text,uuid,jsonb,text),public.zakat_import_previous_row_v1(uuid,uuid,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_import_contact_row_v1(uuid,uuid,text,uuid,jsonb,text),public.zakat_import_previous_row_v1(uuid,uuid,uuid,uuid,integer,jsonb) TO authenticated;
COMMIT;
