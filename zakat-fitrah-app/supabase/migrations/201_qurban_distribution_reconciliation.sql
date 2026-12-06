BEGIN;
-- Keep previous recipients' version history visible without assigning current ownership to them.
CREATE OR REPLACE FUNCTION public.contact_qurban_distribution_history_v1(p_contact uuid,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_contact IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: history'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_contact) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 WITH rights AS (SELECT e.*,ev.nama AS event_name,ev.tanggal AS event_date FROM public.qurban_distribution_entitlements e JOIN public.qurban_events ev ON ev.id=e.event_id WHERE e.contact_id=p_contact),
 coupon_rows AS (
  SELECT c.*,ev.nama AS event_name,ev.tanggal AS event_date,
   CASE WHEN c.contact_id=p_contact THEN 'linked' WHEN c.contact_id IS NOT NULL THEN 'historical' ELSE 'legacy_review' END AS mapping_status
  FROM public.qurban_coupons c JOIN public.qurban_events ev ON ev.id=c.event_id
  WHERE c.contact_id=p_contact OR EXISTS(SELECT 1 FROM public.qurban_coupon_identity_versions v WHERE v.coupon_id=c.id AND v.data->>'contact_id'=p_contact::text) OR (c.contact_id IS NULL AND (
   (c.qurban_share_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.qurban_shares s WHERE s.id=c.qurban_share_id AND s.contact_id=p_contact)) OR
   (c.qurban_share_id IS NULL AND c.recipient_type='mustahik' AND EXISTS(SELECT 1 FROM public.mustahik m WHERE m.id=c.recipient_id AND m.contact_id=p_contact)) OR
   (c.qurban_share_id IS NULL AND c.recipient_type='muzakki' AND EXISTS(SELECT 1 FROM public.contact_source_mappings sm WHERE sm.source_system='legacy' AND sm.source_table='muzakki' AND sm.source_id=c.recipient_id::text AND sm.status='linked' AND sm.contact_id=p_contact))))
 )
 SELECT jsonb_build_object('rights_total',(SELECT count(*) FROM rights),'coupons_total',(SELECT count(*) FROM coupon_rows),
  'rights',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.event_date DESC,t.id) FROM (SELECT id,event_id,event_name,event_date,category,mustahik_id,default_quota,approved_quota,paid_share_ids,decision_note FROM rights ORDER BY event_date DESC,id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb),
  'coupons',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.event_date DESC,t.created_at DESC,t.id) FROM (SELECT id,event_id,event_name,event_date,coupon_number,status,expires_at,redeemed_at,redeemed_by,created_at,recipient_type,recipient_id,qurban_share_id,entitlement_id,mapping_status FROM coupon_rows ORDER BY event_date DESC,created_at DESC,id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

-- Preserve the existing participant aggregation while replacing its coupon
-- figures with distribution-only totals; share proof is reported separately.
ALTER FUNCTION public.qurban_dashboard_contact_v1(uuid) RENAME TO qurban_dashboard_contact_legacy_v1;
REVOKE ALL ON FUNCTION public.qurban_dashboard_contact_legacy_v1(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.qurban_dashboard_contact_v1(p_event uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE base jsonb; totals jsonb; events jsonb;
BEGIN
 base:=public.qurban_dashboard_contact_legacy_v1(p_event);
 totals:=public.qurban_distribution_summary_v1(p_event);
 SELECT coalesce(jsonb_agg(item || jsonb_build_object('couponsIssued',per_event->'distribution_issued','couponsRedeemed',per_event->'distribution_redeemed') ORDER BY ord),'[]'::jsonb)
 INTO events FROM jsonb_array_elements(base->'perEvent') WITH ORDINALITY AS rows(item,ord)
 CROSS JOIN LATERAL public.qurban_distribution_summary_v1((item->'event'->>'id')::uuid) AS per_event;
 RETURN base||jsonb_build_object('couponsIssued',totals->'distribution_issued','couponsRedeemed',totals->'distribution_redeemed','perEvent',events);
END $$;
REVOKE ALL ON FUNCTION public.qurban_dashboard_contact_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_dashboard_contact_v1(uuid) TO authenticated;
COMMIT;
