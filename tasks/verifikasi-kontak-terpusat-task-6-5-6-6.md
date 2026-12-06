# Verifikasi task 6.5–6.6 — tahap 4

Status: panduan dan pengujian penerimaan lokal tahap 4 selesai. Pengujian memakai data sintetis; migrasi 150–184 belum diterapkan ke database operasional dan tidak ada batch operasional yang diklaim selesai. Uji tugas dengan pengurus tetap pada task 6.7; admin dan petugas sudah dinyatakan tersedia.

## Panduan dan batch

[Panduan pengurus](panduan-pengurus-kontak-task-6.md) mencakup tambah langsung, nama sama, identitas terkini, sumber rumah tangga, akun dan setiap jenis koreksi. Panduan memuat hasil batch sintetis yang selesai, langkah menangani kegagalan dan daftar pekerjaan pemetaan operasional yang jumlah serta penanggung jawabnya belum diketahui. Bukti sumber batch berasal dari [fixture fondasi](../zakat-fitrah-app/tests/contact-foundation-local.sql), bukan data pengurus sebenarnya.

## Hasil penerimaan tahap 4

| Kriteria | Hasil dan batas |
| --- | --- |
| AC-KON-19 | Lulus pada data sintetis: antrean menemukan sumber/program/akun dan kandidat; koreksi akun, keluarga, mustahik dan sumber menampilkan dampak dan mencatat audit. Kasus konflik, versi usang, retry, izin dan penulisan langsung diperiksa. |
| AC-KON-20 | Lulus pada alur lokal yang diuji: antrean dan keempat jenis koreksi diuji di browser desktop 1366×768 dan ponsel 390×844; navigasi keyboard, tombol, filter dan dialog diperiksa pada alur antrean. Ini bukan hasil uji tugas manusia atau pemeriksaan seluruh halaman aplikasi. |
| AC-KON-21 | Lulus pada cakupan sintetis tahap 4: nilai dan ID pembayaran/distribusi serta snapshot dan versi dokumen dibandingkan sebelum/sesudah koreksi di browser dan API. Fixture SQL memeriksa hubungan akun nasabah, share Qurban, dokumen dan invalidasi kontrak Pinjaman, audit, backup/restore dan izin. Penerimaan keuangan, Qurban, Pinjaman dan rekonsiliasi lengkap dengan data operasional tetap task 9. |

## Perintah dan lingkungan

- `CONTACT_BROWSER_E2E=1` dan `CONTACT_BROWSER_SPEC=tests/browser/contact-issue-queue.spec.mjs,tests/browser/contact-profile-correction.spec.mjs,tests/browser/contact-relationship-correction.spec.mjs,tests/browser/contact-role-boundaries.spec.mjs,tests/browser/contact-real-api.spec.mjs`, lalu `node tests/contact-migration-local.mjs`: 10 skenario browser lulus, bersama migrasi, SQL, API, backup dan restore database sementara.
- Dengan runner yang sama dan `CONTACT_BROWSER_SPEC=tests/browser/contact-correction-impact.spec.mjs`: dua skenario desktop/ponsel lulus. Keduanya membuat pembayaran dan distribusi sintetis, melakukan koreksi melalui browser, lalu membandingkan ID, nilai, snapshot, versi dokumen serta audit melalui API.
- [Pemeriksaan role API](../zakat-fitrah-app/tests/contact-roles-local.mjs) memeriksa respons penolakan untuk petugas, viewer, nasabah, akun nonaktif dan anonim pada delapan fungsi pratinjau/koreksi; juga memeriksa mode nasabah dan batas inventaris akun pada antrean. Fixture SQL [koreksi](../zakat-fitrah-app/tests/contact-relationship-correction-local.sql) dan [akun](../zakat-fitrah-app/tests/contact-account-correction-local.sql) memeriksa integritas, audit dan larangan bypass.
- `npm.cmd test -- --run`: 79 uji lulus; `npm.cmd run lint`, `npm.cmd run build` dan 14 fixture `npm.cmd run test:local:sql` lulus. Fixture SQL baseline dibatalkan setelah pengujian.

Runner migrasi membuat database dan PostgREST sementara dari skema lokal tanpa menyalin data operasional; database serta container sementara dibersihkan. Browser memakai akun uji Supabase lokal untuk masuk dan mengarahkan RPC yang diuji ke API sintetis. Uji role API menggunakan token terpisah sesuai role/mode. Pengujian tersebut tidak membuktikan hasil pada runtime deployment atau data operasional.
