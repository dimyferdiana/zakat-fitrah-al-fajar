BEGIN;
DO $$ DECLARE actor uuid:='00000000-0000-4000-8000-000000000201'; yr uuid:='00000000-0000-4000-8000-000000000273'; payer uuid:='00000000-0000-4000-8000-000000000202'; c jsonb; m1 uuid; m2 uuid; m3 uuid; d1 uuid:=gen_random_uuid(); d2 uuid:=gen_random_uuid(); income uuid:=gen_random_uuid(); summary jsonb; BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'session_id',actor::text)::text,true);
 INSERT INTO public.tahun_zakat(id,tahun_hijriah,tahun_masehi,nilai_beras_kg,nilai_uang_rp) VALUES(yr,'stock-synthetic',4100,2.5,10000);
 c:=public.contact_create_v1(gen_random_uuid(),'{"full_name":"Penerima Stok Pertama"}'::jsonb,NULL); m1:=(public.zakat_register_mustahik_v1(gen_random_uuid(),(c->>'id')::uuid,'{"kategori_id":"00000000-0000-4000-8000-000000000216","jumlah_anggota":1}'::jsonb,NULL)->>'id')::uuid;
 c:=public.contact_create_v1(gen_random_uuid(),'{"full_name":"Penerima Stok Kedua"}'::jsonb,NULL); m2:=(public.zakat_register_mustahik_v1(gen_random_uuid(),(c->>'id')::uuid,'{"kategori_id":"00000000-0000-4000-8000-000000000216","jumlah_anggota":1}'::jsonb,NULL)->>'id')::uuid;
 c:=public.contact_create_v1(gen_random_uuid(),'{"full_name":"Penerima Stok Ketiga"}'::jsonb,NULL); m3:=(public.zakat_register_mustahik_v1(gen_random_uuid(),(c->>'id')::uuid,'{"kategori_id":"00000000-0000-4000-8000-000000000216","jumlah_anggota":1}'::jsonb,NULL)->>'id')::uuid;
 INSERT INTO public.pemasukan_beras(id,tahun_zakat_id,muzakki_id,kategori,jumlah_beras_kg,created_by) VALUES(income,yr,payer,'zakat_fitrah_beras',10,actor);
 BEGIN
  INSERT INTO public.distribusi_zakat(mustahik_id,tahun_zakat_id,jenis_distribusi,jumlah,jumlah_beras_kg,status,created_by) VALUES(m1,yr,'beras',6,6,'selesai',actor),(m2,yr,'beras',6,6,'selesai',actor);
  RAISE EXCEPTION 'Pencatatan banyak baris melebihi stok diterima';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF EXISTS(SELECT 1 FROM public.distribusi_zakat WHERE tahun_zakat_id=yr) THEN RAISE EXCEPTION 'Pencatatan banyak baris meninggalkan hasil parsial'; END IF;
 INSERT INTO public.distribusi_zakat(id,mustahik_id,tahun_zakat_id,jenis_distribusi,jumlah,jumlah_beras_kg,status,created_by) VALUES(d1,m1,yr,'beras',7,7,'pending',actor),(d2,m2,yr,'beras',7,7,'pending',actor);
 UPDATE public.distribusi_zakat SET status='selesai' WHERE id=d1;
 BEGIN UPDATE public.distribusi_zakat SET status='selesai' WHERE id=d2; RAISE EXCEPTION 'Penyelesaian melebihi stok diterima'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.distribusi_zakat(mustahik_id,tahun_zakat_id,jenis_distribusi,jumlah,jumlah_beras_kg,status,created_by) VALUES(m3,yr,'beras',4,4,'selesai',actor); RAISE EXCEPTION 'API langsung melebihi stok diterima'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.rekonsiliasi(tahun_zakat_id,jenis,kategori,jumlah_beras_kg,tanggal,catatan,created_by) VALUES(yr,'beras','zakat_fitrah',-2,'2026-01-01','Penyesuaian sintetis',actor);
 summary:=public.zakat_stok_summary_v1(yr);
 IF (summary->>'total_pemasukan_beras')::numeric<>10 OR (summary->>'penyesuaian_beras')::numeric<>-2 OR (summary->>'sisa_beras')::numeric<>1 THEN RAISE EXCEPTION 'Ringkasan stok dan penyesuaian berbeda: %',summary; END IF;
 UPDATE public.pemasukan_beras SET jumlah_beras_kg=4 WHERE id=income;
 summary:=public.zakat_stok_summary_v1(yr); IF (summary->>'sisa_beras')::numeric<>-5 THEN RAISE EXCEPTION 'Koreksi fakta stok lama tidak tercermin'; END IF;
 UPDATE public.distribusi_zakat SET catatan='Koreksi historis' WHERE id=d1;
 BEGIN UPDATE public.distribusi_zakat SET jumlah=8,jumlah_beras_kg=8 WHERE id=d1; RAISE EXCEPTION 'Penambahan pada stok defisit diterima'; EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
