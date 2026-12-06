import { test, expect } from '@playwright/test'

test('mode demo menggunakan Kontak untuk pemasukan dan transaksi massal', async ({ page }) => {
  await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill('admin@masjid.com'); await page.getByLabel('Password', { exact: true }).fill('admin123'); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
  await page.goto('/penerimaan-uang'); await page.getByRole('button', { name: 'Tambah Penerimaan' }).first().click()
  const form = page.getByRole('dialog', { name: 'Tambah Pemasukan Uang' }); await form.getByRole('combobox').nth(1).click(); await page.getByRole('option', { name: 'Zakat Fitrah (Uang)', exact: true }).click()
  await form.locator('input[type=number]').last().fill('45000'); await form.getByRole('button', { name: 'Pilih atau tambah Kontak' }).click(); const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByRole('button', { name: 'Tambah Kontak' }).click()
  const editor = page.getByRole('dialog', { name: 'Tambah Kontak' }); await editor.getByLabel('Nama lengkap').fill('Penerimaan Demo Baru'); await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(form.getByText(/Penerimaan Demo Baru/)).toBeVisible(); await form.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(form).toBeHidden(); await expect(page.getByRole('row').filter({ hasText: 'Penerimaan Demo Baru' })).toBeVisible()
  await page.getByRole('button', { name: 'Mode Bulk', exact: true }).click(); await page.getByRole('button', { name: 'Tambah Kontak', exact: true }).click(); await picker.getByLabel('Cari Kontak').fill('Penerimaan Demo Baru'); await picker.getByRole('button', { name: /Penerimaan Demo Baru/ }).click()
  await page.getByRole('row').filter({ hasText: 'Penerimaan Demo Baru' }).locator('input').nth(1).fill('45000'); await page.getByRole('button', { name: 'Simpan & Cetak Resi' }).click(); await expect(page.getByText(/Berhasil menyimpan 1 muzakki/)).toBeVisible()
})

test('mode demo menghubungkan mustahik lama secara eksplisit', async ({ page }) => {
  await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill('admin@masjid.com'); await page.getByLabel('Password', { exact: true }).fill('admin123'); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
  await page.goto('/mustahik'); await page.getByPlaceholder('Cari nama atau alamat...').fill('Keluarga Darko')
  const row = page.getByRole('row').filter({ hasText: 'Keluarga Darko' }); await expect(row).toContainText('Data lama belum terhubung'); await row.getByRole('button', { name: 'Hubungkan Kontak' }).click()
  const form = page.getByRole('dialog', { name: 'Hubungkan Mustahik' }); await form.getByRole('button', { name: 'Pilih Kontak' }).click(); const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByRole('button', { name: 'Tambah Kontak' }).click()
  const editor = page.getByRole('dialog', { name: 'Tambah Kontak' }); await editor.getByLabel('Nama lengkap').fill('Darko Demo Individu'); await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click(); await form.getByRole('button', { name: 'Simpan hubungan' }).click(); await expect(form).toBeHidden()
  await page.getByPlaceholder('Cari nama atau alamat...').fill('Darko Demo Individu'); await expect(page.getByRole('row').filter({ hasText: 'Darko Demo Individu' })).toContainText('Terhubung ke Kontak')
  await page.getByRole('link', { name: 'Distribusi Zakat' }).click(); await page.getByRole('button', { name: 'Tambah Distribusi' }).click()
  const distribution = page.getByRole('dialog', { name: 'Tambah Distribusi Zakat' }); await distribution.getByRole('combobox').first().click(); await page.getByRole('option', { name: /Darko Demo Individu/ }).click(); await distribution.locator('input[type=number]').fill('1'); await distribution.getByRole('button', { name: 'Simpan' }).click(); await expect(distribution).toBeHidden(); await expect(page.getByRole('row').filter({ hasText: 'Darko Demo Individu' })).toBeVisible()
})

test('impor demo membuat Kontak dan hubungan lokal', async ({ page }) => {
  await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill('admin@masjid.com'); await page.getByLabel('Password', { exact: true }).fill('admin123'); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
  await page.goto('/data-master/kontak'); await page.getByRole('button', { name: 'Import CSV/Excel' }).click(); const dialog = page.getByRole('dialog', { name: 'Impor Warga dari CSV/Excel' })
  await dialog.locator('input[type=file]').setInputFiles({ name: 'demo.csv', mimeType: 'text/csv', buffer: Buffer.from('nama_kk,alamat\nImpor Demo Individu,Alamat demo\n') }); await dialog.getByLabel('Keputusan 1').selectOption('create'); await dialog.getByRole('button', { name: 'Simpan baris ini' }).click(); await expect(dialog.getByRole('status')).toContainText('Berhasil memakai Kontak')
  await dialog.getByRole('button', { name: 'Tutup', exact: true }).first().click(); await page.getByLabel('Cari nama, telepon, atau ID').fill('Impor Demo Individu'); await expect(page.getByRole('row').filter({ hasText: 'Impor Demo Individu' })).toBeVisible()
})
