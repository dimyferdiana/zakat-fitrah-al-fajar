BEGIN;
CREATE UNIQUE INDEX contact_one_legacy_individual ON public.contact_source_mappings(contact_id) WHERE source_system='legacy' AND source_table='muzakki' AND status='linked';

CREATE FUNCTION public.contact_family_create_v1(p_request uuid,p_contact uuid,p_related uuid,p_relationship text,p_responsible uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; item public.contact_family_relationships%ROWTYPE;
BEGIN
 r:=public.contact_operation_begin('family_create',p_request,jsonb_build_object('contact',p_contact,'related',p_related,'relationship',p_relationship,'responsible',p_responsible,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_contact IS NULL OR p_related IS NULL OR p_contact=p_related OR COALESCE(length(btrim(p_relationship)),0)=0 OR COALESCE(length(btrim(p_reason)),0)=0 OR (p_responsible IS NOT NULL AND p_responsible NOT IN(p_contact,p_related)) THEN RAISE EXCEPTION 'VALIDATION_ERROR: family'; END IF;
 PERFORM 1 FROM public.contacts WHERE id IN(p_contact,p_related) AND active ORDER BY id FOR SHARE;
 IF (SELECT count(*) FROM public.contacts WHERE id IN(p_contact,p_related) AND active)<>2 THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 INSERT INTO public.contact_family_relationships(contact_id,related_contact_id,relationship,responsible_contact_id) VALUES(p_contact,p_related,btrim(p_relationship),p_responsible) RETURNING * INTO item;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'family_create',p_contact,'contact_v1',p_reason,to_jsonb(item));
 RETURN public.contact_operation_finish('family_create',p_request,to_jsonb(item));
END $$;
CREATE FUNCTION public.contact_family_list_v1(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; BEGIN PERFORM public.contact_require_staff();
 SELECT COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.created_at,f.id),'[]'::jsonb) INTO r FROM public.contact_family_relationships f WHERE f.contact_id=p_id OR f.related_contact_id=p_id; RETURN r; END $$;
CREATE FUNCTION public.contact_family_status_v1(p_request uuid,p_id uuid,p_expected_version bigint,p_active boolean,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; oldrow public.contact_family_relationships%ROWTYPE; newrow public.contact_family_relationships%ROWTYPE;
BEGIN
 r:=public.contact_operation_begin('family_status',p_request,jsonb_build_object('id',p_id,'version',p_expected_version,'active',p_active,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_active IS NULL OR COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: family status'; END IF;
 SELECT * INTO oldrow FROM public.contact_family_relationships WHERE id=p_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF p_expected_version IS NULL OR oldrow.version<>p_expected_version THEN RAISE EXCEPTION 'VERSION_CONFLICT'; END IF;
 IF p_active THEN
  PERFORM 1 FROM public.contacts WHERE id IN(oldrow.contact_id,oldrow.related_contact_id) AND active ORDER BY id FOR SHARE;
  IF (SELECT count(*) FROM public.contacts WHERE id IN(oldrow.contact_id,oldrow.related_contact_id) AND active)<>2 THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 END IF;
 UPDATE public.contact_family_relationships SET active=p_active,version=version+1 WHERE id=p_id RETURNING * INTO newrow;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'family_status',oldrow.contact_id,'contact_v1',p_reason,to_jsonb(oldrow),to_jsonb(newrow));
 RETURN public.contact_operation_finish('family_status',p_request,to_jsonb(newrow));
END $$;

-- A mapped legacy record becomes read-only for identity; existing transaction IDs remain intact.
-- This serializes legacy NIK writes with v1 writes across both representations.
CREATE FUNCTION public.contact_guard_legacy_person() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND EXISTS(SELECT 1 FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=OLD.id::text AND status='linked')
 AND ROW(OLD.nama_kk,OLD.nama_lengkap,OLD.alamat,OLD.no_telp,OLD.nik,OLD.rt,OLD.rw,OLD.jenis_kelamin,OLD.tanggal_lahir,OLD.keterangan,OLD.jenis_identitas,OLD.identitas_terverifikasi,OLD.aktif,OLD.rumah_tangga_id)
 IS DISTINCT FROM ROW(NEW.nama_kk,NEW.nama_lengkap,NEW.alamat,NEW.no_telp,NEW.nik,NEW.rt,NEW.rw,NEW.jenis_kelamin,NEW.tanggal_lahir,NEW.keterangan,NEW.jenis_identitas,NEW.identitas_terverifikasi,NEW.aktif,NEW.rumah_tangga_id)
 AND NOT (pg_trigger_depth()>1 AND EXISTS(SELECT 1 FROM public.contact_source_mappings s JOIN public.contacts c ON c.id=s.contact_id WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=OLD.id::text AND s.status='linked' AND ROW(NEW.nama_kk,NEW.nama_lengkap,NEW.alamat,NEW.no_telp,NEW.nik,NEW.rt,NEW.rw,NEW.jenis_kelamin,NEW.tanggal_lahir,NEW.keterangan,NEW.aktif) IS NOT DISTINCT FROM ROW(c.full_name,c.full_name,COALESCE(c.address,''),c.phone,c.nik,c.rt,c.rw,c.gender,c.birth_date,c.notes,c.active) AND ROW(NEW.jenis_identitas,NEW.identitas_terverifikasi,NEW.rumah_tangga_id) IS NOT DISTINCT FROM ROW(OLD.jenis_identitas,OLD.identitas_terverifikasi,OLD.rumah_tangga_id)))
 THEN RAISE EXCEPTION 'Identitas telah dipetakan; gunakan editor Kontak' USING ERRCODE='42501'; END IF;
 IF NEW.nik IS NOT NULL AND (TG_OP='INSERT' OR NEW.nik IS DISTINCT FROM OLD.nik) THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('contact-nik:'||NEW.nik,0));
  IF EXISTS(SELECT 1 FROM public.contacts c WHERE c.nik=NEW.nik AND NOT (TG_OP='UPDATE' AND pg_trigger_depth()>1 AND EXISTS(SELECT 1 FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=NEW.id::text AND s.status='linked' AND s.contact_id=c.id))) THEN RAISE EXCEPTION 'DUPLICATE_NIK'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_guard_legacy_person BEFORE INSERT OR UPDATE ON public.muzakki FOR EACH ROW EXECUTE FUNCTION public.contact_guard_legacy_person();

-- Keep legacy readers and their document-invalidation triggers coherent while
-- preventing legacy clients from writing the same identity independently.
CREATE FUNCTION public.contact_sync_legacy_person() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE source_row record;
BEGIN
 FOR source_row IN SELECT source_id FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND contact_id=NEW.id AND status='linked' ORDER BY source_id LOOP
  UPDATE public.muzakki SET nama_kk=NEW.full_name,nama_lengkap=NEW.full_name,alamat=COALESCE(NEW.address,''),no_telp=NEW.phone,nik=NEW.nik,rt=NEW.rt,rw=NEW.rw,jenis_kelamin=NEW.gender,tanggal_lahir=NEW.birth_date,keterangan=NEW.notes,aktif=NEW.active,updated_at=now() WHERE id=source_row.source_id::uuid;
  UPDATE public.contact_source_mappings SET source_version=(SELECT md5(to_jsonb(m)::text) FROM public.muzakki m WHERE m.id=source_row.source_id::uuid) WHERE source_system='legacy' AND source_table='muzakki' AND source_id=source_row.source_id;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_sync_legacy_person AFTER UPDATE OF full_name,address,phone,nik,rt,rw,gender,birth_date,notes,active ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.contact_sync_legacy_person();

CREATE FUNCTION public.contact_source_version_v1(p_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE h text; BEGIN PERFORM public.contact_require_staff(); SELECT md5(to_jsonb(m)::text) INTO h FROM public.muzakki m WHERE id=p_id; IF h IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF; RETURN h; END $$;
CREATE FUNCTION public.contact_source_queue_v1(p_status text DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 25) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF (p_status IS NOT NULL AND p_status NOT IN('unreviewed','needs_decision','linked')) OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: queue'; END IF;
 WITH sources AS (SELECT m.id,m.nama_kk,m.nama_lengkap,m.jenis_identitas,m.identitas_terverifikasi,m.aktif,md5(to_jsonb(m)::text) AS source_version,COALESCE(s.status,'unreviewed') AS status,s.id AS mapping_id,s.contact_id FROM public.muzakki m LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text),
 filtered AS (SELECT * FROM sources WHERE p_status IS NULL OR status=p_status)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY lower(t.nama_kk),t.id) FROM (SELECT * FROM filtered ORDER BY lower(nama_kk),id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO r;
 RETURN r;
END $$;
CREATE FUNCTION public.contact_review_source_v1(p_request uuid,p_source uuid,p_expected text,p_action text,p_contact uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; m public.muzakki%ROWTYPE; mapping public.contact_source_mappings%ROWTYPE; c public.contacts%ROWTYPE; kind text; hash text;
BEGIN
 r:=public.contact_operation_begin('review_source',p_request,jsonb_build_object('source',p_source,'expected',p_expected,'action',p_action,'contact',p_contact,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF COALESCE(length(btrim(p_reason)),0)=0 OR p_action NOT IN('review','link','create') OR p_expected IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR: review'; END IF;
 SELECT * INTO m FROM public.muzakki WHERE id=p_source FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 hash:=md5(to_jsonb(m)::text); IF hash<>p_expected THEN RAISE EXCEPTION 'SOURCE_CHANGED'; END IF;
 kind:=CASE WHEN m.jenis_identitas='rumah_tangga' THEN 'household' WHEN m.jenis_identitas='individu' AND m.identitas_terverifikasi THEN 'individual' ELSE 'unknown' END;
 SELECT * INTO mapping FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=p_source::text FOR UPDATE;
 IF FOUND AND mapping.status='linked' THEN RAISE EXCEPTION 'SOURCE_ALREADY_LINKED'; END IF;
 IF p_action IN('link','create') AND (kind<>'individual' OR NOT m.aktif) THEN RAISE EXCEPTION 'VALIDATION_ERROR: source_not_individual'; END IF;
 IF p_action='create' THEN
  IF m.nama_lengkap IS NULL OR length(btrim(m.nama_lengkap))=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: name'; END IF;
  IF m.nik IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended('contact-nik:'||m.nik,0)); END IF;
  INSERT INTO public.contacts(id,full_name,address,phone,rt,rw,nik,gender,birth_date,notes,active) VALUES(m.id,btrim(m.nama_lengkap),m.alamat,m.no_telp,m.rt,m.rw,m.nik,m.jenis_kelamin,m.tanggal_lahir,m.keterangan,m.aktif) RETURNING * INTO c;
 ELSIF p_action='link' THEN
  SELECT * INTO c FROM public.contacts WHERE id=p_contact AND active FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
  IF m.nik IS NOT NULL AND c.nik IS DISTINCT FROM m.nik THEN RAISE EXCEPTION 'VALIDATION_ERROR: nik_conflict'; END IF;
 END IF;
 INSERT INTO public.contact_source_mappings(source_system,source_table,source_id,source_version,source_kind,status,contact_id,decision,reason,actor_id,decided_at)
 VALUES('legacy','muzakki',p_source::text,hash,kind,CASE WHEN p_action='review' THEN 'needs_decision' ELSE 'linked' END,CASE WHEN p_action='review' THEN NULL ELSE c.id END,p_action,p_reason,auth.uid(),now())
 ON CONFLICT(source_system,source_table,source_id) DO UPDATE SET source_version=excluded.source_version,source_kind=excluded.source_kind,status=excluded.status,contact_id=excluded.contact_id,decision=excluded.decision,reason=excluded.reason,actor_id=excluded.actor_id,decided_at=excluded.decided_at RETURNING * INTO mapping;
 IF p_action='review' THEN
  INSERT INTO public.contact_review_items(source_mapping_id,kind,details)
   SELECT mapping.id,kind,jsonb_build_object('source','muzakki','source_id',p_source)
   WHERE NOT EXISTS(SELECT 1 FROM public.contact_review_items WHERE source_mapping_id=mapping.id AND status<>'resolved');
 ELSE
  UPDATE public.contact_review_items SET status='resolved',decision=p_action,actor_id=auth.uid(),resolved_at=now() WHERE source_mapping_id=mapping.id AND status<>'resolved';
 END IF;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'source_'||p_action,mapping.contact_id,'legacy:muzakki',p_reason,to_jsonb(m),to_jsonb(mapping));
 IF p_action='link' THEN UPDATE public.contacts SET full_name=full_name WHERE id=c.id; END IF;
 RETURN public.contact_operation_finish('review_source',p_request,to_jsonb(mapping));
END $$;
CREATE FUNCTION public.contact_source_member_v1(p_request uuid,p_mapping uuid,p_contact uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; m public.contact_source_mappings%ROWTYPE; item public.contact_source_members%ROWTYPE;
BEGIN
 r:=public.contact_operation_begin('source_member',p_request,jsonb_build_object('mapping',p_mapping,'contact',p_contact,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: reason'; END IF;
 SELECT * INTO m FROM public.contact_source_mappings WHERE id=p_mapping FOR UPDATE; IF NOT FOUND OR m.source_kind<>'household' THEN RAISE EXCEPTION 'VALIDATION_ERROR: household'; END IF;
 PERFORM 1 FROM public.contacts WHERE id=p_contact AND active FOR SHARE; IF NOT FOUND THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 INSERT INTO public.contact_source_members(source_mapping_id,contact_id,reason,actor_id) VALUES(p_mapping,p_contact,p_reason,auth.uid()) RETURNING * INTO item;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'source_member',p_contact,'legacy:household',p_reason,to_jsonb(item));
 RETURN public.contact_operation_finish('source_member',p_request,to_jsonb(item));
END $$;
CREATE FUNCTION public.contact_review_list_v1() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; BEGIN PERFORM public.contact_require_staff(); SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.created_at,x.id),'[]'::jsonb) INTO r FROM (SELECT * FROM public.contact_review_items ORDER BY created_at,id LIMIT 100) x; RETURN r; END $$;
CREATE FUNCTION public.contact_audit_list_v1(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; BEGIN PERFORM public.contact_require_staff(); SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.id DESC),'[]'::jsonb) INTO r FROM (SELECT * FROM public.contact_audit WHERE contact_id=p_id ORDER BY id DESC LIMIT 100) x; RETURN r; END $$;

REVOKE ALL ON FUNCTION public.contact_family_create_v1(uuid,uuid,uuid,text,uuid,text),public.contact_family_list_v1(uuid),public.contact_family_status_v1(uuid,uuid,bigint,boolean,text),public.contact_guard_legacy_person(),public.contact_sync_legacy_person(),public.contact_source_version_v1(uuid),public.contact_source_queue_v1(text,integer,integer),public.contact_review_source_v1(uuid,uuid,text,text,uuid,text),public.contact_source_member_v1(uuid,uuid,uuid,text),public.contact_review_list_v1(),public.contact_audit_list_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_family_create_v1(uuid,uuid,uuid,text,uuid,text),public.contact_family_list_v1(uuid),public.contact_family_status_v1(uuid,uuid,bigint,boolean,text),public.contact_source_version_v1(uuid),public.contact_source_queue_v1(text,integer,integer),public.contact_review_source_v1(uuid,uuid,text,text,uuid,text),public.contact_source_member_v1(uuid,uuid,uuid,text),public.contact_review_list_v1(),public.contact_audit_list_v1(uuid) TO authenticated;
COMMIT;
