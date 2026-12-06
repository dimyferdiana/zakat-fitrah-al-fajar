import { randomUUID } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'

// Only the named Supabase local container and randomly generated fixture IDs are used.
const db = 'supabase_db_zakat-fitrah-app'
const actor = randomUUID(), event = randomUUID(), contact = randomUUID(), entitlement = randomUUID()
const requests = [randomUUID(), randomUUID()]
const run = sql => {
  const result = spawnSync('docker', ['exec', '-i', db, 'psql', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], { input: sql, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'Falha no SQL local')
  return result.stdout
}
const asyncSql = sql => new Promise(resolve => {
  const child = spawn('docker', ['exec', '-i', db, 'psql', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'])
  let out = '', err = ''
  child.stdout.on('data', chunk => { out += chunk })
  child.stderr.on('data', chunk => { err += chunk })
  child.on('error', error => resolve({ code: -1, out, err: error.message }))
  child.on('close', code => resolve({ code, out, err }))
  child.stdin.end(sql)
})
const call = request => `BEGIN;
SELECT set_config('request.jwt.claim.sub','${actor}',true);
SELECT set_config('request.jwt.claims','{"sub":"${actor}","session_id":"${actor}"}',true);
SELECT public.qurban_issue_entitlement_v1('${request}','${event}','${entitlement}',1,'2099-01-01T00:00:00Z');
COMMIT;`

try {
  run(`BEGIN;
INSERT INTO auth.users(id,email) VALUES('${actor}','${actor}@example.test');
INSERT INTO auth.sessions(id,user_id) VALUES('${actor}','${actor}');
INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${actor}','${actor}@example.test','Concorrencia Uji','admin',true);
INSERT INTO public.contacts(id,full_name) VALUES('${contact}','Kontak Concorrencia Uji');
INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${actor}','${contact}','${actor}','Fixture uji lokal');
INSERT INTO public.qurban_events(id,nama,tanggal) VALUES('${event}','Acara Concorrencia Uji','2098-01-01');
INSERT INTO public.qurban_distribution_entitlements(id,event_id,contact_id,category,default_quota,approved_quota,created_by,updated_by) VALUES('${entitlement}','${event}','${contact}','mustahik',1,1,'${actor}','${actor}');
COMMIT;`)
  const attempts = await Promise.all(requests.map(request => asyncSql(call(request))))
  const success = attempts.findIndex(item => item.code === 0)
  if (success < 0 || attempts.filter(item => item.code === 0).length !== 1 || !attempts[1 - success].err.includes('QURBAN_QUOTA_EXCEEDED')) throw new Error(`Penerbitan bersamaan tidak dibatasi: ${JSON.stringify(attempts)}`)
  const retries = await Promise.all([asyncSql(call(requests[success])), asyncSql(call(requests[success]))])
  if (retries.some(item => item.code !== 0)) throw new Error(`Retry bersamaan gagal: ${JSON.stringify(retries)}`)
  const original = attempts[success].out.trim().split('\n').at(-1)
  if (retries.some(item => item.out.trim().split('\n').at(-1) !== original)) throw new Error('Retry menghasilkan respons berbeda')
  const count = Number(run(`SELECT count(*) FROM public.qurban_coupons WHERE entitlement_id='${entitlement}' AND status='active';`).trim())
  if (count !== 1) throw new Error(`Jumlah kupon melebihi hak: ${count}`)
  console.log('Lulus: dua penerbitan bersamaan hanya menghasilkan satu kupon; retry bersamaan tidak menggandakan.')
} finally {
  // Only records owned by the random fixture IDs above are removed.
  run(`BEGIN;
DELETE FROM public.qurban_coupons WHERE event_id='${event}' AND entitlement_id='${entitlement}';
DELETE FROM public.contact_operations WHERE actor_id='${actor}';
DELETE FROM public.contact_audit WHERE actor_id='${actor}';
DELETE FROM public.qurban_distribution_entitlements WHERE id='${entitlement}' AND event_id='${event}';
DELETE FROM public.qurban_events WHERE id='${event}';
ALTER TABLE public.contact_account_links DISABLE TRIGGER contact_account_link_guard_audit;
DELETE FROM public.contact_account_links WHERE auth_user_id='${actor}' AND contact_id='${contact}';
ALTER TABLE public.contact_account_links ENABLE TRIGGER contact_account_link_guard_audit;
DELETE FROM public.contacts WHERE id='${contact}';
DELETE FROM public.users WHERE id='${actor}';
DELETE FROM auth.sessions WHERE id='${actor}' AND user_id='${actor}';
DELETE FROM auth.users WHERE id='${actor}';
COMMIT;`)
}
