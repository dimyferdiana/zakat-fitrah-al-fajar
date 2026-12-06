# Verifikasi task 5.1 — fondasi tautan akun

Status: selesai pada workspace dan diuji dengan database sintetis lokal. Migrasi 150–169 belum diterapkan pada database operasional; jumlah dan konflik akun operasional belum diketahui.

## Model dan inventaris

- Migrasi 169 menambahkan tautan antara UUID akun Auth dan Kontak individu, terpisah dari profil pengurus dan hubungan nasabah. Sebuah akun dan sebuah Kontak masing-masing hanya dapat mempunyai satu tautan saat ini. Tautan lama dapat dipertahankan sebagai riwayat dengan pelaku, waktu dan alasan.
- Keputusan task 1.7 tentang satu akun aktif per individu masih berupa rancangan sementara. Untuk tahap fondasi, satu tautan saat ini secara konservatif mencadangkan Kontak tersebut meskipun akun dinonaktifkan; penggunaan kembali perlu peninjauan admin. Status tautan bukan status akses akun dan tidak otomatis mengubah role atau kemampuan nasabah.
- `contact_account_inventory_v1` menghitung inventaris dari akun Auth, profil pengurus, tautan akun dan hubungan nasabah existing. Pemetaan nasabah memakai hubungan sumber individu yang sudah dikonfirmasi, bukan kecocokan nama. Tanda menunjukkan akun belum tertaut, profil belum tersedia, identitas nasabah belum ditinjau, ketidaksesuaian Kontak akun/nasabah, serta kemungkinan beberapa akun untuk satu Kontak. Tanda beberapa akun bersifat konservatif dan perlu ditinjau karena mencakup akun yang mungkin sudah nonaktif.
- Inventaris dihitung ulang ketika dibaca sehingga perubahan sumber nasabah atau pemetaan tidak meninggalkan tanda konflik yang usang. Tidak ada pemetaan otomatis, penggantian UUID, perubahan role, ataupun pemutusan akses akun lama. Akses inventaris dibatasi ke admin dalam mode pengurus; tabel tautan tidak dibuka langsung kepada pengguna aplikasi.

## Bukti lokal

- `node tests/contact-migration-local.mjs`: lulus dengan skema dan identitas sintetis pada database sementara, termasuk migrasi 150–169, fixture SQL, API, serta backup/restore. Tidak menyalin data operasional.
- `tests/contact-account-foundation-local.sql` memeriksa akun pengurus yang juga nasabah, nasabah belum dipetakan, profil hilang, konflik identitas, beberapa akun untuk satu Kontak, pembaruan tanda setelah tautan berakhir, dan penolakan tautan ganda. Fixture dibatalkan setelah pengujian.
- SQL dan API memeriksa akses admin serta penolakan viewer, petugas, anonim, mode nasabah, dan akses langsung ke tabel tautan. Pengujian migrasi yang sama juga menjalankan regresi Kontak/Zakat existing.

## Subtask berikutnya

- Task 5.2–5.4 menyelesaikan UI, undangan, operasi server yang diaudit dan pemetaan akun lama. Fondasi ini belum menyediakan operasi aplikasi untuk membuat atau memperbaiki tautan, maupun daftar pengguna yang menggunakan inventaris tersebut.
- Sebelum penerapan operasional, jalankan inventaris setelah migrasi dan mintalah admin meninjau konflik berdasarkan bukti identitas. Jangan menyimpulkan individu dari nama atau memilih akun pemenang secara otomatis. Rekonsiliasi, rollout dan penerimaan lintas modul tetap pada task 9.
