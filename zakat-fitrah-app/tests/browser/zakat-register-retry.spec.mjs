import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan database sintetis sementara.')
for (const [path, title, rpc] of [['/muzakki', 'Tambah Muzakki', 'zakat_register_muzakki_v1'], ['/mustahik', 'Tambah Mustahik', 'zakat_register_mustahik_v1']]) {
  test(`pembuatan Kontak dan ${title} aman saat respons terputus`, async ({ browser }) => {
    const f = await task3Fixture(); let context
    try {
      const admin = await f.authUser('admin'); context = await browser.newContext(); const page = await context.newPage()
      const attempts = { contact_create_v1: [], [rpc]: [] }; const results = {}
      await page.route(url => (url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname)) || ['/rest/v1/mustahik','/rest/v1/kategori_mustahik'].includes(url.pathname), async route => {
        const request = route.request(); const url = new URL(request.url()); const endpoint = url.pathname.split('/').pop()
        if (attempts[endpoint]) attempts[endpoint].push(request.postDataJSON())
        const destination = `${process.env.CONTACT_API_URL}${url.pathname.replace('/rest/v1','')}${url.search}`
        const headers = { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }; if (request.headers().prefer) headers.prefer = request.headers().prefer
        const response = await fetch(destination, { method: request.method(), headers, ...(request.postData() ? { body: request.postData() } : {}) }); const body = await response.text()
        if (attempts[endpoint]?.length === 1 && response.ok) { results[endpoint] = JSON.parse(body); return route.fulfill({ status: 503, json: { message: 'Respons terputus' } }) }
        const outgoing = { 'content-type': 'application/json' }; if (response.headers.get('content-range')) outgoing['content-range'] = response.headers.get('content-range')
        await route.fulfill({ status: response.status, headers: outgoing, body })
      })
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto(path); await page.getByRole('button', { name: title }).first().click(); const dialog = page.getByRole('dialog', { name: title })
      await dialog.getByRole('button', { name: 'Pilih Kontak' }).click(); await page.getByRole('dialog', { name: 'Pilih Kontak' }).getByRole('button', { name: 'Tambah Kontak' }).click()
      const editor = page.getByRole('dialog', { name: 'Tambah Kontak' }); const name = `Retry Sintetis ${randomUUID().slice(0, 8)}`; await editor.getByLabel('Nama lengkap').fill(name)
      await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click()
      await expect(editor.getByText(/Hasil penyimpanan Kontak belum diketahui/)).toBeVisible(); await expect(editor.getByLabel('Nama lengkap')).toBeDisabled(); await editor.getByRole('button', { name: 'Coba lagi', exact: true }).click()
      await expect(dialog.getByText(name)).toBeVisible(); expect(attempts.contact_create_v1).toHaveLength(2); expect(attempts.contact_create_v1[0]).toEqual(attempts.contact_create_v1[1])
      if (rpc === 'zakat_register_mustahik_v1') { await expect(dialog.getByText('Belum ada hubungan mustahik untuk Kontak ini.')).toBeVisible(); await dialog.getByLabel('Kategori mustahik').click(); await page.getByRole('option', { name: 'Fakir Sintetis' }).click() }
      await dialog.getByRole('button', { name: rpc === 'zakat_register_muzakki_v1' ? 'Daftarkan Muzakki' : 'Simpan hubungan' }).click()
      await expect(dialog.getByText(/Hasil pendaftaran belum diketahui/)).toBeVisible(); await dialog.getByRole('button', { name: 'Coba lagi', exact: true }).click(); await expect(dialog).toBeHidden()
      expect(attempts[rpc]).toHaveLength(2); expect(attempts[rpc][0]).toEqual(attempts[rpc][1]); expect(attempts[rpc][0].p_contact).toBe(results.contact_create_v1.id)
    } finally { if (context) await context.close(); await f.cleanup() }
  })
}
