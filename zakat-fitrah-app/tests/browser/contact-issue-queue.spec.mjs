import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
for (const viewport of [{width:1366,height:768},{width:390,height:844}]) {
  test(`antrean, filter dan keputusan kandidat ${viewport.width}`, async ({browser}) => {
    const fixture=await task3Fixture(); let context
    const rpc=async(name,args)=>{const response=await fetch(`${process.env.CONTACT_API_URL}/rpc/${name}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`},body:JSON.stringify(args)}); if(!response.ok)throw new Error(await response.text()); return response.json()}
    try {
      const admin=await fixture.authUser('admin'); const name=`Kandidat ${randomUUID()}`
      await rpc('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:name},p_distinct_reason:null})
      await rpc('contact_create_v1',{p_request:randomUUID(),p_data:{full_name:name},p_distinct_reason:'Orang berbeda'})
      context=await browser.newContext({viewport}); const page=await context.newPage()
      await page.route(url=>url.pathname.startsWith('/rest/v1/rpc/contact_'),async route=>{const endpoint=new URL(route.request().url()).pathname.split('/').pop();const response=await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`},body:route.request().postData()||'{}'});await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})})
      await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(admin.email);await page.getByLabel('Password',{exact:true}).fill(admin.password);await page.getByRole('button',{name:'Login',exact:true}).click();await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto('/data-master/kontak');await page.getByRole('button',{name:'Antrean pemeriksaan'}).focus();await page.keyboard.press('Enter')
      await page.getByLabel('Jenis masalah').focus();await page.keyboard.press('Enter');await page.getByRole('option',{name:'Kandidat nama sama'}).focus();await page.keyboard.press('Enter')
      await page.getByLabel('Sumber masalah').click();await page.getByRole('option',{name:'Kontak',exact:true}).click()
      const item=page.locator('article').filter({hasText:name});await expect(item).toBeVisible();await item.getByRole('button',{name:'Tandai individu berbeda'}).focus();await page.keyboard.press('Enter')
      const dialog=page.getByRole('dialog',{name:'Konfirmasi individu berbeda'});await expect(dialog.getByRole('button',{name:'Simpan keputusan'})).toBeDisabled();await dialog.getByLabel('Alasan keputusan').fill('Telah diperiksa oleh pengurus');await dialog.getByRole('button',{name:'Simpan keputusan'}).focus();await page.keyboard.press('Enter');await expect(dialog).toBeHidden();await expect(item).toHaveCount(0)
      await page.getByLabel('Status masalah').click();await page.getByRole('option',{name:'Sudah ditinjau'}).click();await expect(item).toContainText('Telah diperiksa oleh pengurus');await expect(item).toContainText('Individu berbeda')
      await page.reload();await page.getByLabel('Jenis masalah').click();await page.getByRole('option',{name:'Kandidat nama sama'}).click();await page.getByLabel('Status masalah').click();await page.getByRole('option',{name:'Sudah ditinjau'}).click();await expect(page.locator('article').filter({hasText:name})).toContainText('Telah diperiksa oleh pengurus')
    } finally {if(context)await context.close();await fixture.cleanup()}
  })
}

test('antrean membuka sumber dan akun yang dipilih', async ({browser}) => {
  const fixture=await task3Fixture(); let context
  try {
    const admin=await fixture.authUser('admin'); context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage()
    await page.route(url=>url.pathname.startsWith('/rest/v1/rpc/contact_'),async route=>{const endpoint=new URL(route.request().url()).pathname.split('/').pop();const response=await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`},body:route.request().postData()||'{}'});await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})})
    await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(admin.email);await page.getByLabel('Password',{exact:true}).fill(admin.password);await page.getByRole('button',{name:'Login',exact:true}).click();await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/data-master/kontak?issues=1');await page.getByLabel('Sumber masalah').click();await page.getByRole('option',{name:'Muzakki lama'}).click()
    await page.locator('article').filter({hasText:'Keluarga UI 1366'}).getByRole('link',{name:'Tinjau sumber'}).click();await expect(page.getByRole('dialog',{name:'Tinjau data sumber'})).toContainText('Keluarga UI 1366')
    await page.goto('/data-master/kontak?issues=1');await page.getByLabel('Sumber masalah').click();await page.getByRole('option',{name:'Akun',exact:true}).click();await page.getByLabel('Status masalah').click();await page.getByRole('option',{name:'Semua status'}).click()
    await page.locator('article').filter({hasText:'baseline@example.test'}).getByRole('link',{name:'Tinjau akun'}).click();await expect(page.getByRole('dialog',{name:'Tinjau hubungan akun'})).toContainText('baseline@example.test')
    await page.route(url=>url.pathname==='/rest/v1/mustahik',async route=>{const url=new URL(route.request().url());const response=await fetch(`${process.env.CONTACT_API_URL}/mustahik${url.search}`,{headers:{accept:route.request().headers().accept||'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`}});await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})})
    await page.goto('/data-master/kontak?issues=1');await page.getByLabel('Sumber masalah').click();await page.getByRole('option',{name:'Mustahik',exact:true}).click()
    await page.locator('article').filter({hasText:'00000000-0000-4000-8000-000000000220'}).getByRole('link',{name:'Buka mustahik'}).click()
    const selected=page.locator('section').filter({hasText:'Mustahik yang dipilih dari antrean'});await expect(selected).toContainText('00000000-0000-4000-8000-000000000220');await expect(selected.getByRole('button',{name:'Hubungkan Kontak'})).toBeVisible()
  } finally {if(context)await context.close();await fixture.cleanup()}
})
