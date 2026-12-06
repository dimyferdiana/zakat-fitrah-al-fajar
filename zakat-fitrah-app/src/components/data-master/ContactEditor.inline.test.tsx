import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ContactEditor } from './ContactEditor'
vi.mock('react-router-dom', () => ({ useBlocker: () => ({ state: 'unblocked' }) }))
vi.mock('@/hooks/useContacts', () => ({ useContactCandidates: () => ({ data: [] }), useContactMutation: () => ({ isPending: false, mutateAsync: vi.fn() }), contactError: (error: Error) => error.message, contactRpc: vi.fn() }))
it('menampilkan aksi simpan dan batal saat identitas berubah dan membatalkan perubahan', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const mount = document.createElement('div'); const target = document.createElement('div'); target.id = 'contact-editor-actions'; document.body.append(target, mount); const root = createRoot(mount)
  const contact = { id: '1', full_name: 'Nama awal', address: null, phone: null, rt: null, rw: null, nik: null, gender: null, birth_date: null, notes: null, active: true, version: 1 }
  try {
    await act(async () => root.render(<ContactEditor inline contact={contact} onClose={() => {}} onSaved={() => {}} />))
    const input = mount.querySelector<HTMLInputElement>('#contact-full_name')!
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Nama baru'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(target.querySelector('[aria-hidden="false"]')).not.toBeNull()
    expect(mount.textContent).toContain('Alasan perubahan')
    await act(async () => { target.querySelector<HTMLButtonElement>('[aria-label="Batalkan perubahan"]')!.click() })
    expect(input.value).toBe('Nama awal')
    expect(target.querySelector('[aria-hidden="true"]')).not.toBeNull()
  } finally { await act(async () => root.unmount()); mount.remove(); target.remove() }
})

it('mempertahankan perubahan identitas saat tab berganti', async () => {
  const React = await import('react')
  const { Tabs, TabsList, TabsTrigger } = await import('@/components/ui/tabs')
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const mount = document.createElement('div'); const target = document.createElement('div'); target.id = 'contact-editor-actions'; document.body.append(target, mount); const root = createRoot(mount)
  const contact = { id: '2', full_name: 'Nama awal', address: null, phone: null, rt: null, rw: null, nik: null, gender: null, birth_date: null, notes: null, active: true, version: 1 }
  function Fixture() { const [tab, setTab] = React.useState('identitas'); return <Tabs value={tab} onValueChange={setTab}><TabsList variant="line"><TabsTrigger value="identitas">Identitas</TabsTrigger><TabsTrigger value="alamat">Alamat</TabsTrigger></TabsList><ContactEditor inline sectionTabs activeSection={tab} onReveal={setTab} contact={contact} onClose={() => {}} onSaved={() => {}} /></Tabs> }
  try {
    await act(async () => root.render(<Fixture />))
    const input = mount.querySelector<HTMLInputElement>('#contact-full_name')!
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Nama baru'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    const addressTab = Array.from(mount.querySelectorAll<HTMLElement>('[role=tab]')).find(el => el.textContent === 'Alamat')!
    await act(async () => { addressTab.focus(); addressTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect(addressTab.getAttribute('aria-selected')).toBe('true')
    expect(input.value).toBe('Nama baru')
    expect(target.querySelector('[aria-hidden="false"]')).not.toBeNull()
  } finally { await act(async () => root.unmount()); mount.remove(); target.remove() }
})
