# Verifikasi task 7.4–7.6

## Hasil implementasi

- **7.4:** Tambah Peserta dan slot hewan memakai pemilih/tambah Kontak bersama, dengan alamat, telepon dan ID sebagai pembeda. Peserta, pendaftar, pembayar dan Kontak perwakilan dapat dicatat terpisah. Alokasi, status dan catatan pembayaran dikirim melalui satu transaksi server. Jika hasil belum pasti, permintaan yang sama dipulihkan pada sesi browser; jika slot terisi, input dapat dipakai kembali untuk slot lain.
- **7.5:** Migrasi 187 menyediakan antrean registrasi dan peserta lama, serta penautan registrasi–hewan dan peserta–share secara eksplisit dengan alasan, versi sumber dan audit. Kontak hanya dilampirkan apabila sumber muzakki share sudah ditinjau dan terhubung ke Kontak tersebut. Nama dan konteks sumber disimpan, tanpa menganggap teks sebagai identitas yang pasti. Layar menampilkan nilai registrasi, biaya, status, event dan total share agar petugas dapat membandingkannya. Source lama tetap dapat dibaca, tetapi jalur tulis langsung dinonaktifkan; aplikasi Qurban yang aktif menggunakan jalur baru.
- **7.5:** pemeriksaan baca-saja database lokal menemukan **0 registrasi, 0 peserta lama dan 0 share**, sehingga tidak ada data lokal yang dapat ditinjau. Pengguna mengonfirmasi tidak ada data Qurban lama di lingkungan lain. Antrean juga mencakup share yang tidak memiliki referensi registrasi; detail pengujian dan batas lingkungan tercatat pada [verifikasi task 7.5](verifikasi-kontak-terpusat-task-7-5.md).
- **7.6:** Daftar dan rincian menampilkan catatan pembayaran dan identitas yang tercatat; bukti PDF membedakan nama saat pencatatan dari nama saat ini dan menyatakan jika identitas historis tidak tersedia. Versi perubahan share dapat dilihat pada rincian hewan. Perbandingan sumber lama terhadap hewan dan share tersedia di layar peninjauan. Catatan perwakilan merupakan keterangan dan tidak menetapkan kewenangan atau status almarhum.

## Verifikasi

- `npm run build` lulus.
- Empat pengujian komponen/PDF lulus, termasuk retry dengan permintaan yang sama dan pemulihan input ketika slot terisi.
- `node tests/contact-migration-local.mjs` lulus pada database dan API sintetis sementara: migrasi 150–188, fingerprint transaksi lama, backup/restore, retry, perebutan slot, pembayaran, identitas historis, peninjauan sumber, konflik versi dan pembatasan izin. Peninjauan pengurus pada data operasional bukan bagian pengujian sintetis.
- Task 7.8 masih harus menjalankan regresi browser dan penerimaan menyeluruh. Migrasi 185–188 belum diterapkan pada database operasional. Sebelum menerapkannya, periksa konsumen API lama: migrasi 187 menjadikan registrasi/peserta lama hanya-baca dan mewajibkan operasi server untuk penambahan dan perubahan pembayaran share.
