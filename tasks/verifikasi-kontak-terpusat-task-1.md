# Inventaris dan rancangan awal Kontak — task 1

Pemeriksaan 13 November 2026, branch `feature/kontak-terpusat-zakat-qurban`, commit `0cc9b1b`. Ini rancangan kerja, bukan bukti penerimaan implementasi. Katalog diperoleh dari Supabase lokal, bukan lingkungan operasional; [hasil katalog](../zakat-fitrah-app/tests/contact-catalog-baseline.json) memakai query read-only [foundation-inventory.sql](../zakat-fitrah-app/tests/foundation-inventory.sql). Katalog memuat 51 tabel, 205 policy, 132 fungsi, 0 view dan 28 FK yang memenuhi filter query; angka FK bukan seluruh FK skema. Katalog pelengkap [SQL](../zakat-fitrah-app/tests/contact-catalog-extra.sql) dan [hasil](../zakat-fitrah-app/tests/contact-catalog-extra.results.json) mencakup seluruh 105 FK dan 49 trigger noninternal pada skema public lokal. Periksa katalog aktual sebelum implementasi. Data pribadi tidak diambil.

## Identitas dan dependensi

| Sumber / konsumen | Kontrak existing dan risiko |
|---|---|
| `muzakki` | ID UUID dipakai sebagai orang sekaligus partisipasi; `nama_kk`, `nama_lengkap`, `jenis_identitas`, `identitas_terverifikasi`, `aktif`, `rumah_tangga_id`, NIK dan atribut identitas. `rumah_tangga_id` menunjuk `muzakki`. Tidak semua baris adalah individu. |
| Zakat | `pembayaran_zakat.muzakki_id` FK CASCADE; `pemasukan_uang`, `pemasukan_beras` FK SET NULL; `bukti_sedekah.donor_id` SET NULL. `mustahik.orang_id` FK RESTRICT opsional; distribusi menunjuk `mustahik.id`. ID transaksi dan nilai harus tetap. |
| Pinjaman | `loan_customers.person_id`, `loans.guarantor_id`, `loan_contract_invalidations.person_id` menunjuk `muzakki` RESTRICT. `loan_customers.auth_user_id` menunjuk Auth; dokumen punya snapshot dan perubahan identitas dapat membatalkan dokumen (060–061, 082). Jangan memindahkan atau mengganti ID tanpa regresi. |
| Akun | `public.users.id` adalah identitas profil/Auth; undangan belum membawa Kontak. `loan_customers` menghubungkan individu–Auth; sejak 086 pengurus dapat ditautkan sebagai nasabah. Mode sesi diatur server melalui 085 dan `auth.tsx`. Jangan mengasumsikan setiap Auth memiliki profil staff atau sebaliknya. |
| Qurban | `qurban_shares.muzakki_id` FK RESTRICT, share ke hewan dan hewan ke event. `qurban_coupons.recipient_type/recipient_id` polimorfik, sehingga integritas target perlu diperiksa sesuai tipe; share dan event harus direkonsiliasi. |
| Proteksi | Migrasi 041 dan 065–070: jenis individu/rumah tangga/belum diverifikasi, larangan hapus permanen, guard kolom sistem, `person_set_active`, `person_confirm_household`, `person_add_household_member`, `loan_confirm_individual`, `person_update_name`, `person_map_mustahik` dan trigger validasi/locking. `person_creation_requests` menyimpan kunci retry. Hak aktual dapat berubah oleh migrasi berikutnya; katalog adalah sumber status lokal. |

`QurbanForm`/`QurbanTable` dan `useQurban` masih ada tetapi pencarian referensi `src` tidak menemukan pemanggil komponen tersebut di halaman/rute aktif; `/qurban` saat ini memakai model event/hewan/share (`Qurban.tsx`). Hook lama tetap merupakan jalur tulis potensial jika dipanggil kembali, bukan bukti pemakaian operasional. Migrasi 036 membuat event arsip dan hewan per registrasi, mencocokkan pemegang hanya berdasarkan nama, membuat muzakki peserta baru, membagi nominal berdasarkan kapasitas dan melewati urutan di atas kapasitas. Ia tidak menyimpan kunci sumber pada hasil; jangan jalankan ulang atau menyimpulkan hasil konversi unik tanpa rekonsiliasi dan keputusan pemetaan.

## Jalur baca dan tulis yang harus dipertahankan

| Alur | Entry point / perilaku baseline | Tindak lanjut |
|---|---|---|
| Warga | `DataMasterWarga`, `WargaForm`, `useMuzakki` membaca/menulis `muzakki`; impor `WargaImportDialog` insert langsung | Daftar Kontak server, audit, impor per baris dan pemetaan; pertahankan ID lama. |
| Penerimaan | `MuzakkiCreatableCombobox`, `PemasukanForm`, `PemasukanBerasForm`, `useMuzakki` dan hooks pemasukan menulis muzakki/transaksi; `BulkPemasukanForm`/`useBulkPembayaran` menulis pemasukan massal | Validasi di server pada semua jalur, ID permintaan dan pemulihan lintas langkah. |
| Mustahik | `useMustahik`, `MustahikForm`, `ImportTahunLalu`, `MustahikLinkDialog`, `RiwayatMustahik` | Pisahkan identitas dari atribut program dan tinjau `orang_id` kosong; pertahankan distribusi. |
| Akun | `DataMasterPengguna`, `useInvitations`, Edge `invitation-manager` dan `loan-customer-account` | Auth/profil/link memerlukan operasi dan pemulihan lintas layanan. |
| Qurban | `AddPesertaDialog`, `SlotAssignDialog`, `useQurbanShares`, `MustahikCouponPicker`, `useQurbanCoupons`, `QurbanScan`, `qurbanReceipt`, ekspor/cetak | Pemilihan Kontak, transaksi atomik slot/kupon, identitas historis; picker existing dibatasi 200. |
| API / RLS | PostgREST langsung, RPC dan Edge Functions; policy dan grants per katalog | UI saja tidak cukup; uji setiap role/mode pada server. |
| Offline/demo | `offlineStore.ts` dan `VITE_OFFLINE_MODE`; tidak identik dengan server | Tentukan kemampuan yang didukung, uji atau jelaskan batasan sebelum mengaktifkan jalur baru. |
| Riwayat/ekspor | `useMuzakki` menggabungkan transaksi, Qurban, sedekah, mustahik dan Pinjaman; `couponExport`, `thermalCouponPrint` | Terapkan izin per sumber dan pertahankan snapshot/dokumen. |

## Kontrak rancangan dan transisi

Usulan nama `contacts`, `contact_family_relationships`, `contact_source_mappings`, `contact_review_items`, `contact_audit` dan `contact_operations`; nama final dan migrasi ditetapkan saat task 2. ID Kontak UUID stabil; nama lengkap wajib, atribut pribadi opsional, status dan versi perubahan. Satu Kontak hanya individu. `muzakki` tetap sumber referensi dan ID legacy sampai seluruh konsumen dipindahkan; hanya individu yang dikonfirmasi boleh dipetakan satu-ke-satu, rumah tangga/belum jelas masuk antrean. Jangan otomatis menganggap setiap `muzakki.id` individu atau memindahkan transaksi rumah tangga kepada anggota. Pemetaan menyimpan tipe dan ID sumber, versi, hasil, alasan, pelaku, waktu, status dan ID Kontak jika diputuskan; sumber dapat mempunyai beberapa anggota dengan keputusan cakupan terpisah.

Identitas terkini kanonis di Kontak; `mustahik` menyimpan kategori, jumlah anggota, catatan dan status program; pembayaran menyimpan jumlah jiwa, uang/beras, tahun dan cakupan saat transaksi. Relasi muzakki baru menyimpan Kontak dan status program, tanpa mengubah nilai transaksi lama. Akun menyimpan link Kontak–Auth terpisah dari role/profil dan sesi; aturan satu akun aktif sementara adalah rancangan, konflik lama ditinjau. Partisipasi Qurban menghubungkan Kontak–share–hewan–event; pendaftar, pembayar, atas nama, sumber hak dan kuota ditentukan pada task 7–8. Snapshot transaksi/dokumen terdahulu tidak ditimpa; bila tidak ada snapshot, tandai identitas terkini sebagai demikian.

Versi transisi: **legacy v0** ialah tabel/RPC existing sebagaimana katalog, tanpa janji Kontak; **Kontak v1** ialah kontrak baru server berizin dengan versi record, request ID dan hasil retry, disediakan berdampingan. Adaptor pembacaan menggunakan pemetaan bila ada dan menampilkan status sumber bila belum; penulisan baru beralih per tahap hanya setelah semua entry point tahap memakai validasi server. Jangan membiarkan dua sumber mengubah identitas kanonis tanpa aturan sinkronisasi eksplisit. Pemetaan `mustahik.id`, `loan_customers.id`, Auth UUID, `qurban_shares.id` dan ID transaksi tetap; simpan referensi silang alih-alih mengganti ID.

## Migrasi dan pemulihan yang diusulkan

1. Inventaris read-only pada snapshot konsisten; catat versi skema, waktu, jumlah per sumber/status, FK, referensi polimorfik, duplikasi dan nilai bisnis. Lakukan backup terverifikasi beserta uji restore di lingkungan terisolasi; jangan salin PII ke laporan.
2. Jalankan dry-run pada salinan terisolasi. Identifikasi sumber dengan pasangan `(jenis sumber, ID stabil)` dan versi isi; jangan gunakan nama sebagai kunci. Kelompokkan individu pasti, rumah tangga, belum jelas, konflik dan referensi rusak. Simpan hasil dan alasan; tidak ada penggabungan otomatis berdasarkan nama atau telepon.
3. Batch transaksional per unit keputusan, dengan ID batch/baris dan hash input; ulangi hasil identik, tahan input berubah untuk peninjauan, dan simpan kegagalan per baris. Lock versi sumber saat konfirmasi. Data rumah tangga dan transaksi tetap di sumber sampai pengurus menentukan cakupan.
4. Bandingkan jumlah, ID/FK, status, nominal/beras/jiwa, event/share/kupon dan saldo/angsuran Pinjaman sebelum dan sesudah. Verifikasi akses dan dokumen. Hentikan aktivasi tahap bila berbeda tanpa penjelasan.
5. Pemulihan: hentikan penulisan fitur, simpan log operasi setelah checkpoint, pulihkan backup terverifikasi ke lingkungan terisolasi, rekonsiliasi lalu gunakan prosedur deployment/restore yang disetujui. Jangan rollback dengan menghapus ID yang telah direferensikan; koreksi tautan melalui operasi diaudit. Praktik ini perlu diuji pada task 2.7 dan 9.2.

Pencatatan baru pada tahap aktif wajib Kontak individu aktif dan izin server; pembacaan/koreksi historis dapat merujuk sumber belum dipetakan dengan label dan audit. Tidak mengubah transaksi historis hanya karena kontak dinonaktifkan.

## Wireframe teks dan navigasi

- Data Master → **Kontak** `/data-master/kontak`: pencarian server, filter status, tabel Nama | ID | Alamat | Telepon | Status, paginasi, Tambah; baris → profil. Redirect `/data-master/warga` dan pertahankan parameter rincian yang valid setelah kontrak rute ditetapkan.
- Profil: identitas, keluarga, program/riwayat berizin, audit dan sumber yang perlu ditinjau; Edit, status dan Kembali. Form dialog/sheet berlabel, error/fokus pertama, perlindungan perubahan belum disimpan dan konflik versi.
- Pemilih: cari seluruh data → kandidat dengan ID/alamat/telepon/keluarga → pilih atau Tambah Kontak → tinjau kandidat duplikat → pakai/buat dengan alasan → kembali ke formulir tanpa kehilangan input.
- Antrean: filter sumber/status/jenis → rincian sumber dan kandidat → konfirmasi individu atau buat anggota → tampilkan dampak → simpan keputusan/alasan. Transaksi rumah tangga tidak dipindahkan otomatis.
- Pengguna: pilih/tambah Kontak → email dan role → ringkasan undangan; admin menangani konflik dan retry. Qurban peserta/slot dan penerima memakai pemilih yang sama; ringkasan event/share atau hak/kuota sebelum simpan.
- Pakai komponen proyek `dialog`, `sheet`, `alert-dialog`, `popover`, `command` bila tersedia, `table`, `pagination-bar`, `form`, `select`, `badge` dan status/error; uji fokus dan keyboard pada desktop/ponsel. Admin/petugas mengelola identitas sesuai FR; viewer/nasabah dibatasi server dan mode sesi, admin mengelola akun/koreksi yang disyaratkan.

## Keputusan dan pertanyaan

Sementara: satu akun aktif per individu sebagai hipotesis FR-KON-028, bukan keputusan final; nama wajib, kolom lain opsional; hubungan keluarga minimal antarindividu dengan penanggung jawab opsional dan larangan self/duplikat. Target 10.000/3 detik dan uji satu admin + satu petugas adalah target rancangan, belum diterima sebagai hasil pengujian. Perlu pengurus: pemilik dan kapasitas batch, bentuk hubungan keluarga yang berubah, konflik akun aktual, kolom pribadi, volume/perangkat, kuota lintas share/kategori, konteks pendaftar/pembayar/atas nama, wakil pengambil dan prioritas Pinjaman. Data operasional dan peserta uji belum tersedia; jangan mengisi jumlah atau hasil secara asumsi.

## Pemetaan bukti dan pekerjaan

| Cakupan | Task dan bukti yang direncanakan |
|---|---|
| FR 001–012, 032–038; AC 01–07, 20–21 | 1–3: katalog, fixture identitas/migrasi, RLS/API, browser dan rekonsiliasi; AC 07/21 perlu uji sebelum/sesudah. |
| FR 013–024; AC 08–14, 20–21 | 4: UI/impor/API/retry dan rekonsiliasi transaksi/dokumen. |
| FR 025–031; AC 15–18, 21 | 5: akun, undangan, mode dan konkurensi. |
| FR 039–043; AC 19–22 | 6: antrean/koreksi, audit, uji tugas pengurus. |
| FR 044–047, 052–055; AC 23–25, 29–31 | 7: peserta/slot/dokumen, data lama dan konkurensi. |
| FR 048–055; AC 26–31 | 8: hak/kuota, kupon, scan, koreksi dan uji pengurus. |
| Semua FR 001–055 dan AC 01–31 | 9: matriks per ID dan bukti aktual, performa, keamanan dan penerimaan akhir. |

Matriks di atas adalah peta kelompok, bukan klaim cakupan per ID atau hasil penerimaan.

## Hasil baseline lokal

Tanggal 13 November 2026, commit `0cc9b1b`, Windows, Supabase lokal `127.0.0.1`, Edge Functions lokal dan Playwright Edge headless. `npm.cmd test`: 23 berkas / 66 tes lulus. `npm.cmd run lint`: lulus. `npm.cmd run build`: lulus dengan peringatan Vite tentang `export.ts` yang diimpor statis dan dinamis. `npm.cmd run test:local:sql`: 14 fixture lulus. `test:task3:security`, `test:task3:accounts`, `test:task6:role-guard`, `test:task4-6:integration`, `test:task3:browser`, `test:task4-6:browser`, `test:task9:legacy-smoke`: lulus (browser berturut-turut 1, 1 dan 2 tes). Uji keamanan pertama berhenti ketika Edge belum berjalan; pengulangan dengan Edge berjalan lulus. Server Edge yang dimulai untuk pengujian dihentikan setelahnya. Hasil ini baseline modul existing, bukan penerimaan Kontak.

[Fixture agregat sintetis](../zakat-fitrah-app/tests/contact-synthetic-inventory.sql) dan [hasilnya](../zakat-fitrah-app/tests/contact-synthetic-inventory.results.json): 5 sumber orang (3 individu, 1 rumah tangga, 1 belum jelas), satu grup nama sama dan satu grup konflik NIK, 2 orang berbagi telepon, 3 hubungan program (1 belum terhubung, 1 referensi rusak), 1 akun belum terhubung, 4 baris transaksi ilustratif. Fingerprint MD5 terurut nilai/referensi contoh `c1111c6160698b751eaabdf46fc9061d`; ini sidik jari fixture ilustratif, bukan nilai finansial atau relasi aktual database. Fixture CTE tidak menulis data, sehingga tidak menguji constraint, migrasi atau pemulihan skema sesungguhnya.

**Pelengkapan task 1:** [inventaris entry point statis](inventaris-entrypoint-kontak.md) memuat 368 lokasi panggilan terkait yang ditemukan pada `src` dan Edge Functions; katalog pelengkap mencakup trigger dan FK. [Kontrak v1](kontrak-kontak-v1.md) menetapkan entitas, kardinalitas, sumber kanonis, operasi, error dan transisi. [Matriks per FR/AC](matriks-kontak-fr-ac.md) mencatat task dan bukti yang direncanakan. Inventaris statis adalah acuan pemeriksaan perubahan berikutnya, bukan jaminan bahwa data operasional atau integrasi eksternal yang tidak terdapat di repository telah terinventarisasi.

[Fixture skema aktual](../zakat-fitrah-app/tests/contact-schema-baseline.sql) dijalankan dua kali melalui `node tests/contact-schema-baseline.mjs` di Supabase lokal; runner memeriksa host lokal, nilai bisnis serta fingerprint dan menyebabkan rollback seluruh statement dengan pengecualian yang disengaja. [Hasil](../zakat-fitrah-app/tests/contact-schema-baseline.results.json) mencakup 2 individu bernama sama dengan telepon bersama, 1 rumah tangga, 1 belum jelas, 1 program dan 1 akun belum terhubung. NIK duplikat serta orang tidak valid pada mustahik ditolak; 1 kupon mustahik dengan referensi polimorfik rusak berhasil dibuat sebagai contoh risiko di skema saat ini. Fixture mencakup pembayaran rumah tangga 100.000/2 jiwa, distribusi 5 kg, hewan/share 2.500.000, kupon, pinjaman dan angsuran 1.000.000. Fingerprint MD5 terurut dari JSON nilai bisnis dan hubungan yang dinormalisasi: Zakat `fe2b904d3cd5428837c4e0a553d61bdd`, Qurban `f3d8436e4fc028461dc962e2b58add3d`, Pinjaman `8443e7820204d1a1ae42bcf03059a4fd`. MD5 di sini hanya deteksi perbedaan fixture, bukan integritas kriptografis. SQL dilakukan dalam satu statement yang sengaja gagal sehingga tidak meninggalkan fixture; uji ini belum melakukan migrasi atau restore.

**Cakupan operasional menunggu:** sebelum dry-run produksi, pengurus/administrator yang berwenang harus mencatat waktu snapshot, versi migrasi dan jumlah agregat per `muzakki.jenis_identitas`, status verifikasi/aktif, mustahik `orang_id` kosong/tidak valid, akun Auth/profil/nasabah belum terhubung atau konflik, grup NIK/nama berpotensi ganda, FK serta penerima polimorfik kupon yang tidak memiliki target sesuai `recipient_type`. Periksa juga `qurban_registrations`/`qurban_participants` dan hasil migrasi 036 terhadap event/hewan/share, nilai pembayaran/distribusi/kupon, serta `loan_customers`/pinjaman/dokumen. Gunakan hanya agregat dalam laporan dan simpan akses ke rincian pada lingkungan berizin. Sumber operasional, penanggung jawab, kapasitas batch, perangkat dan peserta uji belum tersedia; tidak ada jumlah atau keputusan pengurus yang diasumsikan. Penerapan, dry-run, restore, hasil uji tugas, dan penerimaan FR/AC tetap dikerjakan pada task 2?9.
