import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'
test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
for (const viewport of [{width:1366,height:768},{width:390,height:844}]) {
test(`riwayat Kontak dan koreksi akun melalui pratinjau ${viewport.width}`, async ({browser})=>{
  const fixture=await task3Fixture();let context
  const rpc=async(name,args)=>{const r=await fetch(`${process.env.CONTACT_API_URL}/rpc/${name}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`},body:JSON.stringify(args)});if(!r.ok)throw new Error(await r.text());return r.json()}
  try {
    const admin=await fixture.authUser('admin');const user='00000000-0000-4000-8000-000000000201';const old='00000000-0000-4000-8000-000000000202';const name=`Koreksi ${randomUUID()}`
    const target=await rpc('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:name},p_distinct_reason:null});const detail=await rpc('contact_account_review_detail_v1',{p_user:user})
    if (!detail.linked_contact_id) await rpc('contact_account_link_legacy_v1',{p_request:randomUUID(),p_user:user,p_contact:old,p_expected:detail.source_version,p_role:null,p_reason:'Pemetaan sintetis'})
    else if (detail.linked_contact_id!==old) {const reset=await rpc('contact_account_correction_preview_v1',{p_user:user,p_target:old});await rpc('contact_account_correct_v1',{p_request:randomUUID(),p_user:user,p_target:old,p_expected:reset.version,p_reason:'Memulihkan fixture sintetis'})}
    context=await browser.newContext({viewport});const page=await context.newPage()
    await page.route(url=>url.pathname.startsWith('/rest/v1/rpc/contact_'),async route=>{const endpoint=new URL(route.request().url()).pathname.split('/').pop();const response=await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`},body:route.request().postData()||'{}'});await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})})
    await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(admin.email);await page.getByLabel('Password',{exact:true}).fill(admin.password);await page.getByRole('button',{name:'Login',exact:true}).click();await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto(`/data-master/kontak?contact=${old}`);await expect(page.getByRole('heading',{name:'Program dan riwayat Zakat'})).toBeVisible();await expect(page.getByText('Pembayaran zakat',{exact:false})).toBeVisible();await expect(page.getByText('Sumber lama: identitas saat transaksi tidak tersedia').first()).toBeVisible()
    await page.goto(`/data-master/pengguna?tab=account-review&account=${user}`);const dialog=page.getByRole('dialog',{name:'Tinjau hubungan akun'});await expect(dialog).toContainText('baseline@example.test')
    await dialog.getByRole('button',{name:'Pilih Kontak'}).click();const picker=page.getByRole('dialog',{name:'Pilih Kontak'});await picker.getByLabel('Cari Kontak').fill(name);await picker.getByRole('button',{name:new RegExp(name)}).click();await expect(dialog.getByText('Dampak sebelum koreksi')).toBeVisible();await expect(dialog).toContainText('Versi dokumen:');await dialog.getByLabel('Alasan koreksi').fill('Akun milik orang lain');await dialog.getByRole('button',{name:'Konfirmasi koreksi'}).click();await expect(dialog).toBeHidden();await expect(page.getByText('Koreksi tautan akun berhasil disimpan.')).toBeVisible()
    const updated=await rpc('contact_account_review_detail_v1',{p_user:user});expect(updated.linked_contact_id).toBe(target.id)
  } finally {if(context)await context.close();await fixture.cleanup()}
})
}
