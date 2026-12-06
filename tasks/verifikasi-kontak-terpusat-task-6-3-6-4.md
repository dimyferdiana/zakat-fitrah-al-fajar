# Progres task 6.3–6.4

Status: task 6.3 dan 6.4 diterapkan dan diuji pada lingkungan lokal sintetis. Migrasi 150–184 dan perubahan aplikasi belum diterapkan ke database operasional.

## Profil Kontak

Profil menampilkan hubungan keluarga dan audit yang sudah tersedia, serta hubungan program Zakat dan daftar pembayaran, pemasukan dan distribusi lintas periode dengan paginasi. Sumber identitas dan hubungan program lama yang belum diputuskan ditandai. Transaksi rumah tangga tidak otomatis dianggap milik anggota; distribusi baru ditampilkan sebagai riwayat individu jika hubungan mustahiknya sudah terkonfirmasi. Identitas historis yang tidak tersimpan ditandai sebagai tidak tersedia. Informasi program Qurban diselesaikan pada task 7.

## Koreksi tautan

Admin dapat memilih Kontak tujuan dari pemetaan akun dan memeriksa nama, sumber, jumlah hubungan keluarga, akun, program, transaksi dan versi dokumen. Pratinjau menampilkan sampai 30 referensi transaksi; jumlah keseluruhan tetap ditampilkan. Konfirmasi memerlukan alasan, memeriksa ulang keadaan pratinjau, menolak Kontak tujuan yang sudah dipakai atau bertentangan dengan identitas nasabah, menyimpan jejak audit pada kedua Kontak dan menjaga retry tetap konsisten. Identitas profil akun diselaraskan dengan Kontak tujuan. Transaksi, dokumen dan keluarga tidak dipindahkan oleh koreksi akun.

Admin juga dapat mengoreksi anggota hubungan keluarga dari profil Kontak, tautan mustahik dari Data Master Mustahik, dan tautan sumber muzakki dari profil Kontak. Setiap alur meminta alasan, menampilkan dampak pada kedua Kontak, memeriksa versi pratinjau dan mencatat sebelum/sesudah. Hubungan keluarga lama dinonaktifkan dan hubungan pengganti dibuat dalam satu transaksi. Koreksi mustahik mempertahankan ID distribusi serta snapshot dan memerlukan sumber individu terverifikasi pada Kontak tujuan.

Koreksi sumber mempertahankan ID transaksi, share Qurban, Pinjaman dan versi dokumen. Hubungan muzakki/mustahik yang terkait sumber mengikuti Kontak yang benar. Jika akun nasabah secara pasti terkait sumber yang sama, tautannya dan identitas profil ikut diperbarui. Pratinjau mencantumkan akun, Pinjaman, dokumen dan share terkait; perubahan identitas sumber dapat membuat kontrak Pinjaman lama ditandai tidak berlaku sesuai perlindungan existing. Hubungan keluarga tidak dipindahkan otomatis. Konflik sumber/program, akun yang kepemilikannya belum pasti, sumber nonaktif dan operasi akun yang masih berjalan ditolak untuk peninjauan lebih lanjut. Koreksi dan daftar dampak memerlukan koneksi server.

## Pemeriksaan

- `node tests/contact-migration-local.mjs` menjalankan migrasi, [SQL koreksi akun dan profil](../zakat-fitrah-app/tests/contact-account-correction-local.sql), [SQL koreksi keluarga, program dan sumber](../zakat-fitrah-app/tests/contact-relationship-correction-local.sql), regresi akun dan pemetaan serta backup/restore fixture. SQL memeriksa pratinjau usang, konflik, retry, audit, pembatasan izin, snapshot, akun nasabah, Qurban dan kontrak Pinjaman.
- Dengan `CONTACT_BROWSER_E2E=1` dan `CONTACT_BROWSER_SPEC=tests/browser/contact-relationship-correction.spec.mjs,tests/browser/contact-profile-correction.spec.mjs`, runner yang sama memeriksa seluruh jenis koreksi menggunakan browser ponsel dan API sintetis lokal.
- `npm.cmd test -- --run`: 79 uji lulus. `npm.cmd run lint` dan `npm.cmd run build` lulus. Penerimaan lengkap desktop/ponsel serta lintas skenario tetap task 6.6; uji peserta tetap task 6.7.
