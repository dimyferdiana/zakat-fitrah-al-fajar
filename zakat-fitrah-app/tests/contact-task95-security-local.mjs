// Security regression on a disposable schema, using real local PostgREST and RLS.
import { execFileSync } from 'node:child_process'
import { randomUUID, randomBytes, createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { localStatus } from './local-supabase.mjs'
import { verifyContactRoles } from './contact-roles-local.mjs'
import { verifyRealAuth } from './contact-auth-e2e-local.mjs'

localStatus()
const tag=randomUUID().replaceAll('-','').slice(0,16), db=`contact_test_${tag}`, api=`contact_security_api_${tag}`
if(!/^contact_test_[a-f0-9]{16}$/.test(db)||!/^contact_security_api_[a-f0-9]{16}$/.test(api))throw new Error('Fixture tidak valid')
const run=(args,input)=>execFileSync('docker',['exec',...(input?['-i']:[]),'supabase_db_zakat-fitrah-app',...args],{input,stdio:['pipe','pipe','pipe'],maxBuffer:64*1024*1024})
const sql=input=>run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(input))
let created=false,started=false
try {
 const schema=run(['pg_dump','-U','postgres','-d','postgres','--schema-only','--no-owner','--no-privileges','--exclude-schema=realtime'])
 const acl=run(['pg_dump','-U','postgres','-d','postgres','--schema-only','--no-owner','--schema=public']).toString().split(/\r?\n/).filter(line=>/^(GRANT|REVOKE) /.test(line)).join('\n')
 run(['createdb','-U','postgres','-T','template0',db]);created=true
 run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],schema);sql(acl)
 const admin='00000000-0000-4000-8000-000000000201',contact='00000000-0000-4000-8000-000000000202',staff=randomUUID(),viewer=randomUUID(),staffContact=randomUUID()
 sql(`BEGIN;
 INSERT INTO auth.users(id,email) VALUES('${admin}','admin@example.test'),('${staff}','staff@example.test'),('${viewer}','viewer@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES('${admin}','${admin}'),('${staff}','${staff}'),('${viewer}','${viewer}');
 INSERT INTO public.contacts(id,full_name) VALUES('${admin}','Admin Uji'),('${contact}','Kontak Riwayat'),('${staffContact}','Petugas Uji');
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${admin}','${admin}','${admin}','Fixture'),('${staff}','${staffContact}','${admin}','Fixture');
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${admin}','admin@example.test','Admin Uji','admin',true),('${staff}','staff@example.test','Petugas Uji','petugas',true);
 COMMIT;`)
 const secret=randomBytes(32).toString('hex'),image=execFileSync('docker',['inspect','--format','{{.Config.Image}}','supabase_rest_zakat-fitrah-app'],{encoding:'utf8'}).trim()
 execFileSync('docker',['run','-d','--rm','--name',api,'--network','supabase_network_zakat-fitrah-app','-p','127.0.0.1::3000','-e',`PGRST_DB_URI=postgres://postgres:postgres@supabase_db_zakat-fitrah-app:5432/${db}`,'-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e',`PGRST_JWT_SECRET=${secret}`,image],{stdio:'pipe'});started=true
 const port=execFileSync('docker',['port',api,'3000/tcp'],{encoding:'utf8'}).trim().match(/:(\d+)$/)?.[1];if(!port)throw new Error('Port API tidak tersedia')
 const base=`http://127.0.0.1:${port}`
 for(let i=0;i<40;i++){try{if((await fetch(base)).status!==503)break}catch{}await new Promise(resolve=>setTimeout(resolve,250))}
 const token=id=>{const h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),p=Buffer.from(JSON.stringify({role:'authenticated',aud:'authenticated',sub:id,session_id:id,exp:Math.floor(Date.now()/1000)+300})).toString('base64url');return `${h}.${p}.${createHmac('sha256',secret).update(`${h}.${p}`).digest('base64url')}`}
 await verifyContactRoles({run,db,base,token,admin,staff,viewer})
 sql(readFileSync('tests/contact-qurban-private-storage-local.sql','utf8'))
 console.log('PASS: foto Qurban privat hanya tersedia untuk pengurus berizin.')
 for(const file of ['contact-invitation-local.sql','contact-invitation-acceptance-local.sql','contact-customer-account-local.sql','contact-account-review-local.sql','contact-account-controls-local.sql']) {
  sql(readFileSync(`tests/${file}`,'utf8'))
  console.log(`PASS: ${file}`)
 }
 if(process.env.CONTACT_REAL_AUTH_E2E==='1') await verifyRealAuth({run,db,base,secret,adminToken:token(admin)})
} finally {
 if(started)execFileSync('docker',['stop',api],{stdio:'pipe'})
 if(created)run(['dropdb','-U','postgres','--if-exists',db])
}
