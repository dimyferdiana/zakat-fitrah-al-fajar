// Runs the actual customer Edge handler with in-memory adapters.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
let handler
const s={operation:'00000000-0000-4000-8000-000000000311',user:'00000000-0000-4000-8000-000000000312',auth:false,complete:false,failFinish:true,creates:0,binding:null}
const staff={auth:{getUser:async()=>({data:{user:{id:'admin'}},error:null})},rpc:async(name,args)=>{
 if(name==='loan_is_admin'||name==='loan_customer_creation_enabled')return {data:true,error:null}
 if(name==='contact_customer_account_begin_bound_v1'){if(s.binding&&s.binding!==args.p_binding)return {data:null,error:{message:'REQUEST_MISMATCH'}};s.binding=args.p_binding;return {data:s.complete?{status:'completed',user_id:s.user}:{status:s.auth?'auth_created':'pending',operation_id:s.operation,user_id:s.auth?s.user:null},error:null}}
 if(name==='contact_customer_account_finish_v1'){assert.equal(args.p_operation,s.operation);assert.equal(args.p_user,s.user);if(s.failFinish){s.failFinish=false;return {error:{message:'synthetic'}}}s.complete=true;return {data:{status:'completed'},error:null}}
 throw new Error(`unexpected ${name}`)
}}
const admin={auth:{admin:{createUser:async value=>{s.creates++;assert.equal(value.app_metadata.contact_customer_operation,s.operation);s.auth=true;return {data:{user:{id:s.user}},error:null}}}}}
let source=await readFile('supabase/functions/loan-customer-account/index.ts','utf8');source=source.replace(/^import .*;\s*$/gm,'')
const js=(await transform(source,{loader:'ts',format:'cjs',target:'es2022'})).code
const deno={serve:fn=>{handler=fn},env:{get:key=>key==='SUPABASE_SERVICE_ROLE_KEY'?'service':'other'}}
new Function('createClient','Deno',js)((_url,key)=>key==='service'?admin:staff,deno)
const request=(password='synthetic-password')=>new Request('http://localhost/customer',{method:'POST',headers:{authorization:'Bearer synthetic','content-type':'application/json'},body:JSON.stringify({customerId:'00000000-0000-4000-8000-000000000313',email:'customer@example.test',password})})
let response=await handler(request());assert.equal(response.status,503);assert.equal(s.creates,1)
response=await handler(request('different-password'));assert.equal(response.status,409);assert.equal(s.creates,1)
response=await handler(request());assert.equal(response.status,201);assert.equal(s.creates,1)
response=await handler(request());assert.equal(response.status,200);assert.equal(s.creates,1)
console.log('PASS: Edge nasabah memulihkan kegagalan setelah Auth tanpa membuat akun kedua.')
