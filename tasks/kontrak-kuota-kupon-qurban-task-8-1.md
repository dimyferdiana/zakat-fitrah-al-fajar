# Inventaris dan keputusan kupon Qurban — task 8.1

Status: **inventaris dan keputusan pengurus selesai**. Daftar di bawah memisahkan perilaku kode saat ini dari aturan yang telah ditetapkan. Tidak ada penerbitan atau perubahan kupon pada task inventaris ini.

## Sumber yang diperiksa

| Sumber | Perilaku aktual |
| --- | --- |
| [Migrasi kupon 037](../zakat-fitrah-app/supabase/migrations/037_qurban_coupons.sql) | Satu tabel menyimpan event, tipe dan ID penerima, share opsional, nomor/token, status serta masa berlaku. Indeks `qurban_share_id` unik ketika tidak kosong, tanpa membedakan status. Awalnya dibuat pula indeks satu mustahik per event. |
| [Migrasi 038](../zakat-fitrah-app/supabase/migrations/038_qurban_enhancements.sql) | Menghapus indeks satu mustahik per event; karena itu kondisi database saat ini tidak menjamin satu kupon mustahik per event. |
| [Hook kupon](../zakat-fitrah-app/src/hooks/useQurbanCoupons.ts) | Penerbitan mustahik menambahkan satu kupon per ID terpilih per permintaan tanpa kuota server. Kupon terkait share memakai `qurban_share_id`. Kupon distribusi pengurban memakai `qurban_share_id = NULL`. |
| [Panel pengurban](../zakat-fitrah-app/src/components/qurban/PengurbanCouponPanel.tsx) | Aplikasi menghitung target berdasarkan ID muzakki per event: bila ada share sapi target 5, bila hanya kambing target 3. Beberapa share tidak melipatgandakan target dan sapi+kambing memilih target sapi. Ini perilaku lama dan belum sesuai keputusan di bawah. |
| [Pemilih mustahik](../zakat-fitrah-app/src/components/qurban/MustahikCouponPicker.tsx) | Kandidat diambil dari mustahik aktif, maksimal 200 per permintaan. UI memperingatkan kupon aktif/tertebus yang sudah ada, tetapi petugas tetap dapat melanjutkan. Pengecekan itu bukan pembatasan server. |

## Tiga jenis pencatatan kupon saat ini

1. **Mustahik:** `recipient_type = mustahik`, ID penerima menunjuk data mustahik, tanpa share. Migrasi 038 mengizinkan beberapa baris per penerima/event; aplikasi belum menyimpan sumber hak dan kuota per Kontak.
2. **Terkait share peserta:** `recipient_type = muzakki` dan `qurban_share_id` berisi ID share. Tombol di daftar peserta hanya muncul untuk share berstatus lunas, tetapi hook penerbitan belum memvalidasi status itu di server. Indeks database mengizinkan paling banyak satu baris untuk share tersebut, termasuk kupon yang sudah dibatalkan. Kode mencoba membatalkan kupon aktif sebelum membuat yang baru, tetapi indeks yang sama dapat menyebabkan pembuatan ulang gagal setelah pembatalan; kedua langkah lama tidak atomik.
3. **Distribusi pengurban:** `recipient_type = muzakki`, `qurban_share_id = NULL`; target 5/3 dihitung di klien tanpa memeriksa status lunas share. Perhitungan menjumlahkan kupon berstatus `active` dan `redeemed`, mengecualikan `cancelled`, tetapi tidak mengecualikan kupon `active` yang tanggal berlakunya telah lewat. Operasi insert menerima jumlah dari klien dan belum memvalidasi kuota di server.

Ketiga bentuk ini tidak membuktikan apakah seorang individu yang sama boleh menggabungkan hak dari kategori yang berbeda. ID muzakki dan mustahik adalah ID sumber yang berbeda; kesamaan atau perbedaan ID tidak membuktikan kesamaan individu. Kontak dan keputusan sumber yang ditinjau harus digunakan sebagai dasar identitas.

Pemeriksaan baca-saja database lokal 20 November 2026 menemukan **0 kupon**. Indeks yang ada adalah kunci utama, token unik dan share unik; indeks satu mustahik per event memang tidak ada. Tidak ada data pribadi atau isi kupon yang diambil, dan hasil ini bukan bukti aturan operasional pengurus.

## Keputusan yang sudah diberikan pengguna — 21 November 2026

- **Mustahik:** jumlah awal adalah satu kupon per penerima; pengurus boleh mengubah jumlahnya untuk setiap orang, tanpa batas maksimum yang ditetapkan.
- **Pengurban sapi:** satu sapi memiliki paling banyak tujuh slot peserta. Jumlah awal kupon distribusi adalah lima untuk setiap bagian sapi yang lunas; pengurus dapat menyesuaikan jumlahnya. Contoh: dua bagian sapi lunas menghasilkan jumlah awal sepuluh kupon.
- **Pengurban kambing:** jumlah awal tiga kupon per orang untuk bagian kambing yang lunas dan dapat disesuaikan pengurus. Untuk kombinasi jenis hewan, dasar awal dihitung dari bagian lunas masing-masing: contoh satu bagian sapi dan satu kambing yang lunas menghasilkan 5 + 3 = 8 kupon sebelum penyesuaian pengurus.
- **Share dan kupon distribusi:** share menjadi bukti kepesertaan; pengambilan daging menggunakan kupon distribusi. Share dan kupon distribusi tidak dihitung sebagai dua hak pengambilan terpisah. Keputusan ini tidak mengubah atau membatalkan kupon yang sudah ada.
- **Hak lebih dari satu kategori:** jika satu orang sekaligus pengurban dan mustahik, pengurus memutuskan haknya kasus per kasus. Jangan otomatis menjumlahkan atau mengambil jumlah tertinggi.
- **Pembayaran:** hanya share yang **lunas** yang menjadi dasar penerbitan kupon distribusi pengurban. Jika orang yang sama memiliki share lain yang belum lunas, share yang sudah lunas tetap dapat menjadi dasar penerbitan; share yang belum lunas belum menghasilkan hak kupon.

## Contoh penerapan per event

| Kondisi | Jumlah awal sebelum penyesuaian pengurus |
| --- | --- |
| Dua bagian sapi lunas | 10 kupon distribusi. |
| Satu bagian sapi lunas dan satu belum lunas | 5 kupon distribusi, berdasarkan bagian yang lunas. |
| Satu bagian sapi dan satu kambing lunas | 8 kupon distribusi, berdasarkan 5 + 3. |
| Satu mustahik | 1 kupon; pengurus dapat mengubahnya tanpa maksimum yang ditetapkan. |
| Satu orang pengurban dan mustahik | Hak ditentukan pengurus kasus per kasus, tidak dijumlahkan otomatis. |

## Batas dan tindak lanjut

Task 8.2–8.5 mengimplementasikan keputusan yang telah disahkan beserta validasi server, aturan per event, retry, penerbitan/pembatalan dan penebusan atomik. Keputusan di dokumen ini belum mengubah perilaku aplikasi saat ini. Jangan menganggap status penerimaan Zakat Fitrah sebagai persetujuan hak Qurban. Kupon yang sudah ada, termasuk yang dibatalkan atau sudah ditebus, harus dipertahankan untuk peninjauan dan rekonsiliasi; penanganan kupon share lama perlu ditinjau dalam migrasi tanpa pembatalan otomatis, dan penerbitan ulang tidak boleh menghapus riwayat.
