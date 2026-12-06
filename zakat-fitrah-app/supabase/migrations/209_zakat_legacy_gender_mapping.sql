BEGIN;
-- Preserve the canonical contact value; the legacy bridge accepts only its two supported values.
CREATE FUNCTION public.zakat_legacy_gender(value text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT CASE lower(btrim(value))
   WHEN 'laki-laki' THEN 'laki-laki' WHEN 'laki laki' THEN 'laki-laki' WHEN 'laki' THEN 'laki-laki' WHEN 'pria' THEN 'laki-laki' WHEN 'l' THEN 'laki-laki' WHEN 'male' THEN 'laki-laki'
   WHEN 'perempuan' THEN 'perempuan' WHEN 'wanita' THEN 'perempuan' WHEN 'p' THEN 'perempuan' WHEN 'female' THEN 'perempuan'
   ELSE NULL END
$$;
CREATE OR REPLACE FUNCTION public.zakat_ensure_legacy_person(p_contact uuid) RETURNS uuid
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
 VALUES(mid,c.full_name,c.full_name,COALESCE(c.address,''),c.phone,c.rt,c.rw,public.zakat_legacy_gender(c.gender),c.birth_date,c.notes,'individu',true,true)
 RETURNING * INTO m;
 INSERT INTO public.contact_source_mappings(source_system,source_table,source_id,source_version,source_kind,status,contact_id,decision,reason,actor_id,decided_at)
 VALUES('legacy','muzakki',mid::text,md5(to_jsonb(m)::text),'individual','linked',c.id,'zakat_bridge','Referensi kompatibilitas untuk pencatatan program',auth.uid(),now());
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,after_value)
 VALUES(auth.uid(),'zakat_person_bridge',c.id,'zakat_v1',jsonb_build_object('muzakki_id',mid));
 -- The established single-writer trigger applies the canonical NIK and identity.
 UPDATE public.contacts SET full_name=full_name WHERE id=c.id;
 RETURN mid;
END $$;
CREATE OR REPLACE FUNCTION public.contact_sync_legacy_person() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE source_row record;
BEGIN
 FOR source_row IN SELECT source_id FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND contact_id=NEW.id AND status='linked' ORDER BY source_id LOOP
  UPDATE public.muzakki SET nama_kk=NEW.full_name,nama_lengkap=NEW.full_name,alamat=COALESCE(NEW.address,''),no_telp=NEW.phone,nik=NEW.nik,rt=NEW.rt,rw=NEW.rw,jenis_kelamin=public.zakat_legacy_gender(NEW.gender),tanggal_lahir=NEW.birth_date,keterangan=NEW.notes,aktif=NEW.active,updated_at=now() WHERE id=source_row.source_id::uuid;
  UPDATE public.contact_source_mappings SET source_version=(SELECT md5(to_jsonb(m)::text) FROM public.muzakki m WHERE m.id=source_row.source_id::uuid) WHERE source_system='legacy' AND source_table='muzakki' AND source_id=source_row.source_id;
 END LOOP;
 RETURN NEW;
END $$;
COMMIT;
