-- Laporan baca-saja: periksa setiap entri kas yang terhubung ke penerimaan beras.
-- Nilainya tidak boleh otomatis dihapus atau diubah sebelum pengurus meninjau
-- sumber, periode, dokumen, serta dampaknya pada saldo kas.
SELECT b.id AS pemasukan_beras_id, b.tahun_zakat_id, b.tanggal,
       b.kategori, b.jumlah_beras_kg,
       e.id AS ledger_id, e.account_id, e.entry_type, e.amount_rp, e.entry_date
FROM public.pemasukan_beras b
JOIN public.account_ledger_entries e ON e.source_pemasukan_beras_id = b.id
ORDER BY b.tanggal, b.id, e.id;

SELECT r.id AS rekonsiliasi_beras_id, r.tahun_zakat_id, r.tanggal,
       r.jumlah_beras_kg, e.id AS ledger_id, e.account_id,
       e.entry_type, e.amount_rp, e.entry_date
FROM public.rekonsiliasi r
JOIN public.account_ledger_entries e ON e.source_rekonsiliasi_id = r.id
WHERE r.jenis::text = 'beras'
ORDER BY r.tanggal, r.id, e.id;
