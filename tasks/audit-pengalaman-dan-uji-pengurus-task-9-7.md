# Audit pengalaman dan uji pengurus — task 9.7

Tanggal: 28 November 2026. Pengujian browser memakai data sintetis lokal; hasil otomatis tidak menggantikan uji pengurus.

## Komponen dan perangkat

Kontrol kategori hak dan penerima Qurban serta keputusan impor Kontak diselaraskan dengan Select Shadcn; dua tombol batal pilihan menggunakan Button proyek dan dua bidang catatan sedekah menggunakan Textarea proyek. Label dan opsi yang tidak tersedia dipertahankan. Pengujian komponen disesuaikan untuk kontrol tersebut. Pemeriksaan berfokus pada alur aktif yang berubah, bukan audit visual setiap layar aplikasi. Input berkas tetap menggunakan kontrol berkas asli untuk pemilihan file.

Browser otomatis menguji pilihan penerima pada viewport desktop 1366 px dan ponsel 390 px: keyboard, pilihan lintas halaman, pencarian di atas 200 data dan retry permintaan yang sama lulus. Pada kedua ukuran, `node tests/contact-task97-import-browser-local.mjs` juga membuka pilihan keputusan impor dan menyimpan baris sintetis. Browser sedekah menguji pilihan Kontak, pemulihan sesudah reload dan unduhan PDF. Pendaftaran, penerbitan dan penebusan Qurban diuji di lingkungan lokal terpisah dengan akun admin dan petugas; lihat hasil pada [uji task 8.10](hasil-uji-pengurus-task-8-10.md). Pada percobaan ulang dengan fixture yang sudah digunakan, asumsi hak awal lima kupon gagal karena peserta tersebut telah memperoleh share sebelumnya; ulang pada fixture baru lulus. Cakupan tersebut tidak membuktikan semua layar telah diuji di perangkat nyata. Perapian visual umum akan ditangani dalam PRD terpisah sesuai pilihan pengguna.

Setelah perubahan: `npm.cmd test` lulus 105 tes pada 46 berkas, `npm.cmd run lint` dan `npm.cmd run build` lulus. Peringatan build tentang impor statis dan dinamis `export.ts` juga ada pada baseline.

## Hasil pengurus dan target yang belum terbukti

| Pengujian | Bukti dan keterbatasan | Tindak lanjut |
| --- | --- | --- |
| Task 6.7 / AC-KON-22 | Pengguna melaporkan admin dan petugas masing-masing mandiri 5/5, tetapi tidak yakin lingkungan yang digunakan; pernah membuka port lain. | Ulangi pada lingkungan sintetis yang diketahui dan catat hasil tiap peserta. [Rincian](hasil-uji-pengurus-task-6-7.md). |
| Task 8.10 / AC-KON-31 | Pengguna mengonfirmasi hanya pendaftaran yang sudah dicoba pengurus. Belum ada hasil manusia untuk penerbitan dan penebusan kedua peran. | Admin dan petugas masing-masing mencoba penerbitan dan penebusan secara mandiri, lalu hasilnya dicatat. [Rincian](hasil-uji-pengurus-task-8-10.md). |

Pembaruan 28 November 2026: setelah laporan di atas, pengguna mengonfirmasi admin dan petugas masing-masing menyelesaikan lima tugas Kontak/Zakat secara mandiri pada lingkungan uji yang disiapkan. Keduanya juga dilaporkan secara mandiri berhasil mendaftar dan melunasi peserta Qurban, memeriksa kupon otomatis, dan menebusnya. Lihat lembar hasil 6.7 dan 8.10 untuk hasil serta keterbatasannya. Tabel di atas mempertahankan status saat audit awal. Rekonsiliasi lingkungan operasional dan penerimaan keseluruhan 9.0 tetap terbuka.
