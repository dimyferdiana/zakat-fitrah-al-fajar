// Run against the disposable manual fixture. Set QURBAN_REAL_DATA=1 after seeding 230 rights.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const { QURBAN_TEST_URL: base, QURBAN_TEST_EMAIL: email, QURBAN_TEST_PASSWORD: password } = process.env
if (!base || !email || !password || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw new Error('Fixture lokal dan akun uji wajib disediakan')
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) })
try {
 for (const viewport of process.env.QURBAN_REAL_DATA === '1' ? [{ width: 1366, height: 768 }] : [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  const context = await browser.newContext({ viewport })
  try {
   const page = await context.newPage()
   const rows = Array.from({ length: 230 }, (_, i) => ({ id: `hak-${i + 1}`, contact_id: `kontak-${i + 1}`, full_name: `Penerima Uji ${String(i + 1).padStart(3, '0')}`, address: 'Alamat Uji', phone: null, category: 'mustahik', approved_quota: 1, available_quota: 1 }))
   let first = true, original
   if (process.env.QURBAN_REAL_DATA !== '1') await page.route('**/rest/v1/rpc/qurban_recipient_selection_v1', async route => {
    const args = route.request().postDataJSON(), search = (args.p_search || '').toLowerCase()
    const matches = rows.filter(row => row.full_name.toLowerCase().includes(search))
    await route.fulfill({ json: { total: matches.length, data: matches.slice((args.p_page - 1) * 25, args.p_page * 25) } })
   })
   await page.route('**/rest/v1/rpc/qurban_issue_batch_v1', async route => {
    const items = route.request().postDataJSON().p_items
    if (first) {
     first = false; original = items
     if (process.env.QURBAN_REAL_DATA === '1') await route.fetch()
     await route.abort('failed'); return
    }
    assert.deepEqual(items, original)
    if (process.env.QURBAN_REAL_DATA === '1') { await route.continue(); return }
    await route.fulfill({ json: items.map(item => ({ request_id: item.request_id, status: 'success' })) })
   })
   await page.goto(`${base}/login`)
   await page.getByLabel('Email', { exact: true }).fill(email)
   await page.getByLabel('Password', { exact: true }).fill(password)
   await page.getByRole('button', { name: 'Login', exact: true }).click()
   await page.waitForURL('**/dashboard')
   await page.goto(`${base}/qurban/distribusi`)
   await page.getByRole('combobox').first().click()
   await page.getByRole('option', { name: 'Qurban Uji' }).click()
   await page.getByRole('tab', { name: 'Hak penerima' }).click()
   const section = page.getByRole('region', { name: 'Pilih penerima kupon' })
   await section.getByRole('checkbox', { name: 'Pilih Penerima Uji 001, mustahik' }).focus()
   await page.keyboard.press('Space')
   await section.getByRole('button', { name: 'Berikutnya' }).click()
   await section.getByRole('checkbox', { name: 'Pilih Penerima Uji 026, mustahik' }).click()
   await section.getByText('2 individu · 2 hak dipilih · 2 kupon diminta').waitFor()
   await section.getByLabel('Cari nama, alamat, atau telepon').fill('Penerima Uji 229')
   await section.getByRole('checkbox', { name: 'Pilih Penerima Uji 229, mustahik' }).click()
   await section.getByText('3 individu · 3 hak dipilih · 3 kupon diminta').waitFor()
   await section.getByRole('button', { name: 'Tinjau pilihan' }).click()
   const dialog = page.getByRole('dialog', { name: 'Ringkasan penerima — Qurban Uji' })
   await dialog.getByLabel('Berlaku hingga').fill('2099-01-01T12:00')
   await dialog.getByRole('button', { name: 'Terbitkan kupon' }).click()
   await section.getByText(/Hasil penerbitan belum pasti/).waitFor()
   await section.getByRole('button', { name: 'Coba lagi dengan permintaan yang sama' }).click()
   await section.getByText('Penerima Uji 229 · mustahik · berhasil').waitFor()
   assert.equal(original.length, 3)
   console.log(`Lulus browser ${viewport.width}px: keyboard, pilihan lintas halaman, pencarian >200 dan retry permintaan sama.`)
  } finally { await context.close() }
 }
} finally { await browser.close() }
