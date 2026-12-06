import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan database sintetis sementara.')
test('admin meninjau kategori lama dan membuat rekonsiliasi beras dengan kategori', async ({ browser }) => {
  const fixture = await task3Fixture(); let context
  try {
    const admin = await fixture.authUser('admin'); context = await browser.newContext(); const page = await context.newPage()
    await page.route(url => ['/rest/v1/tahun_zakat', '/rest/v1/rekonsiliasi', '/rest/v1/accounts', '/rest/v1/account_ledger_balances_v1', '/rest/v1/rpc/rekonsiliasi_set_category_v1'].includes(url.pathname), async route => {
      const request = route.request(), original = new URL(request.url()), source = request.headers()
      const headers = { authorization: `Bearer ${process.env.CONTACT_API_JWT}`, 'content-type': 'application/json' }
      for (const key of ['prefer', 'range', 'range-unit', 'accept']) if (source[key]) headers[key] = source[key]
      let body = request.postData()
      if (original.pathname.endsWith('/rekonsiliasi') && request.method() === 'POST') body = JSON.stringify({ ...JSON.parse(body), created_by: '00000000-0000-4000-8000-000000000201' })
      const response = await fetch(`${process.env.CONTACT_API_URL}${original.pathname.replace('/rest/v1', '')}${original.search}`, { method: request.method(), headers, ...(body ? { body } : {}) })
      let payload = await response.text()
      if (original.pathname.endsWith('/tahun_zakat') && response.ok) { const years = JSON.parse(payload); if (Array.isArray(years)) payload = JSON.stringify(years.map(year => ({ ...year, is_active: year.id === '00000000-0000-4000-8000-000000000203' }))) }
      const outgoing = { 'content-type': response.headers.get('content-type') || 'application/json' }; if (response.headers.get('content-range')) outgoing['content-range'] = response.headers.get('content-range')
      await route.fulfill({ status: response.status, headers: outgoing, body: payload })
    })
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/settings'); await page.getByRole('tab', { name: 'Rekonsiliasi' }).click()
    const oldRow = page.getByRole('row').filter({ hasText: 'Kategori lama untuk uji' }); await expect(oldRow).toContainText('Belum ditinjau'); await oldRow.getByLabel(/Kategori rekonsiliasi/).selectOption('zakat_fitrah'); await expect(oldRow.getByLabel(/Kategori rekonsiliasi/)).toHaveValue('zakat_fitrah')
    await page.getByRole('button', { name: 'Tambah Rekonsiliasi' }).click(); const dialog = page.getByRole('dialog', { name: 'Tambah Rekonsiliasi' })
    await dialog.getByLabel('Tahun Zakat').click(); await page.getByRole('option', { name: /test-1000/ }).click()
    await dialog.getByRole('combobox').nth(1).click(); await page.getByRole('option', { name: 'Beras (kg)' }).click()
    await dialog.getByRole('combobox').nth(2).click(); await page.getByRole('option', { name: 'Infak/Sedekah' }).click()
    await dialog.getByLabel('Jumlah (kg)').fill('-2'); await dialog.getByLabel('Catatan').fill('Penyesuaian beras sintetis'); await dialog.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(dialog).toBeHidden()
    const row = page.getByRole('row').filter({ hasText: 'Penyesuaian beras sintetis' }); await expect(row).toContainText('Beras'); await expect(row.getByLabel(/Kategori rekonsiliasi/)).toHaveValue('infak')
    const summary = await fetch(`${process.env.CONTACT_API_URL}/rpc/rekonsiliasi_summary_v1`, { method: 'POST', headers: { authorization: `Bearer ${process.env.CONTACT_API_JWT}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_year: '00000000-0000-4000-8000-000000000203' }) }); expect(summary.ok).toBeTruthy(); const totals = await summary.json()
    expect(totals).toEqual(expect.arrayContaining([expect.objectContaining({ kategori: 'zakat_fitrah', jenis: 'uang', jumlah: -1234 }), expect.objectContaining({ kategori: 'infak', jenis: 'beras', jumlah: -2 })]))
    const balances = await fetch(`${process.env.CONTACT_API_URL}/account_ledger_balances_v1?account_id=eq.00000000-0000-4000-8000-000000000221&select=saldo_hitung_rp&order=entry_date.desc,effective_at.desc,created_at.desc,id.desc&limit=1`, { headers: { authorization: `Bearer ${process.env.CONTACT_API_JWT}` } }); expect(balances.ok).toBeTruthy(); const latest = (await balances.json())[0].saldo_hitung_rp
    await page.goto('/accounts'); const account = page.getByRole('row').filter({ hasText: 'KAS' }); await account.getByRole('button', { name: 'Ledger' }).click(); await expect(account).toContainText(new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(latest))
  } finally { if (context) await context.close(); await fixture.cleanup() }
})
