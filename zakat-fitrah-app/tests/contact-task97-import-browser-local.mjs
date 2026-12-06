// Run only against the disposable manual fixture, using synthetic CSV rows.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'

const { CONTACT_TEST_URL: base, CONTACT_TEST_PASSWORD: password } = process.env
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base || '') || !password) throw new Error('Fixture lokal dan akun uji wajib disediakan')
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) })
try {
 for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  const context = await browser.newContext({ viewport })
  try {
   const page = await context.newPage()
   await page.goto(`${base}/login`)
   await page.getByLabel('Email', { exact: true }).fill('admin-task67@example.test')
   await page.getByLabel('Password', { exact: true }).fill(password)
   await page.getByRole('button', { name: 'Login', exact: true }).click()
   await page.waitForURL('**/dashboard')
   await page.goto(`${base}/data-master/kontak`)
   await page.getByRole('button', { name: 'Import CSV/Excel' }).click()
   const dialog = page.getByRole('dialog', { name: 'Impor Warga dari CSV/Excel' })
   await dialog.locator('input[type=file]').setInputFiles({ name: 'kontak.csv', mimeType: 'text/csv', buffer: Buffer.from(`nama_kk,alamat\nUji Impor ${randomUUID()},Jalan Sintetis\n`) })
   const decision = dialog.getByLabel('Keputusan 1')
   await decision.waitFor()
   await decision.focus()
   await decision.press('Space')
   await page.getByRole('option', { name: 'Buat Kontak individu baru' }).click()
   await dialog.getByRole('button', { name: 'Simpan baris ini' }).click()
   await dialog.getByText(/Kontak tersimpan:/).waitFor()
   console.log(`PASS impor ${viewport.width}px: pilih keputusan dan simpan baris sintetis`)
  } finally { await context.close() }
 }
} finally { await browser.close() }
