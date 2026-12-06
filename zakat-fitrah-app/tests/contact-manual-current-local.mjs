// A disposable manual test database copied from the current local schema.
// The operational database is read only; all fixtures live in the temporary DB.
import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID, createHmac } from 'node:crypto'
import { localStatus } from './local-supabase.mjs'
import { runTask67Manual } from './contact-task67-manual-local.mjs'
import { readFileSync } from 'node:fs'

localStatus()
const tag=randomUUID().replaceAll('-','').slice(0,16)
const db=`contact_test_${tag}`, apiName=`contact_manual_api_${tag}`
if(!/^contact_test_[a-f0-9]{16}$/.test(db) || !/^contact_manual_api_[a-f0-9]{16}$/.test(apiName)) throw new Error('Nama lingkungan uji tidak valid')
const container='supabase_db_zakat-fitrah-app'
const run=(args,input)=>execFileSync('docker',['exec',...(input?['-i']:[]),container,...args],{input,stdio:['pipe','pipe','pipe'],maxBuffer:64*1024*1024})
let created=false,apiStarted=false
try {
 const schema=run(['pg_dump','-U','postgres','-d','postgres','--schema-only','--no-owner','--no-privileges','--exclude-schema=realtime'])
 const publicAclDump=run(['pg_dump','-U','postgres','-d','postgres','--schema-only','--no-owner','--schema=public']).toString('utf8')
 const publicAcl=publicAclDump.split(/\r?\n/).filter(line=>/^(GRANT|REVOKE) /.test(line)).join('\n')
 run(['createdb','-U','postgres','-T','template0',db]);created=true
 run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],schema)
 run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(publicAcl))
 if (process.env.CONTACT_AUTO_COUPON_TEST === '1') {
  const hasColumn=run(['psql','-X','-A','-t','-U','postgres','-d',db,'-c',"SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='qurban_events' AND column_name='kupon_sapi_per_bagian')"]).toString().trim()==='t'
  if (!hasColumn) run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],readFileSync('supabase/migrations/205_qurban_event_coupon_quotas.sql'))
  const hasAuto=run(['psql','-X','-A','-t','-U','postgres','-d',db,'-c',"SELECT to_regclass('public.qurban_auto_coupon_issuances') IS NOT NULL"]).toString().trim()==='t'
  if (!hasAuto) run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],readFileSync('supabase/migrations/206_qurban_auto_coupon.sql'))
 }
 const actor='00000000-0000-4000-8000-000000000201'
 const seed=`BEGIN;
  INSERT INTO auth.users(id,email) VALUES('${actor}','baseline-manual@example.test');
  INSERT INTO auth.sessions(id,user_id) VALUES('${actor}','${actor}');
  INSERT INTO public.contacts(id,full_name) VALUES('${actor}','Admin Dasar Uji');
  INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${actor}','${actor}','${actor}','Fixture lingkungan uji');
  INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${actor}','baseline-manual@example.test','Admin Dasar Uji','admin',true);
  INSERT INTO public.accounts(account_name,account_channel,is_active) VALUES('KAS','kas',true);
  INSERT INTO public.kategori_mustahik(id,nama) VALUES('00000000-0000-4000-8000-000000000216','Fakir Sintetis');
 COMMIT;`
 run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(seed))
 const secret=randomBytes(32).toString('hex')
 const image=execFileSync('docker',['inspect','--format','{{.Config.Image}}','supabase_rest_zakat-fitrah-app'],{encoding:'utf8'}).trim()
 execFileSync('docker',['run','-d','--rm','--name',apiName,'--network','supabase_network_zakat-fitrah-app','-p','127.0.0.1::3000','-e',`PGRST_DB_URI=postgres://postgres:postgres@supabase_db_zakat-fitrah-app:5432/${db}`,'-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e',`PGRST_JWT_SECRET=${secret}`,image],{stdio:'pipe'});apiStarted=true
 const port=execFileSync('docker',['port',apiName,'3000/tcp'],{encoding:'utf8'}).trim().match(/:(\d+)$/)?.[1]
 if(!port) throw new Error('Port API uji tidak tersedia')
 const base=`http://127.0.0.1:${port}`
 let ready=false
 for(let i=0;i<30;i++){try{const response=await fetch(base);if(response.status!==503){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,300))}
 if(!ready) throw new Error('API uji tidak siap')
 const h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')
 const p=Buffer.from(JSON.stringify({role:'authenticated',aud:'authenticated',sub:actor,session_id:actor,exp:Math.floor(Date.now()/1000)+28800})).toString('base64url')
 const adminToken=`${h}.${p}.${createHmac('sha256',secret).update(`${h}.${p}`).digest('base64url')}`
 await runTask67Manual({run,db,base,secret,adminToken})
} finally {
 if(apiStarted) execFileSync('docker',['stop',apiName],{stdio:'pipe'})
 if(created) run(['dropdb','-U','postgres','--if-exists',db])
}
