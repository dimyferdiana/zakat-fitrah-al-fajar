import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'
import { randomUUID } from 'node:crypto'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API sintetis sementara.')
for (const [path, title, category, table] of [
  ['/penerimaan-uang', 'Tambah Pemasukan Uang', 'Zakat Fitrah (Uang)', 'pemasukan_uang'],
  ['/penerimaan-beras', 'Tambah Pemasukan Beras', 'Zakat Fitrah (Beras)', 'pemasukan_beras'],
]) {
  test(`formulir ${table} mengirim konteks keluarga`, async ({ browser }) => {
    const f = await task3Fixture(); let context
    try {
      const admin = await f.authUser('admin'); context = await browser.newContext(); const page = await context.newPage()
      const submitted = []; const bridgeAttempts = []; let createdContact; let bridgedPerson
      await page.route(url => (url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname)) || url.pathname.endsWith('/rest/v1/muzakki'), async route => {
        const request = route.request(); const url = new URL(request.url()); const endpoint = url.pathname.split('/').pop()
        if (endpoint === 'zakat_intake_create_v1') submitted.push(request.postDataJSON())
        if (endpoint === 'zakat_contact_person_v1') bridgeAttempts.push(request.postDataJSON())
        const destination = endpoint === 'muzakki' ? `${process.env.CONTACT_API_URL}/muzakki${url.search}` : `${process.env.CONTACT_API_URL}/rpc/${endpoint}`
        const response = await fetch(destination, { method: request.method(), headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, ...(request.method() === 'POST' ? { body: request.postData() || '{}' } : {}) })
        const body = await response.text()
        if (response.ok && endpoint === 'contact_create_v1') createdContact = JSON.parse(body).id
        if (response.ok && endpoint === 'zakat_contact_person_v1') bridgedPerson = JSON.parse(body)
        if (response.ok && endpoint === 'zakat_contact_person_v1' && bridgeAttempts.length === 1) return route.fulfill({ status: 503, json: { message: 'Respons penghubungan terputus' } })
        if (endpoint === 'zakat_intake_create_v1' && submitted.length === 1 && response.ok) { await route.fulfill({ status: 503, json: { message: 'Respons terputus' } }); return }
        await route.fulfill({ status: response.status, contentType: 'application/json', body })
      })
      await page.route('**/rest/v1/tahun_zakat?*', route => route.fulfill({ json: [{ id: '00000000-0000-4000-8000-000000000203', tahun_hijriah: 'test', tahun_masehi: 2026, is_active: true }] }))
      await page.route('**/rest/v1/accounts?*', route => route.fulfill({ json: [{ id: '00000000-0000-4000-8000-000000000221', account_name: 'KAS', account_channel: 'kas', is_active: true }] }))
      await page.route(`**/rest/v1/${table}?*`, async route => {
        await route.fulfill({ json: [] })
      })
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto(path); await page.getByRole('button', { name: 'Tambah Penerimaan' }).first().click()
      const dialog = page.getByRole('dialog', { name: title })
      await dialog.getByRole('combobox').nth(1).click(); await page.getByRole('option', { name: category, exact: true }).click()
      await dialog.getByRole('combobox', { name: 'Cakupan zakat' }).click(); await page.getByRole('option', { name: 'Keluarga', exact: true }).click()
      await dialog.getByLabel('Jumlah jiwa').fill('3'); await dialog.getByLabel('Nama yang dicakup').fill('Ahmad\nAminah')
      await dialog.locator('input[type=number]').last().fill(table === 'pemasukan_uang' ? '30000' : '7.5')
      await dialog.getByRole('button', { name: 'Pilih atau tambah Kontak' }).click(); const picker = page.getByRole('dialog', { name: 'Pilih Kontak' })
      const contactName = `Pembayar Sintetis ${randomUUID().slice(0, 8)}`
      await picker.getByRole('button', { name: 'Tambah Kontak' }).click(); const editor = page.getByRole('dialog', { name: 'Tambah Kontak' }); await editor.getByLabel('Nama lengkap').fill(contactName); await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click()
      await expect(dialog.getByText(/Hasil penghubungan belum diketahui/)).toBeVisible()
      await dialog.getByRole('button', { name: 'Coba lagi', exact: true }).click()
      await expect(dialog.getByText(contactName)).toBeVisible()
      await dialog.getByRole('button', { name: 'Simpan', exact: true }).click()
      await expect(dialog.getByText(/Hasil penyimpanan belum diketahui/)).toBeVisible()
      await expect(dialog.getByLabel('Jumlah jiwa')).toBeDisabled()
      await page.reload()
      await expect(dialog.getByText(/Hasil penyimpanan belum diketahui/)).toBeVisible()
      await expect(dialog.getByLabel('Jumlah jiwa')).toHaveValue('3')
      await dialog.getByRole('button', { name: 'Coba lagi', exact: true }).click()
      await expect(dialog).toBeHidden()
      expect(submitted).toHaveLength(2)
      expect(submitted[1]).toEqual(submitted[0])
      expect(bridgedPerson.contact_id).toBe(createdContact)
      expect(bridgeAttempts[1]).toEqual(bridgeAttempts[0])
      expect(submitted[0].p_data.muzakki_id).toBe(bridgedPerson.muzakki_id)
      expect(submitted[0].p_data.konteks_zakat).toMatchObject({ jumlah_jiwa: 3, cakupan: 'keluarga', penanggung_jawab_contact_id: null, anggota: ['Ahmad', 'Aminah'] })
    } finally { if (context) await context.close(); await f.cleanup() }
  })
}
