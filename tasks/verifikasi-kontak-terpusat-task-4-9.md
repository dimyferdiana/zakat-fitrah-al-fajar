# Verifikasi task 4.9 — tahap 2

Status: **selesai untuk verifikasi lokal tahap 2**. Hasil di bawah memakai database dan identitas sintetis lokal; tidak membuktikan bahwa data operasional sudah direkonsiliasi atau migrasi sudah diterapkan. Penerapan dan penerimaan menyeluruh tetap dilakukan pada task 9.

## Hasil pemeriksaan

- Build, lint dan pengujian unit aplikasi dijalankan. Uji unit tambahan memeriksa pemisahan nominal uang dan kuantitas beras pada ringkasan hak amil serta ekspor, dan perlindungan catatan kas beras lama.
- Migrasi dan API diuji pada salinan skema tanpa data operasional, dengan backup/restore fixture. Uji memeriksa Kontak aktif/tidak aktif, referensi hilang, kewenangan, pendaftaran ganda, transaksi bersamaan, retry dan kesesuaian pemasukan, snapshot dan buku besar uang.
- Sembilan belas skenario browser Kontak/Zakat lulus pada suite awal; lima skenario penerimaan dan transaksi massal diuji ulang setelah pemisahan beras dari kas. Tiga skenario demo dan dua skenario modul/dokumen lama juga lulus. Navigasi riwayat mencakup desktop dan ponsel.
- Empat belas fixture SQL lokal untuk akun, RLS, Pinjaman dan regresi terkait lulus dalam transaksi yang dibatalkan. Ini belum menggantikan seluruh penerimaan lintas modul dan lingkungan operasional pada task 9.
- Enam uji tambahan Kontak lulus setelah skenario retry diperbarui untuk dua pesan kesalahan yang memang ditampilkan. Ini mencakup navigasi keyboard pada desktop/ponsel serta akses viewer, petugas dan nasabah.
- Keputusan pengguna: **beras dicatat terpisah dalam kilogram dan tidak menambah saldo kas uang**. Migrasi 165 mengubah penerimaan satuan baru; jalur massal sudah terpisah. Rekonsiliasi beras baru juga tidak membuat entri kas. Data lama tidak diubah otomatis. Catatan beras dengan entri kas lama dilindungi dari perubahan/penghapusan hingga ditinjau. Berkas `zakat-fitrah-app/tests/audit-rice-cash-entries.sql` menyediakan inventaris baca-saja untuk peninjauan.
- Ringkasan hak amil serta ekspor membedakan total uang dan kuantitas beras. Sesuai keputusan pengguna, rekonsiliasi baru wajib mempunyai kategori; admin dapat meninjau dan mengubah kategori data lama dengan audit. Penyesuaian bertanda diperhitungkan per kategori sesuai basis bruto/neto. Data lama yang belum berkategori ditampilkan sebagai belum dihitung, termasuk pada ekspor.
- Uji SQL sintetis memeriksa kategori wajib, koreksi kategori dan audit, konflik, data lama, tanda positif/negatif dan pemisahan akses viewer. Uji browser memeriksa peninjauan kategori lama serta pembuatan rekonsiliasi beras. Uji unit memeriksa penyesuaian uang/beras, data belum ditinjau, serta basis bruto dan neto. Snapshot pemasukan baru menggunakan persentase konfigurasi saat pencatatan, mempertahankannya saat koreksi, dan mencatat beras dalam kilogram; uji SQL mencakup pemasukan satuan dan massal.
- Saldo pada halaman rekening dihitung ulang saat dibaca dari urutan mutasi buku besar, termasuk penyesuaian bertanda, tanpa menulis ulang nilai saldo tersimpan pada baris lama. Fixture SQL menguji beberapa mutasi dan transaksi bertanggal mundur.
- Migrasi 168 memeriksa stok saat distribusi diselesaikan di database, termasuk panggilan API langsung dan penyaluran bersamaan. Pengujian sintetis mencakup dua permintaan serentak, penyelesaian dua permintaan tertunda, beberapa baris dalam satu perintah, penyesuaian rekonsiliasi dan koreksi data historis. Distribusi tertunda belum mengurangi stok; penyelesaiannya harus lolos pemeriksaan stok. Koreksi sumber dapat menunjukkan stok negatif agar laporan tetap mencerminkan data yang ada.
- Setelah perubahan terakhir, 79 uji unit, lint, 20 skenario browser dengan API lokal, serta migrasi, SQL/API dan backup/restore fixture sintetis lulus. Tiga skenario browser mode demo juga lulus.

## Tindak lanjut operasional

- Tinjau setiap rekonsiliasi lama yang belum berkategori agar laporan periode terkait lengkap; kategori tidak diisi secara otomatis. Snapshot yang sudah ada sebelum perbaikan tidak diubah otomatis dan perlu diperiksa terhadap konfigurasi serta satuannya.
- Tinjau catatan kas lama yang terhubung ke penerimaan atau rekonsiliasi beras sebelum melakukan koreksi saldo. Tidak ada koreksi otomatis yang dijalankan.
- Validasi perhitungan, dokumen dan saldo dari sumber operasional setelah aturan diterapkan, termasuk penyesuaian yang sebelumnya belum berkategori.
- Saldo hasil hitung hanya mencakup mutasi yang tersedia dalam buku besar; catatan beras lama dan transaksi yang mungkin belum tercatat tetap memerlukan peninjauan. Nilai saldo lama yang tersimpan pada baris sumber tidak ditulis ulang.
- Migrasi 150–168 belum diterapkan pada database operasional. Lakukan penerapan dan rekonsiliasi operasional melalui prosedur rollout yang sesuai, dengan backup dan verifikasi.

## Status kriteria tahap 2

| Kriteria | Bukti lokal | Status |
| --- | --- | --- |
| AC-KON-08–09 | Pendaftaran muzakki dan mustahik memakai Kontak yang sama, browser desktop/ponsel dan API sintetis. | Lulus pada fixture lokal. |
| AC-KON-10–11 | Retry setelah respons terputus, impor CSV/Excel dan tahun lalu, transaksi massal serta hasil per baris. | Lulus pada fixture lokal. |
| AC-KON-12 | Penolakan API terhadap referensi hilang/nonaktif dan pengguna tanpa izin. | Lulus pada fixture lokal. |
| AC-KON-13–14 | Riwayat lintas tahun, dokumen dan snapshot identitas setelah perubahan profil; bukti lama diunduh dan diperiksa. | Lulus pada fixture lokal, dengan keterbatasan identitas historis yang ditampilkan. |
| AC-KON-20 | Browser desktop/ponsel, navigasi keyboard, dialog dan hak akses pada skenario yang tersedia. | Lulus pada skenario lokal yang diuji; penerimaan manusia menyeluruh masih task 9. |
| AC-KON-21 | Fixture SQL, migrasi/restore, pengujian stok dan perbandingan sumber sintetis; satuan, snapshot baru, dan rekonsiliasi berkategori diperiksa. | Lulus untuk cakupan lokal tahap 2; data operasional dan penerimaan lintas modul tetap perlu diperiksa pada task 9. |
