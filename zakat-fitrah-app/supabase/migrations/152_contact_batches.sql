BEGIN;
ALTER TABLE public.contact_migration_results ADD COLUMN input_hash text NOT NULL;
CREATE FUNCTION public.contact_migration_batch_v1(p_batch uuid,p_rows jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE entry jsonb; sourceid uuid; sourceversion text; inputhash text; action text; existing public.contact_migration_results%ROWTYPE; result jsonb; summary jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_batch IS NULL OR jsonb_typeof(p_rows)<>'array' OR jsonb_array_length(p_rows)>100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: batch'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('contact-batch:'||p_batch::text,0));
 INSERT INTO public.contact_migration_batches(id,actor_id) VALUES(p_batch,auth.uid()) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.contact_migration_batches WHERE id=p_batch AND actor_id=auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  sourceid:=NULL; sourceversion:=NULL; inputhash:=NULL;
  BEGIN
   sourceid:=(entry->>'source_id')::uuid; sourceversion:=entry->>'source_version'; action:=entry->>'action';
   IF sourceid IS NULL OR sourceversion IS NULL OR action IS NULL OR action NOT IN('review','create') THEN RAISE EXCEPTION 'VALIDATION_ERROR: row'; END IF;
   inputhash:=md5(entry::text);
   SELECT * INTO existing FROM public.contact_migration_results WHERE batch_id=p_batch AND source_id=sourceid FOR UPDATE;
   IF FOUND AND existing.input_hash<>inputhash THEN RAISE EXCEPTION 'REQUEST_MISMATCH'; END IF;
   IF FOUND AND existing.status IN('linked','needs_decision') THEN CONTINUE; END IF;
   result:=public.contact_review_source_v1((md5('contact-batch:'||p_batch::text||':'||sourceid::text))::uuid,sourceid,sourceversion,action,NULL,entry->>'reason');
   INSERT INTO public.contact_migration_results(batch_id,source_id,source_version,status,contact_id,detail,input_hash)
    VALUES(p_batch,sourceid,sourceversion,CASE WHEN result->>'status'='linked' THEN 'linked' ELSE 'needs_decision' END,(result->>'contact_id')::uuid,NULL,inputhash)
    ON CONFLICT(batch_id,source_id) DO UPDATE SET status=excluded.status,contact_id=excluded.contact_id,detail=NULL,updated_at=now();
   UPDATE public.contact_review_items SET status='resolved',decision='batch retry succeeded',actor_id=auth.uid(),resolved_at=now()
    WHERE kind='migration_failure' AND details->>'source_id'=sourceid::text AND details->>'batch_id'=p_batch::text AND status<>'resolved';
  EXCEPTION WHEN OTHERS THEN
   IF sourceid IS NULL OR sourceversion IS NULL OR inputhash IS NULL THEN RAISE; END IF;
   IF SQLERRM='REQUEST_MISMATCH' THEN RAISE; END IF;
   INSERT INTO public.contact_migration_results(batch_id,source_id,source_version,status,detail,input_hash)
    VALUES(p_batch,sourceid,sourceversion,'failed',SQLERRM,inputhash)
    ON CONFLICT(batch_id,source_id) DO UPDATE SET status='failed',detail=excluded.detail,updated_at=now();
   INSERT INTO public.contact_review_items(kind,status,details)
    SELECT 'migration_failure','needs_decision',jsonb_build_object('source','muzakki','source_id',sourceid,'batch_id',p_batch)
    WHERE NOT EXISTS(SELECT 1 FROM public.contact_review_items WHERE kind='migration_failure' AND details->>'source_id'=sourceid::text AND details->>'batch_id'=p_batch::text AND status<>'resolved');
  END;
 END LOOP;
 SELECT jsonb_build_object('batch_id',p_batch,'results',COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.source_id),'[]'::jsonb)) INTO summary FROM public.contact_migration_results x WHERE batch_id=p_batch;
 RETURN summary;
END $$;
CREATE FUNCTION public.contact_status_impact_v1(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb;
BEGIN
 PERFORM public.contact_require_staff(); IF NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_id) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 WITH legacy AS (SELECT source_id::uuid AS id FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND contact_id=p_id AND status='linked')
 SELECT jsonb_build_object('family',(SELECT count(*) FROM public.contact_family_relationships WHERE active AND (contact_id=p_id OR related_contact_id=p_id)),
 'legacy_sources',(SELECT count(*) FROM legacy),
 'mustahik',(SELECT count(*) FROM public.mustahik WHERE orang_id IN(SELECT id FROM legacy)),
 'zakat',(SELECT count(*) FROM public.pembayaran_zakat WHERE muzakki_id IN(SELECT id FROM legacy)),
 'qurban_shares',(SELECT count(*) FROM public.qurban_shares WHERE muzakki_id IN(SELECT id FROM legacy)),
 'loan_customers',(SELECT count(*) FROM public.loan_customers WHERE person_id IN(SELECT id FROM legacy)),
 'linked_accounts',(SELECT count(*) FROM public.loan_customers WHERE person_id IN(SELECT id FROM legacy) AND auth_user_id IS NOT NULL),
 'note','Status Kontak tidak mengubah status program atau akun; sumber lama tetap tersedia untuk riwayat.') INTO r;
 RETURN r;
END $$;
CREATE FUNCTION public.contact_export_v1(p_request uuid,p_active boolean DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; rows jsonb; n bigint;
BEGIN
 r:=public.contact_operation_begin('export',p_request,jsonb_build_object('active',p_active)); IF r IS NOT NULL THEN RAISE EXCEPTION 'EXPORT_ALREADY_COMPLETED'; END IF;
 SELECT count(*),COALESCE(jsonb_agg(jsonb_build_object('id',id,'full_name',full_name,'address',address,'phone',phone,'active',active) ORDER BY lower(full_name),id),'[]'::jsonb) INTO n,rows FROM public.contacts WHERE p_active IS NULL OR active=p_active;
 INSERT INTO public.contact_audit(actor_id,action,source,after_value) VALUES(auth.uid(),'export','contact_v1',jsonb_build_object('active',p_active,'columns',jsonb_build_array('id','full_name','address','phone','active'),'count',n));
 -- Do not persist exported personal records in retry metadata.
 UPDATE public.contact_operations SET result=jsonb_build_object('completed',true) WHERE actor_id=auth.uid() AND operation='export' AND request_id=p_request;
 RETURN jsonb_build_object('count',n,'data',rows);
END $$;
REVOKE ALL ON FUNCTION public.contact_migration_batch_v1(uuid,jsonb),public.contact_status_impact_v1(uuid),public.contact_export_v1(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_migration_batch_v1(uuid,jsonb),public.contact_status_impact_v1(uuid),public.contact_export_v1(uuid,boolean) TO authenticated;
COMMIT;
