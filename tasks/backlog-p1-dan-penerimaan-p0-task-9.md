# Backlog P1 dan pemeriksaan penerimaan P0 — task 9.9

Tanggal: 28 November 2026. Prioritas P1 mengikuti PRD sebagai usulan setelah P0 diterima; pemilik, jadwal dan ruang lingkup rinci belum ditetapkan.

| Backlog | Dasar prioritas dan prasyarat |
| --- | --- |
| Identitas pemasok hewan | Perlu contoh hubungan dan kebutuhan pengurus; perlu rancangan relasi dan akses sebelum implementasi. |
| Wakil pengambil dan informasi atas nama tambahan | Perlu aturan kewenangan dan bukti dari pengurus. Untuk sementara gunakan Kontak perwakilan dan catatan khusus pembayaran sesuai keputusan sebelumnya; jangan menganggap fitur kewenangan wakil sudah tersedia. |
| Pencarian kemiripan dan penggabungan massal | Memerlukan inventaris duplikasi nyata, tinjauan dampak dan audit koreksi; hasil kemiripan tidak boleh otomatis menggabungkan orang. |
| Preferensi kolom dan filter per pengguna | Manfaat serta pengaturan ditentukan setelah penggunaan dan uji tugas. |
| Pembaruan biodata mandiri | Memerlukan rancangan otorisasi, verifikasi perubahan, keamanan dan riwayat tersendiri. |
| Perapian UI umum | Pengguna memilih membahas tampilan yang kurang rapi pada PRD terpisah; halaman dan ruang lingkup belum ditentukan. |

## Pemeriksaan P0 per tahap

Matriks [55 FR dan 31 AC](matriks-bukti-kontak-task-9-1.md) memuat rincian bukti, lingkungan dan keterbatasan. Pemeriksaan ini mencatat kesiapan bukti, bukan persetujuan penerimaan operasional.

| Tahap | Bukti yang tersedia | Batas penerimaan |
| --- | --- | --- |
| Fondasi Kontak dan identitas bersama (1–3) | Implementasi dan verifikasi lokal pada matriks; dry-run upgrade, retry dan restore data sintetis. | Inventaris, pemetaan dan rekonsiliasi data operasional serta penanggung jawab belum tersedia. |
| Integrasi zakat (4) | Pengujian dan rekonsiliasi uang/beras pada fixture dan hasil tahap. | Saldo dan pengecualian operasional belum direkonsiliasi. |
| Integrasi akun (5) | Regresi akun, undangan, role dan akses lokal tercatat di matriks dan hasil 9.5. | Akun dan akses di lingkungan operasional belum diverifikasi. |
| Operasi dan pengalaman Kontak (6) | Alur serta uji perangkat sintetis; pengguna mengonfirmasi 5/5 tugas mandiri tiap pengurus pada lingkungan uji. | Perangkat dan port masing-masing peserta belum dirinci; perapian UI menjadi PRD terpisah. |
| Peserta Qurban (7) | Pendaftaran, share dan pemetaan diuji lokal; pengurus menyatakan sumber Qurban lama lokal kosong. Kedua pengurus melaporkan uji mandiri berhasil. | Perlu inventaris sasaran sebelum penerapan operasional. |
| Hak dan kupon Qurban (8) | Hak, penerbitan dan penebusan diuji otomatis; kedua pengurus melaporkan uji mandiri kupon otomatis berhasil. | Data operasional dan pengujian fisik perangkat bukan bagian dari laporan tersebut. |
| Verifikasi lintas tahap (9) | Regresi, keamanan, performa API, dry-run sintetis dan hasil uji pengurus tercatat; panduan dan audit dikonsolidasikan. | Rekonsiliasi operasional belum terbukti; jangan menutup 9.0 sebagai penerimaan akhir. |

Lihat [panduan rollout](panduan-operasi-dan-rollout-kontak-task-9.md) untuk daftar sumber, penanggung jawab yang belum ditetapkan, batch dan pemulihan; lihat [audit 9.7](audit-pengalaman-dan-uji-pengurus-task-9-7.md) untuk status uji pengurus.
