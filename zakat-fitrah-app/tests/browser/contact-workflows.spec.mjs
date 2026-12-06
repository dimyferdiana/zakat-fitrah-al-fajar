import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'

// UI tests use real login and mocked contact RPC; task 2 tests exercise actual API/RLS.
async function mockContacts(page, { failFirstCreate = false } = {}) {
  const rows = [{ id: randomUUID(), full_name: 'Amin Lama', address: 'Jalan Satu', phone: '0811', active: true, version: 1, rt: null, rw: null, nik: null, gender: null, birth_date: null, notes: null }]
  const relations = []
  let failedRequest = null
  const sources = [{ id: randomUUID(), nama_kk: 'Keluarga Lama', nama_lengkap: null, jenis_identitas: 'rumah_tangga', identitas_terverifikasi: false, aktif: true, source_version: 'versi-1', status: 'unreviewed', mapping_id: null, contact_id: null }]
  await page.route('**/rest/v1/rpc/contact_*', async route => {
    const name = route.request().url().split('/').pop().split('?')[0]
    const args = route.request().postDataJSON() || {}
    let data = null
    if (name === 'contact_list_v1') {
      const search = (args.p_search || '').toLowerCase()
      const list = rows.filter(row => (!search || `${row.full_name} ${row.phone} ${row.id}`.toLowerCase().includes(search)) && (args.p_active == null || args.p_active === row.active))
      data = { total: list.length, data: list.slice((args.p_page - 1) * args.p_page_size, args.p_page * args.p_page_size) }
    } else if (name === 'contact_candidates_v1') data = rows.filter(row => row.full_name.toLowerCase() === args.p_name.toLowerCase())
    else if (name === 'contact_get_v1') data = rows.find(row => row.id === args.p_id)
    else if (name === 'contact_create_v1') {
      if (failFirstCreate && !failedRequest) { failedRequest = args.p_request; return route.fulfill({ status: 503, json: { message: 'Gangguan sementara' } }) }
      if (failedRequest && failedRequest !== args.p_request) return route.fulfill({ status: 409, json: { message: 'REQUEST_MISMATCH' } })
      data = { ...args.p_data, id: randomUUID(), active: true, version: 1 }; rows.push(data)
    }
    else if (name === 'contact_update_v1') { const row = rows.find(item => item.id === args.p_id); if (row.version !== args.p_expected_version) return route.fulfill({ status: 400, json: { message: 'VERSION_CONFLICT' } }); Object.assign(row, args.p_data, { version: row.version + 1 }); data = row }
    else if (name === 'contact_set_active_v1') { const row = rows.find(item => item.id === args.p_id); Object.assign(row, { active: args.p_active, version: row.version + 1 }); data = row }
    else if (name === 'contact_family_list_v1') data = relations.filter(item => item.contact_id === args.p_id || item.related_contact_id === args.p_id)
    else if (name === 'contact_family_create_v1') { data = { id: randomUUID(), contact_id: args.p_contact, related_contact_id: args.p_related, relationship: args.p_relationship, responsible_contact_id: args.p_responsible, active: true, version: 1 }; relations.push(data) }
    else if (name === 'contact_family_status_v1') { const item = relations.find(row => row.id === args.p_id); Object.assign(item, { active: args.p_active, version: item.version + 1 }); data = item }
    else if (name === 'contact_audit_list_v1') data = []
    else if (name === 'contact_status_impact_v1') data = { family: 0, legacy_sources: 0, mustahik: 0, zakat: 0, qurban_shares: 0, loan_customers: 0, linked_accounts: 0, note: '' }
    else if (name === 'contact_source_queue_v1') { const list = sources.filter(item => !args.p_status || item.status === args.p_status); data = { total: list.length, data: list } }
    else if (name === 'contact_source_version_v1') data = 'versi-1'
    else if (name === 'contact_review_source_v1') { const item = sources.find(source => source.id === args.p_source); item.status = 'needs_decision'; item.mapping_id = randomUUID(); data = item }
    else if (name === 'contact_source_member_v1') data = { contact_id: args.p_contact }
    else return route.fulfill({ status: 500, json: { message: `RPC mock missing: ${name}` } })
    return route.fulfill({ status: 200, json: data })
  })
}
for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`kontak navigation, editor, status, family and review ${viewport.width}`, async ({ browser }) => {
    const f = await task3Fixture(); let context
    try {
      const admin = await f.authUser('admin')
      context = await browser.newContext({ viewport }); const page = await context.newPage(); await mockContacts(page)
      await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto('/data-master/warga?q=Amin'); await expect(page).toHaveURL(/\/data-master\/kontak\?q=Amin/); await expect(page.getByRole('heading', { name: 'Kontak', exact: true, level: 2 })).toBeVisible()
      if (viewport.width > 1000) await expect(page.locator('a[href="/data-master/kontak"]')).toHaveAttribute('aria-current', 'page')
      await page.getByRole('button', { name: 'Rincian' }).first().click(); await expect(page.getByRole('heading', { name: 'Amin Lama' })).toBeVisible(); await page.goBack(); await expect(page.getByLabel('Cari nama, telepon, atau ID')).toHaveValue('Amin'); await page.goForward(); await expect(page.getByRole('heading', { name: 'Amin Lama' })).toBeVisible(); await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await expect(page.getByLabel('Cari nama, telepon, atau ID')).toHaveValue('Amin'); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
      await page.getByLabel('Cari nama, telepon, atau ID').fill('0811'); await expect(page.getByRole('row').filter({ hasText: 'Amin Lama' })).toBeVisible(); expect(new URL(page.url()).search).not.toContain('0811'); await page.getByLabel('Cari nama, telepon, atau ID').fill(''); await page.getByRole('button', { name: 'Tambah Kontak', exact: true }).click(); const duplicate = page.getByRole('dialog', { name: 'Tambah Kontak' }); await duplicate.getByLabel('Nama lengkap').fill('Amin Lama'); await expect(duplicate.getByText('Pilih kontak yang sudah ada, atau buat individu berbeda dengan alasan.')).toBeVisible(); await duplicate.getByRole('button', { name: 'Gunakan', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Amin Lama' })).toBeVisible(); await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await page.getByRole('button', { name: 'Tambah Kontak', exact: true }).click()
      const editor = page.getByRole('dialog', { name: 'Tambah Kontak' }); await editor.getByLabel('Nama lengkap').fill('Budi Baru'); await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Budi Baru' })).toBeVisible()
      await page.getByRole('button', { name: 'Ubah identitas' }).click(); const edit = page.getByRole('dialog', { name: 'Ubah Kontak' }); await edit.getByLabel('Alamat', { exact: true }).fill('Alamat baru'); await page.evaluate(() => window.history.back()); await expect(page.getByRole('alertdialog')).toBeVisible(); await page.getByRole('button', { name: 'Lanjutkan mengedit' }).click(); await expect(edit.getByLabel('Alamat', { exact: true })).toHaveValue('Alamat baru'); await edit.getByLabel('Alasan perubahan').fill('Koreksi'); await edit.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(page.getByText('Alamat baru', { exact: false }).first()).toBeVisible()
      await page.getByRole('button', { name: 'Pilih anggota keluarga' }).click(); const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByLabel('Cari Kontak').fill('Amin'); await expect(picker.getByRole('button', { name: /Amin Lama/ })).toBeVisible(); await picker.getByLabel('Cari Kontak').press('Tab'); await expect(picker.getByRole('button', { name: /Amin Lama/ })).toBeFocused(); await page.keyboard.press('Enter'); await page.getByLabel('Alasan', { exact: true }).fill('Anggota keluarga'); await page.evaluate(() => window.history.back()); await expect(page.getByRole('alertdialog', { name: 'Buang perubahan keluarga?' })).toBeVisible(); await page.getByRole('button', { name: 'Lanjutkan mengedit' }).click(); await page.getByRole('button', { name: 'Tambahkan hubungan' }).click(); await expect(page.getByText(/Amin Lama.*keluarga/).first()).toBeVisible(); await page.getByRole('button', { name: 'Nonaktifkan hubungan' }).click(); const relation = page.getByRole('dialog', { name: 'Nonaktifkan hubungan' }); await relation.getByLabel('Alasan').fill('Perubahan keluarga'); await relation.getByRole('button', { name: 'Konfirmasi' }).click(); await expect(page.getByRole('button', { name: 'Aktifkan hubungan' })).toBeVisible()
      await page.getByRole('button', { name: 'Nonaktifkan', exact: true }).click(); const status = page.getByRole('dialog', { name: 'Nonaktifkan Kontak' }); await status.getByLabel('Alasan').fill('Tidak aktif'); await status.getByRole('button', { name: 'Konfirmasi' }).click(); await expect(page.getByRole('button', { name: 'Aktifkan', exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await page.getByRole('button', { name: 'Pemeriksaan data lama' }).click(); await expect(page.getByText('Keluarga Lama', { exact: false })).toBeVisible(); await page.getByRole('button', { name: 'Tinjau', exact: true }).click(); const review = page.getByRole('dialog', { name: 'Tinjau data sumber' }); await review.getByLabel('Alasan keputusan').fill('Rumah tangga'); await page.evaluate(() => window.history.back()); await expect(page.getByRole('alertdialog', { name: 'Buang keputusan yang belum disimpan?' })).toBeVisible(); await page.getByRole('button', { name: 'Lanjutkan mengedit' }).click(); await review.getByRole('button', { name: 'Tinjau rumah tangga' }).click(); await expect(review).toBeHidden()
    } finally { if (context) await context.close(); await f.cleanup() }
  })
}
test('viewer tidak membuka direktori Kontak', async ({ browser }) => {
  const f = await task3Fixture(); let context
  try { const viewer = await f.authUser('viewer'); context = await browser.newContext(); const page = await context.newPage(); await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(viewer.email); await page.getByLabel('Password', { exact: true }).fill(viewer.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/); await page.goto('/data-master/kontak'); await expect(page.getByRole('heading', { name: 'Akses Ditolak' })).toBeVisible() } finally { if (context) await context.close(); await f.cleanup() }
})

test('input dan request dipertahankan saat penyimpanan gagal lalu diulang', async ({ browser }) => {
  const f = await task3Fixture(); let context
  try {
    const admin = await f.authUser('admin'); context = await browser.newContext(); const page = await context.newPage(); await mockContacts(page, { failFirstCreate: true })
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/data-master/kontak'); await page.getByRole('button', { name: 'Tambah Kontak', exact: true }).click(); const editor = page.getByRole('dialog', { name: 'Tambah Kontak' })
    await editor.getByLabel('Nama lengkap').fill('Retry UI'); await editor.getByLabel('Alamat', { exact: true }).fill('Alamat tetap'); await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(editor.getByRole('alert').filter({ hasText: 'Gangguan sementara' })).toBeVisible(); await expect(editor.getByText(/Hasil penyimpanan Kontak belum diketahui/)).toBeVisible(); await expect(editor.getByLabel('Alamat', { exact: true })).toHaveValue('Alamat tetap'); await editor.getByRole('button', { name: 'Coba lagi', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Retry UI' })).toBeVisible()
  } finally { if (context) await context.close(); await f.cleanup() }
})

test('petugas dapat membuka Kontak dan membuat individu berbeda bernama sama', async ({ browser }) => {
  const f = await task3Fixture(); let context
  try {
    const staff = await f.authUser('petugas'); context = await browser.newContext(); const page = await context.newPage(); await mockContacts(page)
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(staff.email); await page.getByLabel('Password', { exact: true }).fill(staff.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/data-master/kontak'); await page.getByRole('button', { name: 'Tambah Kontak', exact: true }).click(); const editor = page.getByRole('dialog', { name: 'Tambah Kontak' })
    await editor.getByLabel('Nama lengkap').fill('Amin Lama'); await expect(editor.getByLabel('Alasan individu berbeda')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(editor.getByText('Isi alasan membuat individu berbeda.')).toBeVisible(); await expect(editor.getByLabel('Alasan individu berbeda')).toBeFocused(); await editor.getByLabel('Alasan individu berbeda').fill('Individu berbeda'); await editor.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Amin Lama' })).toBeVisible(); await page.getByRole('button', { name: 'Kembali', exact: true }).click(); await expect(page.getByRole('row').filter({ hasText: 'Amin Lama' })).toHaveCount(2)
  } finally { if (context) await context.close(); await f.cleanup() }
})

test('nasabah tidak dapat membuka direktori Kontak', async ({ browser }) => {
  const f = await task3Fixture(); let context
  try {
    const person = await f.person('Nasabah Kontak Sintetis'); const customer = await f.authUser(); await f.customer(customer.id, person)
    context = await browser.newContext(); const page = await context.newPage(); await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(customer.email); await page.getByLabel('Password', { exact: true }).fill(customer.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/portal-pinjaman$/); await page.goto('/data-master/kontak'); await expect(page).toHaveURL(/\/portal-pinjaman$/); await expect(page.getByRole('heading', { name: 'Kontak', exact: true })).toHaveCount(0)
  } finally { if (context) await context.close(); await f.cleanup() }
})
