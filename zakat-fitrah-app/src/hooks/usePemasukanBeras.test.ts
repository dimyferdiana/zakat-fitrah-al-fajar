import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ensureRiceHasNoLegacyCashEntry } from './usePemasukanBeras'

const mocks = vi.hoisted(() => ({ limit: vi.fn(), eq: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ select: () => ({ eq: mocks.eq }) }) } }))

describe('perlindungan catatan kas beras lama', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.eq.mockReturnValue({ limit: mocks.limit }) })
  it('menghentikan perubahan jika catatan kas lama ada', async () => {
    mocks.limit.mockResolvedValue({ data: [{ id: 'ledger-lama' }], error: null })
    await expect(ensureRiceHasNoLegacyCashEntry('beras-1')).rejects.toThrow('catatan kas lama')
    expect(mocks.eq).toHaveBeenCalledWith('source_pemasukan_beras_id', 'beras-1')
  })
  it('melanjutkan bila tidak ada catatan kas lama', async () => {
    mocks.limit.mockResolvedValue({ data: [], error: null })
    await expect(ensureRiceHasNoLegacyCashEntry('beras-2')).resolves.toBeUndefined()
  })
  it('menghentikan perubahan jika status catatan kas tidak dapat dibaca', async () => {
    mocks.limit.mockResolvedValue({ data: null, error: new Error('Koneksi gagal') })
    await expect(ensureRiceHasNoLegacyCashEntry('beras-3')).rejects.toThrow('Koneksi gagal')
  })
})
