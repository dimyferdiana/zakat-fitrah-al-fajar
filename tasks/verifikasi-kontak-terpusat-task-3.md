# Verifikasi halaman dan pemilih Kontak — task 3

Tanggal 13 November 2026. Pengembangan menggunakan migrasi fondasi 150–153; migrasi dan data sintetis pengujian tidak diterapkan ke database operasional.

## Implementasi

- `/data-master/kontak` menggantikan navigasi Warga. `/data-master/warga` mengalihkan ke rute baru sambil mempertahankan query dan hash; menu dan app switcher memakai tujuan baru. Direktori dibatasi admin/petugas; viewer dan nasabah tidak memperoleh akses direktori.
- Daftar memuat nama/ID, alamat, telepon, status dan rincian; pencarian berizin dan filter memakai RPC berhalaman. Filter dan halaman dipertahankan ketika kembali dari profil. Pencarian yang diketik disimpan dalam state halaman, bukan ditambahkan ke URL; query lama pada tautan yang ada tetap diteruskan saat redirect.
- Profil menyediakan editor identitas, status dengan dampak, hubungan keluarga/penanggung jawab, perubahan status hubungan, serta audit dengan pelaku, alasan dan nilai sebelum/sesudah. Antrean mendukung konfirmasi individu, peninjauan rumah tangga dan penambahan/pemilihan anggota; transaksi sumber lama tidak dipindahkan.
- Pemilih bersama mencari seluruh Kontak aktif secara berhalaman, menampilkan pembeda dan dapat menambahkan individu langsung. Migrasi 153 menambahkan ringkasan keluarga untuk daftar/kandidat; tidak mengubah relasi transaksi.
- Formulir mempertahankan input dan request ID saat gagal. Nama sama memerlukan pilihan atau alasan individu berbeda; NIK divalidasi. Konflik versi menampilkan nilai terbaru dan mempertahankan input; hanya kolom yang diubah pengguna dikirim ulang agar perubahan petugas lain pada kolom berbeda tidak tertimpa. Dialog dan navigasi melindungi perubahan yang belum disimpan.

## Bukti pengujian

- `npx.cmd playwright test tests/browser/contact-workflows.spec.mjs`: 6 lulus pada 1366 × 768 dan 390 × 844, memakai login lokal dan RPC Kontak tiruan. Mencakup redirect, menu aktif, Back/Forward, fokus/keyboard, pilihan dan pembuatan nama sama, keluarga/status, antrean, perlindungan input, retry, akses admin/petugas/viewer/nasabah, dan pencarian telepon tanpa memasukkannya ke URL.
- Dengan `CONTACT_BROWSER_E2E=1`, `node tests/contact-migration-local.mjs`: 2 uji browser lulus pada kedua ukuran layar melalui PostgREST lokal dan database sintetis sementara. Login aplikasi memakai akun lokal; permintaan Kontak diteruskan ke API terisolasi memakai token admin sintetis. Mencakup pencarian melewati halaman pertama, refresh deep link, tambah/ubah/status, konflik dua penyunting dengan perubahan petugas lain tetap terjaga, audit, tambah langsung dari pemilih, status hubungan, konfirmasi individu, peninjauan rumah tangga dan penautan anggota. Skrip juga menjalankan regresi SQL/API dan pemeriksaan migrasi/restore, lalu membersihkan database dan container sementara.
- `npx.cmd playwright test tests/browser/task9-legacy-smoke.spec.mjs`: 2 lulus, termasuk pembacaan identitas legacy di Muzakki, redirect Warga dan snapshot bukti sedekah.
- `npm.cmd test`: 23 berkas / 66 tes lulus. `npm.cmd run lint` dan `npm.cmd run build`: lulus; Vite masih memberi peringatan baseline tentang impor statis/dinamis `export.ts`.

AC-KON-01–06 dan 20 diverifikasi untuk cakupan halaman/fondasi ini melalui skenario di atas. Pengujian akhir seluruh modul dan penerimaan lintas tahap tetap task 9. Integrasi Kontak pada pemasukan, mustahik, impor dan offline/demo masih task 4; halaman Kontak baru memerlukan RPC migrasi 150–153 dan belum memakai `offlineStore`. Data lama belum otomatis menjadi Kontak dan ditinjau melalui antrean.
