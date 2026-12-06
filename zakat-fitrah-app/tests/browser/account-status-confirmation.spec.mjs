import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'

test('penonaktifan akun menjelaskan dampak sebelum disimpan',async({browser})=>{
 const fixture=await task3Fixture();let context
 try {
  const admin=await fixture.authUser('admin'), staff=await fixture.authUser('petugas');context=await browser.newContext();const page=await context.newPage()
  await page.route('**/rest/v1/rpc/contact_staff_list_v1',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:admin.id,email:admin.email,nama_lengkap:'Admin sintetis',role:'admin',is_active:true,created_at:new Date().toISOString(),updated_at:new Date().toISOString()},{id:staff.id,email:staff.email,nama_lengkap:'Petugas sintetis',role:'petugas',is_active:true,created_at:new Date().toISOString(),updated_at:new Date().toISOString()}])}))
  await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(admin.email);await page.getByLabel('Password',{exact:true}).fill(admin.password);await page.getByRole('button',{name:'Login',exact:true}).click();await expect(page).toHaveURL(/\/dashboard$/)
  await page.goto('/data-master/pengguna');const row=page.getByRole('row').filter({hasText:staff.email});await expect(row).toBeVisible();await row.getByRole('button',{name:'Nonaktifkan akun'}).click()
  const confirmation=page.getByRole('alertdialog',{name:'Nonaktifkan akun'});await expect(confirmation).toContainText('Sesi akun akan dicabut');await expect(confirmation).toContainText('Kontak');await confirmation.getByRole('button',{name:'Batal'}).click();await expect(row).toContainText('Aktif')
  await page.route('**/rest/v1/rpc/contact_account_review_detail_v1',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({customer_id:null})}))
  await page.route('**/rest/v1/rpc/contact_staff_recovery_status_v1',route=>route.fulfill({status:200,contentType:'application/json',body:'null'}))
  await row.getByRole('button',{name:'Pemulihan'}).click();const recovery=page.getByRole('dialog',{name:'Pemulihan akses akun'});await expect(recovery).toContainText('Sesi lama dicabut');await expect(recovery.getByLabel('Password baru')).toBeVisible();await recovery.getByRole('button',{name:'Tutup'}).first().click()
 } finally {if(context)await context.close();await fixture.cleanup()}
})
