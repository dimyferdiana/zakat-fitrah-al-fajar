import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
for (const [path, title] of [['/penerimaan-uang', 'Tambah Pemasukan Uang'], ['/penerimaan-beras', 'Tambah Pemasukan Beras']]) {
  test(`pemilihan Kontak dapat dicoba ulang pada ${title}`, async ({ browser }) => {
    const fixture = await task3Fixture(); let context
    try {
      const admin = await fixture.authUser('admin')
      context = await browser.newContext(); const page = await context.newPage()
      const requests = []
      await page.route(url => (url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname)) || url.pathname.endsWith('/rest/v1/muzakki'), async route => {
        const request = route.request(); const url = new URL(request.url()); const endpoint = url.pathname.split('/').pop()
        if (endpoint === 'zakat_contact_person_v1') {
          requests.push(JSON.parse(request.postData() || '{}'))
          if (requests.length === 1) { await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Gangguan sementara' }) }); return }
        }
        const destination = endpoint === 'muzakki' ? `${process.env.CONTACT_API_URL}/muzakki${url.search}` : `${process.env.CONTACT_API_URL}/rpc/${endpoint}`
        const response = await fetch(destination, { method: request.method(), headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, ...(request.method() === 'POST' ? { body: request.postData() || '{}' } : {}) })
        await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() })
      })
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto(path); await page.getByRole('button', { name: 'Tambah Penerimaan' }).first().click()
      const dialog = page.getByRole('dialog', { name: title }); await dialog.getByRole('button', { name: 'Pilih atau tambah Kontak' }).click()
      const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await picker.getByRole('button', { name: /Orang Sintetis/ }).click()
      await expect(dialog.getByRole('alert')).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Simpan' })).toBeDisabled()
      await dialog.getByRole('button', { name: 'Coba lagi' }).click(); await expect(dialog.getByText(/Orang Sintetis/)).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Simpan' })).toBeEnabled()
      expect(requests).toHaveLength(2); expect(requests[0].p_request).toBe(requests[1].p_request)
      await dialog.getByRole('button', { name: 'Batal', exact: true }).click(); await page.getByRole('button', { name: 'Mode Bulk', exact: true }).click()
      await page.getByRole('button', { name: 'Tambah Kontak', exact: true }).click(); const bulkPicker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await bulkPicker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await bulkPicker.getByRole('button', { name: /Orang Sintetis/ }).click()
      await expect(page.getByRole('row').filter({ hasText: 'Orang Sintetis' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Muzakki Baru', exact: true })).toHaveCount(0)
    } finally { if (context) await context.close(); await fixture.cleanup() }
  })
}
