BEGIN;

ALTER TABLE public.qurban_shares ADD COLUMN payment_note text, ADD COLUMN identitas_snapshot jsonb, ADD COLUMN context_snapshot jsonb,
 ADD COLUMN representative_contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT;

CREATE TABLE public.qurban_share_versions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 share_id uuid NOT NULL, event text NOT NULL CHECK(event IN ('created','baseline','corrected','deleted')),
 actor_id uuid, recorded_at timestamptz NOT NULL DEFAULT now(), data jsonb NOT NULL
);
CREATE INDEX qurban_share_versions_share_idx ON public.qurban_share_versions(share_id,id);
ALTER TABLE public.qurban_share_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qurban_share_versions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.qurban_share_versions TO authenticated;
CREATE POLICY qurban_share_versions_staff ON public.qurban_share_versions FOR SELECT TO authenticated USING(public.loan_is_staff());

CREATE FUNCTION public.qurban_share_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN NEW.identitas_snapshot:=OLD.identitas_snapshot; RETURN NEW; END IF;
 IF NEW.contact_id IS NOT NULL THEN
  SELECT jsonb_build_object('contact_id',id,'nama',full_name,'alamat',address,'telepon',phone,'version',version) INTO NEW.identitas_snapshot FROM public.contacts WHERE id=NEW.contact_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER qurban_share_snapshot_trigger BEFORE INSERT OR UPDATE ON public.qurban_shares FOR EACH ROW EXECUTE FUNCTION public.qurban_share_snapshot();
CREATE FUNCTION public.qurban_share_version() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE row_data jsonb;
BEGIN
 IF TG_OP='UPDATE' AND (to_jsonb(NEW)-'updated_at') IS NOT DISTINCT FROM (to_jsonb(OLD)-'updated_at') THEN RETURN NEW; END IF;
 IF TG_OP<>'INSERT' AND NOT EXISTS(SELECT 1 FROM public.qurban_share_versions WHERE share_id=OLD.id) THEN
  INSERT INTO public.qurban_share_versions(share_id,event,actor_id,data) VALUES(OLD.id,'baseline',auth.uid(),to_jsonb(OLD));
 END IF;
 row_data:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 INSERT INTO public.qurban_share_versions(share_id,event,actor_id,data) VALUES((row_data->>'id')::uuid,CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'corrected' ELSE 'deleted' END,auth.uid(),row_data);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER qurban_share_version_trigger AFTER INSERT OR UPDATE OR DELETE ON public.qurban_shares FOR EACH ROW EXECUTE FUNCTION public.qurban_share_version();

CREATE FUNCTION public.qurban_assign_payment_v1(p_request uuid,p_event uuid,p_animal uuid,p_contact uuid,p_slot integer,p_nominal numeric,p_status text,p_payment_note text DEFAULT NULL,p_registrant uuid DEFAULT NULL,p_payer uuid DEFAULT NULL,p_note text DEFAULT NULL,p_representative uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; s public.qurban_shares%ROWTYPE;
BEGIN
 r:=public.contact_operation_begin('qurban_assign_payment',p_request,jsonb_build_object('event',p_event,'animal',p_animal,'contact',p_contact,'slot',p_slot,'nominal',p_nominal,'status',p_status,'payment_note',p_payment_note,'registrant',p_registrant,'payer',p_payer,'note',p_note,'representative',p_representative));
 IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_status IS NULL OR p_status NOT IN ('lunas','belum_bayar') OR length(coalesce(p_payment_note,''))>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pembayaran'; END IF;
 IF p_representative IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_representative AND active) THEN RAISE EXCEPTION 'QURBAN_INACTIVE_CONTEXT_CONTACT'; END IF;
 r:=public.qurban_assign_contact_share_v1(p_request,p_event,p_animal,p_contact,p_slot,p_nominal,p_registrant,p_payer,p_note);
 UPDATE public.qurban_shares SET status_pembayaran=p_status,payment_note=NULLIF(btrim(p_payment_note),''),representative_contact_id=p_representative,
  context_snapshot=jsonb_build_object(
   'registrant',(SELECT jsonb_build_object('id',id,'nama',full_name) FROM public.contacts WHERE id=p_registrant),
   'payer',(SELECT jsonb_build_object('id',id,'nama',full_name) FROM public.contacts WHERE id=p_payer),
   'representative',(SELECT jsonb_build_object('id',id,'nama',full_name) FROM public.contacts WHERE id=p_representative))
 WHERE id=(r->>'id')::uuid RETURNING * INTO s;
 RETURN public.contact_operation_finish('qurban_assign_payment',p_request,to_jsonb(s));
END $$;

CREATE FUNCTION public.qurban_update_payment_v1(p_request uuid,p_share uuid,p_expected_status text,p_status text,p_payment_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; s public.qurban_shares%ROWTYPE;
BEGIN
 r:=public.contact_operation_begin('qurban_payment',p_request,jsonb_build_object('share',p_share,'expected',p_expected_status,'status',p_status,'note',p_payment_note)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_status IS NULL OR p_status NOT IN ('lunas','belum_bayar') OR length(coalesce(p_payment_note,''))>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pembayaran'; END IF;
 SELECT * INTO s FROM public.qurban_shares WHERE id=p_share FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF s.status_pembayaran IS DISTINCT FROM p_expected_status THEN RAISE EXCEPTION 'QURBAN_PAYMENT_CONFLICT'; END IF;
 UPDATE public.qurban_shares SET status_pembayaran=p_status,payment_note=NULLIF(btrim(p_payment_note),'') WHERE id=p_share RETURNING * INTO s;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,after_value) VALUES(auth.uid(),'qurban_payment_updated',s.contact_id,'qurban_v1',to_jsonb(s));
 RETURN public.contact_operation_finish('qurban_payment',p_request,to_jsonb(s));
END $$;
REVOKE ALL ON FUNCTION public.qurban_assign_payment_v1(uuid,uuid,uuid,uuid,integer,numeric,text,text,uuid,uuid,text,uuid), public.qurban_update_payment_v1(uuid,uuid,text,text,text),public.qurban_share_snapshot(),public.qurban_share_version() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_assign_payment_v1(uuid,uuid,uuid,uuid,integer,numeric,text,text,uuid,uuid,text,uuid),public.qurban_update_payment_v1(uuid,uuid,text,text,text) TO authenticated;
COMMIT;
