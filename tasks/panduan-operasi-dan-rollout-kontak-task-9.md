# Panduan operasi, penerapan dan pemulihan Kontak

Tanggal: 28 November 2026. Panduan ini adalah rencana operasional; penerapan dan rekonsiliasi data operasional belum dilakukan. Semua perubahan produksi harus mengikuti kewenangan dan prosedur pengurus.

## Navigasi dan penggunaan

Masuk di `/login`. Menu yang tersedia bergantung pada peran dan mode sesi; tautan yang terlihat di sini tidak memberikan hak akses tambahan.

| Kebutuhan | Alamat | Tindakan |
| --- | --- | --- |
| Data individu dan antrean | `/data-master/kontak` | Cari dengan nama dan pembeda; periksa alamat/RT/RW sebelum memilih. Tambah individu hanya setelah memastikan belum ada. Admin dapat mengimpor CSV/Excel dan meninjau setiap baris: gunakan kandidat, buat individu dengan alasan jika diperlukan, atau tunda. |
| Data Warga lama | `/data-master/warga` | Dialihkan ke Kontak; jangan menganggap nama sama pasti orang yang sama. |
| Master penerima / pengguna | `/data-master/mustahik`, `/data-master/pengguna` | Kelola kategori dan akun sesuai hak; akun dan kontak adalah hubungan yang perlu diperiksa, bukan identitas yang otomatis digabung. |
| Zakat | `/muzakki`, `/mustahik`, `/penerimaan-uang`, `/penerimaan-beras`, `/distribusi`, `/laporan` | Pilih Kontak yang benar saat mencatat atau meninjau riwayat. Jalur lama `/pemasukan` dan `/pemasukan-beras` dialihkan ke penerimaan uang dan beras. Beras direkonsiliasi dalam kg, uang dalam rupiah. |
| Sedekah dan akun | `/sedekah-receipt`, `/accounts`, `/settings` | Pilih Kontak donor saat membuat bukti; gunakan menu akun dan pengaturan sesuai peran. |
| Qurban | `/qurban`, `/qurban/dashboard`, `/qurban/events`, `/qurban/peserta`, `/qurban/distribusi`, `/qurban/scan` | Daftarkan peserta dan pembayaran, tetapkan hak, terbitkan kupon distribusi, lalu tebus kupon. |
| Pinjaman | `/pinjaman`, `/portal-pinjaman` | Gunakan alur dan mode akun yang sesuai; jangan mengubah akun atau riwayat nasabah untuk memaksakan pemetaan. |

Satu sapi memiliki maksimal tujuh bagian; hak awal pengurban lima kupon untuk setiap bagian sapi yang sudah lunas dan tiga kupon untuk kambing, dengan penyesuaian oleh pengurus. Bagian belum lunas tidak boleh diterbitkan haknya. Hak mustahik awal satu kupon, dapat diubah tanpa maksimum yang ditetapkan. Jika seseorang memiliki kedua kategori, pengurus memutuskan kasus per kasus. Bukti share adalah bukti kepesertaan; pengambilan daging menggunakan kupon distribusi, bukan share sebagai hak tambahan.

Saat impor atau pemetaan menemukan nama sama, rumah tangga, data tidak lengkap, atau hubungan yang meragukan, tunda dan masukkan antrean pemeriksaan. Jangan menggabungkan otomatis atau menghapus riwayat. Catat alasan dan penanggung jawab keputusan melalui alur audit yang tersedia. Pada hasil simpan yang belum pasti, gunakan opsi retry dengan permintaan yang sama.

## Inventaris sumber dan batch yang masih diperlukan

Inventaris agregat database lokal utama tersedia pada [hasil pemeriksaan baca-saja](inventaris-lokal-kontak-dan-rekonsiliasi-task-9.md); sumber operasional dan pemilik belum dikonfirmasi. Jangan menyamakan data lokal dengan data operasional atau mengisi nama penanggung jawab berdasarkan fixture. Sebelum penerapan, pengurus bersama penanggung jawab data yang ditunjuk harus mencatat jumlah per sumber, jumlah valid, tertunda dan penyebab, penanggung jawab, ukuran batch, urutan, tanggal, serta hasil verifikasi. Impor CSV/Excel pada aplikasi dibatasi 100 baris per berkas; batas ini tidak menetapkan ukuran batch migrasi lain.

| Sumber lama | Status dan masalah yang perlu ditinjau | Penanggung jawab dan rencana batch |
| --- | --- | --- |
| Warga / muzakki dan rumah tangga | Periksa individu, nama sama, rumah tangga dan identitas belum jelas; status operasional belum diinventaris. | Belum ditetapkan; tentukan batch setelah inventaris dan percobaan. |
| Mustahik / program dan transaksi zakat | Cocokkan penerima, tahun, hubungan program, uang dan beras; data lama tanpa identitas jelas tetap tertunda. | Belum ditetapkan; kelompokkan menurut sumber dan tahun setelah inventaris. |
| Akun, undangan dan nasabah Pinjaman | Periksa hubungan akun ke orang, akun rangkap dan akses; jangan menonaktifkan akun otomatis. | Belum ditetapkan; tentukan batch dan penanggung jawab akses. |
| Qurban: registrasi, peserta, share, kupon dan distribusi | Pengurus menyatakan database lokal adalah sumber Qurban lama dan tidak ada sumber lain. Pemeriksaan terbaru menemukan satu event, tanpa share atau kupon; status operasional event belum diketahui. | Belum ditetapkan; batch hanya jika inventaris target menemukan data. |
| Bukti sedekah dan donor | Periksa donor, bukti dan riwayat; jangan menetapkan orang hanya berdasarkan nama. | Belum ditetapkan; tentukan batch setelah inventaris. |

## Rekonsiliasi yang telah dan belum dilakukan

[Verifikasi sintetis](verifikasi-kontak-terpusat-task-9-3-9-6.md) mencatat akun 7/7, muzakki 1/1, mustahik 1/1, penerimaan yang menyebut orang 3/3, share 2/2, hak 2/2, kupon 2/2, bukti sedekah 2/2 dan akun nasabah 2/2 dengan hubungan Kontak sesuai pada fixture. Hasil tersebut bukan hasil data operasional. Uji upgrade dan pemulihan sintetis sampai migrasi 204 juga lulus untuk kolom dan referensi yang dipilih, bukan seluruh objek eksternal.

Untuk setiap batch operasional, bandingkan jumlah sumber, berhasil, tertunda, gagal dan totalnya; sampel nama sama, identitas dan referensi riwayat; serta jumlah dan saldo sebelum/sesudah menurut tahun, kategori dan satuan. Pisahkan kas rupiah dan beras kg, dan cocokkan penerimaan, distribusi, hak amil dan rekonsiliasi berkategori. Cocokkan jumlah registrasi/share, hak dan kupon berdasarkan event serta status. Simpan hasil, pengecualian, alasan, pemeriksa dan waktu; selesaikan selisih sebelum tahap berikutnya.

## Urutan penerapan dan pemulihan

1. Inventarisasi lingkungan sasaran, versi aplikasi, migrasi dan data; tunjuk pengambil keputusan, operator, pemeriksa dan jadwal. Uji dengan salinan terisolasi; tetapkan kriteria berhenti dan verifikasi cadangan sebelum perubahan.
2. Siapkan backup konsisten database serta inventaris backup Auth, Storage dan konfigurasi terkait sesuai platform. Jika diperlukan hentikan penulisan sementara untuk menjaga konsistensi. Jangan menaruh kata sandi atau kunci pada laporan bersama. Uji restore ke lingkungan terisolasi; fixture sebelumnya tidak mencakup seluruh Vault, realtime dan objek Storage.
3. Terapkan migrasi secara berurutan sesuai ledger repository dan dependensi: fondasi Kontak 150–153; alur dan integrasi bertahap 154–168, 169–177 dan 178–184; Qurban 185–201; sedekah 202–204; konfigurasi event dan kupon otomatis 205–206. Nomor ini adalah peta peninjauan, bukan perintah untuk melewati migrasi atau mengulangi yang sudah tercatat. Cocokkan dengan lingkungan sasaran sebelum setiap tahap.
4. Setelah tiap kelompok, jalankan pemeriksaan akses, alur tahap, antrean, audit dan rekonsiliasi. Lanjutkan batch berikut hanya setelah pemeriksa menyetujui hasil; catat versi, rentang, sumber, hitungan, kegagalan dan keputusan. Data tidak jelas tetap tertunda.
5. Jika terjadi kegagalan, hentikan batch dan penulisan yang terdampak, simpan log serta keadaan batch. Coba ulang hanya melalui mekanisme idempoten yang sesuai. Untuk kerusakan yang memerlukan restore, petugas berwenang memulihkan backup yang telah diuji ke lingkungan terisolasi, memeriksa integritas dan data setelah titik backup, lalu menyusun rencana pemulihan lingkungan terdampak sesuai prosedur organisasi. Jangan menjalankan migrasi secara terbalik atau menghapus data sebagai jalan pintas. Rekonsiliasikan perubahan setelah backup sebelum membuka kembali penulisan.
