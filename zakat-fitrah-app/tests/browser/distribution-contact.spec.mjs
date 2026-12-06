import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan database sintetis sementara.')
test('distribusi online memakai Kontak dan stok zakat yang tercatat', async ({ browser }) => {
  const fixture = await task3Fixture(); let context
  try {
    const call = (name, body) => fetch(`${process.env.CONTACT_API_URL}/rpc/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: JSON.stringify(body) })
    const name = `Penerima Distribusi ${randomUUID().slice(0, 8)}`
    const created = await call('contact_create_v1', { p_request: randomUUID(), p_data: { full_name: name }, p_distinct_reason: null }); expect(created.ok).toBeTruthy(); const contact = await created.json()
    const registered = await call('zakat_register_mustahik_v1', { p_request: randomUUID(), p_contact: contact.id, p_existing: null, p_data: { kategori_id: '00000000-0000-4000-8000-000000000216', jumlah_anggota: 1 } }); expect(registered.ok).toBeTruthy(); const mustahik = await registered.json()
    const admin = await fixture.authUser('admin'); context = await browser.newContext(); const page = await context.newPage()
    await page.route(url => ['/rest/v1/mustahik','/rest/v1/kategori_mustahik','/rest/v1/tahun_zakat','/rest/v1/distribusi_zakat','/rest/v1/pembayaran_zakat','/rest/v1/pemasukan_uang','/rest/v1/pemasukan_beras','/rest/v1/rpc/zakat_stok_summary_v1','/rest/v1/rpc/zakat_eligible_mustahik_v1'].includes(url.pathname), async route => {
      const request = route.request(); const original = new URL(request.url()); const headers = { authorization: `Bearer ${process.env.CONTACT_API_JWT}`, 'content-type': 'application/json' }; const sourceHeaders = request.headers()
      for (const header of ['prefer','range','range-unit','accept']) if (sourceHeaders[header]) headers[header] = sourceHeaders[header]
      let body = request.postData(); if (request.method() === 'POST' && original.pathname.endsWith('/distribusi_zakat')) body = JSON.stringify({ ...JSON.parse(body), created_by: '00000000-0000-4000-8000-000000000201', petugas_distribusi: '00000000-0000-4000-8000-000000000201' })
      const response = await fetch(`${process.env.CONTACT_API_URL}${original.pathname.replace('/rest/v1','')}${original.search}`, { method: request.method(), headers, ...(body ? { body } : {}) }); let text = await response.text()
      if (original.pathname.endsWith('/tahun_zakat') && response.ok) { const years = JSON.parse(text); if (Array.isArray(years)) text = JSON.stringify(years.map(year => ({ ...year, is_active: year.id === '00000000-0000-4000-8000-000000000203' }))) }
      const outgoing = { 'content-type': response.headers.get('content-type') || 'application/json' }; if (response.headers.get('content-range')) outgoing['content-range'] = response.headers.get('content-range')
      await route.fulfill({ status: response.status, headers: outgoing, body: text })
    })
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/distribusi'); await page.getByRole('button', { name: 'Tambah Distribusi' }).click(); const dialog = page.getByRole('dialog', { name: 'Tambah Distribusi Zakat' })
    await dialog.getByLabel('Cari mustahik penerima').fill(name); await expect(dialog.getByText('Memeriksa kelayakan penerima...')).toBeHidden(); await dialog.getByRole('combobox').first().click(); await page.getByRole('option', { name: new RegExp(name) }).click(); await dialog.locator('input[type=number]').fill('1'); await dialog.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(dialog).toBeHidden()
    const response = await fetch(`${process.env.CONTACT_API_URL}/distribusi_zakat?mustahik_id=eq.${mustahik.id}&select=mustahik_id,jumlah_beras_kg`, { headers: { authorization: `Bearer ${process.env.CONTACT_API_JWT}` } }); expect(await response.json()).toEqual([{ mustahik_id: mustahik.id, jumlah_beras_kg: 1 }])
  } finally { if (context) await context.close(); await fixture.cleanup() }
})
