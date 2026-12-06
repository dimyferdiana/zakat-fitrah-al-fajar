# Verifikasi task 5.4 — pemetaan akun lama

Status: selesai pada workspace dan diverifikasi menggunakan data sintetis lokal. Migrasi 150–173 dan perubahan aplikasi belum diterapkan ke lingkungan operasional.

- Halaman **Data Master → Pengguna → Pemetaan Akun** menampilkan inventaris akun per halaman, status tautan, profil, hubungan nasabah dan tanda konflik. Admin memilih atau membuat Kontak secara eksplisit dan mencatat alasan; sistem tidak menyamakan individu berdasarkan nama atau email.
- Operasi server hanya dapat dijalankan admin aktif dalam mode pengurus. Server memeriksa versi sumber, Kontak aktif, tautan dan operasi yang sudah ada, serta kesesuaian pemetaan nasabah. Dua peninjauan bersamaan untuk akun yang sama tidak dapat menghasilkan tautan berbeda. Keputusan dicatat pada audit; permintaan yang sama dapat diulang dengan hasil yang sama.
- Akun lama yang sudah memiliki profil atau hubungan nasabah dapat dipetakan tanpa mengubah role, status atau akses existing. Untuk akun Auth yang dibuat langsung dari Supabase dan belum memiliki profil aplikasi, admin memilih role dan Kontak; profil aktif dan tautan dibuat dalam satu transaksi. Role yang sudah ada tidak dapat diubah melalui operasi pemetaan.
- Database menolak profil aplikasi baru yang pada akhir transaksi belum memiliki tautan aktif ke Kontak aktif. Profil dan hubungan lama tidak diubah otomatis dan tetap beroperasi selama pemetaan bertahap. Akun atau Kontak yang terkait operasi pembuatan belum selesai harus ditinjau melalui tab Operasi Akun; akun existing tidak diambil alih berdasarkan email.
- Langkah admin dan prosedur untuk akun yang dibuat di dashboard ada pada [panduan pemetaan akun](panduan-pemetaan-akun-task-5-4.md). Koreksi tautan yang sudah ada dan analisis dampak tetap merupakan task 5.5 dan 6.3.

## Bukti lokal

- `node tests/contact-migration-local.mjs`: migrasi 150–173, fixture SQL/API, backup dan restore fixture sintetis lulus. Pengujian memeriksa profil baru tanpa tautan, versi sumber usang, role dan data lama, audit, retry, konflik Kontak, pengurus yang juga nasabah, serta penolakan viewer, petugas dan anonim. Dua permintaan pemetaan bersamaan menghasilkan tepat satu tautan.
- `CONTACT_BROWSER_E2E=1 CONTACT_BROWSER_SPEC=tests/browser/account-review.spec.mjs node tests/contact-migration-local.mjs`: skenario admin memilih Kontak dan menautkan akun lulus pada desktop dan ponsel, menggunakan API dan database sintetis sementara.
- `npm run build`, `npm run lint`, dan 79 uji unit lulus. Pemeriksaan menyeluruh semua role, mode sesi serta Edge/Auth dan lingkungan operasional masih menjadi task 5.6–5.7 dan task 9.
