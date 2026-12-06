# Pelaksanaan uji tugas pengurus — task 6.7

Status: **pengguna melaporkan seluruh hasil sesuai dan mandiri**, dengan lingkungan akhir yang belum pasti karena pada awalnya sempat membuka `localhost:5173`. Laporan admin dan petugas 5/5 dipertahankan; pengulangan pada lingkungan uji tahap 6 diperlukan untuk mengonfirmasi cakupan. Pengguna memilih menangani perapian UI sebagai task pada PRD lain di kemudian hari. AC-KON-22 belum ditutup.

## Tujuan dan cara menilai

Usulan target pada PRD dan peninjauan task 1.7 adalah **masing-masing satu admin dan satu petugas menyelesaikan sedikitnya empat dari lima tugas tanpa panduan langkah demi langkah**. Target ini masih usulan, bukan hasil yang sudah dicapai. Gunakan akun dengan role masing-masing; jangan menukar role menjadi admin untuk membantu petugas.

Fasilitator membacakan tujuan tugas, tidak memberi urutan tombol, dan meminta peserta menjelaskan apa yang sedang dicari. Catat hasil sebelum memberi bantuan. Jika peserta meminta bantuan, catat bantuan dan lanjutkan; tugas tersebut tidak dihitung sebagai selesai mandiri. Catat durasi perkiraan, hambatan dan dampaknya. Kesalahan yang diperbaiki peserta sendiri tanpa arahan tetap dapat dinilai mandiri jika hasil akhirnya benar. Jangan mencatat NIK, nomor telepon, email pribadi atau kata sandi dalam laporan.

## Persiapan lingkungan

Gunakan **lingkungan uji terpisah dengan data contoh**, bukan database operasional. Pastikan versi aplikasi dan migrasi Kontak sampai 184 tersedia pada lingkungan itu. Sebelum mengundang peserta, fasilitator perlu memeriksa bahwa admin dan petugas bisa masuk dengan akun uji masing-masing, menu Data Master dan Zakat tersedia sesuai role, serta tahun zakat aktif dan rekening kas uji tersedia. Gunakan dua jendela/sesi terpisah atau keluar sebelum berganti peserta. Jika salah satu prasyarat gagal, catat sebagai hambatan persiapan dan jangan menilai peserta.

Siapkan data contoh berikut atau padanan yang jelas dan unik, lalu catat nilai padanannya di lembar hasil:

1. Dua Kontak aktif bernama **Rani Uji**, satu beralamat **Jalan Melati Uji, RT 01** dan satu lagi **Jalan Kenanga Uji, RT 02**. Keduanya orang berbeda.
2. Pada Kontak Rani Uji RT 02, siapkan dua transaksi Zakat pada **dua tahun berbeda**, dengan nilai yang dapat diperiksa fasilitator. Catat tahun, nilai dan ID transaksi di lingkungan uji; jangan mencatat data warga sungguhan.
3. Pastikan kategori **Fakir** atau kategori uji yang dipilih tersedia. Sediakan satu tahun zakat aktif, besaran per jiwa, dan rekening kas uji yang valid; fasilitator mencatat nilai yang digunakan.
4. Tentukan awalan unik per peserta: **A** untuk admin dan **P** untuk petugas. Kedua peserta membuat data uji masing-masing agar pekerjaan peserta pertama tidak menjadi jawaban bagi peserta kedua.

Persiapan di atas adalah **prasyarat**, bukan pernyataan bahwa lingkungan atau fixture tersebut sudah dibuat. Jangan menjalankan reset, migrasi atau menghapus data operasional untuk menyiapkannya.

Pemeriksaan baca-saja 20 November 2026: fungsi Kontak tahap 6 belum tersedia pada database lokal utama. Sebagai gantinya, disiapkan sesi uji sementara di komputer ini dengan database, Auth, API, akun dan data sintetis terpisah. Login admin/petugas, pencarian nama sama, riwayat dua tahun, pendaftaran mustahik, perubahan identitas dan transaksi contoh diperiksa secara teknis; pemeriksaan itu **bukan hasil peserta**. Setelah pengguna melaporkan hasil sesuai, sesi tersebut ditutup dan database serta kontainer sementaranya dibersihkan. Kredensial sementara diberikan dalam percakapan, bukan disimpan di dokumen ini.

Sesi sintetis baru disiapkan untuk pengulangan setelah pengguna menyatakan lingkungan uji sebelumnya belum pasti. Kedua akun dan pencarian data contoh diperiksa secara teknis; hasil pengulangan peserta belum tersedia. Rani Uji RT 02 memiliki transaksi tahun 2025 sebesar Rp10.000 dan 2026 sebesar Rp20.000. Tahun aktif 2026 menggunakan Rp10.000 per jiwa, rekening KAS, dan kategori Fakir Sintetis. Setelah database lokal utama dimigrasi hingga 189, sesi terpisah disiapkan dengan `node tests/contact-manual-current-local.mjs`, yang menyalin skema tanpa data operasional dan membuat akun/data sintetis baru. Alamat dan kata sandi dibuat ulang setiap sesi. Sesi ini juga menyediakan event **Qurban Uji** dan hewan **SAPI-UJI-01**; data di dalamnya bersifat sementara.

## Lima kartu tugas untuk setiap peserta

Gunakan kode peserta A atau P sesuai role, dan sampaikan hanya tujuan dan data contoh yang diperlukan:

| No. | Tujuan yang diberikan kepada peserta | Hasil yang diperiksa fasilitator |
| --- | --- | --- |
| 1 | Temukan Rani Uji yang beralamat Jalan Kenanga Uji, RT 02, ketika ada orang lain bernama sama. | Peserta memilih atau membuka individu RT 02, bukan RT 01, dengan memakai pembeda yang tersedia. |
| 2 | Dalam transaksi zakat tahun aktif, catat pembayaran satu jiwa untuk orang baru bernama **Warga Uji A/P**, sesuai besaran tahun uji. | Kontak baru terhubung ke transaksi yang benar; satu transaksi dan satu Kontak baru tersedia, dengan jumlah serta tahun sesuai konfigurasi uji. |
| 3 | Daftarkan penerima **Mustahik Uji A/P** dengan kategori Fakir/kategori uji dan dua anggota. | Satu Kontak individu dan data mustahik saling terhubung; kategori dan jumlah anggota benar. |
| 4 | Perbarui alamat **Mustahik Uji A/P** menjadi **Jalan Koreksi Uji A/P** dan catat alasan **Perbaikan data uji**. | Setelah halaman dimuat ulang, alamat di Kontak dan data terkait sesuai; riwayat perubahan memperlihatkan alasan. |
| 5 | Temukan riwayat Zakat Rani Uji RT 02 pada dua tahun yang disiapkan, lalu sebutkan tahun dan nilainya. | Dua tahun dan nilai sesuai fixture; identitas sumber lama yang tidak memiliki snapshot tidak dinyatakan sebagai fakta historis. |

Gunakan [lembar hasil](hasil-uji-pengurus-task-6-7.md) untuk mencatat A dan P secara terpisah. Setelah kedua peserta selesai, hitung jumlah tugas mandiri masing-masing, jelaskan hambatan beserta tindak lanjut, dan catat apakah usulan target 4/5 terpenuhi. Bila tidak terpenuhi, catat perbaikan dan ulangi tugas yang terdampak bersama peserta; jangan mengubah hasil awal.

## Setelah pelaksanaan

Kirim atau isikan lembar hasil, termasuk tanggal, lingkungan, perangkat/browser, nilai fixture dua tahun, hasil per tugas, bantuan yang diberikan, hambatan dan tindakan lanjut. Hasil yang dibantu, gagal atau belum diuji tidak dihitung sebagai mandiri. Task 6.7 dan AC-KON-22 baru dapat ditandai selesai setelah hasil peserta tersedia dan hambatan/tindak lanjut dicatat. Task 9 tetap memeriksa penerimaan menyeluruh.
