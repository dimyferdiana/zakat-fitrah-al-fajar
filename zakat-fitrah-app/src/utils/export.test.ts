import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  aoaToSheet: vi.fn((rows: unknown[][]) => ({ rows })),
  bookNew: vi.fn(() => ({})),
  appendSheet: vi.fn(),
  writeFile: vi.fn(),
}));

vi.mock('xlsx', () => ({
  utils: { aoa_to_sheet: mocks.aoaToSheet, book_new: mocks.bookNew, book_append_sheet: mocks.appendSheet },
  writeFile: mocks.writeFile,
}));

import { exportHakAmilExcel, exportPemasukanExcel } from './export';

beforeEach(() => vi.clearAllMocks());

it('exports payer names for both plain names and linked person records', () => {
  exportPemasukanExcel([
    { tanggal: '2026-01-05', muzakki: 'Nama langsung', jenis: 'Uang', nominalDisplay: 'Rp 100' },
    { tanggal: '2026-01-06', muzakki: { nama_kk: 'Nama terhubung', alamat: 'Alamat sintetis' }, jenis: 'Beras', nominalDisplay: '2 kg' },
  ], { totalBeras: 2, totalUang: 100, totalMuzakki: 2 });

  const rows = mocks.aoaToSheet.mock.calls[0][0];
  expect(rows[8]).toEqual(['05/01/2026', 'Nama langsung', '', '-', 'Uang', '-', 'Rp 100']);
  expect(rows[9]).toEqual(['06/01/2026', 'Nama terhubung', 'Alamat sintetis', '-', 'Beras', '-', '2 kg']);
  expect(mocks.writeFile).toHaveBeenCalledOnce();
});

it('exports rupiah totals separately from the rice quantities', () => {
  exportHakAmilExcel({ categories: [{ kategori: 'zakat_fitrah', total_bruto: 120000, total_rekonsiliasi: 0, total_neto: 120000, persen_hak_amil: 12.5, nominal_hak_amil: 15000 }, { kategori: 'beras', total_bruto: 0, total_rekonsiliasi: 0, total_neto: 0, persen_hak_amil: 12.5, nominal_hak_amil: 0 }], grand_total_bruto: 120000, grand_total_rekonsiliasi: 0, grand_total_neto: 120000, grand_total_hak_amil: 15000, beras_metrics: { total_bruto_kg: 8, total_rekonsiliasi_kg: 0, total_neto_kg: 8, nominal_hak_amil_kg: 1 } }, { periode: '2026', tahunZakatNama: '1447', basisMode: 'gross_before_reconciliation' })
  const rows = mocks.aoaToSheet.mock.calls[0][0]
  expect(rows.find(row => row[0] === 'TOTAL UANG')).toBeDefined()
  expect(rows.find(row => row[0] === 'Beras (kg)')).toEqual(['Beras (kg)', 8, 0, 8, expect.any(String), 1])
})
