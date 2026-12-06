# Verifikasi task 8.7 — identitas pada dokumen kupon Qurban

Rincian kupon, scan, gambar, PDF, cetak thermal dan unduhan massal menggunakan identitas penerbitan atau versi pemetaan/koreksi yang tercatat. Nama disimpan pada versi identitas, sehingga perubahan nama Kontak setelah koreksi tidak mengubah dokumen historis. Nomor dan token kupon tetap sama, dan versi identitas ditampilkan pada dokumen. Kupon pengurban hasil koreksi ditemukan melalui Kontak tujuan; ID sumber lama tetap disimpan sebagai riwayat.

Kupon lama yang tidak mempunyai identitas penerbitan atau bukti koreksi yang dapat diverifikasi ditampilkan sebagai **identitas belum ditinjau**. Pencetakan, ekspor dan penebusan melalui layar ditahan sampai peninjauan identitas dilakukan. Jika kupon berubah setelah dibuka, pencetakan/unduhan memeriksa ulang ke server dan meminta pengguna memuat data terbaru. Unduhan massal memeriksa setiap kupon, melaporkan kegagalan dan tidak menyatakan seluruh kupon berhasil bila ada yang dilewati.

## Verifikasi lokal

- Migrasi 197–199 diterapkan melalui Supabase CLI ke database lokal; tidak ada perubahan remote. Data versi lama yang memiliki bukti audit memakai nama dari audit koreksi; jika bukti nama tidak tersedia, nama tidak ditebak dan dapat ditinjau kembali secara tercatat.
- `tests/contact-qurban-coupon-documents-local.sql`: identitas penerbitan dan koreksi tetap setelah nama Kontak berubah, versi lama tanpa bukti ditahan dan dapat ditinjau ulang, serta akses viewer ditolak.
- `tests/contact-qurban-document-permissions-local.sql`: akses kupon, dokumen dan foto privat untuk petugas, viewer, mode nasabah dan anonim. Fixture database dibatalkan setelah pengujian.
- `npx playwright test tests/browser/qurban-document-artifact.spec.mjs --config=playwright.config.mjs`: browser lokal menghasilkan PNG dan PDF sintetis serta memeriksa identitas koreksi dan keluaran thermal. Perangkat printer fisik tidak digunakan.
- Pengujian komponen untuk rincian, gambar, PDF, thermal, unduhan massal sebagian gagal, perubahan data sebelum ekspor, pengelompokan menurut Kontak hasil koreksi dan pembagian identitas lebih dari 100 kupon; regresi pemetaan, penebusan dan penerbitan database tetap lulus.
- ESLint dan build aplikasi dijalankan.

Pemeriksaan layar kecil/keyboard lintas alur, serta uji tugas manusia, dilanjutkan pada task 8.9–8.10.
