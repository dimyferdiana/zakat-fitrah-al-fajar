# Hasil uji pengurus task 8.10

Tujuan: satu admin dan satu petugas masing-masing mencoba secara mandiri pendaftaran peserta, penetapan hak/penerbitan kupon, dan penebusan pada lingkungan lokal sintetis yang disiapkan. Catat apakah tiap tugas berhasil tanpa panduan langkah demi langkah, hambatan, dan tindak lanjut. Jangan gunakan data asli.

| Peran | Pendaftaran | Hak dan penerbitan | Penebusan | Mandiri | Hambatan / tindak lanjut |
| --- | --- | --- | --- | --- | --- |
| Admin | Berhasil | Kupon pengurban otomatis berhasil | Berhasil | Ya, menurut pengguna | Sebelumnya penerbitan manual membingungkan; penerbitan otomatis diuji pada sesi baru. |
| Petugas | Berhasil | Kupon pengurban otomatis berhasil | Berhasil | Ya, menurut pengguna | Sebelumnya penerbitan manual membingungkan; penerbitan otomatis diuji pada sesi baru. |

Pengguna mengonfirmasi kedua hasil di atas setelah sesi uji lokal sintetis yang disiapkan. Perangkat dan rincian waktu belum dilaporkan. Rekonsiliasi data operasional merupakan pemeriksaan terpisah.

## Percobaan otomatis pendahuluan — 25 November 2026

Browser otomatis mencoba alur pada database sintetis terpisah dengan akun admin dan petugas. Untuk masing-masing akun, pendaftaran satu bagian sapi dengan status lunas, penetapan hak awal lima kupon, penerbitan satu kupon dan penebusan manual berhasil. Script: `zakat-fitrah-app/tests/qurban-task810-browser-local.mjs`.

Penebusan manual sempat menampilkan pesan keberhasilan dua kali. Tampilan diperbaiki dan kedua alur dijalankan ulang dengan hasil berhasil serta satu pesan keberhasilan. ESLint untuk perubahan terkait lulus.

Percobaan ini memeriksa fungsi melalui browser, tetapi tidak mengukur apakah pengurus sungguhan dapat menyelesaikannya secara mandiri. Tabel hasil pengurus di atas tetap menunggu uji manusia.

Percobaan browser otomatis diulang atas permintaan pengguna: akun admin dan petugas masing-masing berhasil mendaftarkan peserta, menetapkan hak, menerbitkan satu kupon, dan menebusnya. Pengguna juga menyampaikan bahwa pendaftaran sudah bisa dilakukan; peran dan hasil tugas manusia lainnya belum dipastikan.

## Konfirmasi dan percobaan lanjutan — 28 November 2026

Pengguna mengonfirmasi bahwa pengurus baru mencoba pendaftaran; penerbitan dan penebusan belum dicoba oleh pengurus. Atas permintaan pengguna, browser otomatis kembali menjalankan skenario pada database sintetis sementara: akun admin dan petugas masing-masing berhasil mendaftarkan satu bagian sapi lunas, menetapkan hak lima kupon, menerbitkan satu kupon dan menebusnya. Perintah: `node tests/qurban-task810-browser-local.mjs`. Ini memverifikasi fungsi pada data uji, bukan kemampuan pengurus menyelesaikan penerbitan dan penebusan secara mandiri. Kolom manusia tetap menunggu perincian hasil masing-masing peran dan tugas.

Pengguna kemudian melaporkan bahwa pada tugas Qurban masih bingung bagaimana menerbitkan kupon. Perlu pendampingan petunjuk dan pencatatan hasil penerbitan serta penebusan masing-masing peran; percobaan dengan panduan langkah demi langkah dicatat sebagai dibantu.

Setelah panduan diberikan, pengguna melaporkan penerbitan untuk kategori pengurban dan mustahik berhasil. Peran yang melakukan masing-masing penerbitan serta hasil penebusan belum dirinci; hasil dengan panduan tidak dicatat sebagai uji mandiri kedua peran.

**Konfirmasi lanjutan:** setelah penerbitan otomatis disiapkan pada lingkungan uji lokal, pengguna melaporkan bahwa admin dan petugas masing-masing berhasil mendaftarkan dan melunasi peserta, memeriksa kupon yang diterbitkan otomatis, serta menebusnya. Pengguna menyatakan keduanya menyelesaikan uji Qurban secara mandiri. Konfirmasi ini adalah hasil uji pengurus, terpisah dari percobaan browser otomatis dan pengalaman sebelumnya dengan penerbitan manual.
