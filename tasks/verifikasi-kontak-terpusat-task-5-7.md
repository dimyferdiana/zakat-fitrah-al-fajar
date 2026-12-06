# Verifikasi task 5.7 — undangan dan akun

Status: skenario tahap 3 lulus pada lingkungan lokal dengan data sintetis. Migrasi 150–177 dan perubahan aplikasi belum diterapkan ke lingkungan operasional.

## Hasil penerimaan tahap 3

| Kriteria | Hasil dan bukti |
| --- | --- |
| AC-KON-15 | Undangan admin, petugas dan viewer menghasilkan akun dengan role dan tautan Kontak yang sesuai. Viewer juga diuji melalui konfirmasi surel dan login. Pilihan viewer ditambahkan pada formulir, layanan dan validasi database. |
| AC-KON-16 | Pembuatan Auth gagal, penyelesaian gagal setelah Auth dibuat, respons hilang setelah penyelesaian, email Auth existing, undangan kedaluwarsa, retry dan penerimaan bersamaan diperiksa. Retry dengan kata sandi yang sama menyelesaikan operasi tanpa membuat akun ganda; kata sandi berbeda ditolak agar hasil tidak menyesatkan. Konflik akun tetap memerlukan pemeriksaan admin. |
| AC-KON-17 | Pengujian pemetaan akun lama dan batas mode pengurus/nasabah dijalankan kembali dalam regresi database dan browser. Prosedur pemetaan dan batas operasional dijelaskan pada [task 5.4](verifikasi-kontak-terpusat-task-5-4.md) dan [task 5.6](verifikasi-kontak-terpusat-task-5-6.md). |
| AC-KON-18 | Regresi kontrol akun dan batas role memeriksa akses editor identitas serta penolakan operasi akun/kredensial tanpa kewenangan. Rincian kontrol terdapat pada [task 5.5](verifikasi-kontak-terpusat-task-5-5.md). |
| AC-KON-21 | Regresi keamanan dan akun pada cakupan sintetis tahap 3 lulus. Penerimaan regresi lengkap lintas keuangan, Qurban, Pinjaman dan data operasional tetap diperiksa pada task 9. |

Migrasi 177 mengikat retry ke kredensial yang sama menggunakan HMAC dengan kunci layanan, tanpa menyimpan kata sandi. Bukti pengikat tidak ditampilkan dalam status operasi maupun audit. Pergantian kunci layanan saat operasi masih tertunda akan menyebabkan retry dengan pengikat lama ditolak; admin perlu memeriksa dan menyelesaikan operasi tersebut sebelum mencoba ulang atau menerbitkan undangan baru.

## Pengujian

- `npm.cmd test -- --run`: 79 uji lulus. `npm.cmd run lint`, `npm.cmd run build`, dan `npm.cmd run test:local:sql` juga lulus; suite SQL lokal mencatat 14 pemeriksaan lulus.
- `node tests/contact-migration-local.mjs` dengan `CONTACT_REAL_AUTH_E2E=1`, `CONTACT_BROWSER_E2E=1` dan `CONTACT_BROWSER_SPEC` berisi `invitation-contact`, `invitation-register-retry`, `account-review`, `contact-role-boundaries`, dan `account-status-confirmation`: lulus, termasuk lima skenario browser.
- Integrasi menggunakan database dan PostgREST sementara, GoTrue dan Mailpit terisolasi serta handler Edge yang dimuat dalam Node. Surel hanya dikirim ke Mailpit lokal; tidak memakai akun atau mengirim surel operasional. Implementasi handler diuji bersama layanan tersebut, tetapi runtime Deno Edge dan deployment aktual belum diuji.
- [Skenario Auth](../zakat-fitrah-app/tests/contact-auth-e2e-local.mjs), [SQL penerimaan](../zakat-fitrah-app/tests/contact-invitation-acceptance-local.sql) dan [SQL akun nasabah](../zakat-fitrah-app/tests/contact-customer-account-local.sql) menyediakan pemeriksaan yang dapat diulang. Browser memakai API sintetis dan stub pada bagian tertentu, sesuai masing-masing spesifikasi tes.
