import { describe, it, expect, vi, beforeEach } from 'vitest'
import { submitBulk } from './useBulkPembayaran'
import type { BulkZakatRow } from '@/types/bulkZakat'

const { rpc, getUser, from } = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getUser }, rpc, from } }))
vi.mock('@/lib/hakAmilSnapshot', () => ({ fetchBasisModeForTahun: vi.fn().mockResolvedValue('net_after_reconciliation'), mapKategoriToHakAmil: vi.fn().mockReturnValue('zakat_fitrah'), createHakAmilSnapshot: vi.fn(), ensureHakAmilSnapshot: vi.fn().mockResolvedValue(undefined) }))

const meta = { operatorId: 'operator', tahunZakatId: 'year', receiptNo: 'BULK-001', rowLimit: 10, batchId: 'batch', transactionDate: '2026-01-01' }
const row = (changes: Partial<BulkZakatRow> = {}): BulkZakatRow => ({ muzakkiId: 'person', muzakkiNama: 'Ahmad', zakatFitrahBeras: null, zakatFitrahUang: null, zakatMaalBeras: null, zakatMaalUang: null, infakBeras: null, infakUang: null, jumlahJiwa: 1, cakupan: 'diri_sendiri', penanggungJawabId: null, penanggungJawabNama: null, namaCakupan: '', ...changes })

describe('penerimaan massal melalui Kontak', () => {
  beforeEach(() => { vi.clearAllMocks(); getUser.mockResolvedValue({ data: { user: { id: 'operator' } } }); rpc.mockResolvedValue({ data: { id: 'receipt' }, error: null }); from.mockReturnValue({ insert: vi.fn().mockResolvedValue({ error: null }) }) })
  it('mengirim konteks keluarga bersama setiap jenis zakat fitrah', async () => {
    const result = await submitBulk([row({ zakatFitrahUang: 50000, zakatFitrahBeras: 5, cakupan: 'keluarga', jumlahJiwa: 2, penanggungJawabId: 'head', namaCakupan: 'Ali, Budi' })], meta)
    expect(result.success).toBe(true); expect(rpc).toHaveBeenCalledTimes(2)
    for (const call of rpc.mock.calls) { expect(call[0]).toBe('zakat_bulk_item_v2'); expect(call[1]).toMatchObject({ p_batch: 'batch', p_person: 'person', p_context: { jumlah_jiwa: 2, cakupan: 'keluarga', penanggung_jawab_contact_id: 'head', anggota: ['Ali', 'Budi'] } }) }
  })
  it('menolak cakupan yang tidak valid sebelum mengirim baris', async () => {
    const result = await submitBulk([row({ zakatFitrahUang: 10000, jumlahJiwa: 0 })], meta)
    expect(result.success).toBe(false); expect(result.errors[0]).toContain('jumlah jiwa'); expect(rpc).not.toHaveBeenCalled()
  })
  it('menyimpan hasil sebagian dan mengulangi permintaan yang sama', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'terputus' } }).mockResolvedValueOnce({ data: { id: 'receipt' }, error: null })
    const data = [row({ zakatFitrahUang: 25000 })]
    expect((await submitBulk(data, meta)).success).toBe(false); expect((await submitBulk(data, meta)).success).toBe(true)
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1])
  })
  it('menolak batch atau autentikasi yang tidak tersedia', async () => {
    await expect(submitBulk([row({ infakUang: 1 })], { ...meta, batchId: undefined })).rejects.toThrow('batch')
    getUser.mockResolvedValueOnce({ data: { user: null } }); await expect(submitBulk([row({ infakUang: 1 })], meta)).rejects.toThrow('tidak terautentikasi')
  })
  it('melanjutkan batch lama dengan referensi v1 dan tanpa mengarang cakupan', async () => {
    expect((await submitBulk([row({ zakatFitrahUang: 10000 })], { ...meta, legacyBatch: true })).success).toBe(true)
    expect(rpc.mock.calls[0][0]).toBe('zakat_bulk_item_v1'); expect(rpc.mock.calls[0][1]).not.toHaveProperty('p_context')
  })
})
