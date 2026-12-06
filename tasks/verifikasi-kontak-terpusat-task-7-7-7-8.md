# Verifikasi task 7.7 dan 7.8 — peserta Qurban

## Riwayat dan perhitungan

- Profil Kontak menampilkan share yang benar-benar terhubung, event/tanggal, hewan, slot, nominal, status pembayaran, sumber registrasi/peserta lama jika telah ditinjau, serta nomor dan status penebusan kupon yang terkait share. Token kupon tidak disertakan. Identitas historis yang tidak tersedia dinyatakan demikian.
- Dashboard menghitung seluruh data di server: jumlah share dan jumlah Kontak peserta unik disajikan terpisah. Individu yang memiliki beberapa share atau mengikuti lebih dari satu event dihitung sekali dalam cakupan filter. Share tanpa Kontak dan sumber lama yang belum ditautkan ditampilkan sebagai jumlah yang masih perlu ditinjau; nama yang belum pasti tidak dianggap individu.
- Registrasi lama yang telah ditautkan ke share tidak ditambahkan lagi sebagai partisipasi kedua. Sumber lama yang belum ditautkan tidak diasumsikan termasuk event tertentu. Nilai nominal seluruh share diberi label yang mencakup status belum bayar.
- Akses langsung ke rincian peserta, registrasi, peserta sumber dan kupon dibatasi untuk admin/petugas. Viewer dapat mengakses agregat melalui operasi dashboard, tanpa detail identitas/token. Bucket foto Qurban tetap privat; kebijakan lama yang memperbolehkan baca anonim dihapus.

## Hasil regresi sintetis

- Build aplikasi lulus. Enam uji komponen/PDF lulus, termasuk retry, pemulihan input, peninjauan sumber, identitas historis, konteks perwakilan dan status kupon kedaluwarsa.
- Uji migrasi dan API pada database sintetis terpisah lulus: peserta bernama sama, lebih dari satu share per individu, lintas event, 1.001 share tanpa terpotong batas API, sumber lama terkait/tidak terkait, pencocokan dan koreksi Kontak, nilai dan status, kupon serta snapshot, retry, serta dua petugas memperebutkan slot terakhir.
- Uji desktop 1366×768 dan ponsel 390×844 lulus pada browser dengan API dan database sintetis: pemilihan Kontak bernama sama menggunakan keyboard, penambahan Kontak dari slot hewan, pendaftaran beberapa share, pemetaan registrasi lama, profil, dashboard, dan unduhan bukti PDF. Respons jaringan pertama disimulasikan hilang setelah transaksi tersimpan; retry menghasilkan satu transaksi, bukan duplikat.
- Uji role pada API mencakup admin, petugas, viewer, akun tidak aktif, anonim dan akun rangkap dalam mode nasabah, termasuk pembacaan/CSV langsung. Uji kebijakan storage mencakup petugas, viewer dan anonim pada objek foto sintetis; uji ini memeriksa izin storage di database, bukan tautan unduhan HTTP atau aplikasi Storage terpisah.

## Catatan kriteria penerimaan

| Kriteria | Hasil cakupan peserta |
| --- | --- |
| AC-KON-23 | Lulus pengujian otomatis: Kontak existing, pembeda nama sama dan Kontak baru melalui slot menghasilkan share yang terhubung. |
| AC-KON-24 | Lulus pengujian otomatis: beberapa share, dua petugas bersamaan dan retry setelah respons hilang. |
| AC-KON-25 | Lulus pada data sintetis: referensi sumber, riwayat, nominal/status dan penghitungan share diperiksa tanpa menghitung registrasi terkonversi dua kali. |
| AC-KON-29 | Bagian peserta diuji: identitas saat dicatat, koreksi sumber, nomor/token dan status kupon dipertahankan serta bukti peserta diperiksa. Koreksi hak penerima serta cetak/unduhan kupon distribusi termasuk tahap 8. |
| AC-KON-30 | Bagian peserta diuji untuk role/mode, API/CSV, kebijakan foto privat, dua ukuran layar dan aktivasi pilihan melalui keyboard. Uji menyeluruh aksesibilitas dan unduhan HTTP Storage belum dilakukan. |
| AC-KON-31 | Rekonsiliasi hitungan, nominal dan status peserta lulus pada data sintetis. **Belum selesai sebagai penerimaan keseluruhan:** tugas pengurus untuk peserta/distribusi dan hasil nyata belum dicatat; kuota dan distribusi berada pada tahap 8. |

Task 7.8 dicentang untuk regresi otomatis dalam cakupan peserta, bukan sebagai klaim bahwa semua kriteria lintas tahap telah diterima. Task 7.0 tetap terbuka. Migrasi Kontak sampai 189 belum diterapkan ke database aplikasi yang digunakan; pengujian di atas tidak mengubah data operasional.
