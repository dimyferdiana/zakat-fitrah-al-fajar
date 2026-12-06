import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QurbanRecipientSelector } from './QurbanRecipientSelector'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/hooks/useContacts', () => ({ contactRpc: rpc }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'uji' } }) }))
vi.mock('@/components/ui/checkbox', () => ({ Checkbox: ({ checked, onCheckedChange, ...props }: { checked: boolean | string; onCheckedChange: (v: boolean) => void }) => <input {...props} type="checkbox" checked={checked === true} onChange={e => onCheckedChange(e.target.checked)} /> }))
vi.mock('@/components/ui/select', () => ({ Select: ({ value, onValueChange, children }: { value: string; onValueChange: (value: string) => void; children: React.ReactNode }) => <select value={value} onChange={event => onValueChange(event.target.value)}>{children}</select>, SelectTrigger: () => null, SelectValue: () => null, SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>, SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option> }))
vi.mock('@/components/ui/dialog', () => ({ Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <div>{children}</div> : null, DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>, DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p> }))

let root: Root, container: HTMLDivElement
beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); sessionStorage.clear(); rpc.mockReset(); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(async () => { await act(async () => root.unmount()); container.remove() })
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) }) }
const click = async (text: string) => { const button = [...container.querySelectorAll('button')].find(item => item.textContent === text); expect(button).toBeDefined(); await act(async () => { button!.click() }) }

it('mempertahankan pilihan lintas halaman dan merangkum individu unik serta kategori', async () => {
  rpc.mockImplementation(async (_name: string, args: { p_page: number }) => ({ total: 26, data: args.p_page === 1
    ? [{ id: 'hak-1', contact_id: 'contact-1', full_name: 'Aminah', category: 'mustahik', approved_quota: 1, available_quota: 1 }]
    : [{ id: 'hak-2', contact_id: 'contact-1', full_name: 'Aminah', category: 'pengurban', approved_quota: 5, available_quota: 5 }] }))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={client}><QurbanRecipientSelector eventId="event-1" eventName="Iduladha" /></QueryClientProvider>) })
  await settle()
  await act(async () => { (container.querySelector('#choose-recipient-page') as HTMLInputElement).click() })
  await click('Berikutnya'); await settle()
  await act(async () => { (container.querySelector('#choose-recipient-page') as HTMLInputElement).click() })
  expect(container.textContent).toContain('1 individu · 2 hak dipilih · 6 kupon diminta')
  const category = container.querySelector('select')!
  await act(async () => { category.value = 'pengurban'; category.dispatchEvent(new Event('change', { bubbles: true })) })
  await settle()
  expect(container.textContent).toContain('1 individu · 2 hak dipilih · 6 kupon diminta')
  expect(rpc.mock.calls.some(call => call[1].p_category === 'pengurban' && call[1].p_page === 1)).toBe(true)
  await click('Tinjau pilihan')
  expect(container.textContent).toContain('Ringkasan penerima — Iduladha')
  expect(container.textContent).toContain('Mustahik')
  expect(container.textContent).toContain('Pengurban')
  expect(rpc.mock.calls.some(call => call[1].p_page === 2 && call[1].p_event === 'event-1')).toBe(true)
  const numberInput = container.querySelector('input[aria-label="Jumlah kupon Aminah, pengurban"]') as HTMLInputElement
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => { setter.call(numberInput, '6'); numberInput.dispatchEvent(new Event('input', { bubbles: true })) })
  expect(container.textContent).toContain('Isi jumlah kupon antara satu dan kuota')
})

it('mengulang batch dengan referensi yang sama setelah hasil jaringan tidak pasti', async () => {
  let attempts = 0
  rpc.mockImplementation(async (name: string, args: { p_items?: { request_id: string }[] }) => {
    if (name === 'qurban_recipient_selection_v1') return { total: 1, data: [{ id: 'hak-1', contact_id: 'c-1', full_name: 'Aminah', category: 'mustahik', approved_quota: 1, available_quota: 1 }] }
    if (name === 'qurban_issue_batch_v1') { attempts++; if (attempts === 1) throw new Error('Koneksi terputus'); return args.p_items!.map(row => ({ request_id: row.request_id, status: 'success' })) }
    throw new Error('RPC tidak dikenal')
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={client}><QurbanRecipientSelector eventId="event-1" eventName="Iduladha" /></QueryClientProvider>) })
  await settle()
  await act(async () => { (container.querySelector('#choose-recipient-page') as HTMLInputElement).click() })
  await click('Tinjau pilihan')
  const expiry = container.querySelector('input[type="datetime-local"]') as HTMLInputElement
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => { setter.call(expiry, '2099-01-01T12:00'); expiry.dispatchEvent(new Event('input', { bubbles: true })) })
  await click('Terbitkan kupon')
  expect(container.textContent).toContain('hasilnya belum pasti')
  expect(sessionStorage.length).toBe(1)
  await click('Coba lagi dengan permintaan yang sama')
  const calls = rpc.mock.calls.filter(call => call[0] === 'qurban_issue_batch_v1')
  expect(calls).toHaveLength(2)
  expect(calls[0][1]).toEqual(calls[1][1])
  expect(sessionStorage.length).toBe(0)
  expect(container.textContent).toContain('Aminah · mustahik · berhasil')
})

it('melaporkan penerima yang berhasil dan gagal secara terpisah', async () => {
  rpc.mockImplementation(async (name: string, args: { p_items?: { request_id: string; entitlement_id: string }[] }) => {
    if (name === 'qurban_recipient_selection_v1') return { total: 2, data: [
      { id: 'hak-1', contact_id: 'c-1', full_name: 'Aminah', category: 'mustahik', approved_quota: 1, available_quota: 1 },
      { id: 'hak-2', contact_id: 'c-2', full_name: 'Budi', category: 'mustahik', approved_quota: 1, available_quota: 1 },
    ] }
    return args.p_items!.map(row => row.entitlement_id === 'hak-1' ? { request_id: row.request_id, status: 'success' } : { request_id: row.request_id, status: 'failed', error: 'QURBAN_QUOTA_EXCEEDED' })
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={client}><QurbanRecipientSelector eventId="event-1" eventName="Iduladha" /></QueryClientProvider>) })
  await settle()
  await act(async () => { (container.querySelector('#choose-recipient-page') as HTMLInputElement).click() })
  await click('Tinjau pilihan')
  const expiry = container.querySelector('input[type="datetime-local"]') as HTMLInputElement
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => { setter.call(expiry, '2099-01-01T12:00'); expiry.dispatchEvent(new Event('input', { bubbles: true })) })
  await click('Terbitkan kupon')
  expect(container.textContent).toContain('Aminah · mustahik · berhasil')
  expect(container.textContent).toContain('Budi · mustahik · gagal: kuota tersisa tidak mencukupi')
  expect(container.textContent).toContain('1 individu · 1 hak dipilih')
})
