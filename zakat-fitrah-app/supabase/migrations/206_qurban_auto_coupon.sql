BEGIN;

-- One durable issuance record per paid share. Historical shares are not
-- backfilled: doing so could create a second claim for an existing coupon.
CREATE TABLE public.qurban_auto_coupon_issuances (
 share_id uuid PRIMARY KEY REFERENCES public.qurban_shares(id) ON DELETE RESTRICT,
 event_id uuid NOT NULL REFERENCES public.qurban_events(id),
 contact_id uuid NOT NULL REFERENCES public.contacts(id),
 entitlement_id uuid NOT NULL REFERENCES public.qurban_distribution_entitlements(id),
 coupon_ids uuid[] NOT NULL,
 reversed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.qurban_auto_coupon_issuances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qurban_auto_coupon_issuances FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.qurban_guard_issued_quota() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE used integer;
BEGIN
 IF NEW.approved_quota < OLD.approved_quota THEN
  SELECT count(*) INTO used FROM public.qurban_coupons c
   WHERE c.entitlement_id=OLD.id AND c.qurban_share_id IS NULL AND c.status IN ('active','redeemed');
  IF NEW.approved_quota < used THEN RAISE EXCEPTION 'QURBAN_QUOTA_BELOW_ISSUED: tinjau kupon yang telah terbit sebelum mengurangi jumlah'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER qurban_guard_issued_quota BEFORE UPDATE OF approved_quota ON public.qurban_distribution_entitlements FOR EACH ROW EXECUTE FUNCTION public.qurban_guard_issued_quota();
REVOKE ALL ON FUNCTION public.qurban_guard_issued_quota() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.qurban_auto_issue_paid_share(p_share uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.qurban_shares%ROWTYPE; e public.qurban_distribution_entitlements%ROWTYPE;
 event_row public.qurban_events%ROWTYPE; kind text; quota integer; approved integer;
 result jsonb; issue_result jsonb; expires timestamptz;
BEGIN
 SELECT * INTO s FROM public.qurban_shares WHERE id=p_share FOR UPDATE;
 IF NOT FOUND OR s.status_pembayaran <> 'lunas' OR s.contact_id IS NULL THEN RETURN; END IF;
 IF EXISTS (SELECT 1 FROM public.qurban_auto_coupon_issuances WHERE share_id=p_share AND reversed_at IS NULL) THEN RETURN; END IF;
 SELECT a.jenis INTO kind FROM public.qurban_animals a WHERE a.id=s.animal_id AND a.event_id=s.event_id;
 SELECT * INTO event_row FROM public.qurban_events WHERE id=s.event_id;
 IF kind IS NULL OR event_row.id IS NULL THEN RAISE EXCEPTION 'QURBAN_AUTO_EVENT_NOT_FOUND'; END IF;
 expires := (event_row.tanggal::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta';
 IF expires <= now() THEN RAISE EXCEPTION 'QURBAN_AUTO_EVENT_EXPIRED: tanggal event sudah lewat; periksa tanggal event sebelum pelunasan'; END IF;
 quota := CASE kind WHEN 'sapi' THEN event_row.kupon_sapi_per_bagian WHEN 'kambing' THEN event_row.kupon_kambing ELSE NULL END;
 IF quota IS NULL THEN RAISE EXCEPTION 'QURBAN_AUTO_ANIMAL_UNSUPPORTED'; END IF;
 SELECT * INTO e FROM public.qurban_distribution_entitlements WHERE event_id=s.event_id AND contact_id=s.contact_id AND category='pengurban' FOR UPDATE;
 IF FOUND THEN
   -- Preserve an existing individual exception and only add this new share.
   approved := e.approved_quota + CASE WHEN s.id=ANY(e.paid_share_ids) THEN 0 ELSE quota END;
 ELSE
   approved := NULL;
 END IF;
 -- The existing operation enforces the decision for a person who is also a
 -- mustahik, as well as audit, source validity and quota adjustment.
 result := public.qurban_set_entitlement_v1(gen_random_uuid(),s.event_id,s.contact_id,'pengurban',approved,NULL,coalesce(e.decision_note,s.payment_note));
 e.id := (result->>'id')::uuid;
 issue_result := public.qurban_issue_entitlement_v1(gen_random_uuid(),s.event_id,e.id,quota,expires);
 INSERT INTO public.qurban_auto_coupon_issuances(share_id,event_id,contact_id,entitlement_id,coupon_ids)
 VALUES(s.id,s.event_id,s.contact_id,e.id,ARRAY(SELECT jsonb_array_elements_text(issue_result->'coupon_ids')::uuid))
 ON CONFLICT (share_id) DO UPDATE SET coupon_ids=public.qurban_auto_coupon_issuances.coupon_ids||EXCLUDED.coupon_ids, reversed_at=NULL;
END $$;
REVOKE ALL ON FUNCTION public.qurban_auto_issue_paid_share(uuid) FROM PUBLIC,anon,authenticated;

ALTER FUNCTION public.qurban_assign_payment_v1(uuid,uuid,uuid,uuid,integer,numeric,text,text,uuid,uuid,text,uuid) RENAME TO qurban_assign_payment_before_auto_v1;
ALTER FUNCTION public.qurban_update_payment_v1(uuid,uuid,text,text,text) RENAME TO qurban_update_payment_before_auto_v1;
REVOKE ALL ON FUNCTION public.qurban_assign_payment_before_auto_v1(uuid,uuid,uuid,uuid,integer,numeric,text,text,uuid,uuid,text,uuid), public.qurban_update_payment_before_auto_v1(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.qurban_assign_payment_v1(p_request uuid,p_event uuid,p_animal uuid,p_contact uuid,p_slot integer,p_nominal numeric,p_status text,p_payment_note text DEFAULT NULL,p_registrant uuid DEFAULT NULL,p_payer uuid DEFAULT NULL,p_note text DEFAULT NULL,p_representative uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 PERFORM pg_advisory_xact_lock(hashtextextended(p_event::text||':'||p_contact::text,0));
 result := public.qurban_assign_payment_before_auto_v1(p_request,p_event,p_animal,p_contact,p_slot,p_nominal,p_status,p_payment_note,p_registrant,p_payer,p_note,p_representative);
 IF p_status='lunas' THEN PERFORM public.qurban_auto_issue_paid_share((result->>'id')::uuid); END IF;
 RETURN result;
END $$;

CREATE FUNCTION public.qurban_update_payment_v1(p_request uuid,p_share uuid,p_expected_status text,p_status text,p_payment_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; s public.qurban_shares%ROWTYPE;
BEGIN
 PERFORM public.contact_require_staff();
 SELECT * INTO s FROM public.qurban_shares WHERE id=p_share;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(s.event_id::text||':'||s.contact_id::text,0));
 IF p_status <> 'lunas' AND s.status_pembayaran='lunas' AND EXISTS (
   SELECT 1 FROM public.qurban_auto_coupon_issuances i
   JOIN public.qurban_coupons c ON c.id=ANY(i.coupon_ids)
   WHERE i.share_id=s.id AND c.status IN ('active','redeemed')
 ) THEN RAISE EXCEPTION 'QURBAN_AUTO_COUPON_REVIEW_REQUIRED: kupon aktif atau sudah ditebus; tinjau kupon sebelum mengubah pembayaran'; END IF;
 result := public.qurban_update_payment_before_auto_v1(p_request,p_share,p_expected_status,p_status,p_payment_note);
 IF p_status <> 'lunas' AND s.status_pembayaran='lunas' THEN UPDATE public.qurban_auto_coupon_issuances SET reversed_at=now() WHERE share_id=p_share; END IF;
 IF p_status='lunas' THEN PERFORM public.qurban_auto_issue_paid_share(p_share); END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.qurban_assign_payment_v1(uuid,uuid,uuid,uuid,integer,numeric,text,text,uuid,uuid,text,uuid),public.qurban_update_payment_v1(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_assign_payment_v1(uuid,uuid,uuid,uuid,integer,numeric,text,text,uuid,uuid,text,uuid),public.qurban_update_payment_v1(uuid,uuid,text,text,text) TO authenticated;
COMMIT;
