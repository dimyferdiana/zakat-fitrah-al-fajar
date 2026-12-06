# Inventaris baca-saja database lokal — 28 November 2026

Pemeriksaan menggunakan `tests/contact-operational-inventory-readonly.sql` pada database `postgres` dari kontainer Supabase lokal proyek. Skrip memakai transaksi `READ ONLY` dan melaporkan jumlah agregat tanpa identitas pribadi. `.env.local` mengarah ke Supabase lokal; pengguna mengonfirmasi saat ini menggunakan Supabase lokal. Status data sebagai contoh atau data yang perlu dipertahankan masih ditanyakan kepada pengurus.

## Lingkungan dan migrasi

- Sebelum tindakan, ledger migrasi lokal mencatat versi terbaru **204** dan fitur kupon 205–206 belum ada. Setelah cadangan dan uji pada salinan, migrasi **205–206** diterapkan dengan Supabase CLI ke stack lokal `127.0.0.1:54322`. Ledger sekarang mencapai **206**; kolom konfigurasi kupon dan tabel penerbitan otomatis tersedia.
- Pemeriksaan izin baca-saja menemukan fungsi penerbitan otomatis tersedia, operasi perubahan pembayaran dapat dipanggil role authenticated dan fungsi penerbitan internal tidak dapat dipanggil langsung role authenticated. Pemeriksaan ini bukan pengganti uji menyeluruh semua role.
- Cadangan sebelum perubahan: `zakat-fitrah-app/.local-backups/sebelum-205-206-d0be1d3458394e83.dump` (direktori diabaikan Git). `node tests/contact-local-upgrade-preflight.mjs` memulihkan cadangan ke database sementara, menguji migrasi, dan membandingkan jumlah serta isi baris pada 19 tabel bisnis utama dengan database lokal sebelum dan sesudah. Hasilnya cocok. Cadangan tersebut tidak mencakup data Vault, skema realtime, objek Storage eksternal atau konfigurasi lingkungan; pengujian ini tidak membuktikan pemulihan menyeluruh komponen tersebut.
- Uji pengurus sebelumnya menggunakan lingkungan sintetis terpisah; hasilnya tidak mengubah atau menginventaris data database utama ini.

## Jumlah sumber yang ditemukan

| Sumber | Jumlah |
| --- | ---: |
| Kontak / pemetaan sumber | 0 / 0 |
| Muzakki / mustahik | 1 / 0 |
| Pengguna / tautan akun aktif | 2 / 0 |
| Penerimaan zakat, uang, beras / distribusi / rekonsiliasi | 0 / 0 / 0 |
| Event Qurban / share / kupon | 1 / 0 / 0 |
| Nasabah Pinjaman / pinjaman | 1 / 1 |

Kedua pengguna belum memiliki tautan akun aktif ke Kontak; satu admin dan satu petugas aktif, keduanya memiliki akun Auth terkonfirmasi. Nasabah yang ada tidak memiliki `auth_user_id`, tetapi menunjuk ke satu muzakki yang valid dan satu pinjaman menunjuk ke nasabah tersebut. Pengurus sedang diminta memastikan identitas sebelum pemetaan; jumlah tersebut tidak menunjukkan apakah data asli atau contoh. Catatan sebelumnya menyebut sumber Qurban lama lokal kosong; pemeriksaan saat ini menemukan satu **event**, tetapi tidak ada share atau kupon. Tidak dapat disimpulkan dari jumlah saja apakah event tersebut bersifat operasional. Jumlah agregat sebelum dan sesudah migrasi tidak berubah.

## Uang dan beras

Tidak ditemukan entri buku besar uang: jumlah masuk dan keluar masing-masing Rp0. Tidak ditemukan penerimaan beras: total 0 kg. Tidak ada entri buku besar yang terhubung ke penerimaan beras. Hasil ini adalah inventaris tabel pada saat pemeriksaan, bukan pembuktian saldo kas fisik atau kelengkapan sumber lain.

## Pekerjaan yang belum dapat disimpulkan

Pengguna menyatakan saat ini memakai Supabase lokal; status data yang ada masih ditanyakan. Jika sumber lain dipakai kelak, inventaris dan rekonsiliasinya belum dilakukan. Satu orang sumber, dua akun, nasabah, pinjaman dan event perlu diperiksa dengan pengurus sebelum pemetaan. Jangan menghubungkan akun berdasarkan kemiripan nama atau menghapus data secara otomatis. Migrasi 205–206 sudah diterapkan; pemetaan identitas belum dilakukan.

## Klarifikasi pengguna

Pengguna menyatakan data yang ditemukan tidak diperlukan, serta mengonfirmasi bahwa akun admin, akun petugas dan individu yang terdaftar sebagai muzakki/nasabah adalah orang yang sama. Pernyataan data tidak diperlukan belum ditafsirkan sebagai perintah untuk menghapus data. Kedua akun saat ini aktif dan aturan aplikasi menahan konflik beberapa akun aktif pada satu individu. Pilihan akun utama atau penggunaan kedua akun untuk pengujian masih menunggu keputusan pengguna; belum ada akun dinonaktifkan atau ditautkan.

Pengguna selanjutnya memilih **Admin Lokal** sebagai akun utama. Penautan Kontak dan penanganan akun petugas belum dijalankan; perlu menggunakan operasi yang mencatat audit dan memverifikasi akses admin tetap berfungsi.

Pengguna kemudian meminta penghapusan Admin Lokal dan memilih Petugas-Dimy sebagai admin pengganti. Penghapusan akun Auth ditolak database karena akun direferensikan oleh nasabah, pinjaman dan audit; transaksi dibatalkan. Setelah pengguna memilih penonaktifan, Petugas-Dimy dijadikan admin aktif dan Admin Lokal dinonaktifkan dalam satu transaksi. Akun Auth Admin Lokal dan referensi historisnya dipertahankan, sesi aktifnya dicabut. Pemeriksaan setelahnya menemukan satu nasabah dan satu pinjaman tetap ada; login admin pengganti belum dicoba dengan kata sandi. Cadangan sebelum perubahan ada di `.local-backups/sebelum-hapus-admin-lokal.dump`, dengan batas Vault/realtime/Storage sebagaimana di atas. Pemetaan akun aktif ke Kontak masih belum dilakukan.
