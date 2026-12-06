# Verifikasi task 5.6 — role dan mode sesi

Status: pengujian lokal dengan akun dan data sintetis selesai. Migrasi 150–175 dan perubahan aplikasi belum diterapkan ke lingkungan operasional; hasil ini bukan penerimaan produksi.

## Hasil

| Akun atau mode | Pemeriksaan lokal |
| --- | --- |
| Admin | Dapat membaca direktori Kontak dan daftar akun serta mengekspor Kontak sesuai izin. |
| Petugas | Dapat membaca, memperbarui dan mengekspor Kontak; tidak dapat mengelola akun atau memulihkan akses pengurus. |
| Viewer | Tidak dapat membuka direktori Kontak atau daftar akun; profil Kontak sendiri yang diizinkan tetap dapat dibaca. Perubahan identitas lewat profil dan kenaikan role langsung ditolak. |
| Nasabah | Tidak dapat membaca direktori atau mengekspor data Kontak; tidak dapat membuka URL pengurus. Perubahan kredensial langsung dibatasi oleh alur pemulihan nasabah existing. |
| Pengguna dan nasabah nonaktif | Konteks masuk atau sesi program ditolak meskipun token sintetis masih tersedia. |
| Admin merangkap nasabah | Mode pengurus dapat mengakses Kontak; mode nasabah membatasi akses direktori, profil pengurus, ekspor dan pemulihan pengurus. Setelah kembali ke mode pengurus, akses sesuai role tersedia kembali. |

API memeriksa RPC, akses tabel langsung, respons CSV dan penolakan mutasi yang tidak berizin. Ekspor yang diizinkan tidak memuat NIK dan mencatat pelaku serta kolom pada audit. Browser memeriksa URL langsung dan tombol pergantian mode. Tidak ditemukan perubahan aplikasi yang diperlukan pada cakupan skenario ini.

## Perintah dan batas pemeriksaan

- `node tests/contact-migration-local.mjs`: lulus dengan migrasi 150–175 pada database dan PostgREST sintetis sementara, termasuk [fixture role](../zakat-fitrah-app/tests/contact-roles-local.mjs), regresi migrasi dan backup/restore fixture. Identitas role yang dibuat dalam database sementara ikut dibuang setelah pengujian.
- Dengan `CONTACT_BROWSER_E2E=1` dan `CONTACT_BROWSER_SPEC=tests/browser/contact-role-boundaries.spec.mjs`, runner yang sama lulus untuk [skenario browser](../zakat-fitrah-app/tests/browser/contact-role-boundaries.spec.mjs). Login dan pergantian mode memakai akun uji Supabase lokal; permintaan Kontak untuk admin/petugas diarahkan ke API database sintetis sementara. Akun uji dan relasi yang dibuat pada Supabase lokal dibersihkan setelah tes.
- `npm test -- --run`: 79 uji unit lulus. Pengujian Edge/Auth/SMTP menyeluruh, percobaan penerimaan undangan dan pemulihan lintas layanan tetap menjadi bagian task 5.7; rollout dan data operasional tetap task 9.
