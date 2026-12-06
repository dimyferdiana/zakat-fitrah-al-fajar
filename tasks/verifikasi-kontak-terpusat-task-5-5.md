# Verifikasi task 5.5 — identitas dan akses akun

Status: implementasi dan pemeriksaan sintetis lokal selesai pada workspace. Migrasi 150–175 serta Edge Function pemulihan belum diterapkan ke lingkungan operasional.

## Perubahan

- Identitas akun yang sudah tertaut dikelola melalui Kontak. Daftar pengurus dan profil sendiri menampilkan nama Kontak saat ini; perubahan nama, alamat atau telepon Kontak diperbarui ke profil aplikasi. Penulisan langsung identitas profil yang sudah tertaut ditolak. Profil legacy yang belum dipetakan tetap mengikuti jalur lama selama transisi; pemetaan tidak menulis ulang seluruh data lama secara otomatis.
- Email login tidak diubah lewat editor identitas. Email profil harus sesuai dengan Auth. Admin dapat memulihkan password atau mengubah email akun pengurus melalui **Data Master → Pengguna → Pemulihan** setelah memastikan identitas. Perubahan mencabut sesi; jika gagal, akses ditangguhkan dan operasi dapat ditinjau. Akun yang juga nasabah menggunakan pemulihan pada profil nasabah sesuai kontrol Pinjaman existing. Pemulihan password mandiri pengurus yang bukan nasabah tetap mengikuti alur Auth existing.
- Role admin, petugas dan viewer tersedia pada pengelolaan pengguna sesuai izin admin. Penonaktifan akun mencabut sesi dan menghentikan akses kedua mode untuk akun tersebut. Dialog menjelaskan bahwa status Kontak, program dan riwayat tidak berubah otomatis.
- Konfirmasi Kontak menghitung akun tertaut dan menjelaskan dampaknya; konfirmasi mustahik menjelaskan pengaruh pada distribusi baru. Riwayat tetap tersedia. Perubahan status satu objek tidak otomatis mengubah status objek lain.
- Pembuatan dan penghentian tautan akun dicatat pada audit Kontak, termasuk alasan penghentian; penghapusan langsung dan penulisan ulang identitas tautan ditolak. Koreksi tautan dengan analisis dampak tetap task 6.3.

## Pemeriksaan

- `node tests/contact-migration-local.mjs`: migrasi 150–175, fixture SQL dan API, backup dan restore sintetis lulus. Pemeriksaan mencakup sinkronisasi identitas, penolakan perubahan langsung, izin petugas, email Auth/profil, audit tautan, pencabutan sesi, dampak Kontak dan akses tertahan saat pemulihan gagal.
- `node tests/staff-recovery-edge-local.mjs`: kode handler diuji dengan pengganti layanan Auth/database dalam memori, termasuk penolakan nonadmin serta hasil pemulihan berhasil dan gagal. Pengujian ini belum membuktikan perilaku runtime Edge/Auth/SMTP sebenarnya.
- Dua skenario browser memeriksa profil Kontak, konfirmasi status akun dan tampilan pemulihan. Build, lint dan 79 uji unit lulus. Pemeriksaan menyeluruh lintas role/mode serta integrasi Edge/Auth sesungguhnya tetap pada task 5.6–5.7; penerapan dan peninjauan data operasional tetap task 9.
