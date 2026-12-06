import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`mustahik memakai hubungan Kontak yang sama pada kedua halaman ${viewport.width}`, async ({ browser }) => {
    const f = await task3Fixture(); let context
    try {
      const admin = await f.authUser('admin'); context = await browser.newContext({ viewport }); const page = await context.newPage()
      await page.route(url => url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname) || ['/rest/v1/mustahik','/rest/v1/kategori_mustahik','/rest/v1/distribusi_zakat','/rest/v1/zakat_document_versions'].includes(url.pathname), async route => {
        const original = new URL(route.request().url()); const target = `${process.env.CONTACT_API_URL}${original.pathname.replace('/rest/v1','')}${original.search}`
        const requestHeaders = route.request().headers(); const headers = { authorization: `Bearer ${process.env.CONTACT_API_JWT}`, 'content-type': 'application/json' }
        for (const name of ['prefer','range','range-unit','accept']) if (requestHeaders[name]) headers[name] = requestHeaders[name]
        const response = await fetch(target, { method: route.request().method(), headers, ...(route.request().postData() ? { body: route.request().postData() } : {}) })
        const outgoing = { 'content-type': response.headers.get('content-type') || 'application/json' }
        if (response.headers.get('content-range')) outgoing['content-range'] = response.headers.get('content-range')
        await route.fulfill({ status: response.status, headers: outgoing, body: await response.text() })
      })
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto('/mustahik'); await page.getByRole('button', { name: 'Tambah Mustahik' }).click()
      const dialog = page.getByRole('dialog', { name: 'Tambah Mustahik' }); await dialog.getByRole('button', { name: 'Pilih Kontak' }).click(); const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await picker.getByRole('button', { name: /Orang Sintetis/ }).click()
      const existing = dialog.getByRole('button', { name: /Sudah terhubung/ })
      await expect(dialog.getByText(/Belum ada hubungan mustahik|Pilih data yang sudah ada/)).toBeVisible()
      if (await existing.count()) await existing.click()
      else { await dialog.getByLabel('Kategori mustahik').click(); await page.getByRole('option', { name: 'Fakir Sintetis' }).click(); await dialog.getByLabel('Jumlah anggota').fill('3') }
      await dialog.getByRole('button', { name: 'Simpan hubungan' }).click(); await expect(dialog).toBeHidden()
      await expect(page.getByRole('row').filter({ hasText: 'Orang Sintetis' })).toContainText('Terhubung ke Kontak')
      await page.getByRole('row').filter({ hasText: 'Orang Sintetis' }).getByTitle('Lihat Riwayat').click()
      await expect(page.getByRole('dialog', { name: 'Riwayat Distribusi' })).toContainText('5 kg beras')
      const history = page.getByRole('dialog', { name: 'Riwayat Distribusi' })
      await expect(history.getByText(/Distribusi · Dicatat/).first()).toBeVisible()
      await history.getByText(/Distribusi · Dicatat/).first().click()
      await expect(history).toContainText('Identitas tercatat: Orang Sintetis')
      await page.keyboard.press('Escape')
      await page.getByPlaceholder('Cari nama atau alamat...').fill('Orang Sintetis'); await page.getByRole('row').filter({ hasText: 'Orang Sintetis' }).getByTitle('Edit', { exact: true }).click()
      await page.getByRole('link', { name: 'Buka Kontak' }).click(); await expect(page).toHaveURL(/data-master\/kontak/); await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await expect(page.getByPlaceholder('Cari nama atau alamat...')).toHaveValue('Orang Sintetis')
      await page.goto('/data-master/mustahik'); await expect(page.getByRole('row').filter({ hasText: 'Orang Sintetis' })).toContainText('Terhubung ke Kontak')
      await page.getByRole('button', { name: 'Riwayat Orang Sintetis' }).click()
      await expect(page.getByRole('dialog', { name: 'Riwayat Distribusi' })).toContainText('5 kg beras')
      await page.keyboard.press('Escape')
      await page.getByPlaceholder('Cari nama atau alamat...').fill('Orang Sintetis'); await page.getByRole('button', { name: 'Edit Orang Sintetis' }).click(); await page.getByRole('link', { name: 'Buka Kontak' }).click(); await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await expect(page.getByPlaceholder('Cari nama atau alamat...')).toHaveValue('Orang Sintetis')
      const result = await fetch(`${process.env.CONTACT_API_URL}/rpc/zakat_mustahik_candidates_v1`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: JSON.stringify({ p_contact: '00000000-0000-4000-8000-000000000202' }) })
      expect(result.ok).toBeTruthy(); expect(await result.json()).toHaveLength(1)
    } finally { if (context) await context.close(); await f.cleanup() }
  })
}

for (const path of ['/mustahik', '/data-master/mustahik']) {
  test(`kesalahan daftar mustahik dapat dicoba lagi di ${path}`, async ({ browser }) => {
    const f = await task3Fixture(); let context
    try {
      const admin = await f.authUser('admin'); context = await browser.newContext(); const page = await context.newPage()
      let failures = 0
      await page.route('**/rest/v1/mustahik?*', async route => {
        if (failures++ < 2) return route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"unavailable"}' })
        const original = new URL(route.request().url())
        const headers = { authorization: `Bearer ${process.env.CONTACT_API_JWT}`, accept: route.request().headers().accept || 'application/json' }
        if (route.request().headers().prefer) headers.prefer = route.request().headers().prefer
        const response = await fetch(`${process.env.CONTACT_API_URL}/mustahik${original.search}`, { headers })
        const outgoing = { 'content-type': 'application/json' }
        if (response.headers.get('content-range')) outgoing['content-range'] = response.headers.get('content-range')
        await route.fulfill({ status: response.status, headers: outgoing, body: await response.text() })
      })
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto(path)
      await expect(page.getByRole('alert').filter({ hasText: 'Daftar mustahik belum dapat dimuat' })).toBeVisible()
      await page.getByRole('button', { name: 'Coba lagi' }).click()
      await expect(page.getByRole('row').filter({ hasText: 'Orang Sintetis' })).toBeVisible()
    } finally { if (context) await context.close(); await f.cleanup() }
  })
}
