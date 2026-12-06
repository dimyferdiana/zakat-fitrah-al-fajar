BEGIN;

-- Existing events keep the previously applicable defaults; no entitlement or
-- issued coupon is rewritten when an event's settings change.
ALTER TABLE public.qurban_events
  ADD COLUMN kupon_sapi_per_bagian integer NOT NULL DEFAULT 5 CHECK (kupon_sapi_per_bagian BETWEEN 1 AND 1000),
  ADD COLUMN kupon_kambing integer NOT NULL DEFAULT 3 CHECK (kupon_kambing BETWEEN 1 AND 1000),
  ADD COLUMN kupon_mustahik integer NOT NULL DEFAULT 1 CHECK (kupon_mustahik BETWEEN 1 AND 1000);

-- Preserve the reviewed entitlement operation, including audit and retry;
-- replace only the hard-coded defaults and fail the migration if it drifted.
DO $$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.qurban_set_entitlement_v1(uuid,uuid,uuid,text,integer,uuid,text)'::regprocedure) INTO definition;
 updated := replace(definition, 'base_quota := 1; shares := ''{}'';',
   'SELECT kupon_mustahik INTO base_quota FROM public.qurban_events WHERE id=p_event; shares := ''{}'';');
 IF updated = definition THEN RAISE EXCEPTION 'Unexpected mustahik entitlement definition'; END IF;
 definition := updated;
 updated := replace(definition,
   'SELECT coalesce(sum(CASE a.jenis WHEN ''sapi'' THEN 5 WHEN ''kambing'' THEN 3 ELSE 0 END),0)::integer,',
   'SELECT coalesce(sum(CASE a.jenis WHEN ''sapi'' THEN (SELECT kupon_sapi_per_bagian FROM public.qurban_events WHERE id=p_event) WHEN ''kambing'' THEN (SELECT kupon_kambing FROM public.qurban_events WHERE id=p_event) ELSE 0 END),0)::integer,');
 IF updated = definition THEN RAISE EXCEPTION 'Unexpected pengurban entitlement definition'; END IF;
 EXECUTE updated;
END $$;
COMMIT;
