import { describe, expect, it } from 'vitest'
import { mergeIncomeHistory } from './useMuzakkiPemasukanHistory'

describe('riwayat penerimaan muzakki', () => {
  it('mempertahankan jenis, tahun, nominal dan sumber terpisah', () => {
    const result = mergeIncomeHistory([{ id: 'u1', tahun_zakat_id: '2025', tanggal: '2025-04-01', kategori: 'zakat_fitrah_uang', jumlah_uang_rp: 50000 }], [{ id: 'b1', tahun_zakat_id: '2026', tanggal: '2026-03-01', kategori: 'zakat_fitrah_beras', jumlah_beras_kg: 2.5, tag_id: 'tag' }])
    expect(result).toEqual([{ id: 'b1', tahun_zakat_id: '2026', tanggal: '2026-03-01', kategori: 'zakat_fitrah_beras', jumlah: 2.5, jenis: 'beras', tag_id: 'tag', konteks_zakat: null, identitas_snapshot: null }, { id: 'u1', tahun_zakat_id: '2025', tanggal: '2025-04-01', kategori: 'zakat_fitrah_uang', jumlah: 50000, jenis: 'uang', tag_id: null, konteks_zakat: null, identitas_snapshot: null }])
  })
  it('menyimpan konteks keluarga dan identitas yang tercatat', () => {
    const konteks_zakat = { jumlah_jiwa: 2, cakupan: 'keluarga' as const, penanggung_jawab_contact_id: 'c1', anggota: ['Anak'] }
    const [item] = mergeIncomeHistory([{ id: 'u2', tahun_zakat_id: '2026', tanggal: '2026-01-01', kategori: 'zakat_fitrah_uang', jumlah_uang_rp: 50000, konteks_zakat, identitas_snapshot: { nama: 'Nama lama' } }], [])
    expect(item.konteks_zakat).toEqual(konteks_zakat)
    expect(item.identitas_snapshot?.nama).toBe('Nama lama')
  })
})
