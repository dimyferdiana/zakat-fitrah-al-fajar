// Real authenticated API on the disposable manual fixture; no mocks.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const { CONTACT_TEST_URL: base, CONTACT_TEST_PASSWORD: password }=process.env
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base||'')||!password)throw new Error('Fixture lokal wajib disediakan')
const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})})
try {
 const page=await browser.newPage()
 await page.goto(`${base}/login`);await page.getByLabel('Email',{exact:true}).fill('admin-task67@example.test');await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Login',exact:true}).click();await page.waitForURL('**/dashboard')
 const request=page.waitForRequest(req=>req.url().includes('/rest/v1/rpc/contact_list_v1'))
 await page.goto(`${base}/data-master/kontak`)
 const captured=await request,origin=new URL(captured.url()).origin,headers=captured.headers()
 const call=async(name,body)=>{const response=await page.request.post(`${origin}/rest/v1/rpc/${name}`,{headers:{authorization:headers.authorization,apikey:headers.apikey,'content-type':'application/json'},data:body});const text=await response.text();return {ok:response.ok(),status:response.status(),text,data:()=>JSON.parse(text)}}
 const id=()=>randomUUID()
 const body={p_batch:id(),p_row:id(),p_decision:'create',p_contact:null,p_data:{full_name:`Impor Sintetis ${id().slice(0,8)}`,address:'Alamat Uji'},p_reason:null}
 const imported=await Promise.all([call('zakat_import_contact_row_v1',body),call('zakat_import_contact_row_v1',body)])
 assert.ok(imported.every(x=>x.ok),imported.map(x=>x.text).join(' '));assert.deepEqual(imported[0].data(),imported[1].data())
 const row=imported[0].data(),source=await call('zakat_contact_for_person_v1',{p_person:row.muzakki_id})
 assert.ok(source.ok);assert.equal(source.data().contact_id,row.contact_id);assert.equal(source.data().status,'linked')
 const mismatch=await call('zakat_import_contact_row_v1',{...body,p_data:{...body.p_data,full_name:'Isi berubah'}});assert.equal(mismatch.ok,false);assert.match(mismatch.text,/REQUEST_MISMATCH/)
 const mustBody={p_request:id(),p_contact:row.contact_id,p_existing:null,p_data:{kategori_id:'00000000-0000-4000-8000-000000000216',jumlah_anggota:1}}
 const must=await call('zakat_register_mustahik_v1',mustBody),again=await call('zakat_register_mustahik_v1',mustBody)
 assert.ok(must.ok&&again.ok,`${must.text} ${again.text}`);assert.equal(must.data().contact_id,row.contact_id);assert.equal(again.data().id,must.data().id)
 const missing=await call('zakat_register_muzakki_v1',{p_request:id(),p_contact:id()});assert.equal(missing.ok,false)
 const years=await page.request.get(`${origin}/rest/v1/tahun_zakat?select=id&is_active=eq.true`,{headers:{authorization:headers.authorization,apikey:headers.apikey}});const year=(await years.json())[0].id
 const bulk={p_batch:id(),p_person:row.muzakki_id,p_year:year,p_kind:'beras',p_category:'zakat_fitrah_beras',p_amount:2.5,p_date:'2026-01-01',p_receipt:`API-${id().slice(0,8)}`,p_context:{jumlah_jiwa:1,cakupan:'diri_sendiri',penanggung_jawab_contact_id:null,anggota:[]}}
 const parallel=await Promise.all([call('zakat_bulk_item_v2',bulk),call('zakat_bulk_item_v2',bulk)])
 assert.ok(parallel.every(x=>x.ok),parallel.map(x=>x.text).join(' '));assert.equal(parallel[0].data().id,parallel[1].data().id)
 const changed=await call('zakat_bulk_item_v2',{...bulk,p_amount:5});assert.equal(changed.ok,false);assert.match(changed.text,/REQUEST_MISMATCH/)
 console.log('PASS API: impor, pemetaan Kontak, mustahik, penolakan referensi salah, batch bersamaan dan retry.')
} finally {await browser.close()}
