import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
test('tinjauan tahun lalu mempertahankan penerima dan dapat dicoba ulang', async ({ browser }) => {
  const fixture = await task3Fixture(); let context
  try {
    const admin = await fixture.authUser('admin'); context = await browser.newContext(); const page = await context.newPage(); const requests = []; let yearFailures = 0
    await page.route(url => (url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname)) || ['/rest/v1/mustahik','/rest/v1/kategori_mustahik','/rest/v1/tahun_zakat','/rest/v1/distribusi_zakat'].includes(url.pathname), async route => {
      const request = route.request(); const original = new URL(request.url()); const endpoint = original.pathname.split('/').pop()
      if (endpoint === 'tahun_zakat' && original.searchParams.has('tahun_masehi') && yearFailures++ < 2) return route.fulfill({ status: 503, json: { message: 'Gangguan tahun' } })
      if (endpoint === 'zakat_import_previous_row_v1') requests.push(JSON.parse(request.postData() || '{}'))
      const headers = { authorization: `Bearer ${process.env.CONTACT_API_JWT}`, 'content-type': 'application/json' }; const input = request.headers()
      for (const name of ['prefer','range','range-unit','accept']) if (input[name]) headers[name] = input[name]
      const response = await fetch(`${process.env.CONTACT_API_URL}${original.pathname.replace('/rest/v1','')}${original.search}`, { method: request.method(), headers, ...(request.postData() ? { body: request.postData() } : {}) })
      if (endpoint === 'zakat_import_previous_row_v1' && requests.length === 1 && response.ok) { await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Gangguan sementara' }) }); return }
      const outgoing = { 'content-type': response.headers.get('content-type') || 'application/json' }; if (response.headers.get('content-range')) outgoing['content-range'] = response.headers.get('content-range')
      await route.fulfill({ status: response.status, headers: outgoing, body: await response.text() })
    })
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/mustahik'); await page.getByRole('button', { name: 'Import Tahun Lalu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Tinjau Mustahik Tahun Lalu' }); await expect(dialog.getByText('Data mustahik tahun lalu belum dapat dimuat.')).toBeVisible(); await dialog.getByRole('button', { name: 'Coba muat lagi' }).click(); await expect(dialog.getByText('Orang Sintetis', { exact: true })).toBeVisible()
    await dialog.getByLabel('Jumlah anggota Orang Sintetis').fill('4'); await dialog.getByRole('button', { name: 'Simpan hasil tinjauan' }).click(); await expect(dialog.getByRole('alert')).toContainText('Gangguan sementara')
    await page.reload(); await page.getByRole('button', { name: 'Import Tahun Lalu' }).click(); await expect(dialog.getByText(/Hasil baris belum diketahui/)).toBeVisible()
    await expect(dialog.getByLabel('Jumlah anggota Orang Sintetis')).toHaveValue('4'); await dialog.getByRole('button', { name: 'Coba lagi' }).click(); await expect(dialog.getByRole('status')).toContainText('Berhasil ditinjau')
    expect(requests).toHaveLength(2); expect(requests[0]).toEqual(requests[1]); expect(requests[0].p_source).toBe('00000000-0000-4000-8000-000000000218')
    const response = await fetch(`${process.env.CONTACT_API_URL}/mustahik?id=eq.00000000-0000-4000-8000-000000000218&select=id,jumlah_anggota`, { headers: { authorization: `Bearer ${process.env.CONTACT_API_JWT}` } }); expect(await response.json()).toEqual([{ id: '00000000-0000-4000-8000-000000000218', jumlah_anggota: 4 }])
    await dialog.getByRole('button', { name: 'Mulai tinjauan baru' }).click(); await page.getByRole('alertdialog', { name: 'Mulai tinjauan baru?' }).getByRole('button', { name: 'Mulai baru' }).click(); await expect(dialog.getByRole('button', { name: 'Simpan hasil tinjauan' })).toBeVisible(); await expect(dialog.getByLabel('Jumlah anggota Orang Sintetis')).toHaveValue('4')
  } finally { if (context) await context.close(); await fixture.cleanup() }
})
