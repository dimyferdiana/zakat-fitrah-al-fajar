import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'
test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
for (const viewport of [{width:1366,height:768},{width:390,height:844}]) {
 test(`koreksi mempertahankan transaksi dan dokumen ${viewport.width}`,async({browser})=>{
  const fixture=await task3Fixture();let context
  const headers={authorization:`Bearer ${process.env.CONTACT_API_JWT}`,'content-type':'application/json'}
  const call=async(path,method='GET',body)=>{const response=await fetch(`${process.env.CONTACT_API_URL}/${path}`,{method,headers:{...headers,...(method==='POST'?{prefer:'return=representation'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!response.ok)throw new Error(`${path}: ${await response.text()}`);return response.json()}
  const rpc=(name,args)=>call(`rpc/${name}`,'POST',args)
  try {
   const admin=await fixture.authUser('admin');const suffix=randomUUID();const make=name=>rpc('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:`${name} ${suffix}`},p_distinct_reason:null})
   const original=await make('Dampak sumber'),recipient=await make('Dampak penerima'),sourceTarget=await make('Dampak tujuan')
   await rpc('zakat_contact_person_v1',{p_request:randomUUID(),p_contact:original.id});await rpc('zakat_contact_person_v1',{p_request:randomUUID(),p_contact:recipient.id});await rpc('zakat_register_muzakki_v1',{p_request:randomUUID(),p_contact:original.id})
   const mustahik=await rpc('zakat_register_mustahik_v1',{p_request:randomUUID(),p_contact:original.id,p_data:{kategori_id:'00000000-0000-4000-8000-000000000216',jumlah_anggota:1},p_existing:null})
   const payment=randomUUID(),distribution=randomUUID(),actor='00000000-0000-4000-8000-000000000201',year='00000000-0000-4000-8000-000000000203'
   await call('pembayaran_zakat','POST',{id:payment,muzakki_id:original.id,tahun_zakat_id:year,jumlah_jiwa:1,jenis_zakat:'uang',jumlah_uang_rp:98765,akun_uang:'kas',created_by:actor})
   await call('distribusi_zakat','POST',{id:distribution,mustahik_id:mustahik.id,tahun_zakat_id:year,jenis_distribusi:'beras',jumlah:2.5,jumlah_beras_kg:2.5,status:'pending',created_by:actor})
   const readPayment=()=>call(`pembayaran_zakat?id=eq.${payment}&select=id,muzakki_id,jumlah_uang_rp,identitas_snapshot`),readDistribution=()=>call(`distribusi_zakat?id=eq.${distribution}&select=id,mustahik_id,jumlah_beras_kg,identitas_snapshot`),readDocs=id=>call(`zakat_document_versions?source_id=eq.${id}&select=id,source_id,event,data&order=id`)
   const beforePayment=await readPayment(),beforeDistribution=await readDistribution(),beforePaymentDocs=await readDocs(payment),beforeDistributionDocs=await readDocs(distribution)
   expect(beforePaymentDocs.length).toBeGreaterThan(0);expect(beforeDistributionDocs.length).toBeGreaterThan(0)
   context=await browser.newContext({viewport});const page=await context.newPage()
   await page.route(url=>url.pathname.startsWith('/rest/v1/rpc/contact_'),async route=>{const endpoint=new URL(route.request().url()).pathname.split('/').pop();const response=await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`,{method:'POST',headers,body:route.request().postData()||'{}'});await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})})
   await page.route(url=>url.pathname==='/rest/v1/mustahik',async route=>{const url=new URL(route.request().url());const response=await fetch(`${process.env.CONTACT_API_URL}/mustahik${url.search}`,{headers:{authorization:headers.authorization,accept:route.request().headers().accept||'application/json',prefer:'count=exact'}});await route.fulfill({status:response.status,headers:{'content-type':'application/json','content-range':response.headers.get('content-range')||'0-0/1'},body:await response.text()})})
   await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(admin.email);await page.getByLabel('Password',{exact:true}).fill(admin.password);await page.getByRole('button',{name:'Login',exact:true}).click();await expect(page).toHaveURL(/\/dashboard$/)
   const pick=async(dialog,name)=>{await dialog.getByRole('button',{name:'Pilih Kontak'}).click();const picker=page.getByRole('dialog',{name:'Pilih Kontak'});await picker.getByLabel('Cari Kontak').fill(name);await picker.getByRole('button',{name:new RegExp(name)}).click()}
   await page.goto('/data-master/mustahik');await page.getByPlaceholder('Cari nama atau alamat...').fill(original.full_name);await page.getByRole('row').filter({hasText:original.full_name}).getByRole('button',{name:'Koreksi tautan'}).click()
   let dialog=page.getByRole('dialog',{name:'Koreksi tautan mustahik'});await pick(dialog,recipient.full_name);await expect(dialog).toContainText('Distribusi pada mustahik ini: 1');await dialog.getByLabel('Alasan koreksi').fill('Koreksi penerima sintetis');await dialog.getByRole('button',{name:'Konfirmasi koreksi'}).click();await expect(dialog).toBeHidden()
   expect(await readDistribution()).toEqual(beforeDistribution);expect(await readDocs(distribution)).toEqual(beforeDistributionDocs)
   await page.goto(`/data-master/kontak?contact=${original.id}`);await page.getByRole('button',{name:'Koreksi sumber'}).click();dialog=page.getByRole('dialog',{name:'Koreksi tautan sumber'});await pick(dialog,sourceTarget.full_name);await expect(dialog).toContainText('Transaksi: 1');await dialog.getByLabel('Alasan koreksi').fill('Koreksi sumber sintetis');await dialog.getByRole('button',{name:'Konfirmasi koreksi'}).click();await expect(dialog).toBeHidden()
   expect(await readPayment()).toEqual(beforePayment);expect(await readDocs(payment)).toEqual(beforePaymentDocs)
   const sourceAudit=await rpc('contact_audit_list_v1',{p_id:sourceTarget.id}),mustahikAudit=await rpc('contact_audit_list_v1',{p_id:recipient.id})
   expect(sourceAudit.some(item=>item.action==='source_corrected'&&item.reason==='Koreksi sumber sintetis')).toBe(true);expect(mustahikAudit.some(item=>item.action==='mustahik_corrected'&&item.reason==='Koreksi penerima sintetis')).toBe(true)
  } finally {if(context)await context.close();await fixture.cleanup()}
 })
}
