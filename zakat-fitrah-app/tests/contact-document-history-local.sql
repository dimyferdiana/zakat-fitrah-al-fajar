BEGIN;
DO $$ DECLARE actor uuid:='00000000-0000-4000-8000-000000000201'; person uuid:='00000000-0000-4000-8000-000000000202'; receipt uuid:=gen_random_uuid(); old_name text; result jsonb; BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 SELECT nama_kk INTO old_name FROM public.muzakki WHERE id=person;
 INSERT INTO public.pemasukan_uang(id,muzakki_id,tahun_zakat_id,kategori,akun,jumlah_uang_rp,created_by,konteks_zakat)
 VALUES(receipt,person,'00000000-0000-4000-8000-000000000203','zakat_fitrah_uang','kas',50000,actor,'{"jumlah_jiwa":2,"cakupan":"keluarga","anggota":["Anak Uji"]}');
 IF (SELECT identitas_snapshot->>'nama' FROM public.pemasukan_uang WHERE id=receipt)<>old_name THEN RAISE EXCEPTION 'Snapshot identitas tidak sesuai'; END IF;
 result:=public.contact_update_v1(gen_random_uuid(),person,1,'{"full_name":"Nama Setelah Perubahan"}', 'uji dokumen');
 IF (SELECT identitas_snapshot->>'nama' FROM public.pemasukan_uang WHERE id=receipt)<>old_name THEN RAISE EXCEPTION 'Identitas dokumen berubah'; END IF;
 UPDATE public.pemasukan_uang SET jumlah_uang_rp=60000,identitas_snapshot='{"nama":"palsu"}' WHERE id=receipt;
 IF (SELECT identitas_snapshot->>'nama' FROM public.pemasukan_uang WHERE id=receipt)<>old_name THEN RAISE EXCEPTION 'Snapshot dapat diubah'; END IF;
 DELETE FROM public.pemasukan_uang WHERE id=receipt;
 IF (SELECT count(*) FROM public.zakat_document_versions WHERE source_id=receipt)<>3 OR NOT EXISTS(SELECT 1 FROM public.zakat_document_versions WHERE source_id=receipt AND event='created' AND data->'konteks_zakat'->>'cakupan'='keluarga' AND (data->>'jumlah_uang_rp')::numeric=50000) OR NOT EXISTS(SELECT 1 FROM public.zakat_document_versions WHERE source_id=receipt AND event='deleted' AND (data->>'jumlah_uang_rp')::numeric=60000) THEN RAISE EXCEPTION 'Versi koreksi atau penghapusan tidak lengkap'; END IF;
 IF (SELECT identitas_snapshot FROM public.pembayaran_zakat WHERE id='00000000-0000-4000-8000-000000000204') IS NOT NULL THEN RAISE EXCEPTION 'Identitas historis lama tidak boleh ditebak'; END IF;
 UPDATE public.pembayaran_zakat SET jumlah_uang_rp=jumlah_uang_rp+1 WHERE id='00000000-0000-4000-8000-000000000204';
 IF NOT EXISTS(SELECT 1 FROM public.zakat_document_versions WHERE source_id='00000000-0000-4000-8000-000000000204' AND event='baseline' AND data->'identitas_snapshot'='null'::jsonb) THEN RAISE EXCEPTION 'Baseline historis tidak tersimpan'; END IF;
END $$;
ROLLBACK;
