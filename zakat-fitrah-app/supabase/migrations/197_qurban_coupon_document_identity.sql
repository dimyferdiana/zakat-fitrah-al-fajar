BEGIN;
ALTER TABLE public.qurban_coupon_identity_versions ADD COLUMN identity_name text;

-- Old reviewed versions can use the name captured in the audit preview;
-- never substitute a contact's current, potentially changed name.
UPDATE public.qurban_coupon_identity_versions v SET identity_name=CASE WHEN v.action='baseline' THEN nullif(v.data->>'recipient_name_snapshot','')
 ELSE (
  SELECT nullif(a.after_value->'preview'->>'target_name','') FROM public.contact_audit a
  WHERE a.action='qurban_coupon_'||v.action AND a.actor_id=v.actor_id
   AND a.after_value->'coupon'=v.data AND a.reason=v.reason
  ORDER BY abs(extract(epoch from (a.created_at-v.recorded_at))),a.id LIMIT 1
 ) END;

CREATE FUNCTION public.qurban_coupon_identity_version_name() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.action='baseline' THEN
  NEW.identity_name:=nullif(NEW.data->>'recipient_name_snapshot','');
 ELSIF NEW.identity_name IS NULL THEN
  SELECT full_name INTO NEW.identity_name FROM public.contacts WHERE id=(NEW.data->>'contact_id')::uuid;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER qurban_coupon_identity_version_name BEFORE INSERT ON public.qurban_coupon_identity_versions
 FOR EACH ROW EXECUTE FUNCTION public.qurban_coupon_identity_version_name();
REVOKE ALL ON FUNCTION public.qurban_coupon_identity_version_name() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.qurban_coupon_identity_apply_v1(p_request uuid,p_coupon uuid,p_target_contact uuid,p_target_entitlement uuid,p_expected text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prior jsonb; preview jsonb; c public.qurban_coupons%ROWTYPE; result jsonb; action_type text; source_entitlement uuid;
BEGIN
 prior:=public.contact_operation_begin('qurban_coupon_identity',p_request,jsonb_build_object('coupon',p_coupon,'target',p_target_contact,'entitlement',p_target_entitlement,'expected',p_expected,'reason',p_reason));
 IF prior IS NOT NULL THEN RETURN prior; END IF;
 IF p_coupon IS NULL OR p_target_contact IS NULL OR p_expected IS NULL OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR: alasan'; END IF;
 SELECT entitlement_id INTO source_entitlement FROM public.qurban_coupons WHERE id=p_coupon;
 PERFORM 1 FROM public.qurban_distribution_entitlements WHERE id IN (p_target_entitlement,source_entitlement) ORDER BY id FOR UPDATE;
 SELECT * INTO c FROM public.qurban_coupons WHERE id=p_coupon FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_FOUND'; END IF;
 IF c.entitlement_id IS DISTINCT FROM source_entitlement THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 preview:=public.qurban_coupon_identity_preview_v1(p_coupon,p_target_contact,p_target_entitlement);
 IF preview->>'version'<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF c.qurban_share_id IS NOT NULL AND NOT (preview->>'known_source')::boolean THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_REVIEW_REQUIRED'; END IF;
 IF c.entitlement_id IS NULL AND c.contact_id IS NULL AND NOT (preview->>'known_source')::boolean THEN RAISE EXCEPTION 'QURBAN_SOURCE_REVIEW_REQUIRED'; END IF;
 IF c.qurban_share_id IS NULL AND c.status IN ('active','redeemed') AND NOT (preview->>'already_counted')::boolean AND (preview->>'target_used')::integer >= (preview->>'target_quota')::integer THEN RAISE EXCEPTION 'QURBAN_QUOTA_EXCEEDED'; END IF;
 IF c.contact_id IS NOT DISTINCT FROM p_target_contact AND c.entitlement_id IS NOT DISTINCT FROM p_target_entitlement THEN RAISE EXCEPTION 'VALIDATION_ERROR: no_change'; END IF;
 action_type:=CASE WHEN c.contact_id IS NULL AND c.entitlement_id IS NULL THEN 'mapped' ELSE 'corrected' END;
 IF NOT EXISTS(SELECT 1 FROM public.qurban_coupon_identity_versions WHERE coupon_id=c.id) THEN
  INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data) VALUES(c.id,'baseline',auth.uid(),btrim(p_reason),to_jsonb(c));
 END IF;
 UPDATE public.qurban_coupons SET contact_id=p_target_contact,entitlement_id=p_target_entitlement WHERE id=c.id RETURNING to_jsonb(qurban_coupons.*) INTO result;
 INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data,identity_name) VALUES(c.id,action_type,auth.uid(),btrim(p_reason),result,preview->>'target_name');
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'qurban_coupon_'||action_type,p_target_contact,'qurban_coupon_identity_v1',btrim(p_reason),to_jsonb(c),jsonb_build_object('coupon',result,'preview',preview));
 RETURN public.contact_operation_finish('qurban_coupon_identity',p_request,result);
END $$;

CREATE FUNCTION public.qurban_coupon_documents_v1(p_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 100 OR array_position(p_ids,NULL) IS NOT NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR: dokumen kupon'; END IF;
 IF (SELECT count(*) FROM public.qurban_coupons WHERE id=ANY(p_ids))<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_FOUND'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',c.id,'identity_name',CASE WHEN v.id IS NOT NULL THEN v.identity_name ELSE c.recipient_name_snapshot END,
  'identity_version',v.id,'identity_action',coalesce(v.action,'issued'),
  'verified',(CASE WHEN v.id IS NOT NULL THEN v.identity_name ELSE c.recipient_name_snapshot END) IS NOT NULL,
  'fingerprint',md5(to_jsonb(c)::text||':'||coalesce(v.id::text,'0'))
 ) ORDER BY c.id),'[]'::jsonb) INTO result
 FROM public.qurban_coupons c LEFT JOIN LATERAL (
  SELECT id,action,identity_name FROM public.qurban_coupon_identity_versions
   WHERE coupon_id=c.id AND action IN ('mapped','corrected') ORDER BY id DESC LIMIT 1
 ) v ON true WHERE c.id=ANY(p_ids);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.qurban_coupon_documents_v1(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_coupon_documents_v1(uuid[]) TO authenticated;
COMMIT;
