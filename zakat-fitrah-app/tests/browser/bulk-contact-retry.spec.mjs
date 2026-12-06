import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
test('bulk dapat dipulihkan setelah jawaban transaksi hilang dan halaman dimuat ulang', async ({ browser }) => {
  const fixture = await task3Fixture(); let context
  try {
    const admin = await fixture.authUser('admin'); context = await browser.newContext(); const page = await context.newPage(); const requests = []
    await page.route(url => url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname), async route => {
      const request = route.request(); const endpoint = request.url().split('/').pop(); const body = JSON.parse(request.postData() || '{}')
      if (endpoint === 'zakat_bulk_item_v2') requests.push(body)
      const response = await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: JSON.stringify(body) }); const result = await response.text()
      if (endpoint === 'zakat_bulk_item_v2' && requests.length === 1 && response.ok) { await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Jawaban terputus' }) }); return }
      await route.fulfill({ status: response.status, contentType: 'application/json', body: result })
    })
    await page.route(url => ['/rest/v1/bulk_submission_logs','/rest/v1/hak_amil_snapshots'].includes(url.pathname), async route => { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }) })
    await page.route(url => url.pathname === '/rest/v1/tahun_zakat', async route => { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: '00000000-0000-4000-8000-000000000203', tahun_hijriah: 'test-1000', tahun_masehi: 4000, is_active: true }]) }) })
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/penerimaan-uang'); await page.getByRole('button', { name: 'Mode Bulk', exact: true }).click(); await page.getByRole('button', { name: 'Tambah Kontak' }).click()
    const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await picker.getByRole('button', { name: /Orang Sintetis/ }).click()
    await page.getByRole('row').filter({ hasText: 'Orang Sintetis' }).locator('input').nth(1).fill('25000'); await page.getByRole('button', { name: 'Simpan & Cetak Resi' }).click(); await expect(page.getByText(/Jawaban terputus/)).toBeVisible()
    await page.reload(); await page.getByRole('button', { name: 'Mode Bulk', exact: true }).click(); await expect(page.getByText(/belum selesai/)).toBeVisible(); await page.getByRole('button', { name: 'Coba lagi transaksi' }).click(); await expect.poll(() => requests.length).toBe(2); await expect(page.getByText(/belum selesai/)).toHaveCount(0)
    expect(requests[0]).toEqual(requests[1])
    expect(requests[0].p_context).toMatchObject({ jumlah_jiwa: 1, cakupan: 'diri_sendiri' })
    const response = await fetch(`${process.env.CONTACT_API_URL}/pemasukan_uang?muzakki_id=eq.00000000-0000-4000-8000-000000000202&jumlah_uang_rp=eq.25000&select=id`, { headers: { authorization: `Bearer ${process.env.CONTACT_API_JWT}` } }); expect(await response.json()).toHaveLength(1)
  } finally { if (context) await context.close(); await fixture.cleanup() }
})
