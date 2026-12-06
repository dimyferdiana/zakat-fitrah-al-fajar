// Disposable dataset and real local PostgREST, JWT and RLS; no operational rows are copied.
import { execFileSync } from 'node:child_process'
import { randomUUID, randomBytes, createHmac } from 'node:crypto'
import { cpus, totalmem, release } from 'node:os'
import { chromium } from 'playwright'
import { localStatus } from './local-supabase.mjs'

localStatus()
const tag = randomUUID().replaceAll('-', '').slice(0, 16)
const db = `contact_test_${tag}`, api = `contact_perf_api_${tag}`
if (!/^contact_test_[a-f0-9]{16}$/.test(db) || !/^contact_perf_api_[a-f0-9]{16}$/.test(api)) throw new Error('Nama fixture tidak valid')
const run = (args, input) => execFileSync('docker', ['exec', ...(input ? ['-i'] : []), 'supabase_db_zakat-fitrah-app', ...args], { input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })
const sql = input => run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db], Buffer.from(input))
let created = false, started = false, browser
try {
 const schema = run(['pg_dump','-U','postgres','-d','postgres','--schema-only','--no-owner','--no-privileges','--exclude-schema=realtime'])
 const aclDump = run(['pg_dump','-U','postgres','-d','postgres','--schema-only','--no-owner','--schema=public']).toString()
 const acl = aclDump.split(/\r?\n/).filter(line => /^(GRANT|REVOKE) /.test(line)).join('\n')
 run(['createdb','-U','postgres','-T','template0',db]); created = true
 run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db], schema)
 sql(acl)
 const actor = randomUUID(), session = randomUUID(), secret = randomBytes(32).toString('hex')
 sql(`BEGIN;
 INSERT INTO auth.users(id,email) VALUES('${actor}','perf@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES('${session}','${actor}');
 INSERT INTO public.contacts(id,full_name) VALUES('${actor}','Admin benchmark');
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${actor}','${actor}','${actor}','Fixture benchmark');
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${actor}','perf@example.test','Admin benchmark','admin',true);
 INSERT INTO public.contacts(full_name,address,phone) SELECT 'Kontak Sintetis '||lpad(n::text,5,'0'),'Wilayah Uji '||(n%100), '0800'||lpad(n::text,7,'0') FROM generate_series(1,10000) n;
 COMMIT; ANALYZE public.contacts;`)
 const image = execFileSync('docker',['inspect','--format','{{.Config.Image}}','supabase_rest_zakat-fitrah-app'],{encoding:'utf8'}).trim()
 execFileSync('docker',['run','-d','--rm','--name',api,'--network','supabase_network_zakat-fitrah-app','-p','127.0.0.1::3000','-e',`PGRST_DB_URI=postgres://postgres:postgres@supabase_db_zakat-fitrah-app:5432/${db}`,'-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e',`PGRST_JWT_SECRET=${secret}`,image],{stdio:'pipe'}); started = true
 const port = execFileSync('docker',['port',api,'3000/tcp'],{encoding:'utf8'}).trim().match(/:(\d+)$/)?.[1]
 if (!port) throw new Error('Port API sintetis tidak tersedia')
 const base = `http://127.0.0.1:${port}`
 let ready = false
 for (let i=0;i<40;i++) { try { if ((await fetch(base)).status !== 503) { ready=true; break } } catch { /* startup */ } await new Promise(resolve=>setTimeout(resolve,250)) }
 if (!ready) throw new Error('API belum siap')
 const h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')
 const p=Buffer.from(JSON.stringify({role:'authenticated',aud:'authenticated',sub:actor,session_id:session,exp:Math.floor(Date.now()/1000)+600})).toString('base64url')
 const jwt=`${h}.${p}.${createHmac('sha256',secret).update(`${h}.${p}`).digest('base64url')}`
 browser = await chromium.launch({ headless: true, ...(process.platform==='win32' ? { channel:'msedge' } : {}) })
 const page = await browser.newPage(); await page.goto(base)
 const measurements = {}
 for (const [name,search,pageNumber] of [['daftar',null,1],['cari_akhir','Kontak Sintetis 09999',1],['halaman_akhir',null,400]]) {
  const values=[]
  for (let i=0;i<6;i++) {
   const result=await page.evaluate(async ({jwt,search,pageNumber})=>{const begin=performance.now();const response=await fetch('/rpc/contact_list_v1',{method:'POST',headers:{authorization:`Bearer ${jwt}`,'content-type':'application/json'},body:JSON.stringify({p_search:search,p_page:pageNumber,p_page_size:25})});const data=await response.json();return {ms:performance.now()-begin,status:response.status,total:data.total,count:data.data?.length}}, {jwt,search,pageNumber})
   if (result.status!==200 || (search ? result.total!==1 : result.total!==10001) || result.count<1) throw new Error(`Hasil ${name} salah: ${JSON.stringify(result)}`)
   if (i>0) values.push(Number(result.ms.toFixed(2)))
  }
  const sorted=[...values].sort((a,b)=>a-b)
  measurements[name]={samples_ms:values,median_ms:sorted[2],maximum_ms:sorted[4]}
 }
 console.log(JSON.stringify({dataset:10000,actor:'admin',browser:`Microsoft Edge ${browser.version()} (headless)`,os:`${process.platform} ${release()}`,cpu:cpus()[0]?.model,logical_cpus:cpus().length,ram_gb:Number((totalmem()/1024**3).toFixed(1)),warmup:1,measurements},null,2))
} finally {
 if (browser) await browser.close()
 if (started) execFileSync('docker',['stop',api],{stdio:'pipe'})
 if (created) run(['dropdb','-U','postgres','--if-exists',db])
}
