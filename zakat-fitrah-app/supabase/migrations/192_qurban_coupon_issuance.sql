BEGIN;

ALTER TABLE public.qurban_coupons ADD COLUMN entitlement_id uuid REFERENCES public.qurban_distribution_entitlements(id) ON DELETE RESTRICT;
ALTER TABLE public.qurban_coupons ADD COLUMN contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT;
ALTER TABLE public.qurban_coupons ADD COLUMN recipient_name_snapshot text;
CREATE INDEX qurban_coupons_entitlement_idx ON public.qurban_coupons(entitlement_id) WHERE entitlement_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.qurban_recipient_selection_v1(p_event uuid,p_search text DEFAULT NULL,p_category text DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 25)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; q text:=NULLIF(btrim(p_search),'');
BEGIN
 PERFORM public.contact_require_staff();
 IF p_event IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 OR length(coalesce(q,''))>200 OR (p_category IS NOT NULL AND p_category NOT IN ('mustahik','pengurban')) THEN RAISE EXCEPTION 'VALIDATION_ERROR: pencarian penerima'; END IF;
 SELECT jsonb_build_object(
  'total',(SELECT count(*) FROM public.qurban_distribution_entitlements e JOIN public.contacts c ON c.id=e.contact_id
   WHERE e.event_id=p_event AND c.active AND (p_category IS NULL OR e.category=p_category) AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.address ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%')),
  'data',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY lower(t.full_name),t.id) FROM (
   SELECT e.id,e.contact_id,e.category,e.approved_quota,c.full_name,c.address,c.phone,
    used.issued_count, greatest(0,e.approved_quota-used.issued_count)::integer AS available_quota
   FROM public.qurban_distribution_entitlements e JOIN public.contacts c ON c.id=e.contact_id
   CROSS JOIN LATERAL (SELECT count(*)::integer AS issued_count FROM public.qurban_coupons cp
    WHERE cp.event_id=e.event_id AND cp.status IN ('active','redeemed') AND cp.qurban_share_id IS NULL
    AND (cp.entitlement_id=e.id OR (cp.entitlement_id IS NULL AND cp.recipient_type=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END
     AND (cp.recipient_id=coalesce(e.mustahik_id,e.contact_id)
      OR (e.category='mustahik' AND EXISTS (SELECT 1 FROM public.mustahik m WHERE m.id=cp.recipient_id AND m.contact_id=e.contact_id))
      OR (e.category='pengurban' AND EXISTS (SELECT 1 FROM public.qurban_shares s WHERE s.contact_id=e.contact_id AND s.event_id=e.event_id AND s.muzakki_id=cp.recipient_id))
      OR EXISTS (SELECT 1 FROM public.contact_source_mappings m WHERE m.source_system='legacy' AND m.source_table=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END AND m.source_id=cp.recipient_id::text AND m.status='linked' AND m.contact_id=e.contact_id))))) used
   WHERE e.event_id=p_event AND c.active AND (p_category IS NULL OR e.category=p_category) AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.address ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%')
   ORDER BY lower(c.full_name),e.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size
  ) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

-- No direct insert/delete; issuance and cancellation must pass through the RPCs.
REVOKE INSERT, DELETE ON public.qurban_coupons FROM authenticated;

-- Preserve the existing redemption and expiry flows until task 8.5, but prevent
-- clients changing coupon identity, restoring status, or bypassing cancellation.
CREATE FUNCTION public.qurban_coupon_update_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('authenticated','anon') THEN
  IF (to_jsonb(NEW)-ARRAY['status','redeemed_at','redeemed_by','expires_at','updated_at']) IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['status','redeemed_at','redeemed_by','expires_at','updated_at'])
     OR (NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status='active' AND NEW.status='redeemed')) THEN
   RAISE EXCEPTION 'QURBAN_COUPON_RPC_REQUIRED' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER qurban_coupon_update_guard BEFORE UPDATE ON public.qurban_coupons
 FOR EACH ROW EXECUTE FUNCTION public.qurban_coupon_update_guard();

CREATE FUNCTION public.qurban_issue_entitlement_v1(p_request uuid,p_event uuid,p_entitlement uuid,p_count integer,p_expires timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
 r jsonb; e public.qurban_distribution_entitlements%ROWTYPE; recipient uuid; used integer;
 paid_ids uuid[]; coupon_ids uuid[]; result jsonb; snapshot_name text;
BEGIN
 r:=public.contact_operation_begin('qurban_issue_entitlement',p_request,
   jsonb_build_object('event',p_event,'entitlement',p_entitlement,'count',p_count,'expires',p_expires));
 IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_event IS NULL OR p_entitlement IS NULL OR p_count IS NULL OR p_count<1 OR p_expires IS NULL OR p_expires<=now() THEN
  RAISE EXCEPTION 'VALIDATION_ERROR: penerbitan kupon';
 END IF;
 SELECT * INTO e FROM public.qurban_distribution_entitlements WHERE id=p_entitlement FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_ENTITLEMENT_NOT_FOUND'; END IF;
 IF e.event_id<>p_event THEN RAISE EXCEPTION 'QURBAN_EVENT_MISMATCH'; END IF;
 SELECT full_name INTO snapshot_name FROM public.contacts WHERE id=e.contact_id AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_CONTACT_NOT_FOUND'; END IF;
 IF e.category='pengurban' THEN
  -- A payment change cannot race this issuance after the paid status is read.
  PERFORM 1 FROM public.qurban_shares WHERE id=ANY(e.paid_share_ids) ORDER BY id FOR SHARE;
  SELECT coalesce(array_agg(s.id ORDER BY s.id),'{}'::uuid[]) INTO paid_ids
   FROM public.qurban_shares s JOIN public.qurban_animals a ON a.id=s.animal_id
   WHERE s.contact_id=e.contact_id AND a.event_id=e.event_id AND s.status_pembayaran='lunas';
  IF cardinality(paid_ids)=0 OR paid_ids IS DISTINCT FROM e.paid_share_ids THEN RAISE EXCEPTION 'QURBAN_PAYMENT_OR_ENTITLEMENT_CHANGED'; END IF;
  SELECT s.muzakki_id INTO recipient FROM public.qurban_shares s WHERE s.id=ANY(paid_ids) ORDER BY s.id LIMIT 1;
 ELSE
  recipient:=coalesce(e.mustahik_id,e.contact_id);
  IF e.mustahik_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.mustahik m
    WHERE m.id=recipient AND m.is_active AND m.contact_id=e.contact_id)
  THEN RAISE EXCEPTION 'QURBAN_MUSTAHIK_CONTACT_MISMATCH'; END IF;
 END IF;
 -- Count known legacy coupons as well as new coupons so a transition cannot
 -- issue the same entitlement a second time. Share coupons are legacy evidence.
 SELECT count(*) INTO used FROM public.qurban_coupons c
  WHERE c.event_id=e.event_id AND c.status IN ('active','redeemed') AND c.qurban_share_id IS NULL
   AND (c.entitlement_id=e.id OR (c.entitlement_id IS NULL AND c.recipient_type=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END
    AND (c.recipient_id=recipient OR (e.category='mustahik' AND EXISTS (SELECT 1 FROM public.mustahik m WHERE m.id=c.recipient_id AND m.contact_id=e.contact_id)) OR (e.category='pengurban' AND EXISTS (SELECT 1 FROM public.qurban_shares s WHERE s.contact_id=e.contact_id AND s.event_id=e.event_id AND s.muzakki_id=c.recipient_id)) OR EXISTS (SELECT 1 FROM public.contact_source_mappings m
      WHERE m.source_system='legacy' AND m.source_table=CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END
       AND m.source_id=c.recipient_id::text AND m.status='linked' AND m.contact_id=e.contact_id))));
 IF used+p_count>e.approved_quota THEN RAISE EXCEPTION 'QURBAN_QUOTA_EXCEEDED'; END IF;
 WITH inserted AS (
  INSERT INTO public.qurban_coupons(event_id,recipient_type,recipient_id,entitlement_id,contact_id,recipient_name_snapshot,expires_at,created_by)
  SELECT e.event_id,CASE e.category WHEN 'pengurban' THEN 'muzakki' ELSE 'mustahik' END,recipient,e.id,e.contact_id,snapshot_name,p_expires,auth.uid()
  FROM generate_series(1,p_count) RETURNING id
 ) SELECT array_agg(id) INTO coupon_ids FROM inserted;
 result:=jsonb_build_object('entitlement_id',e.id,'coupon_ids',to_jsonb(coupon_ids),'count',p_count);
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,after_value)
  VALUES(auth.uid(),'qurban_coupons_issued',e.contact_id,'qurban_distribution_v1',result);
 RETURN public.contact_operation_finish('qurban_issue_entitlement',p_request,result);
END $$;

-- Each item carries its own request ID. A failed item rolls back to its savepoint;
-- successful items can be retried with the same input without issuing twice.
CREATE FUNCTION public.qurban_issue_batch_v1(p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE item jsonb; result jsonb:='[]'::jsonb; issued jsonb; request_id uuid;
BEGIN
 PERFORM public.contact_require_staff();
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION 'VALIDATION_ERROR: batch';
 END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'entitlement_id', value->>'request_id' LOOP
  BEGIN
   request_id:=(item->>'request_id')::uuid;
   issued:=public.qurban_issue_entitlement_v1(request_id,(item->>'event_id')::uuid,(item->>'entitlement_id')::uuid,
     (item->>'count')::integer,(item->>'expires_at')::timestamptz);
   result:=result||jsonb_build_array(jsonb_build_object('request_id',request_id,'status','success','result',issued));
  EXCEPTION WHEN OTHERS THEN
   result:=result||jsonb_build_array(jsonb_build_object('request_id',item->>'request_id','status','failed','error',SQLERRM));
  END;
 END LOOP;
 RETURN result;
END $$;

CREATE FUNCTION public.qurban_cancel_coupon_v1(p_request uuid,p_event uuid,p_coupon uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; c public.qurban_coupons%ROWTYPE; contact uuid; result jsonb;
BEGIN
 r:=public.contact_operation_begin('qurban_cancel_coupon',p_request,jsonb_build_object('event',p_event,'coupon',p_coupon,'reason',p_reason));
 IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_event IS NULL OR p_coupon IS NULL OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR: alasan pembatalan'; END IF;
 -- Lock entitlement first, matching issuance's lock order.
 PERFORM 1 FROM public.qurban_distribution_entitlements e JOIN public.qurban_coupons qc ON qc.entitlement_id=e.id WHERE qc.id=p_coupon FOR UPDATE OF e;
 SELECT * INTO c FROM public.qurban_coupons WHERE id=p_coupon FOR UPDATE;
 IF NOT FOUND OR c.event_id<>p_event THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_FOUND'; END IF;
 IF c.status<>'active' THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_ACTIVE'; END IF;
 SELECT contact_id INTO contact FROM public.qurban_distribution_entitlements WHERE id=c.entitlement_id;
 UPDATE public.qurban_coupons SET status='cancelled' WHERE id=c.id RETURNING to_jsonb(qurban_coupons.*) INTO result;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value)
  VALUES(auth.uid(),'qurban_coupon_cancelled',contact,'qurban_distribution_v1',btrim(p_reason),to_jsonb(c),result);
 RETURN public.contact_operation_finish('qurban_cancel_coupon',p_request,result);
END $$;

REVOKE ALL ON FUNCTION public.qurban_issue_entitlement_v1(uuid,uuid,uuid,integer,timestamptz),public.qurban_issue_batch_v1(jsonb),public.qurban_cancel_coupon_v1(uuid,uuid,uuid,text),public.qurban_coupon_update_guard() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_issue_entitlement_v1(uuid,uuid,uuid,integer,timestamptz),public.qurban_issue_batch_v1(jsonb),public.qurban_cancel_coupon_v1(uuid,uuid,uuid,text) TO authenticated;
COMMIT;
