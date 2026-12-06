# Verifikasi fondasi server Kontak — task 2

Tanggal 13 November 2026. Perubahan hanya berupa migrasi repository; tidak diterapkan ke database operasional. Pengujian memakai Supabase/Docker lokal dan data sintetis.

## Implementasi

- Migrasi 150 menambahkan Kontak individu, hubungan keluarga, pemetaan, antrean, audit, operasi idempoten serta penyimpanan hasil batch. Tabel tidak dapat diakses langsung oleh anon/authenticated; fungsi server memeriksa admin/petugas aktif dan mode pengurus melalui `loan_is_staff()`.
- Migrasi 151 menyediakan hubungan keluarga, daftar sumber termasuk belum ditinjau, keputusan individu/rumah tangga dan anggota. Identitas sumber `muzakki` yang telah dipetakan dilindungi dari penulisan legacy; perubahan melalui Kontak disinkronkan ke sumber tersebut agar pembaca dan trigger invalidasi dokumen Pinjaman existing tetap bekerja. Snapshot sumber sebelum pemetaan dicatat di audit. Saat alamat Kontak kosong, sumber legacy yang wajib alamat menerima string kosong. Status Kontak tersinkron ke status individu legacy; status program dan akun tidak diubah otomatis.
- Migrasi 152 menyediakan batch dengan hasil per sumber, retry, antrean kegagalan dan penyelesaian setelah retry; ringkasan dampak status dan ekspor yang mencatat pelaku/kolom/jumlah tanpa menyimpan hasil ekspor pada audit. Pengulangan ID ekspor yang telah selesai ditolak dengan `EXPORT_ALREADY_COMPLETED`; gunakan ID baru untuk ekspor baru.
- Pencarian mencakup seluruh Kontak yang berizin dan paginasi; kandidat nama sama dan NIK divalidasi, telepon dapat dipakai bersama. Penyimpanan menggunakan request ID, alasan, versi dan audit. Kontak aktif menjadi syarat pembentukan hubungan baru pada fungsi fondasi; integrasi seluruh jalur Zakat/akun/Qurban tetap dilakukan pada tahap berikut.

## Bukti lokal

- `node tests/contact-foundation-local.mjs`: lulus; menjalankan ketiga migrasi dan fixture SQL dalam satu transaksi lalu rollback. Menguji nama sama, NIK lintas Kontak/legacy, telepon bersama, keluarga dan audit, retry, versi lama, pencarian berhalaman, sumber rumah tangga, pemetaan individu, antrean, batch gagal lalu dilanjutkan, retensi transaksi Zakat dan share Qurban, sinkronisasi identitas legacy, dampak/status, ekspor, admin/petugas/viewer/nonaktif/anon dan mode nasabah. Fixture `people-foundation-local.sql` dan `loan-contract-local.sql` juga dijalankan bersama migrasi.
- `node tests/contact-migration-local.mjs`: lulus; membuat dua database sementara dengan skema lokal tanpa data operasional, menerapkan migrasi dan memetakan individu sintetis. ID/relasi dan nominal transaksi Zakat, share Qurban dan Pinjaman dibandingkan sebelum/sesudah pemetaan dan setelah backup/restore. Menguji dua update paralel: satu berhasil, satu konflik versi. PostgREST sementara di loopback menguji API daftar, pembuatan, retry, konflik versi, penolakan viewer/anon dan akses tabel langsung. Database serta container sementara dibersihkan; data vault tidak ikut backup sintetis.
- `npm.cmd test`: 23 berkas, 66 tes lulus. `npm.cmd run lint`: lulus. Build baseline task 1 lulus; tidak ada perubahan kode frontend pada task ini.

## Penerimaan dan batasan

Untuk fondasi server, pencarian/paginasi (AC-02), nama sama (AC-03), sumber rumah tangga/anggota (AC-04), audit dan konflik versi (AC-05), status dan dampak (AC-06), serta batch gagal/retry (AC-07) telah diuji pada fixture. Penerimaan antarmuka, perangkat dan alur pengguna tetap task 3. Bukti regresi shared AC-21 yang dijalankan di sini meliputi data dan fixture identitas/kontrak; regresi penuh seluruh alur dan penerimaan akhir tetap task 9. Tidak ada klaim bahwa data operasional sudah diinventaris, dimigrasi atau dipulihkan. Keputusan pengurus yang tercatat pada task 1 tetap terbuka.
