import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan database sintetis sementara.')
test('admin meninjau akun lama dan memilih Kontak secara eksplisit', async ({ browser }) => {
  const fixture=await task3Fixture(); let context
  try {
    const admin=await fixture.authUser('admin'); context=await browser.newContext({viewport:{width:390,height:844}}); const page=await context.newPage()
    await page.route(url=>url.pathname.startsWith('/rest/v1/rpc/contact_'),async route=>{
      const endpoint=new URL(route.request().url()).pathname.split('/').pop()
      const response=await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`},body:route.request().postData() || '{}'})
      await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})
    })
    await page.goto('/login'); await page.getByLabel('Email',{exact:true}).fill(admin.email); await page.getByLabel('Password',{exact:true}).fill(admin.password); await page.getByRole('button',{name:'Login',exact:true}).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/data-master/pengguna'); await page.getByRole('tab',{name:'Pemetaan Akun'}).click()
    const row=page.locator('div.rounded-md.border').filter({hasText:'baseline@example.test'}); await expect(row).toContainText('Belum terhubung'); await row.getByRole('button',{name:'Tinjau akun'}).click()
    const dialog=page.getByRole('dialog',{name:'Tinjau hubungan akun'}); await expect(dialog).toContainText('Profil: admin'); await dialog.getByRole('button',{name:'Pilih Kontak'}).click()
    const picker=page.getByRole('dialog',{name:'Pilih Kontak'}); await picker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await picker.getByRole('button',{name:/Orang Sintetis/}).click()
    await dialog.getByLabel('Alasan penautan').fill('Identitas akun diverifikasi'); await dialog.getByRole('button',{name:'Hubungkan akun'}).click(); await expect(dialog).toBeHidden(); await expect(page.getByRole('status').filter({hasText:'Akun berhasil dihubungkan'})).toBeVisible()
    await expect(row).toContainText('Terhubung')
    await page.goto('/settings'); await expect(page.getByText('Nama, alamat dan telepon dikelola melalui Kontak.',{exact:false})).toBeVisible(); await expect(page.getByRole('link',{name:'Buka Kontak'})).toBeVisible()
  } finally { if(context) await context.close(); await fixture.cleanup() }
})
