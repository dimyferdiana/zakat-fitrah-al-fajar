-- Lokal saja. SQLSTATE P9001 sengaja membatalkan SEMUA baris sintetis;
-- runner membaca JSON pada pesan error setelah transaksi dibatalkan.
DO $$
DECLARE
 a uuid:=gen_random_uuid(); au uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); p2 uuid:=gen_random_uuid(); h uuid:=gen_random_uuid(); u uuid:=gen_random_uuid();
 yr uuid:=gen_random_uuid(); kat uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); m2 uuid:=gen_random_uuid(); z uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
 ev uuid:=gen_random_uuid(); animal uuid:=gen_random_uuid(); sh uuid:=gen_random_uuid(); coupon uuid:=gen_random_uuid(); badcoupon uuid:=gen_random_uuid();
 customer uuid:=gen_random_uuid(); loan uuid:=gen_random_uuid(); nikval text:=substr(translate(replace(gen_random_uuid()::text,'-',''),'abcdef','012345'),1,16);
 duplicate_rejected boolean:=false; broken_fk_rejected boolean:=false; outdata jsonb; zdata jsonb; qdata jsonb; ldata jsonb;
BEGIN
 INSERT INTO auth.users(id,email) VALUES (a,a::text||'@example.test'),(au,au::text||'@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES (a,a);
 INSERT INTO public.users(id,nama_lengkap,email,role,is_active) VALUES (a,'Admin Sintetis',a::text||'@example.test','admin',true),(au,'Belum dipetakan',au::text||'@example.test','viewer',true);
 INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,no_telp,nik,jenis_identitas,identitas_terverifikasi) VALUES
 (p,'Nama Sama','Nama Sama','Alamat Uji','0800000000',nikval,'individu',true),
 (p2,'Nama Sama','Nama Sama','Alamat Lain','0800000000',NULL,'individu',true),
 (h,'Keluarga Uji',NULL,'Alamat Uji',NULL,NULL,'rumah_tangga',false),
 (u,'Belum Jelas',NULL,'Alamat Uji',NULL,NULL,'belum_diverifikasi',false);
 BEGIN INSERT INTO public.muzakki(nama_kk,alamat,nik) VALUES('Konflik NIK','Alamat Uji',nikval); EXCEPTION WHEN unique_violation THEN duplicate_rejected:=true; END;
 IF NOT duplicate_rejected THEN RAISE EXCEPTION 'NIK duplikat tidak ditolak'; END IF;
 INSERT INTO public.tahun_zakat(id,tahun_hijriah,tahun_masehi,nilai_beras_kg,nilai_uang_rp) VALUES (yr,'test-'||yr::text, 1000000+floor(random()*1000000)::int,2.5,10000);
 INSERT INTO public.kategori_mustahik(id,nama) VALUES(kat,'test-'||kat::text);
 INSERT INTO public.mustahik(id,nama,alamat,kategori_id,jumlah_anggota) VALUES(m,'Mustahik Uji','Alamat Uji',kat,2),(m2,'Belum terhubung','Alamat Uji',kat,1);
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a::text,'session_id',a::text)::text,true);
 PERFORM public.person_map_mustahik(m,p);
 BEGIN INSERT INTO public.mustahik(id,nama,alamat,kategori_id,jumlah_anggota,orang_id) VALUES(gen_random_uuid(),'Referensi rusak','Alamat',kat,1,gen_random_uuid()); EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Pilih individu aktif yang sudah diverifikasi' THEN RAISE; END IF; broken_fk_rejected:=true; WHEN foreign_key_violation THEN broken_fk_rejected:=true; END;
 IF NOT broken_fk_rejected THEN RAISE EXCEPTION 'Referensi rusak tidak ditolak'; END IF;
 INSERT INTO public.pembayaran_zakat(id,muzakki_id,tahun_zakat_id,jumlah_jiwa,jenis_zakat,jumlah_uang_rp,akun_uang,created_by) VALUES(z,h,yr,2,'uang',100000,'kas',a);
 INSERT INTO public.distribusi_zakat(id,mustahik_id,tahun_zakat_id,jenis_distribusi,jumlah_beras_kg,created_by) VALUES(d,m,yr,'beras',5,a);
 INSERT INTO public.qurban_events(id,nama,tanggal,created_by) VALUES(ev,'Event Uji','2026-06-01',a);
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga,created_by) VALUES(animal,ev,'kambing','Fixture',2500000,a);
 INSERT INTO public.qurban_shares(id,animal_id,muzakki_id,urutan,nominal,status_pembayaran,created_by) VALUES(sh,animal,p,1,2500000,'lunas',a);
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,qurban_share_id,expires_at,created_by) VALUES(coupon,ev,'muzakki',p,sh,'2030-01-01',a);
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,expires_at,created_by) VALUES(badcoupon,ev,'mustahik',gen_random_uuid(),'2030-01-01',a);
 INSERT INTO public.loan_customers(id,person_id,created_by) VALUES(customer,p,a);
 INSERT INTO public.loans(id,loan_number,customer_id,purpose,principal,status,created_by) VALUES(loan,'SYN-'||loan::text,customer,'Fixture',1000000,'active',a);
 INSERT INTO public.loan_installments(loan_id,installment_number,due_date,amount) VALUES(loan,1,'2026-12-01',1000000);
 SELECT jsonb_build_object('pembayaran',jsonb_build_object('jiwa',jumlah_jiwa,'jenis',jenis_zakat,'uang',jumlah_uang_rp,'rumah_tangga',muzakki_id=h,'tahun',tahun_zakat_id=yr), 'distribusi',(SELECT jsonb_build_object('jenis',jenis_distribusi,'beras',jumlah_beras_kg,'mustahik',mustahik_id=m,'tahun',tahun_zakat_id=yr) FROM public.distribusi_zakat WHERE id=d)) INTO zdata FROM public.pembayaran_zakat WHERE id=z;
 SELECT jsonb_build_object('share',jsonb_build_object('urutan',s.urutan,'nominal',s.nominal,'status',s.status_pembayaran,'orang',s.muzakki_id=p,'hewan',s.animal_id=animal), 'hewan',jsonb_build_object('jenis',an.jenis,'harga',an.harga,'event',an.event_id=ev), 'kupon',(SELECT jsonb_build_object('event',event_id=ev,'orang',recipient_id=p,'share',qurban_share_id=sh,'status',status) FROM public.qurban_coupons WHERE id=coupon)) INTO qdata FROM public.qurban_shares s JOIN public.qurban_animals an ON an.id=s.animal_id WHERE s.id=sh;
 SELECT jsonb_build_object('principal',l.principal,'status',l.status,'nasabah',l.customer_id=customer,'orang',c.person_id=p,'angsuran',(SELECT jsonb_agg(jsonb_build_object('nomor',installment_number,'tanggal',due_date,'jumlah',amount) ORDER BY installment_number) FROM public.loan_installments WHERE loan_id=loan)) INTO ldata FROM public.loans l JOIN public.loan_customers c ON c.id=l.customer_id WHERE l.id=loan;
 outdata:=jsonb_build_object('fixture','contact-schema-v1','individu',(SELECT count(*) FROM public.muzakki WHERE id IN(p,p2,h,u) AND jenis_identitas='individu'),'rumah_tangga',(SELECT count(*) FROM public.muzakki WHERE id IN(p,p2,h,u) AND jenis_identitas='rumah_tangga'),'belum_jelas',(SELECT count(*) FROM public.muzakki WHERE id IN(p,p2,h,u) AND jenis_identitas='belum_diverifikasi'),'nama_sama',(SELECT count(*) FROM public.muzakki WHERE id IN(p,p2) AND nama_kk='Nama Sama'),'telepon_bersama',(SELECT count(*) FROM public.muzakki WHERE id IN(p,p2) AND no_telp='0800000000'),'konflik_nik_ditolak',duplicate_rejected,'program_belum_terhubung',(SELECT count(*) FROM public.mustahik WHERE id=m2 AND orang_id IS NULL),'akun_tanpa_tautan',(SELECT count(*) FROM public.users x WHERE x.id=au AND NOT EXISTS(SELECT 1 FROM public.loan_customers c WHERE c.auth_user_id=x.id) AND NOT EXISTS(SELECT 1 FROM public.muzakki person WHERE person.user_id=x.id)),'fk_rusak_ditolak',broken_fk_rejected,'kupon_referensi_rusak',(SELECT count(*) FROM public.qurban_coupons c WHERE c.id=badcoupon AND NOT EXISTS(SELECT 1 FROM public.mustahik x WHERE x.id=c.recipient_id)), 'zakat',zdata,'qurban',qdata,'pinjaman',ldata,'fingerprint_md5',jsonb_build_object('zakat',md5(zdata::text),'qurban',md5(qdata::text),'pinjaman',md5(ldata::text)));
 RAISE EXCEPTION USING ERRCODE='P9001', MESSAGE='CONTACT_FIXTURE='||outdata::text;
END $$;
