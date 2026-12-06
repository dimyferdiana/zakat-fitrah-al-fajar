# Verifikasi task 8.6 — pemetaan dan koreksi identitas kupon

Pemeriksaan baca-saja terhadap database lokal menemukan **0 kupon lama dan 0 kupon baru** saat pengerjaan. Karena tidak ada data yang perlu dipetakan, tidak ada kupon operasional yang diubah. Perilaku pemetaan dan koreksi diuji dengan data sintetis dalam transaksi yang dibatalkan.

Admin/petugas dapat membuka Distribusi Qurban, memilih kegiatan, dan membuka tab **Pemetaan kupon**. Antrean memuat nomor/token, sumber, status, Kontak dan hak saat ini, waktu dan pelaku penebusan bila tersedia. Hak distribusi tujuan harus berada pada kegiatan dan kategori yang sama. Pemetaan awal mensyaratkan hubungan sumber yang sudah diverifikasi; kesamaan nama saja tidak dipakai sebagai bukti. Share dipetakan ke Kontak yang sudah terhubung ke share tersebut dan tetap menjadi bukti share, bukan kupon distribusi.

Pratinjau menunjukkan identitas lama/tujuan, status kupon dan dampak kuota. Server memeriksa ulang versi dan kuota saat menyimpan, mengharuskan alasan, serta mencatat versi awal, pemetaan dan koreksi beserta pelaku. Nomor, token, sumber awal, status dan riwayat penebusan dipertahankan. Permintaan yang hasil jaringannya belum pasti dapat diulang dengan referensi yang sama.

## Verifikasi lokal

- Migrasi 195–196 diterapkan melalui Supabase CLI ke database lokal; tidak ada perubahan remote.
- `tests/contact-qurban-coupon-review-local.sql` dijalankan dalam transaksi yang di-rollback: pemetaan sumber terverifikasi, penolakan sumber yang belum jelas, koreksi penerima kupon yang telah ditebus, versi usang, kuota tujuan, audit dan versi identitas, hak viewer, bukti share dan pelestarian nomor/token/status/pelaku/waktu.
- Regresi `tests/contact-qurban-issuance-local.sql` tetap lulus setelah pemetaan diaktifkan.
- `npm test -- src/components/qurban/QurbanCouponIdentityReview.test.tsx src/components/qurban/QurbanRecipientSelector.test.tsx src/hooks/useQurbanRedemption.test.tsx`: enam tes lulus, termasuk pratinjau dan retry ketika respons jaringan tidak pasti.
- ESLint dan build untuk perubahan terkait lulus.

Dokumen dan layar scan masih dapat menampilkan nama saat penerbitan; penyajian identitas penerbitan atau versi koreksi yang sah dilanjutkan pada task 8.7. Kupon share lama yang tercatat sudah ditebus tetap ditahan untuk rekonsiliasi sebelum penerbitan distribusi baru; pemetaan tidak mengubah statusnya.
