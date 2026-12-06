import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImportTahunLalu } from './ImportTahunLalu'
import type { Mustahik } from '@/hooks/useMustahik'

const { save } = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock('@/hooks/useContacts', () => ({ useContactMutation: () => ({ mutateAsync: save, isPending: false }), contactError: (error: Error) => error.message }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'test-user' } }) }))
vi.mock('@/components/data-master/ContactPicker', () => ({ ContactPicker: () => <span>Pilih Kontak</span> }))
vi.mock('@/components/ui/dialog', () => ({ Dialog: ({ children }: { children: ReactNode }) => <div>{children}</div>, DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>, DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>, DialogFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>, DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>, DialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p> }))
const recipient: Mustahik = { id: 'm1', contact_id: 'c1', nama: 'Penerima Uji', alamat: 'Alamat Uji', kategori_id: 'k1', jumlah_anggota: 2, no_telp: null, catatan: null, is_active: true, is_data_lama: false, created_at: '', updated_at: '' }
describe('tinjauan mustahik tahun lalu', () => {
  let root: Root; let container: HTMLDivElement
  beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); sessionStorage.clear(); save.mockReset(); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
  afterEach(async () => { await act(async () => root.unmount()); container.remove() })
  it('mempertahankan permintaan setelah gagal dan memakai kembali data penerima', async () => {
    save.mockRejectedValueOnce(new Error('Koneksi terputus')).mockResolvedValueOnce({ id: 'm1' })
    await act(async () => root.render(<ImportTahunLalu open onOpenChange={() => {}} previousYearData={[recipient]} isLoading={false} categories={[{ id: 'k1', nama: 'Fakir', deskripsi: null, created_at: '' }]} previousYear={2025} />))
    const click = async (label: string) => { const button = [...container.querySelectorAll('button')].find(value => value.textContent === label); expect(button).toBeDefined(); await act(async () => button!.click()) }
    await click('Simpan hasil tinjauan'); expect(container.textContent).toContain('Koneksi terputus')
    await click('Coba lagi'); expect(container.textContent).toContain('Berhasil ditinjau dan digunakan kembali')
    expect(save).toHaveBeenCalledTimes(2); expect(save.mock.calls[0][0].args).toEqual(save.mock.calls[1][0].args)
    expect(save.mock.calls[0][0].args).toMatchObject({ p_source: 'm1', p_contact: 'c1', p_previous_year: 2025, p_data: { kategori_id: 'k1', jumlah_anggota: 2 } })
  })
})
