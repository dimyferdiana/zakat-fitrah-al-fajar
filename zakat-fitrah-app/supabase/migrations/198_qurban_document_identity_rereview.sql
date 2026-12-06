BEGIN;
-- Permit an explicit audited re-review when the existing link has no verifiable
-- versioned name. Links with an already valid document identity stay unchanged.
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
 IF c.contact_id IS NOT DISTINCT FROM p_target_contact AND c.entitlement_id IS NOT DISTINCT FROM p_target_entitlement
    AND (public.qurban_coupon_documents_v1(ARRAY[c.id])->0->>'verified')::boolean THEN RAISE EXCEPTION 'VALIDATION_ERROR: no_change'; END IF;
 action_type:=CASE WHEN c.contact_id IS NULL AND c.entitlement_id IS NULL THEN 'mapped' ELSE 'corrected' END;
 IF NOT EXISTS(SELECT 1 FROM public.qurban_coupon_identity_versions WHERE coupon_id=c.id) THEN
  INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data) VALUES(c.id,'baseline',auth.uid(),btrim(p_reason),to_jsonb(c));
 END IF;
 UPDATE public.qurban_coupons SET contact_id=p_target_contact,entitlement_id=p_target_entitlement WHERE id=c.id RETURNING to_jsonb(qurban_coupons.*) INTO result;
 INSERT INTO public.qurban_coupon_identity_versions(coupon_id,action,actor_id,reason,data,identity_name) VALUES(c.id,action_type,auth.uid(),btrim(p_reason),result,preview->>'target_name');
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'qurban_coupon_'||action_type,p_target_contact,'qurban_coupon_identity_v1',btrim(p_reason),to_jsonb(c),jsonb_build_object('coupon',result,'preview',preview));
 RETURN public.contact_operation_finish('qurban_coupon_identity',p_request,result);
END $$;
COMMIT;
