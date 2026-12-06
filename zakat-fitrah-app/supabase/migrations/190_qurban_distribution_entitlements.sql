BEGIN;

-- Entitlements are separate from issued coupons; existing coupons remain unchanged.
CREATE TABLE public.qurban_distribution_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.qurban_events(id) ON DELETE RESTRICT,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
  category text NOT NULL CHECK (category IN ('mustahik', 'pengurban')),
  mustahik_id uuid REFERENCES public.mustahik(id) ON DELETE RESTRICT,
  default_quota integer NOT NULL CHECK (default_quota >= 0),
  approved_quota integer NOT NULL CHECK (approved_quota >= 0),
  paid_share_ids uuid[] NOT NULL DEFAULT '{}',
  decision_note text,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  updated_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, contact_id, category),
  CHECK (category = 'mustahik' OR mustahik_id IS NULL)
);

ALTER TABLE public.qurban_distribution_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qurban_distribution_entitlements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.qurban_distribution_entitlements TO authenticated;
CREATE POLICY qurban_entitlements_staff_select ON public.qurban_distribution_entitlements
  FOR SELECT TO authenticated USING (public.loan_is_staff());

CREATE FUNCTION public.qurban_entitlement_list_v1(p_event uuid,p_search text DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; q text:=NULLIF(btrim(p_search),'');
BEGIN
 PERFORM public.contact_require_staff();
 IF p_event IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 OR length(coalesce(q,''))>200 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 SELECT jsonb_build_object(
  'total',(SELECT count(*) FROM public.qurban_distribution_entitlements e JOIN public.contacts c ON c.id=e.contact_id
    WHERE e.event_id=p_event AND (q IS NULL OR c.full_name ILIKE '%'||q||'%')),
  'data',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY lower(t.full_name),t.id) FROM (
    SELECT e.id,e.contact_id,e.category,e.mustahik_id,e.default_quota,e.approved_quota,e.decision_note,e.paid_share_ids,c.full_name,c.address,c.phone
    FROM public.qurban_distribution_entitlements e JOIN public.contacts c ON c.id=e.contact_id
    WHERE e.event_id=p_event AND (q IS NULL OR c.full_name ILIKE '%'||q||'%')
    ORDER BY lower(c.full_name),e.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size
  ) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

-- This operation records a reviewed decision, not an issuance. A future issuance
-- operation must revalidate current payment status and serialize quota usage.
CREATE FUNCTION public.qurban_set_entitlement_v1(
  p_request uuid, p_event uuid, p_contact uuid, p_category text,
  p_quota integer DEFAULT NULL, p_mustahik uuid DEFAULT NULL, p_note text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  previous jsonb; result jsonb; item public.qurban_distribution_entitlements%ROWTYPE;
  base_quota integer; approved integer; shares uuid[]; note text := NULLIF(btrim(p_note), '');
BEGIN
  previous := public.contact_operation_begin('qurban_set_entitlement', p_request,
    jsonb_build_object('event',p_event,'contact',p_contact,'category',p_category,
                       'quota',p_quota,'mustahik',p_mustahik,'note',p_note));
  IF previous IS NOT NULL THEN RETURN previous; END IF;
  IF p_event IS NULL OR p_contact IS NULL OR p_category IS NULL
     OR p_category NOT IN ('mustahik','pengurban') OR p_quota < 0
     OR length(coalesce(note,'')) > 2000 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: qurban entitlement';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.qurban_events WHERE id=p_event) THEN RAISE EXCEPTION 'QURBAN_EVENT_NOT_FOUND'; END IF;
  PERFORM 1 FROM public.contacts WHERE id=p_contact AND active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_CONTACT_NOT_FOUND'; END IF;

  IF p_category='mustahik' THEN
    IF p_mustahik IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.mustahik m
      WHERE m.id=p_mustahik AND m.is_active AND m.contact_id=p_contact
    ) THEN RAISE EXCEPTION 'QURBAN_MUSTAHIK_CONTACT_MISMATCH'; END IF;
    base_quota := 1; shares := '{}';
  ELSE
    IF p_mustahik IS NOT NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR: mustahik'; END IF;
    SELECT coalesce(sum(CASE a.jenis WHEN 'sapi' THEN 5 WHEN 'kambing' THEN 3 ELSE 0 END),0)::integer,
           coalesce(array_agg(s.id ORDER BY s.id), '{}'::uuid[])
      INTO base_quota, shares
      FROM public.qurban_shares s JOIN public.qurban_animals a ON a.id=s.animal_id
      WHERE a.event_id=p_event AND s.contact_id=p_contact AND s.status_pembayaran='lunas';
    IF base_quota=0 THEN RAISE EXCEPTION 'QURBAN_NO_PAID_SHARE'; END IF;
  END IF;
  approved := coalesce(p_quota,base_quota);
  IF (EXISTS (SELECT 1 FROM public.qurban_distribution_entitlements
             WHERE event_id=p_event AND contact_id=p_contact AND category<>p_category)
      OR (p_category='mustahik' AND EXISTS (
        SELECT 1 FROM public.qurban_shares s JOIN public.qurban_animals a ON a.id=s.animal_id
        WHERE a.event_id=p_event AND s.contact_id=p_contact AND s.status_pembayaran='lunas')))
     AND note IS NULL THEN RAISE EXCEPTION 'QURBAN_CATEGORY_DECISION_REQUIRED'; END IF;

  SELECT to_jsonb(e) INTO previous FROM public.qurban_distribution_entitlements e
    WHERE e.event_id=p_event AND e.contact_id=p_contact AND e.category=p_category;
  INSERT INTO public.qurban_distribution_entitlements(event_id,contact_id,category,mustahik_id,default_quota,approved_quota,paid_share_ids,decision_note,created_by,updated_by)
  VALUES(p_event,p_contact,p_category,p_mustahik,base_quota,approved,shares,note,auth.uid(),auth.uid())
  ON CONFLICT(event_id,contact_id,category) DO UPDATE SET
    mustahik_id=EXCLUDED.mustahik_id, default_quota=EXCLUDED.default_quota,
    approved_quota=EXCLUDED.approved_quota, paid_share_ids=EXCLUDED.paid_share_ids,
    decision_note=EXCLUDED.decision_note, updated_by=auth.uid(), updated_at=now()
  RETURNING * INTO item;
  result := to_jsonb(item);
  INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value)
    VALUES(auth.uid(),'qurban_entitlement_set',p_contact,'qurban_distribution_v1',note,previous,result);
  RETURN public.contact_operation_finish('qurban_set_entitlement',p_request,result);
END $$;

REVOKE ALL ON FUNCTION public.qurban_set_entitlement_v1(uuid,uuid,uuid,text,integer,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_set_entitlement_v1(uuid,uuid,uuid,text,integer,uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.qurban_entitlement_list_v1(uuid,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_entitlement_list_v1(uuid,text,integer,integer) TO authenticated;
COMMIT;
