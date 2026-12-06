# Verifikasi task 8.8–8.9

Profil Kontak menampilkan hak distribusi dan kupon secara terpisah, termasuk kegiatan, kategori, jumlah yang disetujui, status, sumber dan referensi lama. Kupon yang pernah terhubung ke Kontak sebelum koreksi tetap terlihat sebagai riwayat, tanpa dinyatakan sebagai kepemilikan saat ini. Dashboard menghitung individu unik, jumlah hak, kuota dan status kupon distribusi secara terpisah dari bukti share. Antrean pemetaan menandai kupon yang masih memerlukan pemetaan atau rekonsiliasi share.

Migrasi 200–201 diterapkan pada Supabase lokal. Pemeriksaan SQL memakai data sintetis dalam transaksi yang dibatalkan; pengujian browser API memakai database sintetis terpisah yang dihapus setelah pengujian. Tidak ada penerapan ke database remote.

| Kriteria | Hasil dan bukti |
| --- | --- |
| AC-KON-26 | Browser desktop dengan API sungguhan dan 230 hak sintetis memilih penerima pada halaman berbeda dan mencari penerima ke-229. Respons penerbitan sengaja diputus setelah server memprosesnya; percobaan ulang dengan request yang sama berhasil. Browser 390 px juga menguji navigasi yang sama dengan respons sintetis. `tests/qurban-selection-browser-local.mjs`; `tests/contact-qurban-recipient-selection-local.sql`. |
| AC-KON-27 | `contact-qurban-entitlement-local.sql` dan `contact-qurban-issuance-local.sql` memeriksa hak beberapa bagian, pembayaran, kategori ganda, kuota dan hasil batch sebagian gagal. |
| AC-KON-28 | `contact-qurban-redemption-local.sql` memeriksa event salah, kupon batal, kedaluwarsa dan share lama; `contact-qurban-redemption-concurrency-local.mjs` membuktikan hanya satu dari dua penebusan bersamaan berhasil. Penerbitan bersamaan dan retry juga diuji dengan `contact-qurban-issuance-concurrency-local.mjs`. |
| AC-KON-29 | `contact-qurban-coupon-review-local.sql`, `contact-qurban-coupon-documents-local.sql` dan `contact-qurban-distribution-history-local.sql` memeriksa koreksi, versi identitas dan riwayat pemilik lama; browser `qurban-document-artifact.spec.mjs` memeriksa identitas pada gambar, PDF dan thermal. |
| AC-KON-30 | SQL penerbitan, penebusan, riwayat dan izin dokumen memeriksa admin/petugas, viewer dan mode nasabah. Browser desktop dan 390 px menguji pilihan keyboard dan retry; browser ponsel memakai respons sintetis untuk skenario pilihan. Printer fisik tidak diuji. |
| AC-KON-31 | SQL riwayat merekonsiliasi individu unik, hak, kuota, kupon distribusi, status dan bukti share. **Hasil tugas nyata admin dan petugas masih menunggu task 8.10**, sehingga penerimaan keseluruhan AC-KON-31 belum dinyatakan lulus. |

Pengujian komponen riwayat, ringkasan, pemilihan penerima dan pemetaan lulus; TypeScript dan ESLint untuk perubahan terkait lulus. Pengujian lama `contact-qurban-history-dashboard-local.sql` memerlukan fixture `contact_test` khusus dan gagal saat dijalankan langsung tanpa akun dasar tersebut; rekonsiliasi dashboard baru diverifikasi oleh `contact-qurban-distribution-history-local.sql` dengan fixture mandiri.
