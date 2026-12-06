BEGIN;
CREATE OR REPLACE FUNCTION public.qurban_coupon_identity_history_v1(p_coupon uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF NOT EXISTS(SELECT 1 FROM public.qurban_coupons WHERE id=p_coupon) THEN RAISE EXCEPTION 'QURBAN_COUPON_NOT_FOUND'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',v.id,'action',v.action,'actor_id',v.actor_id,'reason',v.reason,'recorded_at',v.recorded_at,
  'contact_id',v.data->>'contact_id','entitlement_id',v.data->>'entitlement_id','recipient_id',v.data->>'recipient_id',
  'contact_name',v.identity_name) ORDER BY v.id),'[]'::jsonb)
 INTO result FROM public.qurban_coupon_identity_versions v WHERE v.coupon_id=p_coupon;
 RETURN result;
END $$;
COMMIT;
