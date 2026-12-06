# Verifikasi task 7.5 — sumber Qurban lama

## Hasil

- Registrasi dan peserta lama dapat ditautkan secara eksplisit ke hewan dan share yang telah diperiksa, disertai alasan, versi sumber, pelaku dan jejak audit. Nama bebas tidak otomatis dianggap orang yang sama.
- Share yang belum memiliki Kontak, termasuk yang belum memiliki referensi registrasi, tersedia dalam antrean terpisah. Pengurus meninjau sumber muzakki melalui Data Master Kontak dan memilih Kontak yang sudah terverifikasi. Nama sama dan sumber rumah tangga tidak otomatis dipetakan sebagai individu.
- Jika share lebih dahulu dipetakan ke Kontak, penautan arsip berikutnya mempertahankan Kontak yang sudah terverifikasi. Jika sumber Kontak kemudian dikoreksi melalui operasi yang sah, hubungan share dan peserta sumber ikut diperbarui secara atomik; nominal, status dan snapshot historis dipertahankan.
- Jalur registrasi lama tidak terpasang pada rute aplikasi aktif. Migrasi 187 menjadikan tabel registrasi dan peserta lama hanya-baca bagi klien, sementara pencatatan baru memakai operasi Kontak. Sebelum penerapan pada lingkungan lain, periksa apakah ada konsumen API lama di luar repositori.

## Bukti dan batas

- Pemeriksaan baca-saja database lokal pada 20 November 2026: **0 registrasi, 0 peserta lama dan 0 share**. Pengguna mengonfirmasi database lokal adalah sumber yang digunakan dan tidak ada data Qurban lama di lingkungan lain. Tidak ada data yang perlu dipetakan; tidak ada identitas yang ditebak atau dibuat.
- Pada database sintetis, pengujian mencakup registrasi–hewan–peserta–share, share tanpa registrasi, nama sama, sumber rumah tangga, sumber berubah, penolakan akses viewer, retry, koreksi sumber, dan pemeliharaan nilai serta snapshot. Build aplikasi dan pengujian komponen antrean lulus.
- Checklist 7.5 mencatat selesainya implementasi dan verifikasi lokal. Migrasi Kontak hingga 189 **belum diterapkan ke database operasional**. Jika suatu saat ada data lama baru yang diimpor, pengurus perlu meninjau antrean dan menyelesaikan keputusan yang belum pasti sebelum menyatakan data itu telah dipetakan.
- Task 7.7–7.8 dan penerimaan menyeluruh tahap Qurban tetap terpisah. Hasil pengujian sintetis bukan hasil uji pengurus pada data operasional.
