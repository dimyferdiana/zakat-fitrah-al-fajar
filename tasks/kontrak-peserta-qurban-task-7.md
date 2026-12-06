# Kontrak peserta dan alokasi Qurban — task 7.1–7.3

## Sumber yang ditemukan

- Model aktif `qurban_events` → `qurban_animals` → `qurban_shares` mengaitkan setiap share ke satu hewan, satu nomor urut, satu `muzakki`, nominal dan status pembayaran. Event diperoleh dari hewan; sapi memiliki tujuh slot dan kambing satu. Tidak ada larangan satu orang memiliki beberapa share.
- Registrasi lama `qurban_registrations` menyimpan nama, alamat, nomor telepon, jenis, sumber hewan, nominal, status dan catatan; `qurban_participants` menyimpan nama dan urutan per registrasi. Migrasi 036 membuat hewan, peserta dan arsip, tetapi sumber tersebut tidak membuktikan bahwa nama registrasi adalah pembayar, pendaftar, wakil, atau bahwa nama peserta adalah almarhum. Jangan menebak relasi tersebut.
- Pengguna menyatakan belum ada aturan pengurus tentang perwakilan atau atas nama almarhum. Keputusan sementara: gunakan nama Kontak sebagai perwakilan dan sediakan catatan khusus saat pembayaran Qurban. **Alur khusus perwakilan atau almarhum tetap ditahan** sampai contoh aktual dan aturan pengurus, termasuk kewenangan wakil, tersedia.

## Keputusan operasional sementara

- Petugas menggunakan Kontak perwakilan yang diketahui dan mencatat keterangan khusus pada saat pembayaran Qurban. Catatan itu adalah keterangan, bukan bukti kewenangan wakil atau penetapan identitas peserta yang diwakili.
- Identitas dan peran peserta, pendaftar, dan pembayar dicatat hanya bila diketahui. Jangan menyimpulkan bahwa perwakilan adalah peserta atau pembayar, atau menambahkan identitas almarhum, semata-mata dari catatan.
- Kebutuhan catatan saat pembayaran telah diimplementasikan pada task 7.6; penggunaannya memerlukan penerapan migrasi yang sesuai pada lingkungan aplikasi.
- Aturan terperinci dan contoh aktual masih diperlukan sebelum mengaktifkan alur khusus; jangan memasukkan data pribadi dalam contoh.

## Kontrak fondasi baru

- Satu baris share baru menghubungkan satu Kontak peserta aktif dengan satu event, satu hewan dan satu slot. Orang yang sama boleh memiliki lebih dari satu share, termasuk pada hewan atau event yang berbeda.
- `registrant_contact_id` dan `payer_contact_id` adalah referensi Kontak opsional yang berbeda dari peserta bila diketahui. Kosong berarti belum dicatat, bukan otomatis sama dengan peserta. Hanya Kontak aktif dapat dipakai ketika alokasi baru dibuat.
- `muzakki_id` tetap digunakan sebagai referensi kompatibilitas yang dipetakan secara eksplisit ke Kontak peserta melalui bridge; pembuatan bridge tidak otomatis mendaftarkan orang sebagai muzakki Zakat. Nominal dan status pembayaran tetap berada pada share, sedangkan harga dan biaya tetap pada hewan.
- `legacy_behalf_name` dan `legacy_source_context` disediakan untuk pemetaan historis yang ditinjau pada task 7.5; keduanya tidak diisi melalui operasi alokasi baru. Identitas yang tidak terbukti tidak boleh ditebak atau digabung.
- Nomor slot harus 1–7 untuk sapi atau 1 untuk kambing. Hewan dan event harus cocok; hewan yang sudah mempunyai share tidak dapat dipindah event atau diganti jenis. Pemilik dan event share yang sudah terhubung tidak dapat diganti langsung. Retry memakai ID permintaan dan data yang sama; ID yang sama dengan data berbeda ditolak. Slot yang sudah diambil menghasilkan `QURBAN_SLOT_CONFLICT`.
- Operasi `qurban_assign_contact_share_v1` hanya dapat digunakan admin/petugas aktif dan menyimpan audit. Trigger juga menyerialkan jalur insert lama agar tidak melebihi kapasitas saat bersamaan.

## Batas tahap ini

Task 7.4 telah menghubungkan formulir aktif ke operasi baru dengan pemulihan permintaan. Migrasi 187 menjadikan jalur registrasi lama hanya-baca. Peninjauan sumber task 7.5 tersedia untuk registrasi, peserta dan share tanpa referensi registrasi. Database lokal tidak memiliki data Qurban lama, dan pengguna mengonfirmasi tidak ada sumber lama di lingkungan lain. Task 7.6 telah menambahkan catatan pembayaran serta tampilan identitas dan versi yang tersedia. Migrasi baru belum diterapkan ke database operasional; task 7.8 masih memerlukan regresi browser dan penerimaan menyeluruh. Jangan menyatakan tahap 7 atau AC penerimaan selesai berdasarkan pengujian fondasi saja.
