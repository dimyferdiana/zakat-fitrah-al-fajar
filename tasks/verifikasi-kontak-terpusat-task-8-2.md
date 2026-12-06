# Verifikasi task 8.2 — penetapan hak distribusi Qurban

Task 8.2 menetapkan penerima dan sumber hak per kegiatan; penetapan ini belum menerbitkan kupon. Admin dan petugas dapat membuka Distribusi Qurban, memilih kegiatan dan membuka tab **Hak penerima**. Kontak dapat dipilih atau ditambahkan langsung. Kandidat mustahik aktif dapat ditinjau melalui pencarian dan paginasi; kandidat yang belum tertaut ke Kontak harus ditinjau terlebih dahulu.

Hak mustahik dimulai dari satu kupon dan dapat diubah. Hak pengurban dihitung dari bagian lunas (lima per bagian sapi, tiga per kambing) dan dapat disesuaikan. Hak lintas kategori mensyaratkan catatan keputusan pengurus. Daftar hak tersimpan dapat dicari dan diedit, dan perubahan dicatat dalam audit. Viewer tidak dapat menggunakan operasi penetapan atau daftar hak staf.

## Verifikasi 22 November 2026

- Supabase CLI 3.0.0 `supabase migration up` menerapkan migrasi 190 ke database **lokal** `127.0.0.1:54322`. Tidak ada migrasi remote yang dijalankan.
- `tests/contact-qurban-entitlement-local.sql` dijalankan di database lokal setelah migrasi dalam transaksi yang di-rollback. Kasus: bagian campuran dan belum lunas, penyesuaian, retry dan request mismatch, keputusan lintas kategori, pencarian/paginasi hak, dan penolakan akses viewer.
- `npm test -- src/components/qurban/QurbanEntitlements.test.tsx src/lib/qurbanQuota.test.ts`: empat pengujian lulus untuk alur kandidat, Kontak langsung, retry dan kuota awal.
- `tsc -b --pretty false` lulus. Lint komponen dan halaman yang berubah dijalankan.

Task 8.3–8.4 masih terbuka. Alur penerbitan kupon lama belum menggunakan hak ini, belum memvalidasi kuota di server dan tidak boleh dianggap sebagai implementasi task 8.4. Penebusan dan penanganan kupon lama tetap cakupan task 8.5–8.7.
