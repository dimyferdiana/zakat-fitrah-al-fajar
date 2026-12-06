// Rebuild a pre-150 public schema in a uniquely named disposable local database.
// Never drops or alters the public schema of the source database.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { localStatus } from './local-supabase.mjs'
import { testAutoCouponConcurrency } from './qurban-auto-coupon-concurrency-local.mjs'

localStatus()
const db = `contact_test_${randomUUID().replaceAll('-', '').slice(0, 16)}`
const restore = db.replace('contact_test_', 'contact_restore_')
if (!/^contact_test_[a-f0-9]{16}$/.test(db) || !/^contact_restore_[a-f0-9]{16}$/.test(restore)) throw new Error('Database sintetis tidak sah')
const run = (args, input) => execFileSync('docker', ['exec', ...(input ? ['-i'] : []), 'supabase_db_zakat-fitrah-app', ...args], { input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })
const sql = input => run(['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db], Buffer.from(input))
let created = false, restored = false
try {
 const schema = run(['pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema-only', '--no-owner', '--no-privileges', '--exclude-schema=realtime'])
 run(['createdb', '-U', 'postgres', '-T', 'template0', db]); created = true
 run(['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db], schema)
 sql('DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;')
 // Cloned storage schema already carries app policies from newer migrations.
 sql("DO $$ DECLARE p record; BEGIN FOR p IN SELECT policyname,tablename FROM pg_policies WHERE schemaname='storage' LOOP EXECUTE format('DROP POLICY %I ON storage.%I',p.policyname,p.tablename); END LOOP; END $$;")
 const migrations = readdirSync('supabase/migrations').filter(name => /^\d{3}_.*\.sql$/.test(name)).sort()
 let before
 const fingerprintSql = `SELECT jsonb_build_object(
 'people',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi FROM public.muzakki) x),
 'payment',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,muzakki_id,tahun_zakat_id,jumlah_jiwa,jenis_zakat,jumlah_uang_rp FROM public.pembayaran_zakat) x),
 'mustahik',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,nama,alamat,orang_id,kategori_id,jumlah_anggota FROM public.mustahik) x),
 'income_cash',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,muzakki_id,tahun_zakat_id,kategori,jumlah_uang_rp FROM public.pemasukan_uang) x),
 'income_rice',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,muzakki_id,tahun_zakat_id,kategori,jumlah_beras_kg FROM public.pemasukan_beras) x),
 'share',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,animal_id,muzakki_id,urutan,nominal,status_pembayaran FROM public.qurban_shares) x),
 'coupon',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,event_id,recipient_type,recipient_id,qurban_share_id,coupon_number,token,status,expires_at FROM public.qurban_coupons) x),
 'registration',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,no_qurban,tanggal,nama,alamat,jenis,nominal,status FROM public.qurban_registrations) x),
 'participants',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,qurban_registration_id,nama,urutan FROM public.qurban_participants) x),
 'loans',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,customer_id,principal FROM public.loans) x),
 'users',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,email,role,is_active FROM public.users) x))::text;`
 const fingerprint = () => run(['psql', '-X', '-A', '-t', '-U', 'postgres', '-d', db, '-c', fingerprintSql]).toString().trim()
 const baseMigrations = migrations.filter(file => Number(file.slice(0, 3)) <= 149)
 const laterMigrations = migrations.filter(file => Number(file.slice(0, 3)) > 149)
 sql(baseMigrations.map(file => `\\echo ${file}\n${readFileSync(`supabase/migrations/${file}`, 'utf8')}`).join('\n'))
 for (const file of ['149_seed_synthetic', ...laterMigrations]) {
  if (file === '149_seed_synthetic') {
   let legacySource = readFileSync('tests/contact-migration-local.mjs', 'utf8').match(/const seedLegacy=`([\s\S]*?)`;/)?.[1]
   if (!legacySource) throw new Error('Fixture sumber lama tidak ditemukan')
   legacySource = legacySource.replace("'KAS','kas',true);", "'KAS','kas',true) ON CONFLICT (account_name) DO NOTHING;")
   sql(legacySource)
   sql(`INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi) VALUES('00000000-0000-4000-8000-000000000290','Orang Sintetis','Orang Sintetis','Alamat berbeda','individu',true);
    INSERT INTO public.mustahik(id,nama,alamat,orang_id,kategori_id,jumlah_anggota) VALUES('00000000-0000-4000-8000-000000000299','Mustahik Lama','Alamat sintetis',NULL,'00000000-0000-4000-8000-000000000216',2);
    INSERT INTO public.qurban_registrations(id,no_qurban,tanggal,nama,alamat,no_hp,jenis,sumber_hewan,nominal,status) VALUES('00000000-0000-4000-8000-000000000293','ARSIP-UJI','2026-06-01','Pendaftar Lama','Alamat','', 'kambing','beli',2500000,'lunas');
    INSERT INTO public.qurban_participants(id,qurban_registration_id,nama,urutan) VALUES('00000000-0000-4000-8000-000000000294','00000000-0000-4000-8000-000000000293','Peserta Lama',1);
    INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,qurban_share_id,coupon_number,token,status,expires_at) VALUES('00000000-0000-4000-8000-000000000295','00000000-0000-4000-8000-000000000205','muzakki','00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000207','KUPON-LAMA-UJI','00000000-0000-4000-8000-000000000296','active','2099-01-01');`)
   before = fingerprint()
   console.log('PASS skema 001–149 dan fixture sumber lama')
  } else {
   try { sql(readFileSync(`supabase/migrations/${file}`, 'utf8')) }
   catch (error) { console.error(`Gagal migrasi ${file}: ${error.stderr?.toString().trim() || error.message}`); throw error }
  }
 }
 if (!before || fingerprint() !== before) throw new Error('Migrasi mengubah nilai atau referensi bisnis historis')
 console.log('PASS migrasi berurutan sampai akhir dari skema dasar sintetis')
 sql(readFileSync('tests/qurban-event-coupon-quotas-local.sql', 'utf8'))
 console.log('PASS kuota event terpisah dan hak lama tidak berubah')
 sql(readFileSync('tests/qurban-auto-coupon-local.sql', 'utf8'))
 console.log('PASS penerbitan kupon otomatis, retry dan perlindungan koreksi')
 sql(`INSERT INTO auth.sessions(id,user_id) VALUES('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000201');
  SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',false);
  SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","session_id":"00000000-0000-4000-8000-000000000201"}',false);
  SELECT public.contact_review_source_v1('00000000-0000-4000-8000-000000000210','00000000-0000-4000-8000-000000000202',public.contact_source_version_v1('00000000-0000-4000-8000-000000000202'),'create',NULL,'Individu sintetis diperiksa');`)
 if (fingerprint() !== before) throw new Error('Pemetaan mengubah kolom atau referensi bisnis historis')
 sql(`BEGIN; ALTER TABLE public.pembayaran_zakat DISABLE TRIGGER zakat_guard_payment_contact; ALTER TABLE public.loan_customers DISABLE TRIGGER contact_customer_account_guard;\n${readFileSync('tests/contact-foundation-local.sql', 'utf8')}\nROLLBACK;`)
 console.log('PASS pemetaan dan batch gagal sebagian/retry pada skema hasil migrasi')
 const dump = run(['pg_dump', '-U', 'postgres', '-d', db, '-Fc', '--no-owner', '--no-privileges', '--exclude-schema=realtime', '--exclude-table-data=vault.*'])
 run(['createdb', '-U', 'postgres', '-T', 'template0', restore]); restored = true
 run(['pg_restore', '-U', 'postgres', '-d', restore, '--no-owner', '--no-privileges'], dump)
 const afterRestore = run(['psql', '-X', '-A', '-t', '-U', 'postgres', '-d', restore, '-c', fingerprintSql]).toString().trim()
 if (afterRestore !== before) throw new Error('Restore mengubah nilai atau referensi bisnis historis')
 const mapped = run(['psql', '-X', '-A', '-t', '-U', 'postgres', '-d', restore, '-c', "SELECT count(*) FROM public.contact_source_mappings WHERE source_table='muzakki' AND source_id='00000000-0000-4000-8000-000000000202' AND status='linked' AND contact_id='00000000-0000-4000-8000-000000000202'"]).toString().trim()
 if (mapped !== '1') throw new Error('Tautan Kontak tidak dipulihkan')
 console.log('PASS backup/restore dan pemetaan sumber hasil migrasi')
 await testAutoCouponConcurrency(db)
 console.log('PASS dua pelunasan bersamaan dan retry tanpa kupon ganda')
 // Probe the existing direct donor-person creation path without retaining data.
 // pg_dump --no-privileges omits the authenticated INSERT/SELECT grants that
 // are present on the local source; recreate these only in the throwaway DB.
 sql(`BEGIN;
  GRANT INSERT, SELECT ON public.muzakki TO authenticated;
  GRANT SELECT ON public.users TO authenticated;
  SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',true);
  SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","session_id":"00000000-0000-4000-8000-000000000201"}',true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.muzakki(id,nama_kk,alamat) VALUES('00000000-0000-4000-8000-000000000297','Donor Jalur Lama','Alamat Uji');
  DO $$ BEGIN BEGIN INSERT INTO public.bukti_sedekah(id,receipt_number,category,category_key,donor_id,donor_name,donor_address,amount,created_by) VALUES('00000000-0000-4000-8000-000000000298','BUKTI-UJI','Infak','infak','00000000-0000-4000-8000-000000000297','Donor Jalur Lama','Alamat Uji',10000,'00000000-0000-4000-8000-000000000201'); RAISE EXCEPTION 'Donor tanpa Kontak diterima'; EXCEPTION WHEN check_violation OR insufficient_privilege THEN NULL; END; END $$;
  RESET ROLE;
  DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.bukti_sedekah WHERE id='00000000-0000-4000-8000-000000000298') THEN RAISE EXCEPTION 'Bukti tanpa Kontak tersimpan'; END IF; END $$;
  ROLLBACK;`)
 console.log('PASS: RLS dan guard menolak bukti sedekah untuk orang yang belum terhubung (fixture dibatalkan).')
} finally {
 if (restored) run(['dropdb', '-U', 'postgres', '--if-exists', restore])
 if (created) run(['dropdb', '-U', 'postgres', '--if-exists', db])
}
