BEGIN;
-- A NULL snapshot means the original identity was not recorded, not that the
-- current profile may be presented as historical fact.
ALTER TABLE public.pembayaran_zakat ADD COLUMN identitas_snapshot jsonb;
ALTER TABLE public.pemasukan_uang ADD COLUMN identitas_snapshot jsonb;
ALTER TABLE public.pemasukan_beras ADD COLUMN identitas_snapshot jsonb;
ALTER TABLE public.distribusi_zakat ADD COLUMN identitas_snapshot jsonb;

CREATE TABLE public.zakat_document_versions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 source_table text NOT NULL CHECK (source_table IN ('pembayaran_zakat','pemasukan_uang','pemasukan_beras','distribusi_zakat')),
 source_id uuid NOT NULL,
 person_id uuid,
 event text NOT NULL CHECK (event IN ('created','baseline','corrected','deleted')),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 actor_id uuid,
 data jsonb NOT NULL
);
CREATE INDEX zakat_document_versions_person_idx ON public.zakat_document_versions(source_table,person_id,recorded_at DESC);
CREATE INDEX zakat_document_versions_source_idx ON public.zakat_document_versions(source_table,source_id,id);
ALTER TABLE public.zakat_document_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zakat_document_versions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.zakat_document_versions TO authenticated;
CREATE POLICY zakat_document_versions_read ON public.zakat_document_versions FOR SELECT TO authenticated USING (public.get_current_user_is_active());

CREATE FUNCTION public.zakat_document_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE person uuid; old_person uuid; snap jsonb;
BEGIN
 person := CASE WHEN TG_TABLE_NAME='distribusi_zakat' THEN (to_jsonb(NEW)->>'mustahik_id')::uuid ELSE (to_jsonb(NEW)->>'muzakki_id')::uuid END;
 IF TG_OP='UPDATE' THEN
  old_person := CASE WHEN TG_TABLE_NAME='distribusi_zakat' THEN (to_jsonb(OLD)->>'mustahik_id')::uuid ELSE (to_jsonb(OLD)->>'muzakki_id')::uuid END;
  IF person IS NOT DISTINCT FROM old_person THEN NEW.identitas_snapshot:=OLD.identitas_snapshot; RETURN NEW; END IF;
 END IF;
 IF TG_TABLE_NAME='distribusi_zakat' THEN
  SELECT jsonb_build_object('nama',m.nama,'alamat',m.alamat,'no_telp',m.no_telp,'contact_id',m.contact_id,'jumlah_anggota',m.jumlah_anggota) INTO snap FROM public.mustahik m WHERE m.id=person;
 ELSE
  SELECT jsonb_build_object('nama',m.nama_kk,'alamat',m.alamat,'no_telp',m.no_telp,'contact_id',(SELECT s.contact_id FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text AND s.status='linked' LIMIT 1)) INTO snap FROM public.muzakki m WHERE m.id=person;
 END IF;
 NEW.identitas_snapshot:=snap;
 RETURN NEW;
END $$;

CREATE FUNCTION public.zakat_record_document_version() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE row_data jsonb; person uuid;
BEGIN
 IF TG_OP='UPDATE' AND (to_jsonb(NEW)-'updated_at') IS NOT DISTINCT FROM (to_jsonb(OLD)-'updated_at') THEN RETURN NEW; END IF;
 IF TG_OP<>'INSERT' AND NOT EXISTS (SELECT 1 FROM public.zakat_document_versions WHERE source_table=TG_TABLE_NAME AND source_id=OLD.id) THEN
  row_data:=to_jsonb(OLD);
  person:=CASE WHEN TG_TABLE_NAME='distribusi_zakat' THEN (row_data->>'mustahik_id')::uuid ELSE (row_data->>'muzakki_id')::uuid END;
  INSERT INTO public.zakat_document_versions(source_table,source_id,person_id,event,actor_id,data) VALUES(TG_TABLE_NAME,OLD.id,person,'baseline',auth.uid(),row_data);
 END IF;
 row_data:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 person:=CASE WHEN TG_TABLE_NAME='distribusi_zakat' THEN (row_data->>'mustahik_id')::uuid ELSE (row_data->>'muzakki_id')::uuid END;
 INSERT INTO public.zakat_document_versions(source_table,source_id,person_id,event,actor_id,data) VALUES(TG_TABLE_NAME,(row_data->>'id')::uuid,person,CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'corrected' ELSE 'deleted' END,auth.uid(),row_data);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['pembayaran_zakat','pemasukan_uang','pemasukan_beras','distribusi_zakat'] LOOP
  EXECUTE format('CREATE TRIGGER zakat_document_snapshot BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.zakat_document_snapshot()',t);
  EXECUTE format('CREATE TRIGGER zakat_document_version AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.zakat_record_document_version()',t);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.zakat_document_snapshot() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.zakat_record_document_version() FROM PUBLIC,anon,authenticated;
COMMIT;
