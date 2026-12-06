import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ensureHakAmilSnapshot } from './hakAmilSnapshot'

const { selectLimit, insert } = vi.hoisted(() => ({ selectLimit: vi.fn(), insert: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ limit: selectLimit }) }), insert }) } }))
const input = { tahunZakatId: 'tahun', kategori: 'zakat_fitrah' as const, tanggal: '2026-01-01', grossAmount: 10000, sourceType: 'pemasukan_uang' as const, sourceId: 'transaksi' }
describe('snapshot hak amil transaksi massal', () => {
  beforeEach(() => { selectLimit.mockReset(); insert.mockReset() })
  it('tidak menulis ulang snapshot yang sudah ada', async () => { selectLimit.mockResolvedValue({ data: [{ id: 'snapshot' }], error: null }); await ensureHakAmilSnapshot(input); expect(insert).not.toHaveBeenCalled() })
  it('menganggap konflik penambahan bersamaan sebagai snapshot yang sudah tersedia', async () => { selectLimit.mockResolvedValue({ data: [], error: null }); insert.mockResolvedValue({ error: { code: '23505' } }); await expect(ensureHakAmilSnapshot(input)).resolves.toBeUndefined() })
  it('menyampaikan kesalahan lain agar dapat dicoba ulang', async () => { selectLimit.mockResolvedValue({ data: [], error: null }); insert.mockResolvedValue({ error: { code: '42501', message: 'tidak diizinkan' } }); await expect(ensureHakAmilSnapshot(input)).rejects.toMatchObject({ code: '42501' }) })
})
