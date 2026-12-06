import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
for (const viewport of [{width:1366,height:768},{width:390,height:844}]) {
 test(`peserta Qurban, riwayat dan dashboard ${viewport.width}`,async({browser})=>{
  const fixture=await task3Fixture(); let context
  try {
   const actorJwt=viewport.width===390 ? process.env.CONTACT_STAFF_JWT : process.env.CONTACT_API_JWT
   const call=(name,body)=>fetch(`${process.env.CONTACT_API_URL}/rpc/${name}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${actorJwt}`},body:JSON.stringify(body)})
   const name=`Qurban Sama ${randomUUID().slice(0,8)}`
   const create=async(address,reason)=>{const response=await call('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:name,address},p_distinct_reason:reason});expect(response.ok).toBeTruthy();return response.json()}
   await create('Alamat Satu',null); const chosen=await create('Alamat Dua','Orang berbeda diuji')
   const admin=await fixture.authUser(viewport.width===390 ? 'petugas' : 'admin');context=await browser.newContext({viewport});const page=await context.newPage();let loseFirstReply=true
   await page.route(url=>url.pathname.startsWith('/rest/v1/') && (['qurban_events','qurban_animals','qurban_shares','qurban_coupons'].some(t=>url.pathname===`/rest/v1/${t}`) || /^\/rest\/v1\/rpc\/(contact_|qurban_|zakat_)/.test(url.pathname)),async route=>{
    const request=route.request(),url=new URL(request.url()),source=request.headers(); const headers={authorization:`Bearer ${actorJwt}`,'content-type':'application/json'}
    for(const name of ['prefer','range','range-unit','accept'])if(source[name])headers[name]=source[name]
    const body=request.postData();const response=await fetch(`${process.env.CONTACT_API_URL}${url.pathname.replace('/rest/v1','')}${url.search}`,{method:request.method(),headers,...(body?{body}:{})})
    if(loseFirstReply && url.pathname.endsWith('/rpc/qurban_assign_payment_v1') && response.ok){loseFirstReply=false;await response.text();await route.abort('failed');return}
    const out={'content-type':response.headers.get('content-type')||'application/json'};if(response.headers.get('content-range'))out['content-range']=response.headers.get('content-range')
    await route.fulfill({status:response.status,headers:out,body:await response.text()})
   })
   await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(admin.email);await page.getByLabel('Password',{exact:true}).fill(admin.password);await page.getByRole('button',{name:'Login',exact:true}).click();await expect(page).toHaveURL(/\/dashboard$/)
   await page.goto('/qurban/peserta')
   for(let i=0;i<2;i++){
    await page.getByRole('button',{name:'Tambah Peserta',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Tambah Peserta Qurban'})
    await dialog.getByRole('button',{name:'Pilih Peserta Qurban'}).click();const picker=page.getByRole('dialog',{name:'Pilih Kontak'});await picker.getByLabel('Cari Kontak').fill(name)
    await expect(picker.getByRole('button',{name:new RegExp(`${name}.*Alamat Satu`)})).toBeVisible();const chosenButton=picker.getByRole('button',{name:new RegExp(`${name}.*Alamat Dua`)});await chosenButton.focus();await chosenButton.press('Enter')
    await dialog.getByRole('combobox').first().click();await page.getByRole('option',{name:/SYN-QURBAN-BROWSER/}).click()
    await dialog.getByRole('button',{name:'Simpan peserta'}).click();if(i===0){await expect(dialog.getByText(/Hasil penyimpanan belum pasti/)).toBeVisible();await dialog.getByRole('button',{name:'Coba lagi'}).click()}await expect(dialog).toBeHidden()
   }
   const historyResponse=await call('contact_profile_qurban_v1',{p_id:chosen.id,p_page:1,p_page_size:20});expect(historyResponse.ok).toBeTruthy();expect((await historyResponse.json()).total).toBe(2)
   await page.goto('/qurban');await page.getByRole('combobox').first().click();await page.getByRole('option',{name:'Qurban Browser Sintetis'}).click()
   const card=page.locator('div').filter({hasText:'SYN-QURBAN-BROWSER'}).filter({has:page.getByRole('button',{name:'Lihat Detail Peserta'})}).last()
   await card.getByRole('button',{name:'Lihat Detail Peserta'}).click();const detail=page.getByRole('dialog',{name:'Detail Hewan Qurban'});await detail.getByRole('button',{name:'Tambah Peserta',exact:true}).first().click()
   const slot=page.getByRole('dialog',{name:/Tambah Peserta - Slot/});await expect(slot).toBeVisible();await slot.getByRole('button',{name:'Pilih Peserta Qurban'}).click();const slotPicker=page.getByRole('dialog',{name:'Pilih Kontak'});await slotPicker.getByRole('button',{name:'Tambah Kontak',exact:true}).click()
   const editor=page.getByRole('dialog',{name:'Tambah Kontak'});const newName=`Kontak Slot ${randomUUID().slice(0,8)}`;await editor.getByLabel('Nama lengkap').fill(newName);await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible();await editor.getByRole('button',{name:'Simpan',exact:true}).click();await expect(slot.getByText(newName)).toBeVisible();await slot.getByRole('button',{name:'Simpan peserta'}).click();await expect(slot).toBeHidden();await expect(detail.getByText(newName)).toBeVisible()
   const downloadPromise=page.waitForEvent('download');await detail.locator('div.flex.items-center').filter({hasText:newName}).getByTitle('Cetak bukti').click();const download=await downloadPromise;expect(download.suggestedFilename()).toMatch(/\.pdf$/i)
   await page.keyboard.press('Escape');await expect(detail).toBeHidden()
   await page.goto('/qurban/peserta');await page.getByRole('button',{name:'Tinjau data lama'}).click();const review=page.getByRole('dialog',{name:'Peninjauan registrasi Qurban lama'});const oldNumber=`SYN-OLD-${viewport.width}`
   const oldRow=review.getByText(oldNumber,{exact:true}).locator('xpath=../..');await oldRow.getByLabel('Filter nomor hewan').fill(oldNumber)
   await oldRow.getByRole('combobox').nth(0).click();await page.getByRole('option',{name:new RegExp(oldNumber)}).click()
   await oldRow.getByRole('combobox').nth(1).click();await page.getByRole('option',{name:/Peserta Lama/}).filter({hasText:viewport.width===1366?'A':'B'}).click()
   await oldRow.getByRole('combobox').nth(2).click();await page.getByRole('option',{name:/Slot 1/}).click();await oldRow.getByLabel('Alasan peninjauan').fill('Arsip sintetis diperiksa');await oldRow.getByRole('button',{name:'Simpan hasil peninjauan'}).click();await expect(oldRow.getByText('Pemetaan tersimpan.')).toBeVisible()
   const legacy=await call('qurban_legacy_queue_v1',{p_page:1,p_page_size:50});const legacyData=await legacy.json();const mapped=legacyData.data.find(item=>item.no_qurban===oldNumber);expect(mapped.animal_id).toBeTruthy();expect(mapped.participants[0].share_id).toBeTruthy();expect(mapped.participants[0].contact_id).toBeNull()
   await page.goto(`/data-master/kontak?contact=${chosen.id}`);await expect(page.getByRole('heading',{name:'Riwayat Qurban'})).toBeVisible();await expect(page.getByText('2 share',{exact:false})).toBeVisible()
   await page.goto('/qurban/dashboard');await expect(page.getByText('Total Share',{exact:true})).toBeVisible();await expect(page.getByText('Peserta Unik',{exact:true})).toBeVisible()
   const dashboard=await call('qurban_dashboard_contact_v1',{p_event:'00000000-0000-4000-8000-000000000291'});expect(dashboard.ok).toBeTruthy();const stats=await dashboard.json();expect(stats.totalPeserta).toBeGreaterThanOrEqual(2);expect(stats.totalPeserta).toBeGreaterThan(stats.uniqueParticipants)
  } finally {if(context)await context.close();await fixture.cleanup()}
 })
}
