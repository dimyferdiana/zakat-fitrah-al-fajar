// Runs the actual Edge handler with synthetic Auth/database adapters; no network or real accounts.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

let handler
const state={ operation:'00000000-0000-4000-8000-000000000301', user:'00000000-0000-4000-8000-000000000302', auth:false, complete:false, failFinish:true, failMail:false, creates:0, existing:false, binding:null }
const admin={
 rpc:async(name,args)=>{
  if(name==='contact_invitation_begin_bound_v1') {
   if(state.existing) return {data:null,error:{message:'ACCOUNT_ALREADY_EXISTS'}}
   if(state.binding && state.binding!==args.p_binding)return {data:null,error:{message:'REQUEST_MISMATCH'}}
   state.binding=args.p_binding
   return {data:state.complete?{status:'completed',user_id:state.user}:{status:state.auth?'auth_created':'pending',operation_id:state.operation,user_id:state.auth?state.user:null},error:null}
  }
  if(name==='contact_invitation_finish_v1') {
   assert.equal(args.p_user,state.user); assert.equal(args.p_operation,state.operation)
   if(state.failFinish) {state.failFinish=false;return {data:null,error:{message:'synthetic failure'}}}
   state.complete=true;return {data:{status:'completed',user_id:state.user},error:null}
  }
  throw new Error(`unexpected rpc ${name}`)
 },
 auth:{admin:{createUser:async value=>{state.creates++; assert.equal(value.app_metadata.contact_invitation_operation,state.operation); state.auth=true;return {data:{user:{id:state.user}},error:null}}}},
}
const user={auth:{getUser:async()=>({data:{user:{id:'admin'}},error:null}),resend:async()=>({error:state.failMail?{message:'synthetic email failure'}:null})},rpc:async()=>({data:true,error:null})}
let source=await readFile('supabase/functions/invitation-manager/index.ts','utf8')
source=source.replace(/^import .*;\s*$/gm,'')
const js=(await transform(source,{loader:'ts',format:'cjs',target:'es2022'})).code
new Function('serve','createClient','generateToken','hashToken','isValidEmail','normalizeEmail','Deno',js)(fn=>{handler=fn},(_url,key)=>key==='service'?admin:user,async()=>'',async()=> 'hash',email=>email.includes('@'),email=>email.trim().toLowerCase(),{env:{get:key=>key==='SUPABASE_SERVICE_ROLE_KEY'?'service':'other'}})
const request=(password='synthetic-password')=>new Request('http://localhost/invitation-manager',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'registerUser',token:'a'.repeat(64),email:'test@example.test',password})})
let response=await handler(request()); assert.equal(response.status,503); assert.equal(state.creates,1); assert.equal(state.complete,false)
response=await handler(request('different-password'));assert.equal(response.status,409);assert.equal(state.creates,1)
response=await handler(request()); assert.equal(response.status,200); assert.equal(state.complete,true); assert.equal(state.creates,1)
state.failMail=true;response=await handler(request()); assert.equal(response.status,200); assert.equal((await response.json()).confirmation_sent,false); assert.equal(state.creates,1)
state.complete=false;state.auth=false;state.existing=true
response=await handler(request()); assert.equal(response.status,409); assert.equal(state.creates,1)
console.log('PASS: Edge undangan memulihkan kegagalan setelah Auth tanpa membuat akun kedua dan menolak akun existing.')
