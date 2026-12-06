// Current-schema restore rehearsal, isolated from the local operational database.
// This does not replace an upgrade rehearsal from a pre-150 schema.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { localStatus } from './local-supabase.mjs'

localStatus()
const suffix = randomUUID().replaceAll('-', '').slice(0, 16)
const source = `contact_test_${suffix}`, restore = `contact_restore_${suffix}`
if (!/^contact_test_[a-f0-9]{16}$/.test(source) || !/^contact_restore_[a-f0-9]{16}$/.test(restore)) throw new Error('Nama database sintetis tidak sah')
const run = (args, input) => execFileSync('docker', ['exec', ...(input ? ['-i'] : []), 'supabase_db_zakat-fitrah-app', ...args], { input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })
const query = (db, sql) => run(['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db], Buffer.from(sql))
let madeSource = false, madeRestore = false
try {
 const schema = run(['pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema-only', '--no-owner', '--no-privileges', '--exclude-schema=realtime'])
 run(['createdb', '-U', 'postgres', '-T', 'template0', source]); madeSource = true
 run(['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', source], schema)
 const seed = `BEGIN;
 INSERT INTO auth.users(id,email) VALUES('00000000-0000-4000-8000-000000000201','restore-test@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000201');
 INSERT INTO public.contacts(id,full_name) VALUES('00000000-0000-4000-8000-000000000201','Admin Sintetis');
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000201','Uji restore');
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('00000000-0000-4000-8000-000000000201','restore-test@example.test','Admin Sintetis','admin',true);
 INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi) VALUES
 ('00000000-0000-4000-8000-000000000202','Nama Sama','Nama Sama','Alamat A','individu',true),
 ('00000000-0000-4000-8000-000000000203','Nama Sama','Nama Sama','Alamat B','individu',true),
 ('00000000-0000-4000-8000-000000000204','Rumah Tangga',NULL,'Alamat C','rumah_tangga',false),
 ('00000000-0000-4000-8000-000000000205','Belum Jelas',NULL,'Alamat D','belum_diverifikasi',false);
 INSERT INTO public.tahun_zakat(id,tahun_hijriah,tahun_masehi,nilai_beras_kg,nilai_uang_rp) VALUES('00000000-0000-4000-8000-000000000206','UJI',4000,2.5,10000);
 ALTER TABLE public.pembayaran_zakat DISABLE TRIGGER zakat_guard_payment_contact;
 INSERT INTO public.pembayaran_zakat(id,muzakki_id,tahun_zakat_id,jumlah_jiwa,jenis_zakat,jumlah_uang_rp,akun_uang,created_by) VALUES('00000000-0000-4000-8000-000000000207','00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000206',2,'uang',100000,'kas','00000000-0000-4000-8000-000000000201');
 ALTER TABLE public.pembayaran_zakat ENABLE TRIGGER zakat_guard_payment_contact;
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES('00000000-0000-4000-8000-000000000208','Event Sintetis','2026-06-01');
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES('00000000-0000-4000-8000-000000000209','00000000-0000-4000-8000-000000000208','kambing','UJI-RESTORE',2500000);
 INSERT INTO public.qurban_shares(id,animal_id,muzakki_id,urutan,nominal,created_by) VALUES('00000000-0000-4000-8000-000000000210','00000000-0000-4000-8000-000000000209','00000000-0000-4000-8000-000000000202',1,2500000,'00000000-0000-4000-8000-000000000201');
 INSERT INTO public.loan_customers(id,person_id,created_by) VALUES('00000000-0000-4000-8000-000000000211','00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000201');
 INSERT INTO public.loans(id,loan_number,customer_id,purpose,principal,created_by) VALUES('00000000-0000-4000-8000-000000000212','UJI-RESTORE','00000000-0000-4000-8000-000000000211','Uji',1000000,'00000000-0000-4000-8000-000000000201');
 COMMIT;`
 query(source, seed)
 const fingerprintSql = `SELECT jsonb_build_object('people',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi FROM public.muzakki) x),'payments',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,muzakki_id,tahun_zakat_id,jumlah_jiwa,jenis_zakat,jumlah_uang_rp,akun_uang FROM public.pembayaran_zakat) x),'shares',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,animal_id,muzakki_id,urutan,nominal,status_pembayaran FROM public.qurban_shares) x),'loans',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM (SELECT id,customer_id,principal FROM public.loans) x),'accounts',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.auth_user_id) FROM (SELECT auth_user_id,contact_id FROM public.contact_account_links) x))::text;`
 const fingerprint = db => run(['psql', '-X', '-A', '-t', '-U', 'postgres', '-d', db, '-c', fingerprintSql]).toString().trim()
 const before = fingerprint(source)
 // The original foundation fixture seeds a pre-existing, unlinked payment.
 // Only this historical fixture runs with later intake and account guards disabled.
 query(source, `BEGIN; ALTER TABLE public.pembayaran_zakat DISABLE TRIGGER zakat_guard_payment_contact; ALTER TABLE public.loan_customers DISABLE TRIGGER contact_customer_account_guard;\n${readFileSync('tests/contact-foundation-local.sql', 'utf8')}\nROLLBACK;`)
 console.log('PASS fixture pemetaan lama, batch gagal sebagian dan retry')
 for (const name of ['contact-qurban-entitlement-local.sql', 'contact-qurban-issuance-local.sql', 'contact-qurban-redemption-local.sql', 'contact-qurban-distribution-history-local.sql']) {
  query(source, `BEGIN;\n${readFileSync(`tests/${name}`, 'utf8')}\nROLLBACK;`)
  console.log(`PASS fixture ${name}`)
 }
 if (fingerprint(source) !== before) throw new Error('Fixture mengubah nilai bisnis awal')
 const dump = run(['pg_dump', '-U', 'postgres', '-d', source, '-Fc', '--no-owner', '--no-privileges', '--exclude-schema=realtime', '--exclude-table-data=vault.*'])
 run(['createdb', '-U', 'postgres', '-T', 'template0', restore]); madeRestore = true
 run(['pg_restore', '-U', 'postgres', '-d', restore, '--no-owner', '--no-privileges'], dump)
 if (fingerprint(restore) !== before) throw new Error('Data bisnis dan referensi hasil restore berbeda')
 console.log('PASS restore sintetis: empat sumber orang, akun, pembayaran, share dan pinjaman sama sebelum/sesudah.')
} finally {
 if (madeRestore) run(['dropdb', '-U', 'postgres', '--if-exists', restore])
 if (madeSource) run(['dropdb', '-U', 'postgres', '--if-exists', source])
}
