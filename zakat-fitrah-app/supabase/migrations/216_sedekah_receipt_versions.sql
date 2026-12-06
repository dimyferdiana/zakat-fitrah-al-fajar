BEGIN;
CREATE TABLE public.sedekah_receipt_versions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 receipt_id uuid NOT NULL,
 event text NOT NULL CHECK (event IN ('created', 'baseline', 'updated', 'deleted')),
 actor_id uuid,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 data jsonb NOT NULL
);
CREATE INDEX sedekah_receipt_versions_receipt_idx ON public.sedekah_receipt_versions(receipt_id, id DESC);
ALTER TABLE public.sedekah_receipt_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sedekah_receipt_versions FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.sedekah_receipt_record_version() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP <> 'INSERT' AND NOT EXISTS (SELECT 1 FROM public.sedekah_receipt_versions WHERE receipt_id = OLD.id) THEN
   INSERT INTO public.sedekah_receipt_versions(receipt_id,event,actor_id,data) VALUES (OLD.id,'baseline',NULL,to_jsonb(OLD));
 END IF;
 IF TG_OP = 'INSERT' THEN
   INSERT INTO public.sedekah_receipt_versions(receipt_id,event,actor_id,data) VALUES (NEW.id,'created',auth.uid(),to_jsonb(NEW)); RETURN NEW;
 ELSIF TG_OP = 'UPDATE' THEN
   INSERT INTO public.sedekah_receipt_versions(receipt_id,event,actor_id,data) VALUES (NEW.id,'updated',auth.uid(),to_jsonb(NEW)); RETURN NEW;
 ELSE
   INSERT INTO public.sedekah_receipt_versions(receipt_id,event,actor_id,data) VALUES (OLD.id,'deleted',auth.uid(),to_jsonb(OLD)); RETURN OLD;
 END IF;
END $$;
CREATE TRIGGER sedekah_receipt_version AFTER INSERT OR UPDATE OR DELETE ON public.bukti_sedekah FOR EACH ROW EXECUTE FUNCTION public.sedekah_receipt_record_version();
CREATE FUNCTION public.sedekah_receipt_versions_v1(p_receipt uuid) RETURNS TABLE(id bigint,event text,recorded_at timestamptz,actor_name text,data jsonb) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.loan_is_staff() THEN RAISE EXCEPTION 'Akses ditolak' USING ERRCODE = '42501'; END IF;
 RETURN QUERY SELECT v.id,v.event,v.recorded_at,u.nama_lengkap,v.data FROM public.sedekah_receipt_versions v LEFT JOIN public.users u ON u.id=v.actor_id WHERE v.receipt_id=p_receipt ORDER BY v.id DESC;
END $$;
REVOKE ALL ON FUNCTION public.sedekah_receipt_versions_v1(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sedekah_receipt_versions_v1(uuid) TO authenticated;
COMMIT;
