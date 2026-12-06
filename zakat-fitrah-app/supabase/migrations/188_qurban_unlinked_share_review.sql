BEGIN;

-- A source correction must update already-linked shares in the same transaction.
-- Only this server trigger can create the short-lived authorization.
CREATE TABLE public.qurban_source_correction_permits (
 backend integer NOT NULL, transaction_id bigint NOT NULL, share_id uuid NOT NULL,
 old_contact uuid NOT NULL, new_contact uuid NOT NULL,
 PRIMARY KEY(backend,transaction_id,share_id)
);
ALTER TABLE public.qurban_source_correction_permits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qurban_source_correction_permits FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.enforce_qurban_share_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.qurban_animals%ROWTYPE; capacity integer; n integer; linked uuid;
BEGIN
 IF TG_OP='UPDATE' AND OLD.contact_id IS NOT NULL AND (NEW.contact_id,NEW.event_id,NEW.muzakki_id) IS DISTINCT FROM (OLD.contact_id,OLD.event_id,OLD.muzakki_id) THEN
  IF NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.muzakki_id IS DISTINCT FROM OLD.muzakki_id OR NOT EXISTS(
   SELECT 1 FROM public.qurban_source_correction_permits WHERE backend=pg_backend_pid() AND transaction_id=txid_current() AND share_id=OLD.id AND old_contact=OLD.contact_id AND new_contact=NEW.contact_id
  ) THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_IMMUTABLE'; END IF;
 END IF;
 SELECT * INTO a FROM public.qurban_animals WHERE id=NEW.animal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_ANIMAL_NOT_FOUND'; END IF;
 capacity:=CASE a.jenis WHEN 'sapi' THEN 7 WHEN 'kambing' THEN 1 ELSE 0 END;
 IF NEW.urutan IS NULL OR NEW.urutan<1 OR NEW.urutan>capacity THEN RAISE EXCEPTION 'QURBAN_INVALID_SLOT: urutan slot di luar kapasitas hewan'; END IF;
 IF NEW.nominal IS NULL OR NEW.nominal<0 OR NEW.nominal='NaN'::numeric THEN RAISE EXCEPTION 'VALIDATION_ERROR: nominal'; END IF;
 SELECT count(*) INTO n FROM public.qurban_shares WHERE animal_id=NEW.animal_id AND id<>NEW.id;
 IF EXISTS(SELECT 1 FROM public.qurban_shares WHERE animal_id=NEW.animal_id AND urutan=NEW.urutan AND id<>NEW.id) THEN RAISE EXCEPTION 'QURBAN_SLOT_CONFLICT: slot sudah terisi, pilih slot lain' USING ERRCODE='23505'; END IF;
 IF n>=capacity THEN RAISE EXCEPTION 'QURBAN_ANIMAL_FULL: slot hewan sudah penuh'; END IF;
 IF NEW.event_id IS NOT NULL AND NEW.event_id<>a.event_id THEN RAISE EXCEPTION 'QURBAN_EVENT_MISMATCH'; END IF;
 IF NEW.contact_id IS NOT NULL THEN
  SELECT contact_id INTO linked FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=NEW.muzakki_id::text AND status='linked';
  IF linked IS DISTINCT FROM NEW.contact_id OR NEW.event_id IS DISTINCT FROM a.event_id THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_MISMATCH'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.qurban_follow_source_correction() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.qurban_shares%ROWTYPE;
BEGIN
 IF OLD.source_system<>'legacy' OR OLD.source_table<>'muzakki' OR OLD.status<>'linked' OR NEW.status<>'linked' OR NEW.contact_id IS NOT DISTINCT FROM OLD.contact_id THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.qurban_shares WHERE muzakki_id::text=OLD.source_id AND contact_id IS NOT NULL AND contact_id<>OLD.contact_id) THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_MISMATCH'; END IF;
 FOR s IN SELECT * FROM public.qurban_shares WHERE muzakki_id::text=OLD.source_id AND contact_id=OLD.contact_id ORDER BY id FOR UPDATE LOOP
  INSERT INTO public.qurban_source_correction_permits VALUES(pg_backend_pid(),txid_current(),s.id,OLD.contact_id,NEW.contact_id);
  UPDATE public.qurban_shares SET contact_id=NEW.contact_id WHERE id=s.id;
  UPDATE public.qurban_legacy_participant_links SET contact_id=NEW.contact_id WHERE share_id=s.id AND contact_id=OLD.contact_id;
  DELETE FROM public.qurban_source_correction_permits WHERE backend=pg_backend_pid() AND transaction_id=txid_current() AND share_id=s.id;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER qurban_follow_source_correction_trigger AFTER UPDATE OF contact_id ON public.contact_source_mappings FOR EACH ROW EXECUTE FUNCTION public.qurban_follow_source_correction();
REVOKE ALL ON FUNCTION public.qurban_follow_source_correction() FROM PUBLIC,anon,authenticated;

-- No identity is inferred from names or from the absence of a registration.
CREATE FUNCTION public.qurban_unlinked_shares_v1(p_page integer DEFAULT 1,p_page_size integer DEFAULT 20) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_page IS NULL OR p_page_size IS NULL OR p_page<1 OR p_page_size NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.qurban_shares WHERE contact_id IS NULL),'data',coalesce(jsonb_agg(t.item ORDER BY t.created_at,t.id),'[]'::jsonb)) INTO result
 FROM (SELECT s.id,s.created_at,jsonb_build_object('id',s.id,'version',md5(to_jsonb(s)::text),'muzakki_id',s.muzakki_id,'source_name',m.nama_kk,'source_kind',m.jenis_identitas,'source_verified',m.identitas_terverifikasi,'source_active',m.aktif,'mapping_status',coalesce(sm.status,'unreviewed'),'mapped_contact_id',sm.contact_id,'animal_id',a.id,'animal_number',a.nomor,'animal_kind',a.jenis,'event_id',a.event_id,'event_name',e.nama,'slot',s.urutan,'nominal',s.nominal,'payment_status',s.status_pembayaran,'registration_id',p.qurban_registration_id,'participant_id',pl.participant_id)
 item FROM public.qurban_shares s JOIN public.muzakki m ON m.id=s.muzakki_id JOIN public.qurban_animals a ON a.id=s.animal_id JOIN public.qurban_events e ON e.id=a.event_id
 LEFT JOIN public.contact_source_mappings sm ON sm.source_system='legacy' AND sm.source_table='muzakki' AND sm.source_id=s.muzakki_id::text
 LEFT JOIN public.qurban_legacy_participant_links pl ON pl.share_id=s.id LEFT JOIN public.qurban_participants p ON p.id=pl.participant_id
 WHERE s.contact_id IS NULL ORDER BY s.created_at,s.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t;
 RETURN result;
END $$;

CREATE FUNCTION public.qurban_link_unlinked_share_v1(p_request uuid,p_share uuid,p_expected text,p_contact uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; s public.qurban_shares%ROWTYPE; animal uuid; event uuid; mapped uuid;
BEGIN
 r:=public.contact_operation_begin('qurban_unlinked_share',p_request,jsonb_build_object('share',p_share,'expected',p_expected,'contact',p_contact,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_share IS NULL OR p_expected IS NULL OR p_contact IS NULL OR length(btrim(coalesce(p_reason,'')))<3 THEN RAISE EXCEPTION 'VALIDATION_ERROR: review'; END IF;
 SELECT animal_id INTO animal FROM public.qurban_shares WHERE id=p_share;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 SELECT event_id INTO event FROM public.qurban_animals WHERE id=animal FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QURBAN_ANIMAL_NOT_FOUND'; END IF;
 SELECT * INTO s FROM public.qurban_shares WHERE id=p_share FOR UPDATE;
 IF NOT FOUND OR s.animal_id<>animal OR md5(to_jsonb(s)::text) IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 IF s.contact_id IS NOT NULL THEN RAISE EXCEPTION 'QURBAN_LEGACY_ALREADY_REVIEWED'; END IF;
 SELECT contact_id INTO mapped FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=s.muzakki_id::text AND status='linked';
 IF mapped IS DISTINCT FROM p_contact OR NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_contact AND active) OR NOT EXISTS(SELECT 1 FROM public.muzakki WHERE id=s.muzakki_id AND aktif AND jenis_identitas='individu' AND identitas_terverifikasi) THEN RAISE EXCEPTION 'QURBAN_SOURCE_REVIEW_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM public.qurban_legacy_participant_links WHERE share_id=s.id AND contact_id IS NOT NULL AND contact_id<>p_contact) THEN RAISE EXCEPTION 'QURBAN_SHARE_OWNER_MISMATCH'; END IF;
 UPDATE public.qurban_shares SET contact_id=p_contact,event_id=event WHERE id=s.id RETURNING * INTO s;
 UPDATE public.qurban_legacy_participant_links SET contact_id=p_contact,reason=btrim(p_reason),actor_id=auth.uid(),reviewed_at=now() WHERE share_id=s.id AND contact_id IS NULL;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'qurban_unlinked_share_review',p_contact,'qurban_v1',btrim(p_reason),jsonb_build_object('share_id',s.id,'muzakki_id',s.muzakki_id,'event_id',event));
 RETURN public.contact_operation_finish('qurban_unlinked_share',p_request,jsonb_build_object('share_id',s.id,'contact_id',p_contact,'event_id',event));
END $$;
REVOKE ALL ON FUNCTION public.qurban_unlinked_shares_v1(integer,integer),public.qurban_link_unlinked_share_v1(uuid,uuid,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_unlinked_shares_v1(integer,integer),public.qurban_link_unlinked_share_v1(uuid,uuid,text,uuid,text) TO authenticated;
COMMIT;
