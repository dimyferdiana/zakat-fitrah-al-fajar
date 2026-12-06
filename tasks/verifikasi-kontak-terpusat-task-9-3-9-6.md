# Verifikasi task 9.3–9.6

## Kinerja daftar dan pencarian (9.6)

`node tests/contact-task96-performance-local.mjs` membuat database dan PostgREST sementara dengan 10.000 Kontak sintetis, satu akun admin, token JWT dan RLS aktif; server serta database uji dibersihkan setelah selesai. Pengukuran dari browser mencakup durasi permintaan dan pembacaan respons JSON, bukan waktu render antarmuka React. Satu pemanasan diikuti lima sampel untuk tiap skenario.

Perangkat: Windows 10.0.26300, Intel Core i7-10750H 2,60 GHz, 12 logical CPU, RAM 15,8 GiB; Microsoft Edge 158.0.4370.45 headless. Hasil milidetik:

| Skenario | Lima sampel | Median | Maksimum |
| --- | --- | ---: | ---: |
| Daftar halaman pertama | 12,3; 14,5; 15,1; 13,6; 12,9 | 13,6 | 15,1 |
| Cari Kontak ke-9999 | 78,5; 80,5; 66,7; 57,7; 59,7 | 66,7 | 80,5 |
| Daftar halaman ke-400 | 273,1; 313,6; 243,0; 220,7; 241,4 | 243,0 | 313,6 |

Seluruh sampel API berada di bawah usulan 3 detik untuk 10.000 Kontak. Target tersebut masih usulan yang belum dikonfirmasi pengurus; hasil ini bukan klaim bahwa layar lengkap siap digunakan dalam tiga detik pada perangkat operasional. Pengukuran UI penuh dan perangkat aktual perlu dilakukan pada tahap penerimaan/performa berikutnya.

## Hubungan donor dan keamanan

Migrasi 202 menyediakan penghubung Kontak donor tanpa mendaftarkannya sebagai muzakki, serta menolak bukti baru atau perubahan donor yang tidak memiliki Kontak aktif dan terverifikasi. Bukti lama dapat diperbarui tanpa memaksa perubahan donor. Formulir bukti sedekah sekarang memakai pemilih Kontak; `tests/contact-sedekah-guard-local.sql` dan `node tests/contact-sedekah-browser-local.mjs` lulus pada data sintetis. Pengulangan penghubung untuk Kontak yang sama mengembalikan orang yang sama dan menghasilkan audit bridge. Migrasi 202 telah diterapkan ke Supabase lokal.

Migrasi 203 memperketat RLS bukti sedekah: admin dan petugas dapat mengakses bukti; penghapusan dibatasi ke admin. `tests/contact-sedekah-rls-local.sql` lulus dengan viewer dan petugas pada role database sesungguhnya. Migrasi 203 telah diterapkan ke Supabase lokal. Penerapan ke lingkungan remote dan data operasional tidak dilakukan.

Migrasi 204 menyediakan pembuatan bukti yang atomik dan idempoten: satu ID permintaan yang sama mengembalikan bukti yang sama, input berbeda ditolak, dan audit dicatat sekali. Insert langsung oleh `authenticated` dicabut. Formulir menyimpan permintaan tertunda di sesi browser dan menyediakan pengulangan setelah halaman dimuat ulang. `contact-sedekah-idempotency-local.sql` lulus; browser dengan API sintetis memutus respons setelah commit, memuat ulang, mengulang permintaan yang sama, mengunduh PDF dan menguji dua permintaan bersamaan. Migrasi 204 diterapkan pada Supabase lokal.

`node tests/contact-task9-upgrade-local.mjs` diulang dengan migrasi sampai 204: perbandingan kolom dan referensi historis, pemetaan, batch sebagian gagal/retry, backup/restore dan penolakan bukti yang tidak memiliki Kontak lulus pada database sintetis sementara.

Pengujian lanjutan `node tests/contact-task93-api-local.mjs` melalui PostgREST dan sesi admin sungguhan pada database sintetis menguji impor Kontak secara bersamaan, pemetaan ke sumber muzakki, pendaftaran mustahik dan retry, penolakan referensi hilang, serta transaksi massal beras dengan dua permintaan bersamaan dan penolakan isi retry yang berubah. Fixture undangan menguji tiga role, penerimaan bersamaan dan retry melalui Auth/PostgREST; browser Qurban memeriksa pendaftaran, hak, penerbitan dan penebusan oleh admin serta petugas.

Rekonsiliasi read-only menggunakan `tests/contact-task93-reconcile-local.sql` pada database sintetis yang dipakai pengujian: akun 7/7, hubungan program muzakki 1/1, mustahik 1/1, penerimaan yang menyebut orang 3/3, share Qurban 2/2, hak Qurban 2/2, kupon distribusi 2/2, bukti sedekah 2/2, dan akun nasabah 2/2 memiliki hubungan Kontak yang sesuai. Setiap pasangan angka adalah jumlah yang valid/jumlah diperiksa. Penerimaan anonim tanpa referensi orang dan data lama belum dipetakan mengikuti kontrak masing-masing dan tidak dihitung sebagai hubungan individu baru. Hasil ini terbatas pada fixture dan jalur yang diuji; bukan audit seluruh data operasional atau integrasi eksternal.

## Regresi dan keamanan awal

Setelah perubahan formulir sedekah, `npm.cmd test` lulus 105 tes pada 46 berkas, `npm.cmd run lint` dan `npm.cmd run build` lulus. Baseline task 1.4: 66 tes pada 23 berkas, lint dan build lulus; peringatan build `export.ts` yang diimpor statis dan dinamis juga ada pada baseline. Satu pengujian Qurban sempat gagal akibat waktu tunggu tetap saat suite lain berjalan bersamaan; tes diperbaiki agar menunggu tombol secara terbatas, kemudian suite unit lulus.

`npm.cmd run test:local:sql` pada skema saat ini **lulus 14/14 fixture**, sama dengan jumlah fixture baseline. Tujuh fixture akun diperbarui dengan data Kontak dan pemetaan akun yang benar; fixture viewer membuat sesi baru setelah penonaktifan mencabut sesi lama. Fixture rumah tangga membentuk data historis dengan guard dinonaktifkan sebentar dalam transaksi yang dibatalkan, mengaktifkan kembali guard, dan menggunakan API Kontak untuk transaksi baru. Tidak ada guard aplikasi yang dinonaktifkan secara permanen. Runner melaporkan semua kegagalan dan mengembalikan status gagal bila ada fixture gagal.

`node tests/contact-task95-security-local.mjs` lulus melalui API dan RLS pada database sintetis terpisah, mencakup role admin/petugas/viewer/nasabah/nonaktif, akun rangkap, mode sesi, direktori, CSV/ekspor, audit dan foto Qurban privat. Dengan `CONTACT_REAL_AUTH_E2E=1`, pengujian juga menjalankan GoTrue dan kotak surel sintetis untuk undangan, konfirmasi, login, kegagalan dan retry. Handler Edge dimuat dalam Node dengan layanan sintetis sungguhan, bukan runtime Deno atau surel operasional. Browser `contact-task95-browser-local.mjs` memeriksa URL admin, petugas pada viewport 390 px, viewer, nasabah, akun rangkap dan akun nonaktif serta perpindahan mode. Fixture SQL Pinjaman, dokumen dan foto privat serta browser dokumen Qurban juga lulus. Uji tugas manusia dan konsolidasi perangkat tetap task 9.7.

| Kriteria | Status |
| --- | --- |
| AC-KON-21 | Regresi sintetis lokal lulus: 14 fixture SQL, kontrol role/mode dan dokumen/foto, Qurban serta Pinjaman. Tidak membuktikan data atau deployment operasional. |
| AC-KON-30 | Role dan mode diuji pada API/RLS dan URL browser, termasuk petugas di 390 px, CSV/ekspor dan dokumen/foto. Audit perangkat menyeluruh serta uji tugas manusia tetap task 9.7. |
