import { test, expect } from '@playwright/test'
import { task3Fixture, check } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_STAFF_JWT || !process.env.CONTACT_DUAL_JWT, 'Memerlukan API dan identitas sintetis sementara.')
test('batas URL dan pergantian mode mengikuti kemampuan akun', async ({ browser }) => {
 const f=await task3Fixture();const contexts=[]
 try {
  const admin=await f.authUser('admin'), staff=await f.authUser('petugas'), viewer=await f.authUser('viewer'), customer=await f.authUser(), dual=await f.authUser('admin'), inactive=await f.authUser('petugas')
  await f.customer(customer.id);await f.customer(dual.id);check(await f.service.from('users').update({is_active:false}).eq('id',inactive.id))
  const make=async(person,syntheticToken)=>{
   const context=await browser.newContext({viewport:{width:1366,height:768}});contexts.push(context);const page=await context.newPage()
   if(syntheticToken)await page.route(url=>url.pathname.startsWith('/rest/v1/rpc/contact_'),async route=>{
    const endpoint=new URL(route.request().url()).pathname.split('/').pop();const response=await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${syntheticToken}`},body:route.request().postData() || '{}'})
    await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})
   })
   await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(person.email);await page.getByLabel('Password',{exact:true}).fill(person.password);await page.getByRole('button',{name:'Login',exact:true}).click();return page
  }
  const adminPage=await make(admin,process.env.CONTACT_API_JWT);await expect(adminPage).toHaveURL(/\/dashboard$/);await adminPage.goto('/data-master/kontak');await expect(adminPage.getByRole('heading',{name:'Kontak',exact:true,level:2})).toBeVisible()
  const staffPage=await make(staff,process.env.CONTACT_STAFF_JWT);await expect(staffPage).toHaveURL(/\/dashboard$/);await staffPage.goto('/data-master/kontak');await expect(staffPage.getByRole('heading',{name:'Kontak',exact:true,level:2})).toBeVisible();await staffPage.goto('/data-master/pengguna');await expect(staffPage.getByRole('heading',{name:'Akses Ditolak'})).toBeVisible()
  const viewerPage=await make(viewer);await expect(viewerPage).toHaveURL(/\/dashboard$/);await viewerPage.goto('/data-master/kontak');await expect(viewerPage.getByRole('heading',{name:'Akses Ditolak'})).toBeVisible();await viewerPage.goto('/data-master/pengguna');await expect(viewerPage.getByRole('heading',{name:'Akses Ditolak'})).toBeVisible()
  const customerPage=await make(customer);await expect(customerPage).toHaveURL(/\/portal-pinjaman$/);await customerPage.goto('/data-master/kontak');await expect(customerPage).toHaveURL(/\/portal-pinjaman$/)
  const dualPage=await make(dual,process.env.CONTACT_DUAL_JWT);await expect(dualPage).toHaveURL(/\/dashboard$/);await dualPage.goto('/data-master/kontak');await expect(dualPage.getByRole('heading',{name:'Kontak',exact:true,level:2})).toBeVisible()
  await dualPage.getByRole('button',{name:'Mode nasabah'}).click();await expect(dualPage).toHaveURL(/\/portal-pinjaman$/);await dualPage.goto('/data-master/kontak');await expect(dualPage).toHaveURL(/\/portal-pinjaman$/);await dualPage.getByRole('button',{name:'Mode pengurus'}).click();await expect(dualPage).toHaveURL(/\/dashboard$/);await dualPage.goto('/data-master/kontak');await expect(dualPage.getByRole('heading',{name:'Kontak',exact:true,level:2})).toBeVisible()
  const inactivePage=await make(inactive);await expect(inactivePage).toHaveURL(/\/login$/);await expect(inactivePage.getByText(/Akun tidak aktif atau sesi berakhir/)).toBeVisible();await inactivePage.goto('/data-master/kontak');await expect(inactivePage).toHaveURL(/\/login/)
 } finally {for(const context of contexts)await context.close();await f.cleanup()}
})
