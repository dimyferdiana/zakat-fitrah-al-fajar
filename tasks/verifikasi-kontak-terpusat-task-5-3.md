# Verifikasi task 5.3 — pembuatan dan penerimaan akun

Status: implementasi dan verifikasi sintetis lokal selesai pada workspace. Migrasi 150–172 dan Edge Functions belum diterapkan ke database atau layanan operasional.

## Perilaku

- Penerimaan undangan memeriksa token, email, masa berlaku, pencabutan, hak admin pengundang, Kontak aktif, akun existing dan tautan nasabah/Kontak. Undangan lama tanpa Kontak ditolak untuk pembuatan akun baru dan perlu diganti melalui undangan baru.
- Operasi disimpan sebelum pembuatan Auth. Akun Auth yang benar-benar dibuat untuk operasi diberi penanda oleh server; kecocokan email saja tidak cukup untuk mengambil alih akun existing. Profil pengurus, tautan Kontak, audit dan pemakaian undangan diselesaikan dalam satu transaksi database. Percobaan ulang dan penyelesaian bersamaan memakai hasil yang sama. Password dan token asli tidak disimpan di tabel operasi atau audit.
- Jika Auth berhasil tetapi langkah database gagal atau respons terputus, ulangi dengan email dan password yang sama. Akun yang sudah dibuat untuk operasi digunakan kembali; password tidak ditimpa. Jika masalah berlanjut, admin dapat meninjau operasi pada tab **Operasi Akun**. Peninjauan tidak menghapus akun Auth yang terlanjur dibuat.
- Pembuatan akun nasabah mensyaratkan identitas nasabah yang sudah dipetakan ke Kontak aktif, menggunakan status operasi dan penanda Auth yang sama prinsipnya, lalu menautkan akun dan nasabah secara atomik. Jalur penautan nasabah langsung juga memeriksa kesesuaian Kontak. Kontak atau pemetaan yang belum jelas perlu ditinjau terlebih dahulu.
- Pendaftaran mengupayakan pengiriman email konfirmasi setelah operasi selesai dan menampilkan bila pengiriman gagal. Supabase `createUser` sendiri tidak mengirim email konfirmasi; pengiriman bergantung pada konfigurasi Auth/SMTP. Jika gagal, akun tetap tersimpan dan admin perlu membantu konfirmasi; proses tidak membuat akun ulang.
- Operasi yang tertunda dapat ditandai untuk pemeriksaan dengan alasan oleh admin. Undangan harus dicabut atau kedaluwarsa sebelum ditandai. Operasi dan kemungkinan akun Auth parsial dipertahankan untuk peninjauan; tidak ada penghapusan otomatis. Tab menampilkan maksimal 100 operasi terbaru per jenis.

## Bukti pengujian

- `node tests/contact-migration-local.mjs`: lulus pada database sintetis sementara. Fixture SQL memeriksa akun existing, penanda Auth yang salah, Kontak nonaktif, perubahan izin admin, undangan dicabut, audit, rollback profil/tautan dan pemulihan. API menguji permintaan penerimaan undangan serta pembuatan akun nasabah yang berjalan bersamaan; keduanya menghasilkan operasi dan hasil yang konsisten. Migrasi dan backup/restore sintetis lulus.
- `node tests/invitation-edge-orchestration-local.mjs` dan `node tests/customer-edge-orchestration-local.mjs`: menjalankan kode handler Edge dengan pengganti Auth/database di memori; memeriksa kegagalan setelah pembuatan Auth dan retry tanpa akun kedua. Pengujian juga memeriksa kegagalan pengiriman konfirmasi tanpa membatalkan pendaftaran.
- Dua skenario browser lulus untuk pemilihan/penambahan Kontak dan pengulangan pendaftaran setelah respons gagal. Browser menggunakan pengganti Edge Function; belum merupakan uji menyeluruh runtime Edge/Auth/SMTP sebenarnya.
- Build, lint dan 79 uji unit lulus. Uji end-to-end nyata dengan layanan Auth, pengiriman email, role dan data operasional tetap diperlukan pada task 5.7 dan rollout task 9. Pengaturan pembuatan akun nasabah yang sudah ada tidak diaktifkan otomatis.
