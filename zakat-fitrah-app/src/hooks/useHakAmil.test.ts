import { describe, expect, it } from 'vitest'
import { buildHakAmilSummaryFromTransactions } from './useHakAmil'

describe('rekonsiliasi hak amil uang dan beras', () => {
  it('menghitung uang dalam rupiah dan beras terpisah dalam kilogram tanpa menghitung beras dua kali', () => {
    const summary = buildHakAmilSummaryFromTransactions({
      persenReference: { zakat_fitrah: 12.5, zakat_maal: 12.5, infak: 20, fidyah: 0, beras: 12.5 },
      pemasukanUang: [{ kategori: 'zakat_fitrah_uang', jumlah_uang_rp: 100000 }],
      pemasukanBeras: [{ kategori: 'zakat_fitrah_beras', jumlah_beras_kg: 5 }],
      pembayaranZakat: [{ jenis_zakat: 'uang', jumlah_uang_rp: 20000, jumlah_beras_kg: null }, { jenis_zakat: 'beras', jumlah_uang_rp: null, jumlah_beras_kg: 3 }],
    })
    expect(summary.grand_total_bruto).toBe(120000)
    expect(summary.grand_total_hak_amil).toBe(15000)
    expect(summary.beras_metrics?.total_bruto_kg).toBe(8)
    expect(summary.beras_metrics?.nominal_hak_amil_kg).toBe(1)
  })
  it('menerapkan penyesuaian bertanda hanya pada kategori yang ditinjau dan menghormati basis bruto/neto', () => {
    const data = { persenReference: { zakat_fitrah: 10, zakat_maal: 5, infak: 20, fidyah: 0, beras: 10 }, pemasukanUang: [{ kategori: 'zakat_fitrah_uang', jumlah_uang_rp: 100000 }, { kategori: 'infak_sedekah_uang', jumlah_uang_rp: 50000 }], pemasukanBeras: [{ kategori: 'zakat_fitrah_beras', jumlah_beras_kg: 10 }], pembayaranZakat: [], rekonsiliasi: [{ tanggal: '2026-01-01', jenis: 'uang' as const, kategori: 'zakat_fitrah' as const, jumlah: -20000, jumlah_catatan: 1 }, { tanggal: '2026-01-01', jenis: 'uang' as const, kategori: 'infak' as const, jumlah: 5000, jumlah_catatan: 1 }, { tanggal: '2026-01-01', jenis: 'beras' as const, kategori: 'zakat_fitrah' as const, jumlah: -2, jumlah_catatan: 1 }, { tanggal: '2026-01-01', jenis: 'uang' as const, kategori: null, jumlah: -999, jumlah_catatan: 2 }] }
    const net = buildHakAmilSummaryFromTransactions(data)
    expect(net.grand_total_bruto).toBe(150000); expect(net.grand_total_rekonsiliasi).toBe(-15000); expect(net.grand_total_neto).toBe(135000); expect(net.grand_total_hak_amil).toBe(19000)
    expect(net.beras_metrics).toMatchObject({ total_bruto_kg: 10, total_rekonsiliasi_kg: -2, total_neto_kg: 8, nominal_hak_amil_kg: 0.8 })
    expect(net.rekonsiliasi_belum_ditinjau).toEqual({ count: 2, uang: -999, beras: 0 })
    const gross = buildHakAmilSummaryFromTransactions({ ...data, basisMode: 'gross_before_reconciliation' })
    expect(gross.grand_total_hak_amil).toBe(20000); expect(gross.beras_metrics?.nominal_hak_amil_kg).toBe(1)
  })
})
