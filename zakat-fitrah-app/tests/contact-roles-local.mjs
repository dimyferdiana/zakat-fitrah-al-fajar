import { randomUUID } from 'node:crypto'

// Runs only against the temporary synthetic database and PostgREST instance
// created by contact-migration-local.mjs; no operational data is consulted.
export async function verifyContactRoles({run,db,base,token,admin,staff,viewer}) {
 const dual=randomUUID(), customer=randomUUID(), inactive=randomUUID(), dualContact=randomUUID(), customerContact=randomUUID(), viewerContact=randomUUID(), inactiveContact=randomUUID(), dualPerson=randomUUID(), customerPerson=randomUUID(), dualCustomer=randomUUID(), customerId=randomUUID()
 const sql=`BEGIN;
 SELECT set_config('request.jwt.claim.sub','${admin}',true); SELECT set_config('request.jwt.claims','{"sub":"${admin}","session_id":"${admin}"}',true);
 INSERT INTO auth.users(id,email) VALUES('${dual}','dual-${dual}@example.test'),('${customer}','customer-${customer}@example.test'),('${inactive}','inactive-${inactive}@example.test');
 INSERT INTO auth.sessions(id,user_id) VALUES('${dual}','${dual}'),('${customer}','${customer}'),('${inactive}','${inactive}');
 INSERT INTO public.contacts(id,full_name) VALUES('${dualContact}','Dual sintetis'),('${customerContact}','Nasabah sintetis'),('${viewerContact}','Viewer sintetis'),('${inactiveContact}','Tidak aktif sintetis');
 INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${dual}','${dualContact}','${admin}','Fixture role'),('${customer}','${customerContact}','${admin}','Fixture role'),('${viewer}','${viewerContact}','${admin}','Fixture role'),('${inactive}','${inactiveContact}','${admin}','Fixture role');
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${dual}','dual-${dual}@example.test','Dual sintetis','admin',true),('${inactive}','inactive-${inactive}@example.test','Tidak aktif sintetis','petugas',false);
 INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${viewer}','viewer@example.test','Viewer sintetis','viewer',true) ON CONFLICT(id) DO NOTHING;
 INSERT INTO public.muzakki(id,nama_kk,nama_lengkap,alamat,jenis_identitas,identitas_terverifikasi) VALUES('${dualPerson}','Dual sintetis','Dual sintetis','Alamat sintetis','individu',true),('${customerPerson}','Nasabah sintetis','Nasabah sintetis','Alamat sintetis','individu',true);
 INSERT INTO public.contact_source_mappings(source_system,source_table,source_id,source_version,source_kind,status,contact_id) VALUES('legacy','muzakki','${dualPerson}','fixture','individual','linked','${dualContact}'),('legacy','muzakki','${customerPerson}','fixture','individual','linked','${customerContact}');
 INSERT INTO public.loan_customers(id,person_id,auth_user_id,created_by) VALUES('${dualCustomer}','${dualPerson}','${dual}','${admin}'),('${customerId}','${customerPerson}','${customer}','${admin}'); COMMIT;`
 run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(sql))
 const call=(actor,name,body={})=>fetch(`${base}/rpc/${name}`,{method:'POST',headers:{'content-type':'application/json',...(actor?{authorization:`Bearer ${token(actor)}`}:{})},body:JSON.stringify(body)})
 const ensure=(condition,message)=>{if(!condition)throw new Error(message)}
 const correctionCalls=[
  ['contact_account_correction_preview_v1',{p_user:admin,p_target:dualContact}],
  ['contact_account_correct_v1',{p_request:randomUUID(),p_user:admin,p_target:dualContact,p_expected:'fixture',p_reason:'Uji izin'}],
  ['contact_family_correction_preview_v1',{p_relation:randomUUID(),p_replace:dualContact,p_target:customerContact}],
  ['contact_family_correct_v1',{p_request:randomUUID(),p_relation:randomUUID(),p_replace:dualContact,p_target:customerContact,p_expected:'fixture',p_reason:'Uji izin'}],
  ['contact_mustahik_correction_preview_v1',{p_mustahik:randomUUID(),p_target:dualContact}],
  ['contact_mustahik_correct_v1',{p_request:randomUUID(),p_mustahik:randomUUID(),p_target:dualContact,p_expected:'fixture',p_reason:'Uji izin'}],
  ['contact_source_correction_preview_v1',{p_source:dualPerson,p_target:customerContact}],
  ['contact_source_correct_v1',{p_request:randomUUID(),p_source:dualPerson,p_target:customerContact,p_expected:'fixture',p_reason:'Uji izin'}],
 ]
 for(const actor of [staff,viewer,customer,inactive,null]) for(const [name,args] of correctionCalls) {
  const response=await call(actor,name,args);ensure([401,403].includes(response.status),`${name} tidak menolak role tanpa izin (${response.status})`)
 }
 for(const actor of [viewer,customer,inactive,null]) {
  const response=await call(actor,'contact_issue_queue_v1',{});ensure([401,403].includes(response.status),`Antrean dapat dibaca role tanpa izin (${response.status})`)
 }
 const staffQueue=await call(staff,'contact_issue_queue_v1',{p_source:'account'});ensure(staffQueue.ok && (await staffQueue.json()).total===0,'Petugas dapat melihat inventaris akun pada antrean')
 for(const actor of [admin,staff]) {
  ensure((await call(actor,'contact_profile_qurban_v1',{p_id:'00000000-0000-4000-8000-000000000202'})).ok,'Riwayat Qurban petugas tidak tersedia')
  ensure((await call(actor,'qurban_dashboard_contact_v1',{})).ok,'Dashboard Qurban petugas tidak tersedia')
 }
 ensure((await call(viewer,'qurban_dashboard_contact_v1',{})).ok,'Viewer tidak dapat mengakses agregat Qurban')
 for(const actor of [viewer,customer,inactive,null]) ensure(!(await call(actor,'contact_profile_qurban_v1',{p_id:'00000000-0000-4000-8000-000000000202'})).ok,'Riwayat pribadi Qurban dapat dibaca role tanpa izin')
 for(const actor of [customer,inactive,null]) ensure(!(await call(actor,'qurban_dashboard_contact_v1',{})).ok,'Dashboard Qurban dapat dibaca sesi tanpa izin')
 for(const path of ['qurban_shares?select=*','qurban_share_versions?select=*','qurban_coupons?select=*','qurban_registrations?select=*','qurban_participants?select=*']) {
  const response=await fetch(`${base}/${path}`,{headers:{authorization:`Bearer ${token(viewer)}`}});ensure(!response.ok || (await response.json()).length===0,`Viewer membaca data pribadi melalui ${path}`)
  const csv=await fetch(`${base}/${path}`,{headers:{authorization:`Bearer ${token(viewer)}`,accept:'text/csv'}});const body=await csv.text();ensure(!csv.ok || body.trim().split(/\r?\n/).length<=1,`Viewer mengekspor data pribadi melalui ${path}`)
 }
 for(const actor of [admin,staff]) {
  const result=await call(actor,'contact_list_v1',{p_page:1,p_page_size:10});ensure(result.ok,`Pengurus tidak dapat membaca Kontak: ${result.status}`)
  const exportResult=await call(actor,'contact_export_v1',{p_request:randomUUID(),p_active:null});ensure(exportResult.ok,'Pengurus tidak dapat mengekspor Kontak');
  const data=await exportResult.json();ensure(!JSON.stringify(data).includes('"nik"'),'Ekspor Kontak memuat NIK')
 }
 const audit=run(['psql','-X','-A','-t','-U','postgres','-d',db,'-c',`SELECT count(*) FROM public.contact_audit WHERE action='export' AND actor_id IN ('${admin}','${staff}') AND after_value->'columns' IS NOT NULL`]).toString().trim()
 ensure(Number(audit)>=2,'Audit ekspor tidak mencatat pengurus')
 for(const actor of [viewer,customer,inactive,null]) {
  for(const name of ['contact_list_v1','contact_candidates_v1','contact_export_v1','contact_audit_list_v1','contact_update_v1','contact_set_active_v1']) {
   const args=name==='contact_candidates_v1'?{p_name:'Dual sintetis'}:name==='contact_export_v1'?{p_request:randomUUID(),p_active:null}:name==='contact_audit_list_v1'?{p_id:dualContact}:name==='contact_update_v1'?{p_request:randomUUID(),p_id:dualContact,p_expected_version:1,p_data:{phone:'081000'},p_reason:'Uji hak akses'}:name==='contact_set_active_v1'?{p_request:randomUUID(),p_id:dualContact,p_expected_version:1,p_active:false,p_reason:'Uji hak akses'}:{}
   ensure(!(await call(actor,name,args)).ok,`${name} dapat diakses role tidak berhak`)
  }
  for(const path of ['contacts?select=*','contact_account_links?select=*']) {
   const response=await fetch(`${base}/${path}`,{headers:{...(actor?{authorization:`Bearer ${token(actor)}`}:{}) ,accept:'text/csv'}});const body=await response.text()
   ensure(!response.ok || body.trim().split(/\r?\n/).length<=1,`Direktori/ekspor langsung dapat diakses: ${path}`)
  }
 }
 const own=await call(viewer,'contact_account_self_v1');const ownData=await own.json();ensure(own.ok && ownData.contact_id===viewerContact,'Viewer tidak memperoleh hanya Kontak sendiri')
 ensure(!(await call(customer,'contact_account_self_v1')).ok,'Nasabah mengakses profil staff')
 ensure(!(await call(inactive,'loan_auth_context')).ok,'Pengguna nonaktif memiliki sesi aplikasi')
 for(const actor of [customer,inactive]) {
  const response=await fetch(`${base}/users?select=id,email`,{headers:{authorization:`Bearer ${token(actor)}`}});const body=await response.text();ensure(!response.ok || JSON.parse(body).length===0,'Nasabah atau pengguna nonaktif membaca profil pengurus')
 }
 ensure(!(await call(staff,'contact_staff_list_v1')).ok,'Petugas mengakses direktori akun')
 ensure((await call(admin,'contact_staff_list_v1')).ok,'Admin tidak dapat membaca direktori akun')
 for(const actor of [staff,viewer]) {
  const response=await fetch(`${base}/users?id=eq.${actor}`,{method:'PATCH',headers:{authorization:`Bearer ${token(actor)}`,'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({role:'admin',is_active:true})})
  const result=await response.text();ensure(!response.ok || result==='[]','Nonadmin dapat menaikkan role sendiri')
 }
 const ownEdit=await fetch(`${base}/users?id=eq.${viewer}`,{method:'PATCH',headers:{authorization:`Bearer ${token(viewer)}`,'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({nama_lengkap:'Identitas yang tidak berizin'})});
 ensure(!ownEdit.ok || (await ownEdit.text())==='[]','Viewer mengubah identitas Kontak melalui profil')
 const dualRecovery=await call(admin,'contact_staff_recovery_begin_v1',{p_user:dual,p_operation:randomUUID(),p_kind:'password',p_email:null});
 ensure(!dualRecovery.ok,'Akun merangkap nasabah melewati pemulihan nasabah')
 let directCredentialBlocked=false
 try { run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c',`UPDATE auth.users SET encrypted_password='synthetic-test' WHERE id='${dual}'`]) } catch(error) { directCredentialBlocked=String(error.stderr ?? '').includes('Pemulihan akun nasabah') }
 ensure(directCredentialBlocked,'Perubahan kredensial langsung akun nasabah tidak ditolak')
 ensure((await call(dual,'contact_list_v1')).ok,'Admin merangkap nasabah tidak dapat memakai mode pengurus')
 ensure((await call(dual,'loan_set_session_mode',{p_mode:'customer'})).ok,'Tidak dapat berpindah ke mode nasabah')
 ensure(!(await call(dual,'contact_profile_qurban_v1',{p_id:dualContact})).ok,'Mode nasabah melihat riwayat Qurban pengurus')
 ensure(!(await call(dual,'qurban_dashboard_contact_v1',{})).ok,'Mode nasabah melihat dashboard Qurban pengurus')
 for(const [name,args] of correctionCalls) {const response=await call(dual,name,args);ensure([401,403].includes(response.status),`Mode nasabah dapat mengakses ${name} (${response.status})`)}
 const contextResponse=await call(dual,'loan_auth_context');const context=await contextResponse.json();ensure(contextResponse.ok && context.mode==='customer' && context.staff===null && context.customer.id===dualCustomer,'Konteks mode nasabah tidak tepat')
 for(const name of ['contact_list_v1','contact_staff_list_v1','contact_account_self_v1'])ensure(!(await call(dual,name)).ok,`Mode nasabah mengakses ${name}`)
 for(const path of ['muzakki?select=*','users?select=*','contacts?select=*']) {
  const response=await fetch(`${base}/${path}`,{headers:{authorization:`Bearer ${token(dual)}`,accept:'text/csv'}});const body=await response.text();ensure(!response.ok || body.trim().split(/\r?\n/).length<=1,`Mode nasabah membuka ${path}`)
 }
 ensure(!(await call(dual,'contact_export_v1',{p_request:randomUUID(),p_active:null})).ok,'Mode nasabah mengekspor direktori')
 ensure(!(await call(dual,'contact_staff_recovery_begin_v1',{p_user:staff,p_operation:randomUUID(),p_kind:'password',p_email:null})).ok,'Mode nasabah memulai pemulihan pengurus')
 ensure((await call(dual,'loan_set_session_mode',{p_mode:'staff'})).ok,'Tidak dapat kembali ke mode pengurus')
 ensure((await call(dual,'contact_list_v1')).ok,'Akses pengurus tidak pulih setelah pergantian mode')
 run(['psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,'-c',`UPDATE public.loan_customers SET is_active=false WHERE id='${customerId}'`])
 const customerValid=await call(customer,'loan_customer_session_valid');ensure(customerValid.ok && await customerValid.json()===false,'Nasabah nonaktif masih memiliki akses')
 ensure(!(await call(customer,'loan_auth_context')).ok,'Nasabah nonaktif masih dapat masuk ke aplikasi')
 console.log('PASS: role, mode sesi, direktori, CSV dan ekspor diperiksa pada API sintetis.')
 return {dual,customer,inactive}
}
