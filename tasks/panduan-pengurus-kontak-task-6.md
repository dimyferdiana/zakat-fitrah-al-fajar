# Panduan kerja Kontak dan data lama

Panduan ini menjelaskan alur yang tersedia pada lingkungan pengujian. Perubahan Kontak belum diterapkan ke data operasional; jangan menganggap data lama sudah dipetakan hanya karena fitur tersedia.

## Memilih atau menambah Kontak

1. Cari nama di pemilih Kontak. Periksa juga alamat, nomor telepon dan hubungan keluarga jika tersedia.
2. Pilih Kontak yang memang mewakili orang tersebut. Nama yang sama saja tidak membuktikan bahwa dua catatan adalah orang yang sama.
3. Jika individu belum ada, gunakan tombol tambah langsung dan isi data yang diketahui. Jika ada kandidat bernama sama, periksa identitas dan berikan alasan saat membuat individu yang berbeda.
4. Periksa kembali pilihan sebelum menyimpan transaksi atau hubungan program. Jangan menggunakan Kontak keluarga sebagai pengganti individu tanpa keputusan pemetaan yang tepat.

## Mengubah identitas dan memetakan data lama

- Ubah nama, alamat atau identitas melalui rincian Kontak. Berikan alasan perubahan. Perubahan pada profil terkini tidak membuktikan bahwa identitas historis pada setiap dokumen tersedia.
- Buka **Data Master → Kontak → Pemeriksaan data lama** untuk meninjau sumber yang belum terhubung. Periksa jenis identitas, sumber dan status sebelum memilih tindakan.
- Untuk individu yang sudah dipastikan, pilih Kontak yang sesuai atau konfirmasi pembuatan Kontak. Catat alasan. Untuk rumah tangga, tinjau sumber sebagai rumah tangga dan tautkan anggotanya secara eksplisit; transaksi lama tidak otomatis dipindahkan kepada anggota.
- Periksa daftar berstatus terhubung atau perlu keputusan untuk melihat keputusan, alasan, pelaku dan waktu yang tercatat. Catatan lama yang belum ditinjau tidak memiliki keputusan atau pelaku.
- Jika terdapat konflik NIK, identitas belum jelas atau tautan yang diduga keliru, jangan membuat asumsi atau mengubah data transaksi untuk memaksakan kecocokan. Catat kasus dan minta admin meninjaunya.
- Gunakan **Antrean pemeriksaan** untuk menyaring jenis masalah, status dan sumber. Pilih tautan sumber, akun, mustahik atau Kontak untuk meninjau data yang tepat. Informasi akun hanya tersedia untuk admin.
- Pada kandidat nama sama, buka kedua Kontak dan periksa pembeda identitas. Jika terbukti orang berbeda, pilih **Tandai individu berbeda** dan isi alasannya. Keputusan dapat dilihat kembali dengan filter **Sudah ditinjau**. Antrean ini memerlukan koneksi server.

## Akun dan koreksi tautan

- Admin memeriksa akun lama dan memilih Kontak secara eksplisit. Petunjuk lebih rinci tersedia pada [panduan pemetaan akun](panduan-pemetaan-akun-task-5-4.md). Email atau nama yang mirip saja bukan bukti kepemilikan akun.
- Pengubahan role, akses akun dan kredensial mengikuti izin serta alur masing-masing. Penonaktifan Kontak tidak otomatis menonaktifkan akun atau hubungan program.
- Untuk tautan akun yang salah, admin dapat membuka **Pengguna → Pemetaan Akun**, memilih akun lalu memilih Kontak tujuan pada bagian koreksi. Tinjau dampak, isi alasan, dan konfirmasi. Sistem menolak Kontak yang sudah dipakai akun lain atau bertentangan dengan identitas nasabah. Riwayat transaksi dan dokumen tetap pada sumbernya.
- Untuk koreksi keluarga, admin membuka profil Kontak dan memilih **Koreksi anggota**. Untuk mustahik, pilih **Koreksi tautan** di Data Master Mustahik. Untuk sumber muzakki, buka profil Kontak dan pilih **Koreksi sumber**. Pilih Kontak yang benar, periksa dampak pada kedua Kontak, isi alasan dan konfirmasi.
- Koreksi sumber dapat mengubah identitas yang ditampilkan pada Qurban dan menandai kontrak Pinjaman yang terdampak untuk diperbarui. Pratinjau menunjukkan akun nasabah, dokumen dan share terkait. Konflik kepemilikan akun atau hubungan program harus diselesaikan sebelum koreksi dilanjutkan. Transaksi dan versi dokumen tetap menggunakan ID sumbernya.
- Jika pratinjau sudah berubah, muat ulang dan periksa kembali dampaknya sebelum mengonfirmasi. Jika operasi akun masih berlangsung, selesaikan atau tinjau operasi tersebut terlebih dahulu. Jangan mengulangi dengan data berbeda ketika hasil penyimpanan belum diketahui; muat ulang statusnya dan periksa audit.
- Untuk mustahik, Kontak tujuan perlu mempunyai sumber individu yang terverifikasi. Jika Kontak tujuan sudah terhubung ke mustahik lain, tinjau konflik tersebut terlebih dahulu. Pada koreksi keluarga, sistem menolak hubungan yang sudah tercatat.
- Setelah koreksi, periksa riwayat perubahan pada Kontak lama dan baru. Bila pratinjau menunjukkan kontrak Pinjaman, periksa status dokumen melalui alur Pinjaman sebelum menggunakannya kembali. Identitas pada snapshot lama tetap menggambarkan data yang tersimpan saat itu; bila snapshot tidak tersedia, aplikasi memberi penanda sumber lama.

## Status batch

Hasil yang sudah selesai berikut berasal dari [fixture batch sintetis](../zakat-fitrah-app/tests/contact-foundation-local.sql) dan selalu dibatalkan setelah pengujian:

| Skenario | Hasil lokal yang diperiksa |
| --- | --- |
| Batch dua sumber: individu dan rumah tangga | Satu individu terhubung; satu rumah tangga gagal dibuat sebagai individu dan tetap memerlukan peninjauan. |
| Ulang batch yang sama | Kontak yang berhasil tetap satu; input berbeda dengan ID permintaan yang sama ditolak. |
| Konflik sementara pada sumber lain | Kegagalan masuk antrean; setelah konflik sintetis dihilangkan, pengulangan berhasil dan masalah ditutup. |
| Rumah tangga lama | Ditinjau sebagai rumah tangga dan satu anggota ditautkan; transaksi sumber tetap berada pada sumber lama. |

Ini bukan daftar batch operasional yang selesai. Migrasi 150–184 belum diterapkan pada database operasional. Setelah inventaris operasional dan backup terverifikasi tersedia, pengurus perlu mencatat per sumber jumlah keseluruhan, terhubung, perlu keputusan dan gagal; menentukan penanggung jawab dan kapasitas batch; lalu meninjau akun/program belum terhubung, rumah tangga, identitas belum jelas, konflik dan referensi rusak. Jumlah sebenarnya dan jadwalnya belum diketahui. Ikuti [kontrak migrasi dan pemulihan](kontrak-kontak-v1.md) serta [panduan pemetaan akun](panduan-pemetaan-akun-task-5-4.md); jangan membuat pemetaan berdasarkan nama yang sama saja.
