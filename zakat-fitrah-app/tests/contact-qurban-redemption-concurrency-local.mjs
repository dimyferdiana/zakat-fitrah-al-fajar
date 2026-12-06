import { randomUUID } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'

// Exclusively uses the local Supabase container and random fixture IDs.
const db = 'supabase_db_zakat-fitrah-app'
const actors = [randomUUID(), randomUUID()], accounts = [randomUUID(), randomUUID()]
const event = randomUUID(), recipient = randomUUID(), coupon = randomUUID(), token = randomUUID()
const run = sql => {
  const result = spawnSync('docker', ['exec', '-i', db, 'psql', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], { input: sql, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'SQL lokal gagal')
  return result.stdout
}
const asyncSql = sql => new Promise(resolve => {
  const child = spawn('docker', ['exec', '-i', db, 'psql', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'])
  let out = '', err = ''
  child.stdout.on('data', chunk => { out += chunk }); child.stderr.on('data', chunk => { err += chunk })
  child.on('error', error => resolve({ code: -1, out, err: error.message }))
  child.on('close', code => resolve({ code, out, err }))
  child.stdin.end(sql)
})
const call = actor => `BEGIN;
SELECT set_config('request.jwt.claim.sub','${actor}',true);
SELECT set_config('request.jwt.claims','{"sub":"${actor}","session_id":"${actor}"}',true);
SELECT public.qurban_redeem_coupon_v1('${event}','${token}',NULL);
COMMIT;`

try {
  run(`BEGIN;
INSERT INTO auth.users(id,email) VALUES('${actors[0]}','${actors[0]}@example.test'),('${actors[1]}','${actors[1]}@example.test');
INSERT INTO auth.sessions(id,user_id) VALUES('${actors[0]}','${actors[0]}'),('${actors[1]}','${actors[1]}');
INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${actors[0]}','${actors[0]}@example.test','Petugas Penebusan Uji','petugas',true),('${actors[1]}','${actors[1]}@example.test','Petugas Penebusan Uji','petugas',true);
INSERT INTO public.contacts(id,full_name) VALUES('${accounts[0]}','Akun Penebusan Uji 1'),('${accounts[1]}','Akun Penebusan Uji 2'),('${recipient}','Penerima Penebusan Uji');
INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${actors[0]}','${accounts[0]}','${actors[0]}','Fixture uji lokal'),('${actors[1]}','${accounts[1]}','${actors[1]}','Fixture uji lokal');
INSERT INTO public.qurban_events(id,nama,tanggal) VALUES('${event}','Event Penebusan Uji','2098-01-01');
INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,contact_id,token,expires_at) VALUES('${coupon}','${event}','mustahik','${recipient}','${recipient}','${token}','2099-01-01T00:00:00Z');
COMMIT;`)
  const attempts = await Promise.all(actors.map(actor => asyncSql(call(actor))))
  const winner = attempts.findIndex(item => item.code === 0)
  if (winner < 0 || attempts.filter(item => item.code === 0).length !== 1 || !attempts[1 - winner].err.includes('ALREADY_REDEEMED')) throw new Error(`Hasil penebusan serentak tidak sesuai: ${JSON.stringify(attempts)}`)
  const actual = run(`SELECT status||'|'||redeemed_by::text||'|'||(redeemed_at IS NOT NULL)::text FROM public.qurban_coupons WHERE id='${coupon}';`).trim()
  if (actual !== `redeemed|${actors[winner]}|true`) throw new Error(`Pelaku atau waktu tidak sesuai: ${actual}`)
  const audit = Number(run(`SELECT count(*) FROM public.contact_audit WHERE action='qurban_coupon_redeemed' AND after_value->>'id'='${coupon}';`).trim())
  if (audit !== 1) throw new Error(`Jumlah audit tidak sesuai: ${audit}`)
} finally {
  run(`BEGIN;
DELETE FROM public.contact_audit WHERE actor_id IN ('${actors[0]}','${actors[1]}');
DELETE FROM public.qurban_coupons WHERE id='${coupon}' AND event_id='${event}';
DELETE FROM public.qurban_events WHERE id='${event}';
ALTER TABLE public.contact_account_links DISABLE TRIGGER contact_account_link_guard_audit;
DELETE FROM public.contact_account_links WHERE (auth_user_id='${actors[0]}' AND contact_id='${accounts[0]}') OR (auth_user_id='${actors[1]}' AND contact_id='${accounts[1]}');
ALTER TABLE public.contact_account_links ENABLE TRIGGER contact_account_link_guard_audit;
DELETE FROM public.contacts WHERE id IN ('${accounts[0]}','${accounts[1]}','${recipient}');
DELETE FROM public.users WHERE id IN ('${actors[0]}','${actors[1]}');
DELETE FROM auth.sessions WHERE id IN ('${actors[0]}','${actors[1]}');
DELETE FROM auth.users WHERE id IN ('${actors[0]}','${actors[1]}');
COMMIT;`)
}
console.log('Lulus: dua petugas menebus satu token; satu berhasil, satu ditolak, dengan satu audit dan pelaku/waktu yang benar.')
