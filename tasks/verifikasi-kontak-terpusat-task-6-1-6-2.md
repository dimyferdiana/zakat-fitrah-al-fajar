# Verifikasi task 6.1–6.2 — antrean pemeriksaan

Status: implementasi dan pengujian lokal dengan data sintetis. Migrasi 150–179 belum diterapkan pada database operasional.

## Cakupan

- Antrean menunjukkan identitas sumber muzakki yang belum dipetakan, kegagalan batch, mustahik yang belum terhubung atau mempunyai hubungan identitas yang bertentangan, akun yang belum terhubung/berprofil atau mempunyai konflik, dan pasangan Kontak dengan nama sama. Jenis, status, sumber, ID, keputusan, alasan, pelaku dan waktu ditampilkan sesuai data yang tersedia. Sumber lama yang belum ditinjau tidak memiliki keputusan dan pelaku.
- Akun hanya ditampilkan kepada admin. Petugas dapat memeriksa sumber, program dan kandidat sesuai kewenangan Kontak; viewer dan nasabah tidak dapat membaca antrean. Filter jenis, status dan sumber serta paginasi diterapkan di server.
- Tautan membuka sumber muzakki tertentu, rincian mustahik tertentu, akun tertentu, dan Kontak terkait. Koreksi tautan yang telah terlanjur salah belum tersedia di sini dan menjadi task 6.3.
- Kandidat nama sama diperiksa per pasangan Kontak. Keputusan **individu berbeda** memerlukan alasan, menyimpan kedua ID, pelaku dan waktu, mencatat audit, dan tetap terlihat pada filter sudah ditinjau. Penyimpanan menggunakan ID permintaan untuk retry; keputusan sebelumnya tidak ditimpa diam-diam. Nama yang sama adalah petunjuk, bukan bukti duplikasi. Pembuatan Kontak dengan nama sama yang sebelumnya sudah memiliki alasan tetap muncul sebagai kandidat sampai pasangan tersebut diperiksa secara eksplisit; alasan lama tidak otomatis dianggap keputusan untuk pasangan tertentu.
- Antrean ini memerlukan koneksi server dan menyatakan keterbatasan tersebut dalam mode demo. Sumber Qurban dan penyesuaian kontrak peserta dikerjakan pada task 7; penerimaan lintas tahap tetap pada task 9.

## Verifikasi

- `node tests/contact-migration-local.mjs`: menerapkan migrasi ke database sementara dan memeriksa [antrean SQL](../zakat-fitrah-app/tests/contact-issue-queue-local.sql), termasuk filter, paginasi, batch gagal, retry, audit, akses admin/petugas/viewer serta backup/restore fixture.
- Dengan `CONTACT_BROWSER_E2E=1` dan `CONTACT_BROWSER_SPEC=tests/browser/contact-issue-queue.spec.mjs,tests/browser/account-review.spec.mjs`, runner yang sama lulus untuk empat skenario browser: filter dan keputusan kandidat pada desktop dan ponsel, navigasi sumber, mustahik dan akun, serta peninjauan akun menggunakan API sintetis lokal.
- `npm.cmd test -- --run`: 79 uji unit lulus. `npm.cmd run lint` dan `npm.cmd run build` lulus. Pengujian penerimaan lengkap antrean dan dampak koreksi pada desktop/ponsel tetap task 6.6, sementara uji pengurus sebenarnya tetap task 6.7.
