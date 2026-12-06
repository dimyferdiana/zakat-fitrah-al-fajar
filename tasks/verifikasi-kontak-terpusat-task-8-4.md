# Verifikasi task 8.4 — penerbitan dan pembatalan kupon Qurban

Penerbitan melalui tab **Hak penerima** memakai hak dan kuota yang telah ditetapkan per Kontak dan kegiatan. Server memeriksa kewenangan, kegiatan, Kontak, kategori, sisa kuota, masa berlaku, dan bagian pengurban yang lunas. Perubahan pada bagian lunas harus ditinjau ulang sebelum penerbitan. Server mengunci hak saat menghitung kupon agar permintaan bersamaan tidak melampaui kuota. Kupon baru menyimpan referensi hak, Kontak, dan nama saat penerbitan.

Penerbitan massal mengembalikan hasil untuk setiap hak. Bila hasil jaringan belum pasti, browser menyimpan referensi permintaan pada sesi dan menyediakan percobaan ulang yang sama. Batch dengan kegagalan sebagian mempertahankan hasil sukses dan menampilkan kegagalan. Penerbitan ulang setelah pembatalan memanfaatkan sisa kuota yang tersedia. Admin dan petugas dapat membatalkan kupon mustahik atau pengurban yang aktif dengan alasan; pembatalan dicatat dalam audit. Akses insert/hapus langsung kupon ditutup dan perubahan identitas atau pembatalan langsung ditolak.

Kupon share lama aktif atau telah ditebus tidak diubah; penerbitan baru bagi pengurban terkait ditahan untuk peninjauan. Migrasi kupon lama dan koreksi identitas tetap task 8.6, dokumen task 8.7, dan penebusan atomik task 8.5.

## Verifikasi lokal

- Migrasi 192–193 diterapkan ke Supabase lokal melalui CLI. Tidak ada migrasi remote.
- `tests/contact-qurban-issuance-local.sql` dijalankan dalam transaksi yang di-rollback: penerbitan pengurban dan mustahik, Kontak langsung, kuota, event, status pembayaran, masa berlaku, request mismatch, retry, batch sebagian gagal, pembatalan dan penerbitan ulang, kupon share lama, penolakan insert/perubahan langsung, serta role admin/petugas/viewer.
- `node tests/contact-qurban-issuance-concurrency-local.mjs`: dua permintaan bersamaan untuk satu kupon menghasilkan satu keberhasilan; retry serentak mengembalikan hasil yang sama tanpa menggandakan. Fixture sintetis yang dibuat dengan ID acak dibersihkan dan keberhasilannya diperiksa.
- `npm test -- src/components/qurban/PengurbanCouponPanel.test.tsx src/components/qurban/QurbanRecipientSelector.test.tsx`: pembatalan pengurban dengan alasan, pilihan lintas halaman, retry jaringan dan hasil batch sebagian gagal lulus.
- Pemeriksaan TypeScript, ESLint dan build dijalankan pada perubahan terkait.
