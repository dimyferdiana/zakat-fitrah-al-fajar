import { test, expect } from '@playwright/test'

test('pendaftaran dapat dicoba ulang setelah respons gagal tanpa menghapus input', async ({ page }) => {
  let attempts=0; const bodies=[]
  await page.route('**/functions/v1/invitation-manager', async route => {
    const body=route.request().postDataJSON()
    if(body.action==='validateInvitation') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({valid:true,invitation:{email:'retry@example.test',role:'petugas',expires_at:'2099-01-01T00:00:00Z'}})})
    attempts++; bodies.push(body)
    if(attempts===1) return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Pendaftaran belum selesai. Coba lagi dengan password yang sama.'})})
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,confirmation_sent:true})})
  })
  await page.goto(`/register?token=${'a'.repeat(64)}`)
  await page.getByLabel('Password',{exact:true}).fill('synthetic-password'); await page.getByLabel('Confirm Password').fill('synthetic-password')
  await page.getByRole('button',{name:'Create Account'}).click(); await expect(page.getByRole('alert').filter({hasText:'Pendaftaran belum selesai'})).toContainText('Coba lagi dengan password yang sama')
  await expect(page.getByLabel('Password',{exact:true})).toHaveValue('synthetic-password')
  await page.getByRole('button',{name:'Create Account'}).click(); await expect(page.getByText('Periksa email untuk mengonfirmasi akun.',{exact:false})).toBeVisible()
  expect(attempts).toBe(2);expect(bodies[0]).toEqual(bodies[1])
})
