import { test, expect } from '@playwright/test'
import { task3Fixture } from '../local-supabase.mjs'
import XLSX from 'xlsx'
import { randomUUID } from 'node:crypto'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan API dan database sintetis sementara.')
test('impor CSV meninjau kandidat dan melanjutkan kontak yang sudah dibuat', async ({ browser }) => {
  const fixture = await task3Fixture(); let context
  try {
    const admin = await fixture.authUser('admin'); context = await browser.newContext(); const page = await context.newPage(); const bridge = []
    await page.route(url => url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname), async route => {
      const request = route.request(); const endpoint = request.url().split('/').pop()
      if (endpoint === 'zakat_import_contact_row_v1') bridge.push(JSON.parse(request.postData() || '{}'))
      const response = await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: request.postData() || '{}' })
      if (endpoint === 'zakat_import_contact_row_v1' && bridge.length === 2 && response.ok) { await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Gangguan sementara' }) }); return }
      await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() })
    })
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/data-master/warga'); await page.getByRole('button', { name: 'Import CSV/Excel' }).click()
    const dialog = page.getByRole('dialog', { name: 'Impor Warga dari CSV/Excel' }); await dialog.locator('input[type=file]').setInputFiles({ name: 'uji.csv', mimeType: 'text/csv', buffer: Buffer.from('nama_kk,alamat\nOrang Sintetis,Alamat sintetis\nIndividu CSV,Alamat CSV\n,Alamat kosong\n') })
    await expect(dialog.getByText('1 tidak valid', { exact: false })).toBeVisible(); const first = dialog.getByLabel('Keputusan 1'); await first.click(); await expect(page.getByRole('option')).toHaveCount(3); await page.getByRole('option', { name: /Pakai.*00000000-0000-4000-8000-000000000202/ }).click()
    await dialog.getByRole('button', { name: 'Simpan baris ini' }).click(); await expect(dialog.getByRole('status')).toContainText('Berhasil memakai Kontak')
    await dialog.getByLabel('Keputusan 2').click(); await page.getByRole('option', { name: 'Buat Kontak individu baru' }).click(); await dialog.getByRole('button', { name: 'Simpan baris ini' }).click(); await expect(dialog.getByRole('alert').filter({ hasText: 'Gangguan sementara' })).toBeVisible(); await expect(dialog.getByText(/Hasil baris belum diketahui/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Tutup', exact: true }).first().click(); await page.reload(); await page.getByRole('button', { name: 'Import CSV/Excel' }).click(); await expect(dialog.getByText(/Hasil baris belum diketahui/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Coba lagi baris ini' }).click(); await expect(dialog.getByRole('status')).toHaveCount(2); expect(bridge[1]).toEqual(bridge[2])
  } finally { if (context) await context.close(); await fixture.cleanup() }
})

test('impor Excel memvalidasi baris dan membuat Kontak tanpa alamat', async ({ browser }) => {
  const fixture = await task3Fixture(); let context
  try {
    const admin = await fixture.authUser('admin'); context = await browser.newContext(); const page = await context.newPage()
    await page.route(url => url.pathname.includes('/rest/v1/rpc/') && /\/(contact_|zakat_)/.test(url.pathname), async route => {
      const request = route.request(); const endpoint = request.url().split('/').pop()
      const response = await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: request.postData() || '{}' })
      await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() })
    })
    const name = `Excel Sintetis ${randomUUID().slice(0, 8)}`
    const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ nama_kk: name, alamat: '', no_telp: '081234', jenis_kelamin: 'p' }, { nama_kk: '', alamat: 'Tanpa nama' }]), 'Kontak')
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/data-master/warga'); await page.getByRole('button', { name: 'Import CSV/Excel' }).click(); const dialog = page.getByRole('dialog', { name: 'Impor Warga dari CSV/Excel' })
    await dialog.locator('input[type=file]').setInputFiles({ name: 'uji.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) })
    await expect(dialog.getByText('1 tidak valid', { exact: false })).toBeVisible(); await dialog.getByLabel('Keputusan 1').click(); await page.getByRole('option', { name: 'Buat Kontak individu baru' }).click(); await dialog.getByRole('button', { name: 'Simpan baris ini' }).click(); await expect(dialog.getByRole('status')).toContainText('Berhasil memakai Kontak')
    const result=await fetch(`${process.env.CONTACT_API_URL}/rpc/contact_list_v1`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.CONTACT_API_JWT}`},body:JSON.stringify({p_search:name,p_page:1,p_page_size:10})}); const data=await result.json(); expect(data.total).toBe(1); expect(data.data[0].address).toBeNull()
  } finally { if (context) await context.close(); await fixture.cleanup() }
})
