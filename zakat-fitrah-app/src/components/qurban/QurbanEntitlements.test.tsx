import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QurbanEntitlements } from './QurbanEntitlements'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/hooks/useContacts', () => ({ contactRpc: rpc }))
vi.mock('@/hooks/useMustahik', () => ({ useMustahikList: () => ({ data: { data: [{ id: 'm-1', contact_id: 'c-1', nama: 'Aminah', alamat: 'Jalan Satu', no_telp: null }], totalCount: 1 } }) }))
vi.mock('@/components/data-master/ContactPicker', () => ({ ContactPicker: ({ onSelect }: { onSelect: (value: unknown) => void }) => <button onClick={() => onSelect({ id: 'c-2', full_name: 'Budi', address: null, phone: null })}>Pilih Kontak</button> }))

let root: Root, container: HTMLDivElement
beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); rpc.mockReset(); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(async () => { await act(async () => root.unmount()); container.remove() })

it('menetapkan kandidat mustahik per kegiatan dan memakai permintaan yang sama saat dicoba ulang', async () => {
  let attempts = 0
  rpc.mockImplementation(async (name: string) => {
    if (name === 'qurban_entitlement_list_v1') return { total: 0, data: [] }
    if (name === 'qurban_set_entitlement_v1') { attempts++; if (attempts === 1) throw new Error('Koneksi terputus'); return { approved_quota: 1 } }
    throw new Error('RPC tidak dikenal')
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={client}><QurbanEntitlements eventId="event-1" eventName="Qurban Uji" /></QueryClientProvider>) })
  const click = async (text: string) => { const button = [...container.querySelectorAll('button')].find(item => item.textContent === text); expect(button).toBeDefined(); await act(async () => { button!.click() }) }
  await click('Pilih')
  await click('Simpan hak penerima')
  expect(container.textContent).toContain('Koneksi terputus')
  await click('Simpan hak penerima')
  const calls = rpc.mock.calls.filter(call => call[0] === 'qurban_set_entitlement_v1')
  expect(calls).toHaveLength(2)
  expect(calls[0][1]).toEqual(calls[1][1])
  expect(calls[0][1]).toMatchObject({ p_event: 'event-1', p_contact: 'c-1', p_category: 'mustahik', p_mustahik: 'm-1', p_quota: null })
  expect(container.textContent).toContain('Hak Aminah disimpan: 1 kupon')
})

it('mendukung Kontak langsung tanpa menjadikannya data mustahik Zakat', async () => {
  rpc.mockImplementation(async (name: string) => name === 'qurban_entitlement_list_v1' ? { total: 0, data: [] } : { approved_quota: 1 })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={client}><QurbanEntitlements eventId="event-2" eventName="Qurban Uji" /></QueryClientProvider>) })
  const click = async (text: string) => { const button = [...container.querySelectorAll('button')].find(item => item.textContent === text); expect(button).toBeDefined(); await act(async () => { button!.click() }) }
  await click('Pilih Kontak')
  await click('Simpan hak penerima')
  expect(rpc.mock.calls.find(call => call[0] === 'qurban_set_entitlement_v1')?.[1]).toMatchObject({ p_event: 'event-2', p_contact: 'c-2', p_mustahik: null, p_category: 'mustahik' })
})
