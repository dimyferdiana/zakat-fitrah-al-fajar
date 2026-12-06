import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const { ROLE_TEST_URL: base, ROLE_TEST_PASSWORDS: credentials } = process.env
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base||'')||!credentials)throw new Error('Fixture lokal wajib disediakan')
const passwords=JSON.parse(credentials)
const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})})
try {
 for(const role of ['admin','petugas','viewer','customer','dual','inactive']) {
  const context=await browser.newContext({viewport:{width:role==='petugas'?390:1366,height:role==='petugas'?844:768}})
  try {
   const page=await context.newPage();page.setDefaultTimeout(15000)
   await page.goto(`${base}/login`)
   await page.getByLabel('Email',{exact:true}).fill(role==='admin'||role==='petugas'?`${role}-task67@example.test`:`${role}-roles@example.test`)
   await page.getByLabel('Password',{exact:true}).fill(passwords[role])
   await page.getByRole('button',{name:'Login',exact:true}).click()
   if(role==='inactive') {await page.getByText(/Akun tidak aktif atau sesi berakhir/).waitFor();assert.match(page.url(),/\/login/);console.log('PASS browser: akun nonaktif ditolak');continue}
   if(role==='customer') {await page.waitForURL('**/portal-pinjaman');await page.goto(`${base}/data-master/kontak`);await page.waitForURL('**/portal-pinjaman');console.log('PASS browser: nasabah dialihkan dari URL Kontak');continue}
   await page.waitForURL('**/dashboard')
   await page.goto(`${base}/data-master/kontak`)
   if(role==='viewer') {
    await page.getByRole('heading',{name:'Akses Ditolak'}).waitFor()
    await page.goto(`${base}/sedekah-receipt`);await page.getByRole('heading',{name:'Akses Ditolak'}).waitFor()
   } else {
    await page.getByRole('heading',{name:'Kontak',exact:true,level:2}).waitFor()
    if(role==='petugas'){await page.goto(`${base}/data-master/pengguna`);await page.getByRole('heading',{name:'Akses Ditolak'}).waitFor()}
    if(role==='dual') {
     await page.getByRole('button',{name:'Mode nasabah'}).click();await page.waitForURL('**/portal-pinjaman')
     await page.goto(`${base}/data-master/kontak`);await page.waitForURL('**/portal-pinjaman')
     await page.getByRole('button',{name:'Mode pengurus'}).click();await page.waitForURL('**/dashboard')
    }
   }
   console.log(`PASS browser: ${role} pada URL dan mode sesuai izin`)
  } finally {await context.close()}
 }
} finally {await browser.close()}
