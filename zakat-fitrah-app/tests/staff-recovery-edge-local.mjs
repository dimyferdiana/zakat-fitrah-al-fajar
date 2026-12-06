import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
let handler
const state={allowed:true,updateFails:false,begins:0,finish:[],updates:0}
const user={auth:{getUser:async()=>({data:{user:{id:'admin'}},error:null})},rpc:async(name)=>{
 if(name==='loan_is_admin')return {data:state.allowed,error:null}
 if(name==='contact_staff_recovery_begin_v1'){state.begins++;return {data:'synthetic-user',error:null}}
 throw new Error(name)
}}
const service={auth:{admin:{updateUserById:async()=>{state.updates++;return {error:state.updateFails?{message:'synthetic'}:null}}}},rpc:async(name,args)=>{assert.equal(name,'contact_staff_recovery_finish_v1');state.finish.push(args.p_success);return {error:null}}}
let source=await readFile('supabase/functions/staff-account-recovery/index.ts','utf8');source=source.replace(/^import .*;\s*$/gm,'')
const js=(await transform(source,{loader:'ts',format:'cjs',target:'es2022'})).code
new Function('createClient','Deno',js)((_url,key)=>key==='service'?service:user,{serve:fn=>{handler=fn},env:{get:key=>key==='SUPABASE_SERVICE_ROLE_KEY'?'service':'other'}})
const request=()=>new Request('http://localhost/recovery',{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify({userId:'00000000-0000-4000-8000-000000000401',operationId:'00000000-0000-4000-8000-000000000402',kind:'password',password:'synthetic-password'})})
state.allowed=false;let result=await handler(request());assert.equal(result.status,403);assert.equal(state.updates,0)
state.allowed=true;state.updateFails=true;result=await handler(request());assert.equal(result.status,409);assert.deepEqual(state.finish,[false])
state.updateFails=false;result=await handler(request());assert.equal(result.status,200);assert.deepEqual(state.finish,[false,true])
console.log('PASS: pemulihan staff membatasi admin dan mencatat hasil Auth berhasil/gagal tanpa kredensial.')
