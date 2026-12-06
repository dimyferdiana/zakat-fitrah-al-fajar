BEGIN;
-- Additive program relations. No legacy transactions are rewritten or blocked.
CREATE TABLE public.zakat_muzakki_contacts (
 contact_id uuid PRIMARY KEY REFERENCES public.contacts(id) ON DELETE RESTRICT,
 muzakki_id uuid NOT NULL UNIQUE REFERENCES public.muzakki(id) ON DELETE RESTRICT,
 is_active boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.zakat_muzakki_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zakat_muzakki_contacts FROM PUBLIC,anon,authenticated;
ALTER TABLE public.mustahik ADD COLUMN contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX mustahik_contact_unique ON public.mustahik(contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX zakat_pemasukan_uang_person_idx ON public.pemasukan_uang(muzakki_id) WHERE muzakki_id IS NOT NULL;

-- A compatible legacy person is created only when no verified source mapping exists.
-- This is an identity bridge, not a muzakki registration or a reassignment of history.
CREATE FUNCTION public.zakat_ensure_legacy_person(p_contact uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.contacts%ROWTYPE; m public.muzakki%ROWTYPE; mid uuid; v_source text;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_contact IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR: contact'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('zakat-contact:'||p_contact::text,0));
 SELECT * INTO c FROM public.contacts WHERE id=p_contact FOR UPDATE;
 IF NOT FOUND OR NOT c.active THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 SELECT source_id INTO v_source FROM public.contact_source_mappings
  WHERE source_system='legacy' AND source_table='muzakki' AND contact_id=c.id AND status='linked' FOR UPDATE;
 IF FOUND THEN
  SELECT * INTO m FROM public.muzakki WHERE id=v_source::uuid FOR UPDATE;
  IF NOT FOUND OR NOT m.aktif OR m.jenis_identitas<>'individu' OR NOT m.identitas_terverifikasi THEN RAISE EXCEPTION 'SOURCE_REVIEW_REQUIRED'; END IF;
  RETURN m.id;
 END IF;
 -- Never assume an unreviewed legacy row with the same UUID represents this person.
 mid:=CASE WHEN EXISTS(SELECT 1 FROM public.muzakki WHERE id=c.id) THEN gen_random_uuid() ELSE c.id END;
 INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,no_telp,rt,rw,jenis_kelamin,tanggal_lahir,keterangan,jenis_identitas,identitas_terverifikasi,aktif)
 VALUES(mid,c.full_name,c.full_name,COALESCE(c.address,''),c.phone,c.rt,c.rw,c.gender,c.birth_date,c.notes,'individu',true,true)
 RETURNING * INTO m;
 INSERT INTO public.contact_source_mappings(source_system,source_table,source_id,source_version,source_kind,status,contact_id,decision,reason,actor_id,decided_at)
 VALUES('legacy','muzakki',mid::text,md5(to_jsonb(m)::text),'individual','linked',c.id,'zakat_bridge','Referensi kompatibilitas untuk pencatatan program',auth.uid(),now());
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,after_value)
 VALUES(auth.uid(),'zakat_person_bridge',c.id,'zakat_v1',jsonb_build_object('muzakki_id',mid));
 -- The established single-writer trigger applies the canonical NIK and identity.
 UPDATE public.contacts SET full_name=full_name WHERE id=c.id;
 RETURN mid;
END $$;

CREATE FUNCTION public.zakat_register_muzakki_v1(p_request uuid,p_contact uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; person uuid; linkrow public.zakat_muzakki_contacts%ROWTYPE;
BEGIN
 r:=public.contact_operation_begin('zakat_muzakki',p_request,jsonb_build_object('contact',p_contact)); IF r IS NOT NULL THEN RETURN r; END IF;
 person:=public.zakat_ensure_legacy_person(p_contact);
 SELECT * INTO linkrow FROM public.zakat_muzakki_contacts WHERE contact_id=p_contact FOR UPDATE;
 IF FOUND THEN
  IF linkrow.muzakki_id<>person THEN RAISE EXCEPTION 'SOURCE_REVIEW_REQUIRED'; END IF;
  IF NOT linkrow.is_active THEN RAISE EXCEPTION 'PROGRAM_INACTIVE'; END IF;
 ELSE
  INSERT INTO public.zakat_muzakki_contacts(contact_id,muzakki_id,created_by) VALUES(p_contact,person,auth.uid()) RETURNING * INTO linkrow;
  INSERT INTO public.contact_audit(actor_id,action,contact_id,source,after_value) VALUES(auth.uid(),'muzakki_registered',p_contact,'zakat_v1',to_jsonb(linkrow));
 END IF;
 RETURN public.contact_operation_finish('zakat_muzakki',p_request,to_jsonb(linkrow));
END $$;

CREATE FUNCTION public.zakat_contact_person_v1(p_request uuid,p_contact uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; person uuid;
BEGIN
 r:=public.contact_operation_begin('zakat_person',p_request,jsonb_build_object('contact',p_contact)); IF r IS NOT NULL THEN RETURN r; END IF;
 person:=public.zakat_ensure_legacy_person(p_contact);
 RETURN public.contact_operation_finish('zakat_person',p_request,jsonb_build_object('contact_id',p_contact,'muzakki_id',person));
END $$;

CREATE FUNCTION public.zakat_contact_for_person_v1(p_person uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF NOT EXISTS(SELECT 1 FROM public.muzakki WHERE id=p_person) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 SELECT jsonb_build_object('person_id',p_person,'contact_id',s.contact_id,'status',COALESCE(s.status,'unreviewed')) INTO result
 FROM (SELECT p_person AS person_id) p LEFT JOIN public.contact_source_mappings s
 ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=p.person_id::text;
 RETURN result;
END $$;

CREATE FUNCTION public.zakat_muzakki_list_v1(p_search text DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20,p_sort text DEFAULT 'nama_kk',p_order text DEFAULT 'asc') RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; q text:=NULLIF(btrim(p_search),'');
BEGIN
 PERFORM public.contact_require_staff();
 IF p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 OR p_sort IS NULL OR p_sort NOT IN('nama_kk','alamat','no_telp') OR p_order IS NULL OR p_order NOT IN('asc','desc') OR length(COALESCE(q,''))>200 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 WITH candidates AS (
  SELECT m.id,COALESCE(c.full_name,m.nama_lengkap,m.nama_kk) AS nama_kk,
   COALESCE(c.address,m.alamat) AS alamat,COALESCE(c.phone,m.no_telp) AS no_telp,
   c.id AS contact_id,COALESCE(s.status,'unreviewed') AS mapping_status,
   CASE WHEN l.contact_id IS NULL THEN 'legacy' WHEN l.is_active THEN 'active' ELSE 'inactive' END AS program_status
  FROM public.muzakki m
  LEFT JOIN public.contact_source_mappings s ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text
  LEFT JOIN public.contacts c ON c.id=s.contact_id AND s.status='linked'
  LEFT JOIN public.zakat_muzakki_contacts l ON l.muzakki_id=m.id
  WHERE l.contact_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.pembayaran_zakat z WHERE z.muzakki_id=m.id)
   OR EXISTS(SELECT 1 FROM public.pemasukan_uang u WHERE u.muzakki_id=m.id AND u.kategori::text IN ('zakat_fitrah_uang','maal_penghasilan_uang'))
   OR EXISTS(SELECT 1 FROM public.pemasukan_beras b WHERE b.muzakki_id=m.id AND b.kategori::text IN ('zakat_fitrah_beras','maal_beras'))
   OR s.status IS DISTINCT FROM 'linked'
 ), filtered AS (
  SELECT * FROM candidates WHERE q IS NULL OR nama_kk ILIKE '%'||q||'%' OR alamat ILIKE '%'||q||'%' OR no_telp ILIKE '%'||q||'%' OR id::text=q
 ), numbered AS (
  SELECT *,row_number() OVER (ORDER BY
   CASE WHEN p_sort='nama_kk' AND p_order='asc' THEN lower(nama_kk) END ASC,
   CASE WHEN p_sort='nama_kk' AND p_order='desc' THEN lower(nama_kk) END DESC,
   CASE WHEN p_sort='alamat' AND p_order='asc' THEN lower(alamat) END ASC,
   CASE WHEN p_sort='alamat' AND p_order='desc' THEN lower(alamat) END DESC,
   CASE WHEN p_sort='no_telp' AND p_order='asc' THEN lower(no_telp) END ASC,
   CASE WHEN p_sort='no_telp' AND p_order='desc' THEN lower(no_telp) END DESC,id) AS rownum
  FROM filtered
 )
 SELECT jsonb_build_object('count',(SELECT count(*) FROM filtered),'data',COALESCE((SELECT jsonb_agg(to_jsonb(t)-'rownum' ORDER BY t.rownum) FROM (SELECT * FROM numbered WHERE rownum>(p_page-1)*p_page_size AND rownum<=p_page*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.zakat_register_mustahik_v1(p_request uuid,p_contact uuid,p_data jsonb,p_existing uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; c public.contacts%ROWTYPE; m public.mustahik%ROWTYPE; before_program jsonb; person uuid; cat uuid; members integer;
BEGIN
 r:=public.contact_operation_begin('zakat_mustahik',p_request,jsonb_build_object('contact',p_contact,'data',p_data,'existing',p_existing)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'VALIDATION_ERROR: program'; END IF;
 BEGIN cat:=(p_data->>'kategori_id')::uuid; members:=(p_data->>'jumlah_anggota')::integer; EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION 'VALIDATION_ERROR: program'; END;
 IF cat IS NULL OR members IS NULL OR members<1 OR NOT EXISTS(SELECT 1 FROM public.kategori_mustahik WHERE id=cat) THEN RAISE EXCEPTION 'VALIDATION_ERROR: program'; END IF;
 person:=public.zakat_ensure_legacy_person(p_contact);
 SELECT * INTO c FROM public.contacts WHERE id=p_contact;
 SELECT * INTO m FROM public.mustahik WHERE contact_id=p_contact FOR UPDATE;
 IF FOUND THEN
  IF p_existing IS NOT NULL AND p_existing<>m.id THEN RAISE EXCEPTION 'PROGRAM_ALREADY_LINKED'; END IF;
  IF p_existing IS NOT NULL THEN
   before_program:=to_jsonb(m);
   UPDATE public.mustahik SET kategori_id=cat,jumlah_anggota=members,catatan=NULLIF(btrim(p_data->>'catatan'),''),updated_at=now() WHERE id=m.id RETURNING * INTO m;
   INSERT INTO public.contact_audit(actor_id,action,contact_id,source,before_value,after_value) VALUES(auth.uid(),'mustahik_program_reviewed',p_contact,'zakat_v1',before_program,to_jsonb(m));
  END IF;
  RETURN public.contact_operation_finish('zakat_mustahik',p_request,to_jsonb(m));
 END IF;
 IF p_existing IS NULL AND EXISTS(SELECT 1 FROM public.mustahik WHERE orang_id=person) THEN RAISE EXCEPTION 'LEGACY_REVIEW_REQUIRED'; END IF;
 IF p_existing IS NOT NULL THEN
  SELECT * INTO m FROM public.mustahik WHERE id=p_existing FOR UPDATE;
  IF NOT FOUND OR (m.orang_id IS NOT NULL AND m.orang_id<>person) OR m.contact_id IS NOT NULL THEN RAISE EXCEPTION 'LEGACY_REVIEW_REQUIRED'; END IF;
  before_program:=to_jsonb(m);
  UPDATE public.mustahik SET contact_id=p_contact,orang_id=person,nama=c.full_name,alamat=COALESCE(c.address,''),no_telp=c.phone,kategori_id=cat,jumlah_anggota=members,catatan=NULLIF(btrim(p_data->>'catatan'),'') WHERE id=p_existing RETURNING * INTO m;
 ELSE
  INSERT INTO public.mustahik(contact_id,orang_id,nama,alamat,no_telp,kategori_id,jumlah_anggota,catatan,is_active,is_data_lama)
  VALUES(c.id,person,c.full_name,COALESCE(c.address,''),c.phone,cat,members,NULLIF(btrim(p_data->>'catatan'),''),true,false) RETURNING * INTO m;
 END IF;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,before_value,after_value) VALUES(auth.uid(),'mustahik_registered',p_contact,'zakat_v1',before_program,to_jsonb(m));
 RETURN public.contact_operation_finish('zakat_mustahik',p_request,to_jsonb(m));
END $$;

CREATE FUNCTION public.zakat_mustahik_candidates_v1(p_contact uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_contact AND active) THEN RAISE EXCEPTION 'INACTIVE_CONTACT'; END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',m.id,'nama',m.nama,'kategori_id',m.kategori_id,'jumlah_anggota',m.jumlah_anggota,'catatan',m.catatan,'contact_id',m.contact_id,'is_active',m.is_active) ORDER BY m.id),'[]'::jsonb) INTO result
 FROM public.mustahik m WHERE m.contact_id=p_contact OR m.orang_id IN(SELECT s.source_id::uuid FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.status='linked' AND s.contact_id=p_contact);
 RETURN result;
END $$;

-- Linked program identities have a single writer: the contact record.
CREATE FUNCTION public.zakat_guard_mustahik_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('authenticated','anon') AND ((TG_OP='INSERT' AND NEW.contact_id IS NOT NULL) OR (TG_OP='UPDATE' AND NEW.contact_id IS DISTINCT FROM OLD.contact_id)) THEN RAISE EXCEPTION 'Gunakan pendaftaran Kontak untuk hubungan mustahik' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND OLD.contact_id IS NOT NULL AND ROW(NEW.nama,NEW.alamat,NEW.no_telp) IS DISTINCT FROM ROW(OLD.nama,OLD.alamat,OLD.no_telp)
 AND NOT (pg_trigger_depth()>1 AND EXISTS(SELECT 1 FROM public.contacts c WHERE c.id=OLD.contact_id AND ROW(NEW.nama,NEW.alamat,NEW.no_telp) IS NOT DISTINCT FROM ROW(c.full_name,COALESCE(c.address,''),c.phone))) THEN
  RAISE EXCEPTION 'Identitas telah terhubung; gunakan editor Kontak' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zakat_guard_mustahik_identity BEFORE INSERT OR UPDATE ON public.mustahik FOR EACH ROW EXECUTE FUNCTION public.zakat_guard_mustahik_identity();
CREATE FUNCTION public.zakat_sync_mustahik_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.mustahik SET nama=NEW.full_name,alamat=COALESCE(NEW.address,''),no_telp=NEW.phone,updated_at=now() WHERE contact_id=NEW.id AND ROW(nama,alamat,no_telp) IS DISTINCT FROM ROW(NEW.full_name,COALESCE(NEW.address,''),NEW.phone);
 RETURN NEW;
END $$;
CREATE TRIGGER zakat_sync_mustahik_identity AFTER UPDATE OF full_name,address,phone ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.zakat_sync_mustahik_identity();

REVOKE ALL ON FUNCTION public.zakat_ensure_legacy_person(uuid),public.zakat_guard_mustahik_identity(),public.zakat_sync_mustahik_identity(),public.zakat_register_muzakki_v1(uuid,uuid),public.zakat_contact_person_v1(uuid,uuid),public.zakat_contact_for_person_v1(uuid),public.zakat_muzakki_list_v1(text,integer,integer,text,text),public.zakat_register_mustahik_v1(uuid,uuid,jsonb,uuid),public.zakat_mustahik_candidates_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.zakat_register_muzakki_v1(uuid,uuid),public.zakat_contact_person_v1(uuid,uuid),public.zakat_contact_for_person_v1(uuid),public.zakat_muzakki_list_v1(text,integer,integer,text,text),public.zakat_register_mustahik_v1(uuid,uuid,jsonb,uuid),public.zakat_mustahik_candidates_v1(uuid) TO authenticated;
COMMIT;
