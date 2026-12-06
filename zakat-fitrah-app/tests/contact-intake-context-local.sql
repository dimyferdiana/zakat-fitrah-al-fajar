BEGIN;
DO $$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000201'; payer uuid:='00000000-0000-4000-8000-000000000202'; responsible uuid:='00000000-0000-4000-8000-000000000240'; year_id uuid:='00000000-0000-4000-8000-000000000203'; money_id uuid; rice_id uuid; saved jsonb; rejected boolean;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 INSERT INTO public.contacts(id,full_name,active) VALUES(responsible,'Penanggung Jawab Sintetis',true);
 INSERT INTO public.pemasukan_uang(muzakki_id,tahun_zakat_id,kategori,akun,jumlah_uang_rp,created_by,konteks_zakat)
 VALUES(payer,year_id,'zakat_fitrah_uang','kas',30000,actor,jsonb_build_object('jumlah_jiwa',3,'cakupan','keluarga','penanggung_jawab_contact_id',NULL,'pembayar_contact_id',actor,'anggota',jsonb_build_array('A','B'))) RETURNING id,konteks_zakat INTO money_id,saved;
 IF (saved->>'pembayar_contact_id')::uuid<>payer OR (saved->>'penanggung_jawab_contact_id')::uuid<>payer OR (saved->>'jumlah_jiwa')::int<>3 OR jsonb_array_length(saved->'anggota')<>2 THEN RAISE EXCEPTION 'Konteks uang tidak tersimpan'; END IF;
 INSERT INTO public.pemasukan_beras(muzakki_id,tahun_zakat_id,kategori,jumlah_beras_kg,created_by,konteks_zakat)
 VALUES(payer,year_id,'zakat_fitrah_beras',7.5,actor,jsonb_build_object('jumlah_jiwa',3,'cakupan','keluarga','penanggung_jawab_contact_id',responsible,'anggota',jsonb_build_array('A'))) RETURNING id,konteks_zakat INTO rice_id,saved;
 IF (saved->>'pembayar_contact_id')::uuid<>payer OR (saved->>'penanggung_jawab_contact_id')::uuid<>responsible OR (saved->>'jumlah_jiwa')::int<>3 THEN RAISE EXCEPTION 'Konteks beras tidak tersimpan'; END IF;
 UPDATE public.pemasukan_beras SET catatan='koreksi' WHERE id=rice_id;
 IF (SELECT konteks_zakat FROM public.pemasukan_beras WHERE id=rice_id)<>saved THEN RAISE EXCEPTION 'Koreksi mengubah konteks'; END IF;
 rejected:=false; BEGIN UPDATE public.pemasukan_uang SET konteks_zakat=jsonb_set(konteks_zakat,'{jumlah_jiwa}','0') WHERE id=money_id; EXCEPTION WHEN check_violation THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Jumlah jiwa invalid diterima'; END IF;
 rejected:=false; BEGIN UPDATE public.pemasukan_uang SET konteks_zakat=jsonb_set(konteks_zakat,'{penanggung_jawab_contact_id}',to_jsonb(actor::text)) WHERE id=money_id; EXCEPTION WHEN check_violation THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Penanggung jawab tidak valid diterima'; END IF;
 IF EXISTS(SELECT 1 FROM public.pemasukan_uang WHERE id='00000000-0000-4000-8000-000000000222' AND konteks_zakat IS NOT NULL) THEN RAISE EXCEPTION 'Data historis diubah'; END IF;
END $$;
ROLLBACK;
