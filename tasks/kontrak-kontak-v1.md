# Kontrak rancangan Kontak v1 dan transisi

Status: rancangan implementasi task 1, 13 November 2026; belum diterapkan. Nama tabel/RPC di bawah merupakan kontrak yang diusulkan dan harus diperiksa pada task 2 sebelum migrasi. Ketentuan kuota dan perwakilan Qurban serta akun ganda operasional masih menunggu pengurus.

## Entitas, kardinalitas dan sumber

| Entitas usulan | Kunci / aturan | Kanon dan kompatibilitas |
|---|---|---|
| `contacts` | UUID PK; `full_name` nonkosong; `address`, `phone`, `rt`, `rw`, `nik`, jenis kelamin, tanggal lahir dan catatan opsional; `active`, `version` bigint, waktu | Identitas terkini kanonis. NIK kosong boleh berulang; NIK terisi valid dan unik sesuai aturan existing setelah konflik lama ditinjau. Telepon tidak unik. Optimistic lock pada `version`. |
| `contact_family_relationships` | PK UUID; `contact_id`, `related_contact_id`, jenis, penanggung jawab opsional, status dan versi. Keduanya FK Kontak; self dilarang; uniqueness pasangan normalisasi sesuai jenis/status | Hubungan antarindividu, bukan implikasi pemilik transaksi. Sejarah perubahan diaudit. Kebutuhan perubahan keluarga dan cakupan tanggungan menunggu contoh pengurus. |
| `contact_source_mappings` | Sumber `(source_system, source_table, source_id)` stabil, status `unreviewed`, `needs_decision`, `linked`; anggota/keputusan terpisah bila sumber rumah tangga memetakan banyak individu | Simpan referensi, hash/versi sumber, actor, waktu, alasan, jenis keputusan dan cakupan; tidak pernah menyimpulkan pemilik transaksi hanya dari anggota. Satu sumber individu terkonfirmasi maksimal satu Kontak aktif; konflik lama perlu review. |
| `contact_review_items` | Jenis/sumber/status, kandidat, keputusan berbeda/tertunda, pelaku, waktu, versi | Duplikasi, akun/program tak tertaut, sumber ambigu, NIK konflik, referensi rusak. Keputusan bukan penghapusan sumber. |
| `contact_operations` dan `contact_audit` | Unik `(actor, operation, request_id)` dengan hash input, status dan hasil; audit append-only pelaku, waktu, alur, alasan, before/after | Request sama/input sama mengembalikan hasil; request sama/input berbeda ditolak. Audit tidak menyimpan kredensial/token. Hak baca audit dan ekspor diperiksa server. |
| Zakat | Hubungan muzakki baru `contact_id` dengan status; `mustahik.orang_id` lama tetap sampai adaptor siap, lalu hubungan program referensi Kontak; transaksi mempertahankan ID dan sumber | Kontak kanonis identitas terkini; tahun, jumlah jiwa, uang/beras, kategori dan status berasal dari transaksi/program. Cakupan keluarga dan snapshot transaksi disimpan pada transaksi. Tidak mengubah FK historis secara otomatis. |
| Akun | Link Auth UUID–Kontak terpisah role `public.users` dan `loan_customers.auth_user_id`; audit dan status | Satu akun aktif per individu adalah usulan, bukan keputusan final; konflik legacy ditahan. Pengurus merangkap nasabah menggunakan kemampuan/mode server existing. |
| Qurban | Share → hewan → event dipertahankan; link share → Kontak, dan hak → event/Kontak/sumber/kuota | Nominal/status di share, harga/biaya di hewan, kupon/status/token di penerbitan; snapshot/versi koreksi tak ditimpa. Kuota dan pendaftar/pembayar/atas nama ditentukan task 7–8. |
| Pinjaman | `loan_customers.person_id` dan `loans.guarantor_id` tetap menunjuk sumber `muzakki` saat transisi | Peta `muzakki.id → contact.id` hanya untuk individu terkonfirmasi. Jangan menunjuk kontak baru langsung ke FK lama sebelum adaptor/kontrak dan trigger invalidasi dokumen diuji. |

Untuk sumber muzakki individu yang terbukti satu-ke-satu, usulan awal ialah memakai UUID `muzakki.id` sebagai UUID Kontak untuk mempertahankan korelasi; tetap simpan mapping eksplisit dan periksa tabrakan. Rumah tangga dan jenis belum jelas tidak otomatis menjadi Kontak; anggota baru memperoleh UUID tersendiri. `mustahik.id`, `auth.users.id`, transaksi, hewan, share, kupon, nasabah dan pinjaman tetap tidak berubah. Jika identitas duplikat atau bukti tidak cukup, tahan dan minta keputusan; jangan pilih berdasarkan nama.

## API v0/v1 dan semantik

**v0:** tabel/PostgREST dan RPC existing, termasuk `person_*`, `loan_confirm_individual`, `loan_*` dan Edge Functions, tetap tersedia bagi konsumen belum dimigrasikan. Tidak ada klaim validasi Kontak. Selama koeksistensi, perubahan identitas legacy harus diarahkan melalui adaptor yang sama atau ditolak untuk sumber yang telah dikonversi; tugas 2 harus memilih dan menguji mekanisme satu penulis sebelum fitur diaktifkan. Jangan membuat dual-write tanpa transaksi dan pemulihan.

**v1 usulan (RPC server, bukan tersedia sekarang):**

| Operasi | Input utama | Hasil / kontrak |
|---|---|---|
| `contact_list_v1` | pencarian, filter status, page size dibatasi, cursor stabil atau halaman | data berizin, total/cursor dan status kosong; pencarian mencakup seluruh data berizin. NIK sensitif tidak dicantumkan di URL atau log. |
| `contact_get_v1` / `contact_candidates_v1` | ID / atribut pencarian | detail dan versi / kandidat beserta pembeda; kolom sensitif mengikuti izin. |
| `contact_create_v1` | request UUID, nama, atribut, keputusan kandidat dan alasan bila membuat individu berbeda | Kontak dan versi; deduplikasi idempoten per operasi; duplicate NIK ditolak dan konflik lama ditinjau. |
| `contact_update_v1` | ID, expected version, field yang berubah, alasan, request UUID | nilai dan versi baru; `VERSION_CONFLICT` mengembalikan versi terbaru yang boleh dibaca tanpa menimpa input. |
| `contact_set_active_v1` | ID, expected version, status, alasan, request UUID | status dan ringkasan dampak; pemilihan baru mensyaratkan aktif, koreksi historis tetap dapat membaca sumber. |
| `contact_family_mutate_v1` | dua Kontak, jenis, tindakan, versi, request UUID | hubungan tervalidasi, audit; self dan pasangan duplikat ditolak. |
| `contact_review_decide_v1` | source key, source version, keputusan, contact ID/anggota, alasan, request UUID | linked/needs_decision atau konflik sumber; perubahan relasi dan audit atomik; anggota rumah tangga tidak mengalihkan transaksi. |
| `contact_export_v1` | filter, kolom diizinkan, request UUID | hasil berizin; catat aktor dan cakupan ekspor tanpa mencatat data sensitif dalam audit. |

Error terstruktur minimal `VALIDATION_ERROR` (field), `FORBIDDEN`, `NOT_FOUND`, `DUPLICATE_NIK`, `DUPLICATE_CANDIDATE`, `VERSION_CONFLICT`, `REQUEST_MISMATCH`, `INACTIVE_CONTACT`, `SOURCE_CHANGED`; respons tidak membocorkan keberadaan data di luar izin. Setiap operasi mutasi memeriksa role aktif dan mode server dalam transaksi yang sama, mengunci versi terkait, menyimpan perubahan/audit/hasil request atomik. Proses melibatkan Auth/Edge lintas sistem menggunakan status operasi dan langkah kompensasi/retry, bukan mengaku atomik lintas layanan. Admin/petugas mengelola identitas, admin mengelola akun dan koreksi yang disyaratkan; viewer/nasabah hanya kemampuan yang disahkan server. Pencarian dan ekspor sensitif memerlukan kebijakan kolom yang ditinjau, bukan akses direktori otomatis.

## Migrasi bertahap dan sumber identitas

1. Hanya baris individu terkonfirmasi disalin/mapped otomatis setelah pemeriksaan konflik NIK, ID dan relasi; sumber tidak pasti dan dokumen/kupon polimorfik masuk review. Dry-run menghasilkan hitungan per status, hasil tiap sumber, hash dan perbedaan tanpa mutasi.
2. Untuk setiap batch, transaksi per sumber mengunci versi, menulis keputusan/mapping/audit/hasil; request sama/input identik mengembalikan hasil, kegagalan parsial tidak mengulang baris berhasil. Batch lama tetap tersedia. Bila sumber berubah setelah dry-run, tahan dan ulangi review.
3. Ketika tahap konsumen diaktifkan, semua penulisan baru melalui API v1/server yang memeriksa Kontak aktif dan hak. Pembacaan legacy memakai data sumber bila mapping kosong dan menandainya; transaksi koreksi lama mempertahankan ID/snapshot. Identitas terkini di layar yang sudah bermigrasi dibaca dari Kontak, dan perubahan hanya dari satu sumber penulis.
4. Backup konsisten dan restore terisolasi sebelum penerapan, fingerprint nilai dan relasi serta hasil verifikasi sesudah tiap batch; perbedaan tak dijelaskan menghentikan aktivasi. Pulihkan dengan backup teruji dan rekonsiliasi semua penulisan setelah checkpoint; rencana ini diuji task 2.7/9.2, bukan bukti bahwa restore sudah diuji.
