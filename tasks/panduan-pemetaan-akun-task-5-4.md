# Panduan pemetaan akun dan akun yang dibuat melalui Supabase

Panduan ini berlaku setelah migrasi dan aplikasi terkait diterapkan serta diuji pada lingkungan yang dituju. Penerapan produksi tetap mengikuti rollout task 9; jangan menjalankan langkah ini pada data operasional sebelum rollout disetujui.

## Menautkan akun lama

1. Masuk sebagai admin aktif dalam mode pengurus, lalu buka **Data Master → Pengguna → Pemetaan Akun**. Daftar dapat dibaca per halaman dan menampilkan akun tanpa tautan serta tanda konflik.
2. Pilih **Tinjau akun**. Periksa email, role, status dan hubungan nasabah. Cocokkan dengan bukti identitas yang dimiliki pengurus; nama atau email yang mirip saja tidak cukup.
3. Pilih Kontak aktif yang benar atau buat Kontak setelah memeriksa kemungkinan duplikat. Jika akun adalah nasabah, identitas nasabah lama harus sudah dipetakan ke Kontak yang sama. Jika muncul beberapa akun untuk satu orang, perbedaan Kontak atau operasi tertunda, hentikan dan tinjau konflik terlebih dahulu; sistem tidak memilih akun pemenang otomatis.
4. Isi alasan dan pilih **Hubungkan akun**. Akun, role, status dan hubungan nasabah yang sudah ada dipertahankan. Perubahan dicatat pada audit Kontak. Jika data berubah saat ditinjau, tutup dialog dan buka kembali untuk memuat data terbaru.

## Akun baru yang dibuat langsung pada Supabase

1. Gunakan prosedur administrasi Supabase yang berlaku untuk membuat akun pada **Authentication → Users**. Pastikan email dan proses verifikasinya sesuai pengaturan Auth organisasi; jangan membuat profil aplikasi secara terpisah atau membagikan kredensial dalam catatan audit.
2. Di aplikasi, buka **Pemetaan Akun**, temukan akun Auth tersebut dan pilih **Tinjau akun**. Periksa email dan pastikan Kontak benar. Akun Auth yang belum memiliki profil tidak otomatis diberi akses pengurus hanya karena muncul di daftar.
3. Pilih Kontak, pilih role profil baru secara sengaja, isi alasan lalu pilih **Hubungkan akun**. Sistem membuat profil aplikasi aktif dan tautan Kontak dalam satu transaksi. Pastikan role dan email sudah tepat sebelum menyimpan, karena profil langsung aktif dan akun dapat digunakan setelah persyaratan masuk Auth terpenuhi.
4. Periksa hasil di daftar pengguna dan pastikan pengguna dapat masuk sesuai kebijakan Auth. Jika konfigurasi mewajibkan konfirmasi email, pastikan proses konfirmasi selesai melalui mekanisme resmi yang berlaku. Pembuatan Auth melalui dashboard tidak otomatis berarti profil aplikasi dan tautan sudah tersedia.

Profil aplikasi baru tanpa tautan Kontak ditolak oleh database saat transaksi selesai, termasuk penulisan langsung melalui API atau dashboard. Akun lama yang sudah memiliki profil atau hubungan nasabah tetap mengikuti akses existing selama pemetaan bertahap; migrasi tidak mengubah role, status, sesi atau tautannya otomatis. Jika akun yang dibuat dashboard sudah terindikasi sebagai bagian operasi Auth yang belum selesai, gunakan tab **Operasi Akun** untuk meninjau, bukan mengambil alihnya berdasarkan email.

Untuk kesalahan atau konflik, jangan menghapus akun Auth atau memutus tautan secara langsung. Catat identitas kasus dan ikuti prosedur peninjauan/koreksi yang berwenang; koreksi tautan dan analisis dampak dilengkapi pada task 5.5 dan 6.3.
