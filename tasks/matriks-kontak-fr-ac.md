# Matriks FR dan AC - rencana pembuktian

Tanggal 13 November 2026. Semua status adalah **direncanakan**, bukan hasil penerimaan. Task yang tercantum berasal dari rujukan eksplisit pada daftar task ditambah cakupan tahap. Task 9.1 mengisi implementasi, perintah, lingkungan, hasil dan bukti aktual per ID. SQL/API mencakup RLS, retry, konkurensi dan rekonsiliasi jika sesuai; browser mencakup desktop, ponsel dan keyboard jika sesuai. Hasil task 1 hanya baseline.

| FR | Task implementasi / rujukan | Bukti yang direncanakan |
|---|---|---|
| FR-KON-001 | Tahap task 2-3; 1.5, 2.0, 2.2, 3.0, 3.1, 3.3, 9.0, 9.1; 9.1 | Sistem menyediakan halaman Kontak pada Data Master dengan nama, alamat, telepon, status, ID dan akses ke rincian; SQL/API dan browser sesuai tahap |
| FR-KON-002 | Tahap task 2-3; 1.5, 1.7, 2.0, 2.1, 3.0, 3.4, 9.0, 9.1; 9.1 | Kontak baru mewakili individu dan mempunyai ID stabil serta nama lengkap wajib; SQL/API dan browser sesuai tahap |
| FR-KON-003 | Tahap task 2-3; 1.5, 1.7, 2.0, 2.1, 3.0, 3.5, 9.0, 9.1; 9.1 | Sistem mendukung hubungan keluarga, pilihan penanggung jawab, serta penambahan anggota; SQL/API dan browser sesuai tahap |
| FR-KON-004 | Tahap task 2-3; 1.5, 2.0, 2.1, 2.5, 3.0, 3.5, 9.0, 9.1; 9.1 | Sistem mempertahankan referensi rumah tangga dan jenis identitas catatan lama untuk ditinjau; SQL/API dan browser sesuai tahap |
| FR-KON-005 | Tahap task 2-3; 2.0, 3.0, 9.0, 9.1; 9.1 | Daftar Kontak menyediakan pembeda nama sama melalui ID, alamat, telepon dan hubungan keluarga yang tersedia; SQL/API dan browser sesuai tahap |
| FR-KON-006 | Tahap task 2-3; 2.0, 2.3, 3.0, 9.0, 9.1; 9.1 | Pembuatan Kontak menampilkan kandidat duplikat sebelum penyimpanan berdasarkan atribut yang tersedia; SQL/API dan browser sesuai tahap |
| FR-KON-007 | Tahap task 2-3; 2.0, 2.3, 2.6, 3.0, 9.0, 9.1; 9.1 | Admin dan petugas dapat menambah serta memperbarui identitas; SQL/API dan browser sesuai tahap |
| FR-KON-008 | Tahap task 2-3; 2.0, 2.3, 3.0, 3.6, 9.0, 9.1; 9.1 | Jika dua petugas mengubah Kontak yang sama, penyimpanan kedua mendeteksi perubahan versi; SQL/API dan browser sesuai tahap |
| FR-KON-009 | Tahap task 2-3; 2.0, 2.4, 3.0, 9.0, 9.1; 9.1 | Kontak dapat dinonaktifkan dan diaktifkan sesuai izin; SQL/API dan browser sesuai tahap |
| FR-KON-010 | Tahap task 2-3; 1.0, 1.1, 1.3, 2.0, 9.0, 9.1; 9.1 | Inventaris migrasi menghasilkan jumlah individu, rumah tangga, jenis belum jelas, tautan program, akun belum terhubung, kandidat duplikat dan referensi rusak; SQL/API dan browser sesuai tahap |
| FR-KON-011 | Tahap task 2-3; 1.0, 1.3, 1.6, 2.0, 2.7, 9.0, 9.1; 9.1 | Pemetaan lama dapat disimpan per catatan atau batch dengan hasil berhasil, tertahan, dan gagal; SQL/API dan browser sesuai tahap |
| FR-KON-012 | Tahap task 2-3; 1.0, 1.3, 1.6, 2.0, 2.7, 9.0, 9.1; 9.1 | Pemetaan mempunyai status belum ditinjau, perlu keputusan, dan terhubung; SQL/API dan browser sesuai tahap |
| FR-KON-013 | Tahap task 4; 4.0, 4.1, 4.2, 9.0, 9.1; 9.1 | Navigasi UPZ menggunakan label Daftar Muzakki dan Daftar Mustahik; SQL/API dan browser sesuai tahap |
| FR-KON-014 | Tahap task 4; 4.0, 4.2, 9.0, 9.1; 9.1 | Daftar Muzakki memuat nama, alamat, telepon, status hubungan serta aksi Riwayat Transaksi; SQL/API dan browser sesuai tahap |
| FR-KON-015 | Tahap task 4; 4.0, 4.3, 9.0, 9.1; 9.1 | Tambah Muzakki mendukung pencarian Kontak existing dan Tambah Kontak; SQL/API dan browser sesuai tahap |
| FR-KON-016 | Tahap task 4; 4.0, 4.3, 4.6, 9.0, 9.1; 9.1 | Pencatatan pemasukan memilih Kontak pembayar dan mempertahankan jenis pembayaran, tahun, jumlah jiwa, nominal, serta aturan perhitungan yang berlaku; SQL/API dan browser sesuai tahap |
| FR-KON-017 | Tahap task 4; 4.0, 4.3, 4.6, 9.0, 9.1; 9.1 | Daftar Mustahik menggunakan identitas Kontak dan atribut program berupa kategori/asnaf, jumlah anggota, catatan program serta status; SQL/API dan browser sesuai tahap |
| FR-KON-018 | Tahap task 4; 4.0, 4.3, 4.6, 9.0, 9.1; 9.1 | Tambah Mustahik mendukung Kontak existing atau pembuatan Kontak langsung; SQL/API dan browser sesuai tahap |
| FR-KON-019 | Tahap task 4; 4.0, 4.7, 9.0, 9.1; 9.1 | Perubahan identitas dari halaman program mengarahkan pengurus ke editor Kontak yang berwenang; SQL/API dan browser sesuai tahap |
| FR-KON-020 | Tahap task 4; 4.0, 4.4, 9.0, 9.1; 9.1 | Pembuatan Kontak beserta hubungan program menjamin hasil yang konsisten saat gagal atau diulang; SQL/API dan browser sesuai tahap |
| FR-KON-021 | Tahap task 4; 1.2, 4.0, 4.5, 9.0, 9.1; 9.1 | Aturan Kontak berlaku pada formulir utama, tambah langsung di transaksi, impor CSV/Excel, impor mustahik tahun lalu, transaksi massal dan API terkait; SQL/API dan browser sesuai tahap |
| FR-KON-022 | Tahap task 4; 4.0, 4.5, 9.0, 9.1; 9.1 | Impor menyediakan pratinjau, kandidat Kontak existing, keputusan pakai/buat/tunda, validasi per baris, dan ringkasan hasil; SQL/API dan browser sesuai tahap |
| FR-KON-023 | Tahap task 4; 4.0, 4.8, 9.0, 9.1; 9.1 | Rincian Muzakki menampilkan transaksi yang terhubung, filter tahun/periode, tanggal, jenis, nominal uang/beras, status dan tautan rincian; SQL/API dan browser sesuai tahap |
| FR-KON-024 | Tahap task 4; 4.0, 4.8, 9.0, 9.1; 9.1 | Dokumen dan transaksi historis mempertahankan identitas yang tersimpan saat pencatatan; SQL/API dan browser sesuai tahap |
| FR-KON-025 | Tahap task 5; 5.0, 5.1, 5.2, 9.0, 9.1; 9.1 | Setiap akun aplikasi baru dalam cakupan mempunyai tautan ke individu sebelum aktif digunakan; SQL/API dan browser sesuai tahap |
| FR-KON-026 | Tahap task 5; 5.0, 5.1, 5.6, 9.0, 9.1; 9.1 | Istilah pengguna biasa mencakup viewer dan akun nasabah yang tersedia pada aplikasi; SQL/API dan browser sesuai tahap |
| FR-KON-027 | Tahap task 5; 5.0, 5.3, 9.0, 9.1; 9.1 | Undangan menyimpan referensi Kontak, email tujuan, role yang dipilih, pengundang dan masa berlaku; SQL/API dan browser sesuai tahap |
| FR-KON-028 | Tahap task 5; 5.0, 5.3, 9.0, 9.1; 9.1 | Rancangan awal mendukung satu akun aktif per individu dengan kemampuan sesuai aplikasi, termasuk pengurus yang juga nasabah; SQL/API dan browser sesuai tahap |
| FR-KON-029 | Tahap task 5; 5.0, 5.5, 9.0, 9.1; 9.1 | Perubahan nama/alamat/telepon Kontak dan perubahan email login mempunyai alur validasi masing-masing; SQL/API dan browser sesuai tahap |
| FR-KON-030 | Tahap task 5; 5.0, 5.4, 5.5, 9.0, 9.1; 9.1 | Akun lama yang belum terhubung tetap mempunyai jalur masuk dan operasi sesuai kebijakan akses existing selama pemetaan bertahap; SQL/API dan browser sesuai tahap |
| FR-KON-031 | Tahap task 5; 5.0, 5.5, 9.0, 9.1; 9.1 | Penonaktifan Kontak, hubungan program, dan akun mempunyai dampak yang dijelaskan sebelum konfirmasi; SQL/API dan browser sesuai tahap |
| FR-KON-032 | Tahap task 2-3, 5; 1.8, 3.7, 9.0, 9.1; 9.1 | Admin dan petugas dapat membaca/mengelola Kontak sesuai keputusan pengguna; SQL/API dan browser sesuai tahap |
| FR-KON-033 | Tahap task 2-3, 5; 1.8, 9.0, 9.1; 9.1 | Akses audit identitas mengikuti izin pengurus; SQL/API dan browser sesuai tahap |
| FR-KON-034 | Tahap task 2-3, 5; 1.8, 3.2, 9.0, 9.1; 9.1 | Label Warga pada cakupan Data Master menjadi Kontak; SQL/API dan browser sesuai tahap |
| FR-KON-035 | Tahap task 2-3, 5; 1.8, 9.0, 9.1; 9.1 | Daftar memakai paginasi server, pencarian seluruh data berizin, keadaan memuat/kosong/gagal, serta filter aktif yang terlihat; SQL/API dan browser sesuai tahap |
| FR-KON-036 | Tahap task 2-3, 5; 1.8, 9.0, 9.1; 9.1 | Komponen antarmuka dalam cakupan menggunakan Shadcn UI yang tersedia pada repository; SQL/API dan browser sesuai tahap |
| FR-KON-037 | Tahap task 2-3, 5; 1.8, 9.0, 9.1; 9.1 | Formulir dan dialog menjaga input ketika gagal, menandai kolom bermasalah, mengarahkan fokus, menahan pengiriman berulang saat proses, dan menyediakan konfirmasi untuk perubahan belum tersimpan; SQL/API dan browser sesuai tahap |
| FR-KON-038 | Tahap task 2-3, 5; 1.4, 9.0, 9.1, 9.2; 9.1 | Setiap tahap melindungi referensi transaksi, perhitungan, izin dan dokumen pada Zakat, Qurban serta Pinjaman yang menggunakan identitas shared; SQL/API dan browser sesuai tahap |
| FR-KON-039 | Tahap task 6; 6.0, 6.1, 9.0, 9.1; 9.1 | Pengurus memperoleh antrean akun/program belum terhubung, identitas belum jelas, konflik identitas dan kandidat duplikat; SQL/API dan browser sesuai tahap |
| FR-KON-040 | Tahap task 6; 6.0, 6.2, 9.0, 9.1; 9.1 | Antrean menyediakan filter jenis masalah, status dan sumber serta tautan ke data terkait; SQL/API dan browser sesuai tahap |
| FR-KON-041 | Tahap task 6; 6.0, 6.3, 9.0, 9.1; 9.1 | Admin dapat memperbaiki tautan yang keliru setelah memeriksa dampak pada transaksi, keluarga, akun dan program lain; SQL/API dan browser sesuai tahap |
| FR-KON-042 | Tahap task 6; 6.0, 6.4, 9.0, 9.1; 9.1 | Profil Kontak menampilkan informasi terkini, hubungan keluarga, hubungan program yang diizinkan dan riwayat perubahan; SQL/API dan browser sesuai tahap |
| FR-KON-043 | Tahap task 6; 6.0, 6.5, 6.7, 9.0, 9.1; 9.1 | Panduan pengurus menjelaskan tambah langsung, pemilihan nama sama, pembaruan identitas, pemetaan rumah tangga lama dan pengelolaan akun; SQL/API dan browser sesuai tahap |
| FR-KON-044 | Tahap task 7; 7.0, 7.1, 7.2, 7.4, 9.0, 9.1; 9.1 | Tambah Peserta pada daftar peserta dan pengisian slot di rincian hewan memakai pemilih Kontak bersama; SQL/API dan browser sesuai tahap |
| FR-KON-045 | Tahap task 7; 7.0, 7.1, 7.2, 7.3, 9.0, 9.1; 9.1 | Satu individu dapat mempunyai beberapa share pada hewan atau event sesuai aturan partisipasi; SQL/API dan browser sesuai tahap |
| FR-KON-046 | Tahap task 7; 7.0, 7.1, 7.2, 9.0, 9.1; 9.1 | Formulir membedakan individu peserta, pendaftar/pembayar bila berbeda, serta nama atas nama yang memang tersedia pada sumber registrasi; SQL/API dan browser sesuai tahap |
| FR-KON-047 | Tahap task 7; 7.0, 7.2, 7.6, 9.0, 9.1; 9.1 | Daftar peserta, rincian hewan/share, status pembayaran dan bukti menggunakan relasi Kontak yang sama; SQL/API dan browser sesuai tahap |
| FR-KON-048 | Tahap task 8; 8.0, 8.1, 8.2, 9.0, 9.1; 9.1 | Penerima distribusi Qurban ditetapkan per event dengan referensi Kontak serta sumber/kategori hak; SQL/API dan browser sesuai tahap |
| FR-KON-049 | Tahap task 8; 8.0, 8.3, 8.4, 9.0, 9.1; 9.1 | Pencarian dan pemilihan massal penerima menjangkau seluruh data berizin melalui paginasi server; SQL/API dan browser sesuai tahap |
| FR-KON-050 | Tahap task 8; 8.0, 8.4, 8.6, 9.0, 9.1; 9.1 | Setiap kupon mempunyai hubungan yang dapat divalidasi ke event, Kontak penerima dan sumber hak; SQL/API dan browser sesuai tahap |
| FR-KON-051 | Tahap task 8; 8.0, 8.4, 8.5, 9.0, 9.1; 9.1 | Penerbitan kupon baru/ulang, pembatalan dan penebusan memvalidasi status, kedaluwarsa, event yang dipilih serta kewenangan di server; SQL/API dan browser sesuai tahap |
| FR-KON-052 | Tahap task 7-8; 8.0, 8.7, 9.0, 9.1; 9.1 | Kupon yang sudah diterbitkan tetap dapat dikenali melalui nomor/token dan referensi penerbitannya selama pemetaan Kontak; SQL/API dan browser sesuai tahap |
| FR-KON-053 | Tahap task 7-8; 7.7, 8.0, 8.8, 9.0, 9.1; 9.1 | Profil Kontak menyediakan riwayat Qurban berdasarkan izin, meliputi event/tahun, hewan, share, nominal/status pembayaran serta kupon dan status penebusan; SQL/API dan browser sesuai tahap |
| FR-KON-054 | Tahap task 7-8; 7.5, 8.0, 8.8, 9.0, 9.1; 9.1 | Migrasi menginventaris `qurban_registrations`, `qurban_participants`, `qurban_shares`, penerima muzakki/mustahik dan `qurban_coupons` beserta konsumen API-nya; SQL/API dan browser sesuai tahap |
| FR-KON-055 | Tahap task 7-8; 7.8, 8.0, 8.9, 8.10, 9.0, 9.1; 9.1 | Pengujian Qurban mencakup peserta baru/existing/nama sama, beberapa share, penerima lintas kategori, daftar melebihi 200 orang, slot bersamaan, penerbitan batch sebagian gagal, retry, kupon lama, koreksi tautan, pembatalan, kedaluwarsa dan pemindaian serentak; SQL/API dan browser sesuai tahap |

| AC | Task / rujukan | Bukti yang direncanakan |
|---|---|---|
| AC-KON-01 | Task 2-3; 3.0, 3.2, 3.7, 9.0, 9.1; 9.1 | Buka Data Master dan URL Warga lama; hasil dan bukti sesuai tahap |
| AC-KON-02 | Task 2-3; 2.0, 2.8, 3.0, 3.7, 9.0, 9.1; 9.1 | Cari individu di luar halaman pertama; hasil dan bukti sesuai tahap |
| AC-KON-03 | Task 2-3; 2.0, 2.8, 3.0, 3.7, 9.0, 9.1; 9.1 | Tambah dua individu bernama sama dengan atribut berbeda; hasil dan bukti sesuai tahap |
| AC-KON-04 | Task 2-3; 2.0, 2.8, 3.0, 3.7, 9.0, 9.1; 9.1 | Tambah anggota dari sumber rumah tangga lama; hasil dan bukti sesuai tahap |
| AC-KON-05 | Task 2-3; 2.0, 2.8, 3.0, 3.7, 9.0, 9.1; 9.1 | Admin/petugas mengubah identitas, termasuk dua perubahan bersamaan; hasil dan bukti sesuai tahap |
| AC-KON-06 | Task 2-3; 2.0, 2.8, 3.0, 3.7, 9.0, 9.1; 9.1 | Nonaktifkan Kontak yang mempunyai riwayat; hasil dan bukti sesuai tahap |
| AC-KON-07 | Task 2-3; 1.0, 1.6, 2.0, 2.8, 9.0, 9.1; 9.1 | Migrasi batch gagal sebagian lalu diulang; hasil dan bukti sesuai tahap |
| AC-KON-08 | Task 4; 4.0, 4.9, 9.0, 9.1; 9.1 | Tambah muzakki dari Kontak existing atau langsung saat transaksi; hasil dan bukti sesuai tahap |
| AC-KON-09 | Task 4; 4.0, 4.9, 9.0, 9.1; 9.1 | Tambah mustahik untuk individu yang juga muzakki; hasil dan bukti sesuai tahap |
| AC-KON-10 | Task 4; 4.0, 4.9, 9.0, 9.1; 9.1 | Simpan hubungan/transaksi gagal lalu dicoba ulang; hasil dan bukti sesuai tahap |
| AC-KON-11 | Task 4; 4.0, 4.9, 9.0, 9.1; 9.1 | Impor Kontak, impor mustahik tahun lalu dan transaksi massal; hasil dan bukti sesuai tahap |
| AC-KON-12 | Task 4; 4.0, 4.9, 9.0, 9.1; 9.1 | Kirim pencatatan baru melalui API dengan referensi hilang/tidak berizin; hasil dan bukti sesuai tahap |
| AC-KON-13 | Task 4; 4.0, 4.9, 9.0, 9.1; 9.1 | Buka rincian muzakki/mustahik lintas tahun; hasil dan bukti sesuai tahap |
| AC-KON-14 | Task 4; 4.0, 4.9, 9.0, 9.1; 9.1 | Ubah identitas setelah dokumen/transaksi terbit; hasil dan bukti sesuai tahap |
| AC-KON-15 | Task 5; 5.0, 5.7, 9.0, 9.1; 9.1 | Undang admin, petugas atau viewer dari Kontak; hasil dan bukti sesuai tahap |
| AC-KON-16 | Task 5; 5.0, 5.7, 9.0, 9.1; 9.1 | Pembuatan akun gagal, undangan diulang atau diterima bersamaan; hasil dan bukti sesuai tahap |
| AC-KON-17 | Task 5; 5.0, 5.7, 9.0, 9.1; 9.1 | Akun lama belum terhubung dan pengurus merangkap nasabah; hasil dan bukti sesuai tahap |
| AC-KON-18 | Task 5; 5.0, 5.7, 9.0, 9.1; 9.1 | Petugas mengubah identitas dan mencoba mengubah role/kredensial; hasil dan bukti sesuai tahap |
| AC-KON-19 | Task 6; 6.0, 6.6, 9.0, 9.1; 9.1 | Tinjau akun/program belum terhubung dan salah tautan; hasil dan bukti sesuai tahap |
| AC-KON-20 | Task 3-9; 6.6, 9.0, 9.1; 9.1 | Jalankan alur pada desktop/ponsel menggunakan keyboard; hasil dan bukti sesuai tahap |
| AC-KON-21 | Task 1-9; 1.4, 5.7, 6.6, 9.0, 9.1, 9.5; 9.1 | Jalankan regresi keuangan, RLS, akun, Qurban dan Pinjaman terkait; hasil dan bukti sesuai tahap |
| AC-KON-22 | Task 6; 6.7, 9.0, 9.1; 9.1 | Admin dan petugas menyelesaikan tugas operasional; hasil dan bukti sesuai tahap |
| AC-KON-23 | Task 7; 7.0, 7.8, 9.0, 9.1; 9.1 | Pilih Kontak existing atau tambah individu dari daftar peserta dan slot hewan; hasil dan bukti sesuai tahap |
| AC-KON-24 | Task 7; 7.0, 7.8, 9.0, 9.1; 9.1 | Individu yang sama mendaftar beberapa share dan dua petugas berebut slot terakhir; hasil dan bukti sesuai tahap |
| AC-KON-25 | Task 7; 7.0, 7.8, 9.0, 9.1; 9.1 | Petakan pendaftar dan nama peserta registrasi lama, lalu buka bukti/riwayat; hasil dan bukti sesuai tahap |
| AC-KON-26 | Task 8; 8.0, 8.9, 9.0, 9.1; 9.1 | Cari penerima di luar 200 data pertama dan terbitkan kupon massal; hasil dan bukti sesuai tahap |
| AC-KON-27 | Task 8; 8.0, 8.9, 9.0, 9.1; 9.1 | Satu individu mempunyai beberapa share dan dipilih pada kategori penerima lain; hasil dan bukti sesuai tahap |
| AC-KON-28 | Task 8; 8.0, 8.9, 9.0, 9.1; 9.1 | Dua petugas menebus token sama, atau memakai kupon batal/kedaluwarsa/event berbeda; hasil dan bukti sesuai tahap |
| AC-KON-29 | Task 7-8; 8.0, 8.9, 9.0, 9.1; 9.1 | Ubah Kontak atau koreksi tautan setelah bukti/kupon terbit; hasil dan bukti sesuai tahap |
| AC-KON-30 | Task 7-8; 8.0, 8.9, 9.0, 9.1; 9.1 | Viewer/nasabah/petugas mencoba URL/API/ekspor, lalu jalankan pada desktop/ponsel; hasil dan bukti sesuai tahap |
| AC-KON-31 | Task 7-8; 8.0, 8.9, 8.10, 9.0, 9.1; 9.1 | Bandingkan data migrasi dan jalankan tugas peserta/distribusi; hasil dan bukti sesuai tahap |
