import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Dijalankan oleh contact-migration-local.mjs dengan API dan database sintetis sementara.')
for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`browser menggunakan API Kontak sebenarnya ${viewport.width}`, async ({ browser }) => {
    const f = await task3Fixture(); let context
    try {
      const admin = await f.authUser('admin'); const name = `Kontak UI ${randomUUID()}`
      context = await browser.newContext({ viewport }); const page = await context.newPage()
      await page.route(url => url.pathname.includes('/rest/v1/rpc/') && (url.pathname.split('/').pop().startsWith('contact_') || ['loan_confirm_individual', 'person_confirm_household'].includes(url.pathname.split('/').pop())), async route => {
        const endpoint = route.request().url().split('/').pop()
        const response = await fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: route.request().postData() || '{}' })
        await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() })
      })
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto('/data-master/warga'); await expect(page).toHaveURL(/\/data-master\/kontak$/)
      await expect(page.getByRole('row')).toHaveCount(21)
      await expect(page.getByRole('row').filter({ hasText: 'ZZZ Kontak Halaman Akhir' })).toHaveCount(0)
      await page.getByLabel('Cari nama, telepon, atau ID').fill('ZZZ Kontak Halaman Akhir'); await expect(page.getByRole('row').filter({ hasText: 'ZZZ Kontak Halaman Akhir' })).toBeVisible(); await page.getByLabel('Cari nama, telepon, atau ID').fill('')
      await page.getByRole('button', { name: 'Tambah Kontak', exact: true }).click()
      const editor = page.getByRole('dialog', { name: 'Tambah Kontak' }); await editor.getByLabel('Nama lengkap').fill(name); await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click()
      await expect(page.getByRole('heading', { name })).toBeVisible()
      await page.reload(); await expect(page.getByRole('heading', { name })).toBeVisible()
      await page.getByRole('button', { name: 'Ubah identitas' }).click(); const edit = page.getByRole('dialog', { name: 'Ubah Kontak' }); await edit.getByLabel('Alamat', { exact: true }).fill('Alamat sintetik'); await edit.getByLabel('Alasan perubahan').fill('Memperbarui alamat')
      const id = new URL(page.url()).searchParams.get('contact')
      const concurrent = await fetch(`${process.env.CONTACT_API_URL}/rpc/contact_update_v1`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: JSON.stringify({ p_request: randomUUID(), p_id: id, p_expected_version: 1, p_data: { phone: '081234' }, p_reason: 'Uji petugas lain' }) })
      expect(concurrent.ok).toBeTruthy()
      await edit.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(edit.getByText('Input Anda tetap tersimpan di formulir.')).toBeVisible(); await expect(edit.getByLabel('Alamat', { exact: true })).toHaveValue('Alamat sintetik'); await edit.getByRole('button', { name: 'Gunakan versi terbaru untuk meninjau' }).click(); await edit.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(page.getByText('Alamat sintetik', { exact: false }).first()).toBeVisible(); await expect(page.getByText('081234', { exact: false }).first()).toBeVisible()
      const auditItem = page.locator('li').filter({ hasText: 'Memperbarui alamat' }); await expect(auditItem).toBeVisible(); await auditItem.getByText('Nilai sebelum dan sesudah').click(); await expect(auditItem.locator('pre')).toContainText('Alamat sintetik')
      await page.getByRole('button', { name: 'Pilih anggota keluarga' }).click(); const familyPicker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await familyPicker.getByRole('button', { name: 'Tambah Kontak' }).click(); const inlineEditor = page.getByRole('dialog', { name: 'Tambah Kontak' }); await inlineEditor.getByLabel('Nama lengkap').fill(`Anggota UI ${randomUUID()}`); await expect(inlineEditor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await inlineEditor.getByRole('button', { name: 'Simpan', exact: true }).click(); await page.getByLabel('Alasan', { exact: true }).fill('Hubungan diverifikasi'); await page.getByRole('button', { name: 'Tambahkan hubungan' }).click(); await page.getByRole('button', { name: 'Nonaktifkan hubungan' }).click(); const familyDialog = page.getByRole('dialog', { name: 'Nonaktifkan hubungan' }); await familyDialog.getByLabel('Alasan').fill('Uji perubahan'); await familyDialog.getByRole('button', { name: 'Konfirmasi' }).click(); await expect(page.getByRole('button', { name: 'Aktifkan hubungan' })).toBeVisible()
      await page.getByRole('button', { name: 'Nonaktifkan', exact: true }).click(); const status = page.getByRole('dialog', { name: 'Nonaktifkan Kontak' }); await status.getByLabel('Alasan').fill('Uji status'); await status.getByRole('button', { name: 'Konfirmasi' }).click(); await expect(page.getByRole('button', { name: 'Aktifkan', exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await page.getByLabel('Cari nama, telepon, atau ID').fill(name); await expect(page.getByRole('row').filter({ hasText: name })).toBeVisible()
      await page.getByRole('button', { name: 'Pemeriksaan data lama' }).click()
      const individual = `Individu UI ${viewport.width}`
      await page.locator('div.rounded-md.border').filter({ hasText: individual }).getByRole('button', { name: 'Tinjau' }).click(); const individualReview = page.getByRole('dialog', { name: 'Tinjau data sumber' }); await individualReview.getByLabel('Alasan keputusan').fill('Individu diverifikasi'); await individualReview.getByRole('button', { name: 'Konfirmasi individu' }).click(); await expect(individualReview).toBeHidden()
      const household = `Keluarga UI ${viewport.width}`
      await page.locator('div.rounded-md.border').filter({ hasText: household }).getByRole('button', { name: 'Tinjau' }).click()
      const review = page.getByRole('dialog', { name: 'Tinjau data sumber' }); await review.getByLabel('Alasan keputusan').fill('Rumah tangga diverifikasi'); await review.getByRole('button', { name: 'Tinjau rumah tangga' }).click(); await expect(review).toBeHidden()
      await page.getByLabel('Status sumber').click(); await page.getByRole('option', { name: 'Perlu keputusan' }).click()
      await page.locator('div.rounded-md.border').filter({ hasText: household }).getByRole('button', { name: 'Tinjau' }).click(); await review.getByLabel('Alasan keputusan').fill('Anggota diverifikasi'); await review.getByRole('button', { name: 'Pilih Kontak' }).click()
      const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await picker.getByRole('button', { name: /Orang Sintetis/ }).click(); await review.getByRole('button', { name: 'Hubungkan anggota' }).click(); await expect(review).toBeHidden()
    } finally { if (context) await context.close(); await f.cleanup() }
  })
}
