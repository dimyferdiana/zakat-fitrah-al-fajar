// End-to-end smoke test against the disposable manual fixture, not a human usability test.
import { chromium } from 'playwright'

const { QURBAN_TEST_URL: base, QURBAN_TEST_ADMIN_PASSWORD: adminPassword, QURBAN_TEST_STAFF_PASSWORD: staffPassword } = process.env
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base || '') || !adminPassword || !staffPassword) throw new Error('Lingkungan uji lokal dan akun wajib disediakan')
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) })
try {
 for (const [role, password, address] of [['admin', adminPassword, 'Melati'], ['petugas', staffPassword, 'Kenanga']]) {
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  let step = 'login'
  try {
   await page.goto(`${base}/login`)
   await page.getByLabel('Email', { exact: true }).fill(`${role}-task67@example.test`)
   await page.getByLabel('Password', { exact: true }).fill(password)
   await page.getByRole('button', { name: 'Login', exact: true }).click()
   await page.waitForURL('**/dashboard')
   step = 'pendaftaran peserta'
   await page.goto(`${base}/qurban/peserta`)
   await page.getByRole('combobox').first().click()
   await page.getByRole('option', { name: 'Qurban Uji' }).click()
   await page.getByRole('button', { name: 'Tambah Peserta', exact: true }).click()
   const form = page.getByRole('dialog', { name: 'Tambah Peserta Qurban' })
   await form.getByRole('button', { name: 'Pilih Peserta Qurban' }).click()
   let picker = page.getByRole('dialog', { name: 'Pilih Kontak' })
   await picker.getByLabel('Cari Kontak').fill('Rani Uji')
   await picker.getByRole('button', { name: new RegExp(`Rani Uji.*${address}`) }).click()
   await form.getByRole('combobox').first().click()
   await page.getByRole('option', { name: /SAPI-UJI-01/ }).click()
   await form.getByRole('combobox').last().click()
   await page.getByRole('option', { name: 'Lunas', exact: true }).click()
   await form.getByRole('button', { name: 'Simpan peserta' }).click()
   await form.waitFor({ state: 'hidden' })
   console.log(`${role}: pendaftaran peserta lunas berhasil`)
   step = 'penetapan hak'
   await page.goto(`${base}/qurban/distribusi`)
   await page.getByRole('combobox').first().click()
   await page.getByRole('option', { name: 'Qurban Uji' }).click()
   await page.getByRole('tab', { name: 'Hak penerima' }).click()
   const rights = page.getByRole('region', { name: 'Penetapan hak distribusi' })
   await rights.getByRole('button', { name: 'Pilih atau tambah Kontak' }).click()
   picker = page.getByRole('dialog', { name: 'Pilih Kontak' })
   await picker.getByLabel('Cari Kontak').fill('Rani Uji')
   await picker.getByRole('button', { name: new RegExp(`Rani Uji.*${address}`) }).click()
   await rights.getByLabel('Kategori hak').click()
   await page.getByRole('option', { name: 'Pengurban', exact: true }).click()
   await rights.getByRole('button', { name: 'Simpan hak penerima' }).click()
   await rights.getByText(/Hak Rani Uji disimpan: 5 kupon/).waitFor()
   step = 'penerbitan kupon'
   const selection = page.getByRole('region', { name: 'Pilih penerima kupon' })
   await selection.getByLabel('Cari nama, alamat, atau telepon').fill(address)
   await selection.getByRole('checkbox', { name: 'Pilih Rani Uji, pengurban' }).click()
   await selection.getByRole('button', { name: 'Tinjau pilihan' }).click()
   const review = page.getByRole('dialog', { name: 'Ringkasan penerima — Qurban Uji' })
   await review.getByLabel('Jumlah kupon Rani Uji, pengurban').fill('1')
   await review.getByLabel('Berlaku hingga').fill('2099-01-01T12:00')
   await review.getByRole('button', { name: 'Terbitkan kupon' }).click()
   await selection.getByText('Rani Uji · pengurban · berhasil').waitFor()
   console.log(`${role}: hak 5 dan penerbitan 1 kupon berhasil`)
   step = 'penebusan kupon'
   await page.goto(`${base}/qurban/scan`)
   await page.getByRole('combobox').click()
   await page.getByRole('option', { name: /Qurban Uji/ }).click()
   await page.getByRole('button', { name: 'Cari Manual', exact: true }).click()
   await page.getByPlaceholder('Cari no. kupon atau nama mustahik/muzakki...').fill('Rani Uji')
   // The earlier participant's coupon is already redeemed, leaving one valid action.
   await page.getByRole('button', { name: 'Konfirmasi Redemption' }).click()
   await page.getByRole('alertdialog').getByRole('button', { name: 'Ya, Konfirmasi' }).click()
   await page.getByText('Berhasil ditebus!', { exact: true }).waitFor()
   console.log(`${role}: penebusan kupon berhasil`)
  } catch (error) {
   console.error(`${role}: gagal pada ${step}`)
   throw error
  } finally { await context.close() }
 }
} finally { await browser.close() }
