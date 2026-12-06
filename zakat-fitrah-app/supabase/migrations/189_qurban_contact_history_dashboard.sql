BEGIN;

-- Identity, payment details, registration names and coupon tokens are staff
-- data. Viewer access to the dashboard is through the aggregate RPC only.
DROP POLICY IF EXISTS "qurban_shares_select_admin_petugas_viewer_active" ON public.qurban_shares;
CREATE POLICY qurban_shares_select_staff ON public.qurban_shares FOR SELECT TO authenticated USING(public.loan_is_staff());
DROP POLICY IF EXISTS "qurban_registrations_select_admin_petugas_viewer_active" ON public.qurban_registrations;
CREATE POLICY qurban_registrations_select_staff ON public.qurban_registrations FOR SELECT TO authenticated USING(public.loan_is_staff());
DROP POLICY IF EXISTS "qurban_participants_select_admin_petugas_viewer_active" ON public.qurban_participants;
CREATE POLICY qurban_participants_select_staff ON public.qurban_participants FOR SELECT TO authenticated USING(public.loan_is_staff());
DROP POLICY IF EXISTS "qurban_coupons_select_all_active" ON public.qurban_coupons;
CREATE POLICY qurban_coupons_select_staff ON public.qurban_coupons FOR SELECT TO authenticated USING(public.loan_is_staff());
DROP POLICY IF EXISTS qurban_photos_staff_guard ON storage.objects;
DROP POLICY IF EXISTS qurban_photos_public_read ON storage.objects;
UPDATE storage.buckets SET public=false WHERE id='qurban-photos';
CREATE POLICY qurban_photos_staff_guard ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
 USING(bucket_id<>'qurban-photos' OR public.loan_is_staff())
 WITH CHECK(bucket_id<>'qurban-photos' OR public.loan_is_staff());

-- Only explicitly linked shares belong to an individual. Legacy source links
-- annotate the same share; they do not create a second participation.
CREATE FUNCTION public.contact_profile_qurban_v1(p_id uuid,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_id IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: profile'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_id) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.qurban_shares WHERE contact_id=p_id),
  'shares',coalesce(jsonb_agg(t.item ORDER BY t.tanggal DESC,t.id DESC),'[]'::jsonb)) INTO result
 FROM (SELECT s.id,e.tanggal,jsonb_build_object('id',s.id,'event_id',e.id,'event_name',e.nama,'event_date',e.tanggal,'animal_id',a.id,'animal_number',a.nomor,'animal_kind',a.jenis,'slot',s.urutan,'nominal',s.nominal,'payment_status',s.status_pembayaran,'identity_snapshot',s.identitas_snapshot,'source_name',s.legacy_source_context->>'source_name','registration_id',p.qurban_registration_id,'participant_id',p.id,'source_person_id',s.muzakki_id,
  'coupons',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'number',c.coupon_number,'status',c.status,'expires_at',c.expires_at,'redeemed_at',c.redeemed_at) ORDER BY c.created_at,c.id) FROM public.qurban_coupons c WHERE c.qurban_share_id=s.id),'[]'::jsonb)) item
 FROM public.qurban_shares s JOIN public.qurban_animals a ON a.id=s.animal_id JOIN public.qurban_events e ON e.id=a.event_id
 LEFT JOIN public.qurban_legacy_participant_links l ON l.share_id=s.id LEFT JOIN public.qurban_participants p ON p.id=l.participant_id
 WHERE s.contact_id=p_id ORDER BY e.tanggal DESC,s.id DESC LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t;
 RETURN result;
END $$;

-- Aggregate at source without API row limits. Legacy registrations are not
-- added to shares: converted rows are already represented by the share.
CREATE FUNCTION public.qurban_dashboard_contact_v1(p_event uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.loan_has_active_legacy_profile() OR public.get_current_user_role() NOT IN ('admin','petugas','viewer') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_event IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.qurban_events WHERE id=p_event) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 WITH ev AS (SELECT * FROM public.qurban_events WHERE p_event IS NULL OR id=p_event),
 animals AS (SELECT a.* FROM public.qurban_animals a JOIN ev ON ev.id=a.event_id),
 shares AS (SELECT s.*,a.event_id AS animal_event,a.jenis AS animal_kind FROM public.qurban_shares s JOIN animals a ON a.id=s.animal_id),
 coupons AS (SELECT c.* FROM public.qurban_coupons c JOIN ev ON ev.id=c.event_id)
 SELECT jsonb_build_object(
  'totalSapi',(SELECT count(*) FROM animals WHERE jenis='sapi'),'totalKambing',(SELECT count(*) FROM animals WHERE jenis='kambing'),
  'totalPeserta',(SELECT count(*) FROM shares),'uniqueParticipants',(SELECT count(DISTINCT contact_id) FROM shares WHERE contact_id IS NOT NULL),
  'unmappedShares',(SELECT count(*) FROM shares WHERE contact_id IS NULL),
  'legacyRegistrationsPending',CASE WHEN p_event IS NULL THEN (SELECT count(*) FROM public.qurban_registrations r WHERE NOT EXISTS(SELECT 1 FROM public.qurban_legacy_registration_links l WHERE l.registration_id=r.id)) ELSE NULL END,
  'legacyParticipantsPending',CASE WHEN p_event IS NULL THEN (SELECT count(*) FROM public.qurban_participants p WHERE NOT EXISTS(SELECT 1 FROM public.qurban_legacy_participant_links l WHERE l.participant_id=p.id)) ELSE NULL END,
  'totalNominal',coalesce((SELECT sum(nominal) FROM shares),0),'lunasCount',(SELECT count(*) FROM shares WHERE status_pembayaran='lunas'),'lunasNominal',coalesce((SELECT sum(nominal) FROM shares WHERE status_pembayaran='lunas'),0),
  'belumBayarCount',(SELECT count(*) FROM shares WHERE status_pembayaran='belum_bayar'),'belumBayarNominal',coalesce((SELECT sum(nominal) FROM shares WHERE status_pembayaran='belum_bayar'),0),
  'couponsIssued',(SELECT count(*) FROM coupons),'couponsRedeemed',(SELECT count(*) FROM coupons WHERE status='redeemed'),
  'pesertaSapi',(SELECT count(*) FROM shares WHERE animal_kind='sapi'),'pesertaDomba',(SELECT count(*) FROM shares WHERE animal_kind='kambing'),
  'nominalSapi',coalesce((SELECT sum(nominal) FROM shares WHERE animal_kind='sapi'),0),'nominalDomba',coalesce((SELECT sum(nominal) FROM shares WHERE animal_kind='kambing'),0),
  'sisaSlotSapi',(SELECT count(*)*7 FROM animals WHERE jenis='sapi')-(SELECT count(*) FROM shares WHERE animal_kind='sapi'),
  'sisaSlotDomba',(SELECT count(*) FROM animals WHERE jenis='kambing')-(SELECT count(*) FROM shares WHERE animal_kind='kambing'),
  'perEvent',coalesce((SELECT jsonb_agg(jsonb_build_object('event',to_jsonb(e),'sapiCount',(SELECT count(*) FROM animals a WHERE a.event_id=e.id AND a.jenis='sapi'),'kambingCount',(SELECT count(*) FROM animals a WHERE a.event_id=e.id AND a.jenis='kambing'),
   'pesertaCount',(SELECT count(*) FROM shares s WHERE s.animal_event=e.id),'uniqueParticipants',(SELECT count(DISTINCT contact_id) FROM shares s WHERE s.animal_event=e.id AND contact_id IS NOT NULL),'unmappedShares',(SELECT count(*) FROM shares s WHERE s.animal_event=e.id AND contact_id IS NULL),
   'lunasNominal',coalesce((SELECT sum(nominal) FROM shares s WHERE s.animal_event=e.id AND status_pembayaran='lunas'),0),'belumBayarNominal',coalesce((SELECT sum(nominal) FROM shares s WHERE s.animal_event=e.id AND status_pembayaran='belum_bayar'),0),
   'couponsIssued',(SELECT count(*) FROM coupons c WHERE c.event_id=e.id),'couponsRedeemed',(SELECT count(*) FROM coupons c WHERE c.event_id=e.id AND c.status='redeemed')) ORDER BY e.tanggal DESC,e.id) FROM ev e),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.contact_profile_qurban_v1(uuid,integer,integer),public.qurban_dashboard_contact_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_profile_qurban_v1(uuid,integer,integer),public.qurban_dashboard_contact_v1(uuid) TO authenticated;
COMMIT;
