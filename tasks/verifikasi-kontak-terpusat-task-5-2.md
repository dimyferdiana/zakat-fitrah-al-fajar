# Verifikasi task 5.2 — Kontak pada undangan

Status: implementasi pembuatan undangan selesai pada workspace. Migrasi dan Edge Function belum diterapkan ke lingkungan operasional.

- Pengelolaan pengguna Data Master dan Pengaturan memakai formulir yang sama untuk memilih atau menambahkan Kontak. Undangan baru menyimpan Kontak, email yang dinormalisasi, role, pengundang, hash token dan masa berlaku 24 jam; tampilan undangan lama menandai Kontak yang belum tercatat. Tautan ditampilkan kepada admin, tidak dikirim otomatis melalui email.
- Migrasi 170 menyediakan operasi database khusus untuk membuat dan mencabut undangan. Server memeriksa admin aktif dalam mode pengurus, Kontak aktif, format email, role, hash dan masa berlaku. Data inti undangan tidak dapat diubah setelah dibuat; akses tulis langsung melalui API pengguna dicabut. Pembacaan dibatasi ke admin dalam mode pengurus.
- Jalur undangan ulang di Pengaturan membuka kembali formulir pemilihan Kontak. Data lama dan akses akun yang sudah ada tidak diubah secara otomatis.
- Pembatasan sementara penerimaan undangan telah diganti oleh implementasi task 5.3 pada workspace. Undangan lama yang tidak memiliki Kontak tidak dapat membuat akun baru; admin perlu membuat undangan baru dengan Kontak yang sesuai. Rincian pemulihan dan batas uji ada pada [verifikasi task 5.3](verifikasi-kontak-terpusat-task-5-3.md).

## Pemeriksaan

- Migrasi 150–170, fixture SQL, pengujian API serta backup/restore lulus pada database sintetis sementara. Fixture menguji validasi Kontak, email dan role, ketidakberubahan data undangan, akses admin/viewer serta pencabutan. API menguji penolakan pembuatan langsung dan akses nonadmin.
- Skenario browser lulus untuk pemilihan Kontak, validasi sebelum kirim dan penambahan Kontak baru dari kedua pintu masuk. Pengujian browser memakai pengganti Edge Function yang meneruskan pembuatan ke API database sintetis; runtime Edge Function dan penerimaan undangan menyeluruh belum diuji dan menjadi bagian task 5.3/5.7.
- `npm run build`, `npm run lint` dan 79 uji unit lulus. Tidak ada data operasional yang digunakan atau diubah.
- Saat rollout, seluruh migrasi dan Edge Function terkait harus diterapkan bersama dan diverifikasi; versi Edge Function lama tidak menjalankan pemeriksaan dan penautan task 5.3.
