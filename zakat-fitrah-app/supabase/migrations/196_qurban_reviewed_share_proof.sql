BEGIN;
-- A reviewed active share coupon is evidence only and cannot be redeemed
-- (migration 194), so it need not prevent distribution issuance. A share
-- coupon already redeemed remains blocked until the historical distribution
-- has been explicitly reconciled; no status or token is changed here.
CREATE OR REPLACE FUNCTION public.qurban_guard_legacy_share_coupon() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.entitlement_id IS NOT NULL AND EXISTS (
   SELECT 1 FROM public.qurban_distribution_entitlements e
   JOIN public.qurban_shares s ON s.contact_id=e.contact_id
   JOIN public.qurban_coupons old_coupon ON old_coupon.qurban_share_id=s.id AND old_coupon.event_id=e.event_id
   WHERE e.id=NEW.entitlement_id AND e.category='pengurban' AND old_coupon.status IN ('active','redeemed')
    AND (old_coupon.status='redeemed' OR old_coupon.contact_id IS DISTINCT FROM e.contact_id
      OR NOT EXISTS(SELECT 1 FROM public.qurban_coupon_identity_versions v WHERE v.coupon_id=old_coupon.id AND v.action IN ('mapped','corrected')))
 ) THEN RAISE EXCEPTION 'QURBAN_LEGACY_SHARE_REVIEW_REQUIRED'; END IF;
 RETURN NEW;
END $$;
COMMIT;
