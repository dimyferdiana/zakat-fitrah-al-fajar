BEGIN;

-- Explicit contact links are authoritative. Legacy rows are shown as candidates
-- only when a reviewed source association proves the contact, never by name.
CREATE FUNCTION public.contact_qurban_distribution_history_v1(p_contact uuid,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_contact IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: history'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_contact) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 WITH rights AS (SELECT e.*,ev.nama AS event_name,ev.tanggal AS event_date FROM public.qurban_distribution_entitlements e JOIN public.qurban_events ev ON ev.id=e.event_id WHERE e.contact_id=p_contact),
 coupon_rows AS (
  SELECT c.*,ev.nama AS event_name,ev.tanggal AS event_date,
   CASE WHEN c.contact_id=p_contact THEN 'linked' ELSE 'legacy_review' END AS mapping_status
  FROM public.qurban_coupons c JOIN public.qurban_events ev ON ev.id=c.event_id
  WHERE c.contact_id=p_contact OR (c.contact_id IS NULL AND (
   (c.qurban_share_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.qurban_shares s WHERE s.id=c.qurban_share_id AND s.contact_id=p_contact)) OR
   (c.qurban_share_id IS NULL AND c.recipient_type='mustahik' AND EXISTS(SELECT 1 FROM public.mustahik m WHERE m.id=c.recipient_id AND m.contact_id=p_contact)) OR
   (c.qurban_share_id IS NULL AND c.recipient_type='muzakki' AND EXISTS(SELECT 1 FROM public.contact_source_mappings sm WHERE sm.source_system='legacy' AND sm.source_table='muzakki' AND sm.source_id=c.recipient_id::text AND sm.status='linked' AND sm.contact_id=p_contact))))
 )
 SELECT jsonb_build_object('rights_total',(SELECT count(*) FROM rights),'coupons_total',(SELECT count(*) FROM coupon_rows),
  'rights',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.event_date DESC,t.id) FROM (SELECT id,event_id,event_name,event_date,category,mustahik_id,default_quota,approved_quota,paid_share_ids,decision_note FROM rights ORDER BY event_date DESC,id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb),
  'coupons',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.event_date DESC,t.created_at DESC,t.id) FROM (SELECT id,event_id,event_name,event_date,coupon_number,status,expires_at,redeemed_at,redeemed_by,created_at,recipient_type,recipient_id,qurban_share_id,entitlement_id,mapping_status FROM coupon_rows ORDER BY event_date DESC,created_at DESC,id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

-- Aggregate rights and distribution coupons separately. Share-proof coupons
-- remain visible separately and do not count as meat distribution coupons.
CREATE FUNCTION public.qurban_distribution_summary_v1(p_event uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.loan_has_active_legacy_profile() OR public.get_current_user_role() NOT IN ('admin','petugas','viewer') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_event IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.qurban_events WHERE id=p_event) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 WITH rights AS (SELECT * FROM public.qurban_distribution_entitlements WHERE p_event IS NULL OR event_id=p_event),
 coupons AS (SELECT * FROM public.qurban_coupons WHERE p_event IS NULL OR event_id=p_event),
 distribution AS (SELECT * FROM coupons WHERE qurban_share_id IS NULL)
 SELECT jsonb_build_object(
  'authorized_individuals',(SELECT count(DISTINCT contact_id) FROM rights WHERE approved_quota>0),
  'rights_count',(SELECT count(*) FROM rights),'approved_quota',coalesce((SELECT sum(approved_quota) FROM rights),0),
  'issued_individuals',(SELECT count(DISTINCT contact_id) FROM distribution WHERE contact_id IS NOT NULL AND status IN ('active','redeemed')),
  'distribution_issued',(SELECT count(*) FROM distribution),'distribution_active',(SELECT count(*) FROM distribution WHERE status='active' AND expires_at>now()),
  'distribution_expired',(SELECT count(*) FROM distribution WHERE status='active' AND expires_at<=now()),
  'distribution_redeemed',(SELECT count(*) FROM distribution WHERE status='redeemed'),'distribution_cancelled',(SELECT count(*) FROM distribution WHERE status='cancelled'),
  'unmapped_distribution',(SELECT count(*) FROM distribution WHERE contact_id IS NULL OR entitlement_id IS NULL),
  'share_proofs',(SELECT count(*) FROM coupons WHERE qurban_share_id IS NOT NULL),
  'share_redeemed_review',(SELECT count(*) FROM coupons WHERE qurban_share_id IS NOT NULL AND status='redeemed')
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.contact_qurban_distribution_history_v1(uuid,integer,integer),public.qurban_distribution_summary_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_qurban_distribution_history_v1(uuid,integer,integer),public.qurban_distribution_summary_v1(uuid) TO authenticated;
COMMIT;
