import { test, expect } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
import { task3Fixture } from '../local-supabase.mjs'

test.skip(!process.env.CONTACT_API_URL || !process.env.CONTACT_API_JWT, 'Memerlukan database sintetis sementara.')
test('undangan dari pengelolaan pengguna memilih Kontak dan menyimpan data melalui API', async ({ browser }) => {
  const fixture = await task3Fixture(); let context
  try {
    const admin = await fixture.authUser('admin'); context = await browser.newContext(); const page = await context.newPage()
    const call = async (endpoint, body) => fetch(`${process.env.CONTACT_API_URL}/rpc/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CONTACT_API_JWT}` }, body: JSON.stringify(body) })
    await page.route(url => url.pathname.startsWith('/rest/v1/rpc/contact_'), async route => {
      const endpoint = new URL(route.request().url()).pathname.split('/').pop(); const response = await call(endpoint, route.request().postDataJSON())
      await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() })
    })
    let calls = 0, savedRole = null
    await page.route('**/functions/v1/invitation-manager', async route => {
      calls++; const body = route.request().postDataJSON()
      const response = await call('contact_invitation_create_v1', { p_contact: body.contactId, p_email: body.email, p_role: body.role, p_token_hash: randomBytes(32).toString('hex') })
      const result = await response.json(); savedRole=result.role; await route.fulfill({ status: response.status, contentType: 'application/json', body: JSON.stringify({ success: response.ok, invitation: result, invitationLink: 'http://localhost/register?token=synthetic' }) })
    })
    await page.goto('/login'); await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Password', { exact: true }).fill(admin.password); await page.getByRole('button', { name: 'Login', exact: true }).click(); await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/data-master/pengguna'); await page.getByRole('button', { name: 'Undang Pengguna' }).click()
    const form = page.getByRole('dialog', { name: 'Undang Pengguna' }); await form.getByLabel('Email Address').fill(`invite-${randomUUID()}@example.test`)
    await form.getByRole('button', { name: 'Create Invitation' }).click(); await expect(form.getByText('Pilih Kontak terlebih dahulu.')).toBeVisible(); expect(calls).toBe(0)
    await form.getByRole('button', { name: 'Pilih Kontak' }).click(); const picker = page.getByRole('dialog', { name: 'Pilih Kontak' }); await picker.getByLabel('Cari Kontak').fill('Orang Sintetis'); await picker.getByRole('button', { name: /Orang Sintetis/ }).click()
    await form.getByRole('combobox',{name:'Role'}).click();await page.getByRole('option',{name:'Viewer'}).click()
    await form.getByRole('button', { name: 'Create Invitation' }).click(); await expect(form.getByText('Undangan tersimpan.', { exact: false })).toBeVisible(); expect(calls).toBe(1);expect(savedRole).toBe('viewer')
    await form.getByRole('button', { name: 'Done' }).click(); await page.goto('/settings'); await page.getByRole('tab', { name: 'User Management' }).click(); await page.getByRole('button', { name: 'Undang Pengguna' }).click()
    const settingsForm=page.getByRole('dialog', { name: 'Undang Pengguna' }); await settingsForm.getByRole('button', { name: 'Pilih Kontak' }).click()
    await page.getByRole('dialog', { name: 'Pilih Kontak' }).getByRole('button', { name: 'Tambah Kontak' }).click()
    const editor=page.getByRole('dialog', { name: 'Tambah Kontak' }); const name=`Kontak Undangan ${randomUUID()}`
    await editor.getByLabel('Nama lengkap').fill(name); await expect(editor.getByText('Tidak ditemukan nama yang sama.')).toBeVisible(); await editor.getByRole('button', { name: 'Simpan', exact: true }).click(); await expect(settingsForm.getByText(name, { exact: false })).toBeVisible()
  } finally { if (context) await context.close(); await fixture.cleanup() }
})
