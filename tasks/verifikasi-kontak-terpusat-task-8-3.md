# Verifikasi task 8.3 — pemilihan penerima Qurban

Admin/petugas membuka Distribusi Qurban, memilih kegiatan, dan membuka **Hak penerima**. Pemilih membaca hak yang telah ditetapkan per Kontak dan kegiatan melalui pencarian server, dengan halaman 25 baris. Pencarian mencakup nama, alamat dan telepon; filter kategori berjalan di server. Pilih semua hanya berlaku pada halaman yang ditampilkan. Pilihan dipertahankan saat berganti halaman atau filter dan direset jika hak diubah atau kegiatan berganti.

Ringkasan sebelum penerbitan menunjukkan kegiatan, jumlah individu unik, jumlah hak, kategori dan jumlah kupon per hak. Untuk orang yang memiliki dua kategori, individu dihitung satu kali dan masing-masing hak ditampilkan. Jumlah dapat diubah hingga sisa kuota yang ditampilkan; server memeriksanya lagi ketika diterbitkan. Pilihan tersambung ke operasi penerbitan server, yang menampilkan hasil per penerima. Saat hasil jaringan belum pasti, referensi permintaan disimpan di sesi browser untuk percobaan ulang.

## Verifikasi lokal

- Migrasi 191, 192 dan 193 diterapkan melalui Supabase CLI ke database lokal, bukan remote.
- `tests/contact-qurban-recipient-selection-local.sql`: 230 hak sintetis, pencarian penerima di atas urutan 200, filter kegiatan dan penolakan viewer; seluruh fixture di-rollback.
- `tests/contact-qurban-issuance-local.sql`: hak pengurban/mustahik dan Kontak langsung, kuota, event berbeda, perubahan pembayaran, retry, batch sebagian gagal, pembatalan, perlindungan kupon share lama dan pembatasan akses langsung; fixture di-rollback.
- `npm test -- src/components/qurban/QurbanRecipientSelector.test.tsx src/components/qurban/QurbanEntitlements.test.tsx src/lib/qurbanQuota.test.ts`: tujuh tes lulus, termasuk pilihan lintas halaman/filter, individu lintas kategori, percobaan ulang dan hasil batch sebagian gagal.
- Build dan ESLint untuk file yang diubah dijalankan.

Task 8.4 tetap terbuka untuk melengkapi dan memverifikasi seluruh jalur penerbitan/pembatalan. Task 8.5 tetap diperlukan untuk penebusan atomik; task 8.6–8.7 menangani pemetaan dan dokumen lama. Kupon share lama aktif/tertebus yang terkait pengurban tidak diubah atau dibatalkan: penerbitan baru ditahan sampai peninjauan.
