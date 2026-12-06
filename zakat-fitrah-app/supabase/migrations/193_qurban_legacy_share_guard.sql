BEGIN;
-- Preserve legacy share coupons while preventing an unreviewed second claim.
CREATE FUNCTION public.qurban_guard_legacy_share_coupon() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.entitlement_id IS NOT NULL AND EXISTS (
   SELECT 1 FROM public.qurban_distribution_entitlements e
   JOIN public.qurban_shares s ON s.contact_id=e.contact_id
   JOIN public.qurban_coupons old_coupon ON old_coupon.qurban_share_id=s.id AND old_coupon.event_id=e.event_id
   WHERE e.id=NEW.entitlement_id AND e.category='pengurban' AND old_coupon.status IN ('active','redeemed')
 ) THEN RAISE EXCEPTION 'QURBAN_LEGACY_SHARE_REVIEW_REQUIRED'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER qurban_guard_legacy_share_coupon BEFORE INSERT ON public.qurban_coupons
 FOR EACH ROW EXECUTE FUNCTION public.qurban_guard_legacy_share_coupon();
REVOKE ALL ON FUNCTION public.qurban_guard_legacy_share_coupon() FROM PUBLIC,anon,authenticated;
COMMIT;
