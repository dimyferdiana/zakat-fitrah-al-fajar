// Real GoTrue + PostgREST against the disposable contact_test_* database.
// The Edge handler is executed locally with the real Supabase client and a
// loopback proxy; all accounts, addresses and JWT secrets are synthetic.
import assert from 'node:assert/strict'
import { createServer, request as httpRequest } from 'node:http'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomUUID, randomBytes, createHash, createHmac } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { createClient } from '@supabase/supabase-js'

export async function verifyRealAuth({run,db,base,secret,adminToken}) {
 if(!/^contact_test_[a-f0-9]{16}$/.test(db))throw new Error('Database Auth uji tidak valid')
 const name=`contact_auth_${randomUUID().replaceAll('-','').slice(0,16)}`, mailName=`contact_mail_${randomUUID().replaceAll('-','').slice(0,16)}`;let started=false,mailStarted=false,server
 const docker=args=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']})
 try {
  // Auth migration versions are schema metadata only, without user records.
  const versions=run(['pg_dump','-U','postgres','-d','postgres','--data-only','--table=auth.schema_migrations'])
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],versions)
  // The schema-only fixture intentionally omits default ACLs. Recreate the
  // service-role reads provided by Supabase for the two tables used by Edge.
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c','GRANT SELECT ON public.user_invitations,public.contact_invitation_operations TO service_role'])
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c',"UPDATE auth.users SET instance_id='00000000-0000-0000-0000-000000000000',aud='authenticated',role='authenticated',confirmation_token='',recovery_token='',email_change_token_new='',email_change='',raw_app_meta_data='{}',raw_user_meta_data='{}',is_super_admin=false,created_at=now(),updated_at=now(),email_confirmed_at=now() WHERE id='00000000-0000-4000-8000-000000000201'"])
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c',"UPDATE auth.sessions SET created_at=now(),updated_at=now() WHERE id='00000000-0000-4000-8000-000000000201'"])
  const mailImage=docker(['inspect','--format','{{.Config.Image}}','supabase_inbucket_zakat-fitrah-app']).trim()
  try{docker(['run','-d','--name',mailName,'--network','supabase_network_zakat-fitrah-app','-p','127.0.0.1::8025',mailImage]);mailStarted=true}catch{throw new Error('Kotak surel sintetis gagal dijalankan')}
  const mailPort=docker(['port',mailName,'8025/tcp']).trim().match(/:(\d+)$/)?.[1];if(!mailPort)throw new Error('Port surel sintetis tidak tersedia')
  let mailReady=false;for(let i=0;i<40;i++){try{if((await fetch(`http://127.0.0.1:${mailPort}/api/v1/messages`)).ok){mailReady=true;break}}catch{}await new Promise(r=>setTimeout(r,250))}if(!mailReady)throw new Error('Kotak surel sintetis tidak siap')
  const image=docker(['inspect','--format','{{.Config.Image}}','supabase_auth_zakat-fitrah-app']).trim()
  const vars={GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgres://postgres:postgres@supabase_db_zakat-fitrah-app:5432/${db}?search_path=auth`,GOTRUE_SITE_URL:'http://localhost:5174',API_EXTERNAL_URL:'http://localhost:5174',GOTRUE_JWT_SECRET:secret,GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_JWT_EXP:'3600',GOTRUE_DISABLE_SIGNUP:'false',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'false',GOTRUE_SMTP_HOST:mailName,GOTRUE_SMTP_PORT:'1025',GOTRUE_SMTP_ADMIN_EMAIL:'synthetic@example.test',GOTRUE_SMTP_SENDER_NAME:'Synthetic',GOTRUE_SMTP_MAX_FREQUENCY:'0s',GOTRUE_RATE_LIMIT_EMAIL_SENT:'1000'}
  const args=['run','-d','--name',name,'--network','supabase_network_zakat-fitrah-app','-p','127.0.0.1::9999'];for(const [key,value] of Object.entries(vars))args.push('-e',`${key}=${value}`);args.push(image)
  try{docker(args);started=true}catch{throw new Error('Layanan Auth sintetis gagal dijalankan')}
  const port=docker(['port',name,'9999/tcp']).trim().match(/:(\d+)$/)?.[1];if(!port)throw new Error('Port Auth sintetis tidak tersedia')
  let ready=false;for(let i=0;i<40;i++){try{if((await fetch(`http://127.0.0.1:${port}/health`)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250))}if(!ready){const log=spawnSync('docker',['logs','--tail','12',name],{encoding:'utf8'});let diagnostic=(log.stdout||'')+(log.stderr||'');diagnostic=diagnostic.replaceAll(secret,'[redacted]').replaceAll(vars.GOTRUE_DB_DATABASE_URL,'[database sintetis]');throw new Error(`Auth sintetis tidak siap: ${diagnostic.slice(-1400)}`)}
  let failCreate=false,failFinishBefore=false,loseFinish=false
  server=createServer((req,res)=>{
   const auth=req.url?.startsWith('/auth/v1/'), rest=req.url?.startsWith('/rest/v1/');if(!auth&&!rest){res.writeHead(404);res.end();return}
   const path=req.url.replace(auth?'/auth/v1':'/rest/v1','');
   if(auth && path==='/admin/users' && req.method==='POST' && failCreate){failCreate=false;res.writeHead(503,{'content-type':'application/json'});res.end('{"error":"synthetic failure"}');return}
   if(rest && path.startsWith('/rpc/contact_invitation_finish_v1') && failFinishBefore){failFinishBefore=false;res.writeHead(503,{'content-type':'application/json'});res.end('{"message":"synthetic failure before commit"}');return}
   const destination=auth?new URL(`http://127.0.0.1:${port}${path}`):new URL(`${base}${path}`)
   const upstream=httpRequest(destination,{method:req.method,headers:{...req.headers,host:destination.host}},up=>{
    if(rest && path.startsWith('/rpc/contact_invitation_finish_v1') && loseFinish){loseFinish=false;up.resume();up.on('end',()=>{res.writeHead(503,{'content-type':'application/json'});res.end('{"message":"synthetic lost response"}')});return}
    res.writeHead(up.statusCode ?? 502,up.headers);up.pipe(res)
   });upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()});req.pipe(upstream)
  });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url=`http://127.0.0.1:${server.address().port}`
  const servicePayload=Buffer.from(JSON.stringify({role:'service_role',aud:'authenticated',exp:Math.floor(Date.now()/1000)+600})).toString('base64url'),h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'), serviceKey=`${h}.${servicePayload}.${createHmac('sha256',secret).update(`${h}.${servicePayload}`).digest('base64url')}`
  const anonPayload=Buffer.from(JSON.stringify({role:'anon',aud:'authenticated',exp:Math.floor(Date.now()/1000)+600})).toString('base64url'),anonKey=`${h}.${anonPayload}.${createHmac('sha256',secret).update(`${h}.${anonPayload}`).digest('base64url')}`
  let handler;let source=await readFile('supabase/functions/invitation-manager/index.ts','utf8');source=source.replace(/^import .*;\s*$/gm,'')
  const js=(await transform(source,{loader:'ts',format:'cjs',target:'es2022'})).code
  const env={SUPABASE_URL:url,SUPABASE_ANON_KEY:anonKey,SUPABASE_SERVICE_ROLE_KEY:serviceKey,FRONTEND_URL:'http://localhost:5174'}
  const probe=createClient(url,anonKey,{global:{headers:{Authorization:`Bearer ${adminToken}`}},auth:{persistSession:false,autoRefreshToken:false}})
  const authProbe=await probe.auth.getUser();if(authProbe.error || !authProbe.data.user){const log=spawnSync('docker',['logs','--tail','3',name],{encoding:'utf8'});let diagnostic=(log.stdout||'')+(log.stderr||'');diagnostic=diagnostic.replaceAll(secret,'[redacted]').replaceAll(adminToken,'[redacted]').replaceAll(vars.GOTRUE_DB_DATABASE_URL,'[database sintetis]');throw new Error(`Autentikasi admin sintetis gagal: ${authProbe.error?.message || 'pengguna tidak tersedia'} ${diagnostic.slice(-1200)}`)}
  const adminProbe=await probe.rpc('loan_is_admin');if(adminProbe.error || adminProbe.data!==true)throw new Error(`Izin admin sintetis gagal: ${adminProbe.error?.message || String(adminProbe.data)}`)
  new Function('serve','createClient','generateToken','hashToken','isValidEmail','normalizeEmail','Deno',js)(fn=>{handler=fn},createClient,async()=>randomBytes(32).toString('hex'),async value=>createHash('sha256').update(value).digest('hex'),value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),value=>value.trim().toLowerCase(),{env:{get:key=>env[key]}})
  const invoke=async(body,authorized=false)=>{const response=await handler(new Request('http://localhost/function',{method:'POST',headers:{'content-type':'application/json',...(authorized?{authorization:`Bearer ${adminToken}`}:{})},body:JSON.stringify(body)}));return {status:response.status,body:await response.json()}}
  const rpc=async(name,body)=>{const response=await fetch(`${base}/rpc/${name}`,{method:'POST',headers:{authorization:`Bearer ${adminToken}`,'content-type':'application/json'},body:JSON.stringify(body)});if(!response.ok)throw new Error(`Persiapan ${name} gagal`);return response.json()}
  const invite=async(role)=>{const c=await rpc('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:`Auth ${role} ${randomUUID()}`},p_distinct_reason:null});const email=`${randomUUID()}@example.test`;const made=await invoke({action:'createInvitation',contactId:c.id,email,role},true);assert.equal(made.status,200);return {contact:c.id,email,token:new URL(made.body.invitationLink).searchParams.get('token')}}
  let viewerForLogin
  for(const role of ['admin','petugas','viewer']) {
   const i=await invite(role);const valid=await invoke({action:'validateInvitation',token:i.token});assert.equal(valid.body.valid,true,`Validasi ${role}: ${valid.body.error || valid.status}`)
   if(role==='viewer')failCreate=true
   let result=await invoke({action:'registerUser',token:i.token,email:i.email,password:'Synthetic-Password-123'})
   if(role==='viewer'){assert.equal(result.status,503);result=await invoke({action:'registerUser',token:i.token,email:i.email,password:'Synthetic-Password-123'})}
   assert.equal(result.status,200,`Penerimaan ${role} gagal`);assert.equal(result.body.confirmation_sent,true,`Email konfirmasi ${role} gagal`)
   if(role==='viewer')viewerForLogin=i
   const count=run(['psql','-X','-A','-t','-U','postgres','-d',db,'-c',`SELECT count(*) FROM public.users u JOIN public.contact_account_links l ON l.auth_user_id=u.id AND l.active WHERE u.email='${i.email}' AND u.role::text='${role}' AND l.contact_id='${i.contact}'`]).toString().trim();assert.equal(count,'1')
  }
  const messages=await (await fetch(`http://127.0.0.1:${mailPort}/api/v1/messages`)).json();const viewerMessage=messages.messages?.find(m=>m.To?.some(t=>t.Address===viewerForLogin.email));assert.ok(viewerMessage,'Email sintetis viewer tidak ditemukan')
  const mail=await (await fetch(`http://127.0.0.1:${mailPort}/api/v1/message/${viewerMessage.ID}`)).json();const match=(mail.Text||mail.HTML||'').match(/https?:\/\/[^\s"<>]+/);assert.ok(match,'Tautan konfirmasi sintetis tidak tersedia')
  const confirmation=new URL(match[0].replaceAll('&amp;','&'));const confirmed=await fetch(`http://127.0.0.1:${port}${confirmation.pathname.replace(/^\/auth\/v1/,'')}${confirmation.search}`,{redirect:'manual'});assert.ok(confirmed.status>=200&&confirmed.status<400,'Konfirmasi email sintetis gagal')
  const viewerClient=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});const signedIn=await viewerClient.auth.signInWithPassword({email:viewerForLogin.email,password:'Synthetic-Password-123'});assert.equal(signedIn.error,null,'Viewer terkonfirmasi gagal masuk')
  const viewerContext=await viewerClient.rpc('loan_auth_context');assert.equal(viewerContext.error,null);assert.equal(viewerContext.data.staff.role,'viewer')
  const partial=await invite('petugas');failFinishBefore=true
  let result=await invoke({action:'registerUser',token:partial.token,email:partial.email,password:'Synthetic-Password-123'});assert.equal(result.status,503)
  const partialState=run(['psql','-X','-A','-t','-U','postgres','-d',db,'-c',`SELECT (SELECT count(*) FROM auth.users WHERE email='${partial.email}')||':'||(SELECT count(*) FROM public.users WHERE email='${partial.email}')`]).toString().trim();assert.equal(partialState,'1:0')
  result=await invoke({action:'registerUser',token:partial.token,email:partial.email,password:'Synthetic-Password-123'});assert.equal(result.status,200)
  const retry=await invite('petugas');loseFinish=true
  result=await invoke({action:'registerUser',token:retry.token,email:retry.email,password:'Synthetic-Password-123'});assert.equal(result.status,503)
  result=await invoke({action:'registerUser',token:retry.token,email:retry.email,password:'Synthetic-Different-456'});assert.equal(result.status,409)
  result=await invoke({action:'registerUser',token:retry.token,email:retry.email,password:'Synthetic-Password-123'});assert.equal(result.status,200)
  const simultaneous=await invite('viewer');const payload={action:'registerUser',token:simultaneous.token,email:simultaneous.email,password:'Synthetic-Password-123'}
  await Promise.all([invoke(payload),invoke(payload)]);result=await invoke(payload);assert.equal(result.status,200)
  const n=run(['psql','-X','-A','-t','-U','postgres','-d',db,'-c',`SELECT count(*) FROM auth.users WHERE lower(email)='${simultaneous.email}'`]).toString().trim();assert.equal(n,'1')
  const expired=await invite('viewer');const expiredHash=createHash('sha256').update(expired.token).digest('hex')
  run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c',`BEGIN; ALTER TABLE public.user_invitations DISABLE TRIGGER contact_invitation_guard; UPDATE public.user_invitations SET expires_at=now()-interval '1 minute' WHERE token_hash='${expiredHash}'; ALTER TABLE public.user_invitations ENABLE TRIGGER contact_invitation_guard; COMMIT`])
  assert.equal((await invoke({action:'validateInvitation',token:expired.token})).body.valid,false)
  assert.equal((await invoke({action:'registerUser',token:expired.token,email:expired.email,password:'Synthetic-Password-123'})).status,409)
  const duplicate=await invite('petugas');const service=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}})
  const existing=await service.auth.admin.createUser({email:duplicate.email,password:'Synthetic-Existing-123',email_confirm:true});assert.equal(existing.error,null)
  assert.equal((await invoke({action:'registerUser',token:duplicate.token,email:duplicate.email,password:'Synthetic-Password-123'})).status,409)
  const claimed=run(['psql','-X','-A','-t','-U','postgres','-d',db,'-c',`SELECT count(*) FROM public.contact_account_links WHERE auth_user_id='${existing.data.user.id}'`]).toString().trim();assert.equal(claimed,'0')
  console.log('PASS: handler Edge, GoTrue, PostgREST dan surel sintetis memeriksa tiga role, konfirmasi dan login viewer, akun existing, kedaluwarsa, kegagalan, retry dan penerimaan bersamaan.')
 } finally {
  if(server)await new Promise(resolve=>server.close(resolve))
  if(started){try{docker(['stop',name])}catch{} try{docker(['rm',name])}catch{console.error('Gagal membersihkan container Auth sintetis') }}
  if(mailStarted){try{docker(['stop',mailName])}catch{} try{docker(['rm',mailName])}catch{console.error('Gagal membersihkan kotak surel sintetis') }}
 }
}
