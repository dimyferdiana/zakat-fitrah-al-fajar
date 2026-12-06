BEGIN;

-- Existing shares remain untouched and must be reviewed in task 7.5.
ALTER TABLE public.qurban_shares
 ADD COLUMN event_id uuid REFERENCES public.qurban_events(id) ON DELETE RESTRICT,
 ADD COLUMN contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT,
 ADD COLUMN registrant_contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT,
 ADD COLUMN payer_contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT,
 ADD COLUMN legacy_behalf_name text,
 ADD COLUMN legacy_source_context jsonb;
CREATE INDEX qurban_shares_contact_event_idx ON public.qurban_shares(contact_id,event_id);

-- Serialize all inserts, including the existing legacy entry point, on the animal.
CREATE OR REPLACE FUNCTION public.enforce_qurban_share_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.qurban_animals%ROWTYPE; capacity integer; n integer; linked uuid;
BEGIN
 IF TG_OP='UPDATE' AND OLD.contact_id IS NOT NULL AND (NEW.contact_id,NEW.event_id,NEW.muzakki_id) IS DISTINCT FROM (OLD.contact_id,OLD.event_id,OLD.muzakki_id) THEN
  RAISE EXCEPTION 'QURBAN_SHARE_OWNER_IMMUTABLE';
 END IF;
 SELECT * INTO a FROM public.qurban_animals WHERE id=NEW.animal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_ANIMAL_NOT_FOUND'; END IF;
 capacity:=CASE a.jenis WHEN 'sapi' THEN 7 WHEN 'kambing' THEN 1 ELSE 0 END;
 IF NEW.urutan IS NULL OR NEW.urutan<1 OR NEW.urutan>capacity THEN RAISE EXCEPTION 'QURBAN_INVALID_SLOT: urutan slot di luar kapasitas hewan'; END IF;
 IF NEW.nominal IS NULL OR NEW.nominal<0 OR NEW.nominal='NaN'::numeric THEN RAISE EXCEPTION 'VALIDATION_ERROR: nominal'; END IF;
 SELECT count(*) INTO n FROM public.qurban_shares WHERE animal_id=NEW.animal_id AND id<>NEW.id;
 IF EXISTS(SELECT 1 FROM public.qurban_shares WHERE animal_id=NEW.animal_id AND urutan=NEW.urutan AND id<>NEW.id) THEN
  RAISE EXCEPTION 'QURBAN_SLOT_CONFLICT: slot sudah terisi, pilih slot lain' USING ERRCODE='23505';
 END IF;
 IF n>=capacity THEN RAISE EXCEPTION 'QURBAN_ANIMAL_FULL: slot hewan sudah penuh'; END IF;
 IF NEW.event_id IS NOT NULL AND NEW.event_id<>a.event_id THEN RAISE EXCEPTION 'QURBAN_EVENT_MISMATCH'; END IF;
 IF NEW.contact_id IS NOT NULL THEN
  SELECT contact_id INTO linked FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=NEW.muzakki_id::text AND status='linked';
  IF linked IS DISTINCT FROM NEW.contact_id OR NEW.event_id IS DISTINCT FROM a.event_id THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_MISMATCH'; END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER enforce_qurban_share_limit_trigger ON public.qurban_shares;
CREATE TRIGGER enforce_qurban_share_limit_trigger BEFORE INSERT OR UPDATE OF animal_id,urutan,muzakki_id,contact_id,event_id,nominal ON public.qurban_shares FOR EACH ROW EXECUTE FUNCTION public.enforce_qurban_share_limit();

CREATE FUNCTION public.qurban_guard_animal_assignment() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF (NEW.event_id,NEW.jenis) IS DISTINCT FROM (OLD.event_id,OLD.jenis) AND EXISTS(SELECT 1 FROM public.qurban_shares WHERE animal_id=OLD.id) THEN
  RAISE EXCEPTION 'QURBAN_ANIMAL_HAS_SHARES: hewan sudah memiliki peserta';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER qurban_guard_animal_assignment_trigger BEFORE UPDATE OF event_id,jenis ON public.qurban_animals FOR EACH ROW EXECUTE FUNCTION public.qurban_guard_animal_assignment();

CREATE FUNCTION public.qurban_assign_contact_share_v1(
 p_request uuid,p_event uuid,p_animal uuid,p_contact uuid,p_slot integer,p_nominal numeric,
 p_registrant uuid DEFAULT NULL,p_payer uuid DEFAULT NULL,p_note text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; person uuid; a public.qurban_animals%ROWTYPE; s public.qurban_shares%ROWTYPE; c uuid;
BEGIN
 result:=public.contact_operation_begin('qurban_assign_share',p_request,jsonb_build_object('event',p_event,'animal',p_animal,'contact',p_contact,'slot',p_slot,'nominal',p_nominal,'registrant',p_registrant,'payer',p_payer,'note',p_note));
 IF result IS NOT NULL THEN RETURN result; END IF;
 IF p_event IS NULL OR p_animal IS NULL OR p_contact IS NULL OR p_slot IS NULL OR p_nominal IS NULL OR p_nominal<0 OR p_nominal='NaN'::numeric OR length(coalesce(p_note,''))>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR: qurban share'; END IF;
 -- Match the bridge's advisory-lock order before taking contact row locks.
 PERFORM pg_advisory_xact_lock(hashtextextended('zakat-contact:'||p_contact::text,0));
 -- Lock all involved contacts in a stable order, then serialize on the animal.
 FOR c IN SELECT DISTINCT x FROM unnest(ARRAY[p_contact,p_registrant,p_payer]) x WHERE x IS NOT NULL ORDER BY x LOOP
  PERFORM 1 FROM public.contacts WHERE id=c AND active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_INACTIVE_CONTEXT_CONTACT'; END IF;
 END LOOP;
 person:=public.zakat_ensure_legacy_person(p_contact);
 SELECT * INTO a FROM public.qurban_animals WHERE id=p_animal FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_ANIMAL_NOT_FOUND'; END IF;
 IF a.event_id<>p_event THEN RAISE EXCEPTION 'QURBAN_EVENT_MISMATCH'; END IF;
 INSERT INTO public.qurban_shares(animal_id,event_id,contact_id,muzakki_id,urutan,nominal,registrant_contact_id,payer_contact_id,catatan,created_by)
 VALUES(p_animal,p_event,p_contact,person,p_slot,p_nominal,p_registrant,p_payer,p_note,auth.uid()) RETURNING * INTO s;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,after_value) VALUES(auth.uid(),'qurban_share_allocated',p_contact,'qurban_v1',to_jsonb(s));
 RETURN public.contact_operation_finish('qurban_assign_share',p_request,to_jsonb(s));
END $$;
REVOKE ALL ON FUNCTION public.qurban_assign_contact_share_v1(uuid,uuid,uuid,uuid,integer,numeric,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_assign_contact_share_v1(uuid,uuid,uuid,uuid,integer,numeric,uuid,uuid,text) TO authenticated;
COMMIT;
