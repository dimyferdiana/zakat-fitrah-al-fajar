import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const { SEDEKAH_TEST_URL: base, SEDEKAH_TEST_PASSWORD: password } = process.env
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base || '') || !password) throw new Error('Fixture lokal wajib disediakan')
const browser = await chromium.launch({ headless:true, ...(process.platform==='win32' ? {channel:'msedge'} : {}) })
try {
 const page=await browser.newPage({acceptDownloads:true})
 await page.goto(`${base}/login`)
 await page.getByLabel('Email',{exact:true}).fill('admin-task67@example.test')
 await page.getByLabel('Password',{exact:true}).fill(password)
 await page.getByRole('button',{name:'Login',exact:true}).click()
 await page.waitForURL('**/dashboard')
 await page.goto(`${base}/sedekah-receipt`)
 await page.getByRole('tab',{name:'Buat Bukti Baru'}).click()
 await page.getByRole('button',{name:'Pilih atau tambah Kontak donor'}).click()
 const picker=page.getByRole('dialog',{name:'Pilih Kontak'})
 await picker.getByLabel('Cari Kontak').fill('Rani Uji')
 await picker.getByRole('button',{name:/Rani Uji.*Jalan Melati Uji/}).click()
 await page.getByRole('combobox').click()
 await page.getByRole('option',{name:'Infak',exact:true}).click()
 await page.getByLabel('Jumlah (Rp) *').fill('10000')
 let first=true, original, rpcUrl, rpcHeaders
 await page.route('**/rest/v1/rpc/sedekah_receipt_create_v1',async route=>{
  const body=route.request().postDataJSON()
  if(first){first=false;original=body;rpcUrl=route.request().url();rpcHeaders=route.request().headers();const response=await route.fetch();assert.equal(response.status(),200);await route.abort('failed');return}
  assert.deepEqual(body,original)
  await route.continue()
 })
 await page.getByRole('button',{name:'Buat dan Unduh Bukti'}).click()
 await page.getByText(/Hasil penyimpanan sebelumnya belum pasti/).waitFor()
 await page.reload()
 await page.getByRole('tab',{name:'Buat Bukti Baru'}).click()
 const download=page.waitForEvent('download')
 await page.getByRole('button',{name:'Coba lagi dengan permintaan yang sama'}).click()
 const result=await download
 if (!result.suggestedFilename().endsWith('.pdf')) throw new Error('Bukti PDF tidak diterima')
 await page.getByRole('tab',{name:'Daftar Bukti Sedekah'}).waitFor()
 await page.unroute('**/rest/v1/rpc/sedekah_receipt_create_v1')
 const concurrent=await page.evaluate(async ({url,headers,body})=>{
  body.p_request=crypto.randomUUID()
  return Promise.all([0,1].map(async()=>{const response=await fetch(url,{method:'POST',headers:{authorization:headers.authorization,apikey:headers.apikey,'content-type':'application/json'},body:JSON.stringify(body)});return {status:response.status,data:await response.json()}}))
 },{url:rpcUrl,headers:rpcHeaders,body:original})
 assert.equal(concurrent[0].status,200);assert.equal(concurrent[1].status,200);assert.deepEqual(concurrent[0].data,concurrent[1].data)
 console.log('PASS browser: pilihan Kontak, pemulihan setelah reload, unduhan, dan penerbitan bersamaan memakai permintaan sama.')
} finally {await browser.close()}
