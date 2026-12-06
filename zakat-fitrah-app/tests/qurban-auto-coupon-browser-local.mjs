import { chromium } from 'playwright'
const { QURBAN_TEST_URL: base, QURBAN_TEST_ADMIN_PASSWORD: admin, QURBAN_TEST_STAFF_PASSWORD: staff } = process.env
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base || '') || !admin || !staff) throw new Error('Fixture lokal wajib disediakan')
const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})})
try {
 for (const [role,password,address] of [['admin',admin,'Melati'],['petugas',staff,'Kenanga']]) {
  const context=await browser.newContext()
  try {
   const page=await context.newPage();page.setDefaultTimeout(15000)
   await page.goto(`${base}/login`)
   await page.getByLabel('Email',{exact:true}).fill(`${role}-task67@example.test`)
   await page.getByLabel('Password',{exact:true}).fill(password)
   await page.getByRole('button',{name:'Login',exact:true}).click();await page.waitForURL('**/dashboard')
   await page.goto(`${base}/qurban/peserta`)
   await page.getByRole('combobox').first().click();await page.getByRole('option',{name:'Qurban Uji'}).click()
   await page.getByRole('button',{name:'Tambah Peserta',exact:true}).click()
   const form=page.getByRole('dialog',{name:'Tambah Peserta Qurban'})
   await form.getByRole('button',{name:'Pilih Peserta Qurban'}).click()
   const picker=page.getByRole('dialog',{name:'Pilih Kontak'})
   await picker.getByLabel('Cari Kontak').fill('Rani Uji');await picker.getByRole('button',{name:new RegExp(`Rani Uji.*${address}`)}).click()
   await form.getByRole('combobox').first().click();await page.getByRole('option',{name:/SAPI-UJI-01/}).click()
   await form.getByRole('combobox').last().click();await page.getByRole('option',{name:'Lunas',exact:true}).click()
   await form.getByRole('button',{name:'Simpan peserta'}).click();await form.waitFor({state:'hidden'})
   await page.goto(`${base}/qurban/distribusi`)
   await page.getByRole('combobox').first().click();await page.getByRole('option',{name:'Qurban Uji'}).click()
   await page.getByRole('tab',{name:'Hak penerima'}).click()
   const rights=page.getByRole('region',{name:'Penetapan hak distribusi'})
   await rights.getByText(new RegExp(`Rani Uji.*${address}`)).waitFor()
   await rights.getByText('5 kupon (awal 5)').first().waitFor()
   await page.goto(`${base}/qurban/scan`)
   await page.getByRole('combobox').click();await page.getByRole('option',{name:/Qurban Uji/}).click()
   await page.getByRole('button',{name:'Cari Manual',exact:true}).click()
   await page.getByPlaceholder('Cari no. kupon atau nama mustahik/muzakki...').fill('Rani Uji')
   await page.getByRole('button',{name:'Konfirmasi Redemption'}).first().click()
   await page.getByRole('alertdialog').getByRole('button',{name:'Ya, Konfirmasi'}).click()
   await page.getByText('Berhasil ditebus!',{exact:true}).waitFor()
   console.log(`PASS ${role}: pelunasan menerbitkan hak dan kupon otomatis; penebusan berhasil`)
  } finally {await context.close()}
 }
} finally {await browser.close()}
