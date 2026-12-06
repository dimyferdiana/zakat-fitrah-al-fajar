import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors={ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS' };
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return reply(405,{error:'Metode tidak didukung.'});
 const authorization=req.headers.get('Authorization'); const url=Deno.env.get('SUPABASE_URL'); const anon=Deno.env.get('SUPABASE_ANON_KEY'); const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!authorization?.startsWith('Bearer ')||!url||!anon||!key)return reply(401,{error:'Sesi tidak tersedia.'});
 const userClient=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
 const service=createClient(url,key,{auth:{persistSession:false}});
 try {
  const {data:auth,error:authError}=await userClient.auth.getUser();
  const {data:allowed,error:roleError}=await userClient.rpc('loan_is_admin');
  if(authError||!auth.user||roleError||allowed!==true)return reply(403,{error:'Hanya admin aktif dapat memulihkan akun.'});
  const body=await req.json(); const {userId,operationId,kind,email,password}=body;
  if(typeof userId!=='string'||!/^[0-9a-f-]{36}$/i.test(userId)||typeof operationId!=='string'||!/^[0-9a-f-]{36}$/i.test(operationId)||!['email','password'].includes(kind)||
   (kind==='email'&&(typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email.trim())))||
   (kind==='password'&&(typeof password!=='string'||password.length<8||password.length>72)))return reply(400,{error:'Data pemulihan tidak valid.'});
  const {error:beginError}=await userClient.rpc('contact_staff_recovery_begin_v1',{p_user:userId,p_operation:operationId,p_kind:kind,p_email:kind==='email'?email.trim().toLowerCase():null});
  if(beginError)return reply(409,{error:'Pemulihan tidak dapat dimulai. Akun nasabah ditangani melalui pemulihan nasabah; proses tertunda perlu ditinjau.'});
  const changes=kind==='email'?{email:email.trim().toLowerCase(),email_confirm:true}:{password};
  const {error:updateError}=await service.auth.admin.updateUserById(userId,changes);
  const {error:finishError}=await service.rpc('contact_staff_recovery_finish_v1',{p_user:userId,p_operation:operationId,p_success:!updateError});
  if(finishError||updateError)return reply(409,{error:'Pemulihan belum selesai. Akses tetap ditangguhkan; periksa data lalu ulangi.'});
  return reply(200,{success:true});
 } catch {return reply(503,{error:'Pemulihan belum selesai. Akses mungkin ditangguhkan; coba lagi atau tinjau operasi.'});}
});
