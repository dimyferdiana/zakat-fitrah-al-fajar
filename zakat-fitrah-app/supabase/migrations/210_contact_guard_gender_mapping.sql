BEGIN;
CREATE OR REPLACE FUNCTION public.contact_guard_legacy_person() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND EXISTS(SELECT 1 FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND source_id=OLD.id::text AND status='linked')
 AND ROW(OLD.nama_kk,OLD.nama_lengkap,OLD.alamat,OLD.no_telp,OLD.nik,OLD.rt,OLD.rw,OLD.jenis_kelamin,OLD.tanggal_lahir,OLD.keterangan,OLD.jenis_identitas,OLD.identitas_terverifikasi,OLD.aktif,OLD.rumah_tangga_id)
 IS DISTINCT FROM ROW(NEW.nama_kk,NEW.nama_lengkap,NEW.alamat,NEW.no_telp,NEW.nik,NEW.rt,NEW.rw,NEW.jenis_kelamin,NEW.tanggal_lahir,NEW.keterangan,NEW.jenis_identitas,NEW.identitas_terverifikasi,NEW.aktif,NEW.rumah_tangga_id)
 AND NOT (pg_trigger_depth()>1 AND EXISTS(SELECT 1 FROM public.contact_source_mappings s JOIN public.contacts c ON c.id=s.contact_id WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=OLD.id::text AND s.status='linked' AND ROW(NEW.nama_kk,NEW.nama_lengkap,NEW.alamat,NEW.no_telp,NEW.nik,NEW.rt,NEW.rw,NEW.jenis_kelamin,NEW.tanggal_lahir,NEW.keterangan,NEW.aktif) IS NOT DISTINCT FROM ROW(c.full_name,c.full_name,COALESCE(c.address,''),c.phone,c.nik,c.rt,c.rw,public.zakat_legacy_gender(c.gender),c.birth_date,c.notes,c.active) AND ROW(NEW.jenis_identitas,NEW.identitas_terverifikasi,NEW.rumah_tangga_id) IS NOT DISTINCT FROM ROW(OLD.jenis_identitas,OLD.identitas_terverifikasi,OLD.rumah_tangga_id)))
 THEN RAISE EXCEPTION 'Identitas telah dipetakan; gunakan editor Kontak' USING ERRCODE='42501'; END IF;
 IF NEW.nik IS NOT NULL AND (TG_OP='INSERT' OR NEW.nik IS DISTINCT FROM OLD.nik) THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('contact-nik:'||NEW.nik,0));
  IF EXISTS(SELECT 1 FROM public.contacts c WHERE c.nik=NEW.nik AND NOT (TG_OP='UPDATE' AND pg_trigger_depth()>1 AND EXISTS(SELECT 1 FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=NEW.id::text AND s.status='linked' AND s.contact_id=c.id))) THEN RAISE EXCEPTION 'DUPLICATE_NIK'; END IF;
 END IF;
 RETURN NEW;
END $$;
COMMIT;
