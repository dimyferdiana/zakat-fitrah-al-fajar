import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RiwayatMustahik } from './RiwayatMustahik'
import type { Mustahik, DistribusiHistory } from '@/hooks/useMustahik'

vi.mock('@/components/common/ZakatDocumentVersions', () => ({ ZakatDocumentVersions: () => null }))
vi.mock('@/components/ui/dialog', () => ({ Dialog: ({ children }: { children: ReactNode }) => <div>{children}</div>, DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>, DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>, DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>, DialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p> }))
vi.mock('@/components/ui/scroll-area', () => ({ ScrollArea: ({ children }: { children: ReactNode }) => <div>{children}</div> }))
const recipient: Mustahik = { id: 'm1', nama: 'Penerima Uji', alamat: 'Alamat Uji', kategori_id: 'k1', jumlah_anggota: 2, no_telp: null, catatan: null, is_active: true, is_data_lama: false, created_at: '', updated_at: '' }
const history: DistribusiHistory[] = [
  { id: 'd1', tahun_zakat_id: 't1', jenis_distribusi: 'beras', jumlah_beras_kg: 5, jumlah_uang_rp: null, status: 'selesai', tanggal_distribusi: '2026-01-02', tahun_zakat: { tahun_hijriah: '1447', tahun_masehi: 2026 } },
  { id: 'd2', tahun_zakat_id: 't1', jenis_distribusi: 'uang', jumlah_beras_kg: null, jumlah_uang_rp: 100000, status: 'pending', tanggal_distribusi: '2026-01-03', tahun_zakat: { tahun_hijriah: '1447', tahun_masehi: 2026 } },
]
describe('riwayat mustahik', () => {
  let root: Root; let container: HTMLDivElement
  beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
  afterEach(async () => { await act(async () => root.unmount()); container.remove() })
  it('menampilkan uang dan beras dengan satuan serta status masing-masing', async () => {
    await act(async () => root.render(<RiwayatMustahik open onOpenChange={() => {}} mustahik={recipient} history={history} isLoading={false} isError={false} onRetry={() => {}} />))
    expect(container.textContent).toContain('5 kg beras'); expect(container.textContent).toMatch(/100[.\s]000/); expect(container.textContent).toContain('selesai'); expect(container.textContent).toContain('pending'); expect(container.textContent).toContain('identitas saat distribusi')
    expect(container.textContent).not.toContain('Perbandingan Tahun Ini')
  })
  it('memberikan retry saat riwayat gagal dimuat', async () => {
    const retry = vi.fn()
    await act(async () => root.render(<RiwayatMustahik open onOpenChange={() => {}} mustahik={recipient} history={[]} isLoading={false} isError onRetry={retry} />))
    const button = [...container.querySelectorAll('button')].find(item => item.textContent === 'Coba lagi')
    expect(button).toBeDefined(); await act(async () => button!.click()); expect(retry).toHaveBeenCalledOnce()
  })
  it('memfilter tahun dan membedakan identitas saat distribusi dari profil terkini', async () => {
    const items = [{ ...history[0], identitas_snapshot: { nama: 'Nama saat distribusi', jumlah_anggota: 3 } }, { ...history[1], tahun_zakat_id: 't2', tahun_zakat: { tahun_hijriah: '1448', tahun_masehi: 2027 } }]
    await act(async () => root.render(<RiwayatMustahik open onOpenChange={() => {}} mustahik={recipient} history={items} isLoading={false} isError={false} onRetry={() => {}} />))
    expect(container.textContent).toContain('Identitas tercatat: Nama saat distribusi · 3 anggota')
    const select = container.querySelector('select')!
    await act(async () => { select.value = 't2'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(container.textContent).toContain('100.000'); expect(container.textContent).not.toContain('5 kg beras')
  })
})
