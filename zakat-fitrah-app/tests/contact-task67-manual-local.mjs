// Interactive task 6.7 fixture. Called only by contact-migration-local.mjs
// while its isolated contact_test_* database and PostgREST are alive.
import { createServer, request as httpRequest } from 'node:http'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes, randomUUID, createHmac } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

export async function runTask67Manual({run,db,base,secret,adminToken}) {
 if (!/^contact_test_[a-f0-9]{16}$/.test(db)) throw new Error('Database uji tidak valid')
 const name=`contact_task67_auth_${randomUUID().replaceAll('-','').slice(0,16)}`
 const docker=args=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']})
 const jwt=(role,seconds)=>{const h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');const p=Buffer.from(JSON.stringify({role,aud:'authenticated',exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url');return `${h}.${p}.${createHmac('sha256',secret).update(`${h}.${p}`).digest('base64url')}`}
 const anonKey=jwt('anon',43200),serviceKey=jwt('service_role',43200)
 const passwords={admin:`Uji-${randomBytes(9).toString('hex')}-A1`,petugas:`Uji-${randomBytes(9).toString('hex')}-P1`}
 const emails={admin:'admin-task67@example.test',petugas:'petugas-task67@example.test'}
 const stopToken=randomBytes(24).toString('hex')
 let authStarted=false,server,vite,interrupted=false
 const stop=()=>{interrupted=true}
 process.once('SIGINT',stop);process.once('SIGTERM',stop)
 process.stdin.setEncoding('utf8');process.stdin.resume();process.stdin.once('data',stop)
 try {
  const versions=run(['pg_dump','-U','postgres','-d','postgres','--data-only','--table=auth.schema_migrations'])
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],versions)
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c','GRANT SELECT ON public.transaction_tags TO authenticated'])
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c','GRANT INSERT, UPDATE, DELETE ON public.qurban_events, public.qurban_animals TO authenticated'])
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c',"UPDATE auth.users SET instance_id='00000000-0000-0000-0000-000000000000',aud='authenticated',role='authenticated',confirmation_token='',recovery_token='',email_change_token_new='',email_change='',raw_app_meta_data='{}',raw_user_meta_data='{}',is_super_admin=false,created_at=now(),updated_at=now(),email_confirmed_at=now() WHERE id='00000000-0000-4000-8000-000000000201'; UPDATE auth.sessions SET created_at=now(),updated_at=now() WHERE id='00000000-0000-4000-8000-000000000201';"])
  const image=docker(['inspect','--format','{{.Config.Image}}','supabase_auth_zakat-fitrah-app']).trim()
  const vars={GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgres://postgres:postgres@supabase_db_zakat-fitrah-app:5432/${db}?search_path=auth`,GOTRUE_SITE_URL:'http://127.0.0.1',API_EXTERNAL_URL:'http://127.0.0.1',GOTRUE_JWT_SECRET:secret,GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_JWT_EXP:'28800',GOTRUE_DISABLE_SIGNUP:'true',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'true'}
  const args=['run','-d','--name',name,'--network','supabase_network_zakat-fitrah-app','-p','127.0.0.1::9999'];for(const [key,value] of Object.entries(vars))args.push('-e',`${key}=${value}`);args.push(image)
  docker(args);authStarted=true
  const authPort=docker(['port',name,'9999/tcp']).trim().match(/:(\d+)$/)?.[1];if(!authPort)throw new Error('Port Auth uji tidak tersedia')
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(`http://127.0.0.1:${authPort}/health`)).ok){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,250))}if(!ready)throw new Error('Auth uji belum siap')
  server=createServer((req,res)=>{
   if(req.method==='POST' && req.url==='/__task67_stop' && req.headers['x-task67-stop']===stopToken){res.writeHead(200,{'content-type':'text/plain'});res.end('Lingkungan uji sedang ditutup.');setImmediate(stop);return}
   const origin=req.headers.origin
   if(origin && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers',req.headers['access-control-request-headers']||'authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,range,accept-profile,content-profile');res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,DELETE,OPTIONS');res.setHeader('Access-Control-Expose-Headers','content-range,content-location')}
   if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
   const auth=req.url?.startsWith('/auth/v1/'),rest=req.url?.startsWith('/rest/v1/')
   if(!auth&&!rest){res.writeHead(404);res.end();return}
   const path=req.url.replace(auth?'/auth/v1':'/rest/v1',''),destination=auth?new URL(`http://127.0.0.1:${authPort}${path}`):new URL(`${base}${path}`)
   const upstream=httpRequest(destination,{method:req.method,headers:{...req.headers,host:destination.host}},response=>{const clean={...response.headers};delete clean['access-control-allow-origin'];delete clean['access-control-allow-credentials'];res.writeHead(response.statusCode??502,clean);response.pipe(res)})
   upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()});req.pipe(upstream)
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const api=`http://127.0.0.1:${server.address().port}`
  const service=createClient(api,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}})
  const users={}
  for(const role of ['admin','petugas']){const response=await service.auth.admin.createUser({email:emails[role],password:passwords[role],email_confirm:true});if(response.error||!response.data.user)throw new Error(`Akun ${role} uji tidak dapat dibuat`);users[role]=response.data.user.id}
  const actor='00000000-0000-4000-8000-000000000201',ids={admin:randomUUID(),petugas:randomUUID()}
  const sql=`BEGIN;
   SELECT set_config('request.jwt.claim.sub','${actor}',true); SELECT set_config('request.jwt.claims','{"sub":"${actor}","session_id":"${actor}"}',true);
   INSERT INTO public.contacts(id,full_name) VALUES('${ids.admin}','Admin Uji 67'),('${ids.petugas}','Petugas Uji 67');
   INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${users.admin}','${ids.admin}','${actor}','Fixture uji'),('${users.petugas}','${ids.petugas}','${actor}','Fixture uji');
   INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${users.admin}','${emails.admin}','Admin Uji 67','admin',true),('${users.petugas}','${emails.petugas}','Petugas Uji 67','petugas',true);
   INSERT INTO public.qurban_events(id,nama,tanggal,created_by) VALUES('00000000-0000-4000-8000-000000000821','Qurban Uji','${process.env.CONTACT_AUTO_COUPON_TEST === '1' ? '2099-06-01' : '2026-06-01'}','${actor}');
   INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga,created_by) VALUES('00000000-0000-4000-8000-000000000822','00000000-0000-4000-8000-000000000821','sapi','SAPI-UJI-01',7000000,'${actor}');
   INSERT INTO public.tahun_zakat(tahun_hijriah,tahun_masehi,nilai_beras_kg,nilai_uang_rp,is_active) VALUES('UJI-1446',2025,2.5,10000,false),('UJI-1447',2026,2.5,10000,true) ON CONFLICT(tahun_masehi) DO UPDATE SET nilai_beras_kg=2.5,nilai_uang_rp=10000,is_active=EXCLUDED.is_active;
   COMMIT;`
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(sql))
  if(process.env.CONTACT_ROLE_BROWSER==='1') {
   const extra={}
   for(const role of ['viewer','customer','dual','inactive']) {
    const email=`${role}-roles@example.test`,password=`Uji-${randomBytes(9).toString('hex')}-A1`
    const response=await service.auth.admin.createUser({email,password,email_confirm:true})
    if(response.error||!response.data.user)throw new Error(`Akun ${role} sintetis gagal dibuat`)
    extra[role]={id:response.data.user.id,email,password,contact:randomUUID()}
   }
   const values=Object.values(extra).map(row=>`('${row.contact}','Kontak Role ${row.id}')`).join(',')
   const links=Object.values(extra).map(row=>`('${row.id}','${row.contact}','${actor}','Fixture role')`).join(',')
   const roles=`BEGIN;
    SELECT set_config('request.jwt.claim.sub','${actor}',true); SELECT set_config('request.jwt.claims','{"sub":"${actor}","session_id":"${actor}"}',true);
    INSERT INTO public.contacts(id,full_name) VALUES ${values};
    INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES ${links};
    INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${extra.viewer.id}','${extra.viewer.email}','Viewer Uji','viewer',true),('${extra.dual.id}','${extra.dual.email}','Dual Uji','admin',true),('${extra.inactive.id}','${extra.inactive.email}','Nonaktif Uji','petugas',false);
    INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi) VALUES('${extra.customer.contact}','Nasabah Uji','Nasabah Uji','Alamat','individu',true),('${extra.dual.contact}','Dual Uji','Dual Uji','Alamat','individu',true);
    INSERT INTO public.contact_source_mappings(source_system,source_table,source_id,source_version,source_kind,status,contact_id) VALUES('legacy','muzakki','${extra.customer.contact}','fixture','individual','linked','${extra.customer.contact}'),('legacy','muzakki','${extra.dual.contact}','fixture','individual','linked','${extra.dual.contact}');
    INSERT INTO public.loan_customers(person_id,auth_user_id,created_by) VALUES('${extra.customer.contact}','${extra.customer.id}','${actor}'),('${extra.dual.contact}','${extra.dual.id}','${actor}'); COMMIT;`
   run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(roles))
   for(const [role,row] of Object.entries(extra)) console.log(`Role ${role}: ${row.email} | Kata sandi: ${row.password}`)
  }
  const rpc=async(name,args)=>{const response=await fetch(`${base}/rpc/${name}`,{method:'POST',headers:{authorization:`Bearer ${adminToken}`,'content-type':'application/json'},body:JSON.stringify(args)});if(!response.ok)throw new Error(`Fixture ${name} gagal`);return response.json()}
  await rpc('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:'Rani Uji',address:'Jalan Melati Uji',rt:'01'},p_distinct_reason:null})
  const rani=await rpc('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:'Rani Uji',address:'Jalan Kenanga Uji',rt:'02'},p_distinct_reason:'Dua individu berbeda untuk pengujian'})
  const person=await rpc('zakat_register_muzakki_v1',{p_request:randomUUID(),p_contact:rani.id})
  const payments=`INSERT INTO public.pembayaran_zakat(muzakki_id,tahun_zakat_id,jumlah_jiwa,jenis_zakat,jumlah_uang_rp,akun_uang,created_by) SELECT '${person.muzakki_id}',id,1,'uang',CASE tahun_masehi WHEN 2025 THEN 10000 ELSE 20000 END,'kas','${actor}' FROM public.tahun_zakat WHERE tahun_masehi IN(2025,2026);`
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(payments))
  for(const role of ['admin','petugas']) {const client=createClient(api,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});const login=await client.auth.signInWithPassword({email:emails[role],password:passwords[role]});if(login.error)throw new Error(`Login ${role} uji gagal`);const context=await client.rpc('loan_auth_context');if(context.error||context.data?.staff?.role!==role)throw new Error(`Role ${role} uji tidak sesuai`);const found=await client.rpc('contact_list_v1',{p_search:'Rani Uji',p_page:1,p_page_size:10});if(found.error||found.data?.total!==2)throw new Error(`Daftar uji untuk ${role} tidak tersedia`);await client.auth.signOut()}
  const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const appPort=probe.address().port;await new Promise(resolve=>probe.close(resolve))
  vite=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(appPort),'--strictPort'],{cwd:process.cwd(),env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_ANON_KEY:anonKey,VITE_OFFLINE_MODE:'false'},stdio:['ignore','pipe','pipe'],windowsHide:true})
  let viteError='';vite.stderr.on('data',chunk=>{viteError+=chunk.toString();if(viteError.length>2000)viteError=viteError.slice(-2000)});vite.stdout.resume()
  ready=false;for(let i=0;i<100;i++){if(vite.exitCode!==null)throw new Error(`Server aplikasi berhenti: ${viteError}`);try{if((await fetch(`http://127.0.0.1:${appPort}/login`)).ok){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,300))}if(!ready)throw new Error('Aplikasi uji belum siap')
  console.log('\nLINGKUNGAN UJI PENGURUS SIAP — hanya data sintetis, hanya komputer ini')
  console.log(`Alamat: http://127.0.0.1:${appPort}/login`)
  console.log(`Kontrol penutupan lokal: ${api} | ${stopToken}`)
  console.log(`Admin: ${emails.admin} | Kata sandi: ${passwords.admin}`)
  console.log(`Petugas: ${emails.petugas} | Kata sandi: ${passwords.petugas}`)
  console.log('Data contoh: Rani Uji RT 01/RT 02; riwayat RT 02: 2025 Rp10.000 dan 2026 Rp20.000.')
  console.log('Tahun aktif 2026, besaran per jiwa Rp10.000, kategori Fakir Sintetis, rekening KAS.')
  console.log('Qurban contoh: event Qurban Uji, hewan SAPI-UJI-01 dengan tujuh slot.')
  console.log('Biarkan proses ini berjalan selama uji. Minta asisten menutupnya setelah selesai; lingkungan berakhir otomatis setelah 8 jam.')
  const expires=Date.now()+8*60*60*1000
  while(!interrupted && vite.exitCode===null && Date.now()<expires)await new Promise(resolve=>setTimeout(resolve,500))
  if(Date.now()>=expires)interrupted=true
  if(!interrupted)throw new Error('Server aplikasi uji berhenti')
 } finally {
  process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop)
  process.stdin.removeListener('data',stop);process.stdin.pause()
  if(vite&&vite.exitCode===null)vite.kill()
  if(server){server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve))}
  if(authStarted){try{docker(['stop',name])}catch{}try{docker(['rm',name])}catch{console.error('Container Auth uji belum dapat dibersihkan')}}
 }
}
