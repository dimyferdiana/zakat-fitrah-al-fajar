import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'
import { randomUUID } from 'node:crypto'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`pendaftaran muzakki memakai Kontak ${viewport.width}`, async ({ browser }) => {
    const f = await task3Fixture(); let context
    try {
      const admin = await f.authUser('admin')
      context = await browser.newContext({ viewport }); const page = await context.newPage()
      await page.route(url => url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname), async route => {
        const endpoint = route.request().url().split('/').pop()
        const response = await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: route.request().postData() || '{}' })
        await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() })
      })
      await page.route(url => ['/rest/v1/pembayaran_zakat','/rest/v1/pemasukan_uang','/rest/v1/pemasukan_beras','/rest/v1/zakat_document_versions'].includes(url.pathname), async route => {
        const original = new URL(route.request().url()); const headers = { authorization: `Bearer ${process.env.CONTACT_API_JWT}`, 'content-type': 'application/json' }
        const response = await fetch(`${process.env.CONTACT_API_URL}${original.pathname.replace('/rest/v1','')}${original.search}`, { headers }); await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() })
      })
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto('/muzakki'); await page.getByRole('button', { name: 'Tambah Muzakki' }).first().click()
      const dialog = page.getByRole('dialog', { name: 'Tambah Muzakki' }); await dialog.getByRole('button', { name: 'Pilih Kontak' }).click()
      const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await picker.getByRole('button', { name: /Orang Sintetis/ }).click()
      await expect(dialog.getByText('Orang Sintetis', { exact: true })).toBeVisible(); await dialog.getByRole('button', { name: 'Daftarkan Muzakki' }).click(); await expect(dialog).toBeHidden()
      await page.getByPlaceholder('Cari nama atau alamat...').fill('Orang Sintetis'); await expect(page.getByRole('row').filter({ hasText: 'Orang Sintetis' })).toContainText('Program aktif')
      await page.getByRole('row').filter({ hasText: 'Orang Sintetis' }).getByTitle('Lihat Riwayat').click(); const history = page.getByRole('dialog', { name: /Riwayat Transaksi/ }); await expect(history.getByText('Penerimaan uang dan beras')).toBeVisible(); await history.locator('details').filter({ hasText: '00000000-0000-4000-8000-000000000222' }).locator('summary').click(); await history.locator('details').filter({ hasText: '00000000-0000-4000-8000-000000000223' }).locator('summary').click(); await expect(history.getByText(/00000000-0000-4000-8000-000000000222/)).toBeVisible(); await expect(history.getByText(/00000000-0000-4000-8000-000000000223/)).toBeVisible(); await history.getByRole('button', { name: 'Tutup' }).click()
      await page.getByRole('row').filter({ hasText: 'Orang Sintetis' }).getByTitle('Ubah identitas Kontak').click(); await expect(page).toHaveURL(/data-master\/kontak/)
      await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await expect(page).toHaveURL(/\/muzakki$/); await expect(page.getByPlaceholder('Cari nama atau alamat...')).toHaveValue('Orang Sintetis')
      const verify = await fetch(`${process.env.CONTACT_API_URL}/rpc/zakat_register_muzakki_v1`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: JSON.stringify({ p_request: randomUUID(), p_contact: '00000000-0000-4000-8000-000000000202' }) })
      expect(verify.ok).toBeTruthy(); expect((await verify.json()).muzakki_id).toBe('00000000-0000-4000-8000-000000000202')
    } finally { if (context) await context.close(); await f.cleanup() }
  })
}
