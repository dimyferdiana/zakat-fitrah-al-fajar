# Progres verifikasi task 9.1–9.3

Tanggal 28 November 2026. Semua data pengujian adalah data sintetis di Supabase lokal; tidak ada data operasional yang dimigrasikan.

## Matriks dan cakupan (9.1)

[Matriks bukti](matriks-bukti-kontak-task-9-1.md) mencakup 55 FR dan 31 AC, jalur implementasi, perintah atau fixture, bukti tahap, lingkungan, hasil yang telah dilaporkan dan batasnya. Hasil tahap sebelumnya tidak disamakan dengan penerimaan akhir. Matriks juga meninjau jalur baru dan operasi historis setiap tahap.

Ada ketidaksesuaian yang harus diselesaikan pada tahap 9.7: daftar task saat ini mencentang 8.10, tetapi [hasil uji 8.10](hasil-uji-pengurus-task-8-10.md) masih menyatakan hasil kedua pengurus belum dicatat. Pada 6.7, pengurus dilaporkan mandiri tetapi lingkungan yang digunakan belum pasti. Jangan menghitung pengujian browser otomatis sebagai uji manusia.

## Backup, restore dan uji sumber lama (9.2)

`node tests/contact-task9-restore-local.mjs` membuat dua database sementara dari skema lokal terkini, mengisi empat sumber orang termasuk dua nama sama, rumah tangga dan belum jelas, tautan akun, pembayaran, share Qurban dan pinjaman; membandingkan kolom bisnis dan referensi setelah dump/restore; dan menghapus database sementara. Fixture fondasi memeriksa batch sebagian gagal, antrean dan retry; dua guard yang diperkenalkan setelah fixture lama dinonaktifkan **hanya dalam transaksi fixture historis** dan rollback. Empat fixture Qurban menguji hak, penerbitan, penebusan dan riwayat dengan guard normal. Hasil: lulus. Vault dan skema realtime tidak termasuk dump sintetis.

Runner lama `node tests/contact-migration-local.mjs` gagal karena menyalin skema terkini lalu memasukkan akun yang hanya cocok dengan skema sebelum guard akun; tidak ada kegagalan migrasi operasional yang disimpulkan. `node tests/contact-foundation-local.mjs` juga tidak dapat diterapkan ulang pada skema yang sudah mempunyai tabel Kontak.

`node tests/contact-task9-upgrade-local.mjs` merekonstruksi skema publik 001–149 dalam database sementara, mengisi data lama sintetis, lalu menerapkan migrasi 150–201. Fixture mencakup individu bernama sama, rumah tangga, identitas belum jelas, akun lama, mustahik belum terhubung, pembayaran dan pemasukan, registrasi/peserta/share/kupon Qurban lama, serta pinjaman. Nilai dan referensi kolom yang dipilih dibandingkan sebelum migrasi, sesudah migrasi dan pemetaan, serta setelah dump/restore; tautan sumber yang telah dipetakan juga diperiksa setelah restore. Batch gagal sebagian dan retry diuji pada skema hasil migrasi. Seluruh pemeriksaan tersebut lulus; guard yang diperkenalkan setelah fixture fondasi dinonaktifkan hanya selama transaksi rollback fixture historis. Database sementara dihapus. Restore sintetis bukan simulasi pemulihan operasional dan tidak membuktikan seluruh data atau objek storage eksternal.

## Hubungan baru dan audit (9.3)

Fixture lokal `contact-zakat-local.sql` lulus dengan rollback. Fixture `contact-qurban-entitlement-local.sql`, `contact-qurban-recipient-selection-local.sql`, `contact-qurban-issuance-local.sql`, `contact-qurban-redemption-local.sql`, `contact-qurban-coupon-review-local.sql` dan `contact-qurban-distribution-history-local.sql` lulus. `node tests/contact-qurban-issuance-concurrency-local.mjs` dan `node tests/contact-qurban-redemption-concurrency-local.mjs` lulus untuk penerbitan dan penebusan bersamaan. Hasil ini membuktikan skenario pada fixture tersebut, bukan secara otomatis seluruh jalur UI, impor, API, undangan dan data operasional.

Temuan sebelum migrasi 202: jalur bukti sedekah aktif memakai `resolveDonorRecord` untuk memasukkan donor langsung ke `muzakki`; uji role authenticated dan RLS berhasil menyimpan orang dan bukti tanpa pemetaan Kontak. Setelah migrasi 202–204, formulir memilih Kontak dan pembuatan bukti menggunakan RPC idempoten; insert langsung `authenticated` pada bukti dicabut. Hasil pengujian lanjutan dan batasannya dicatat di [task 9.3–9.6](verifikasi-kontak-terpusat-task-9-3-9-6.md). `createMuzakkiRecord` dipakai `WargaForm`, tetapi `DataMasterWarga` tidak ditemukan pada rute aktif dan perlu ditelusuri lebih lanjut. Klaim **100% semua jalur** masih menunggu pemeriksaan seluruh jalur impor, undangan, audit dan retry melalui server/API.
