# Verifikasi task 8.5 — penebusan kupon Qurban atomik

Scan token dan penebusan manual menggunakan RPC server `qurban_redeem_coupon_v1`. Server memeriksa izin admin/petugas, event, status, kedaluwarsa dan jenis kupon; mengunci kupon selama pemeriksaan dan pembaruan; serta menyimpan pelaku, waktu dan audit. Perubahan status dan metadata penebusan secara langsung oleh klien ditolak. Pemindaian berulang menampilkan bahwa kupon sudah ditebus dan memuat ulang status terbaru.

Kupon lama yang terkait share tidak diubah atau dibatalkan. Sesuai keputusan share sebagai bukti kepesertaan, penebusannya ditahan untuk peninjauan dan penerima diarahkan menggunakan kupon distribusi. Pemetaan lama tetap dicakup task 8.6.

## Verifikasi lokal

- Migrasi 194 diterapkan melalui Supabase CLI ke Supabase lokal; tidak ada perubahan remote.
- `tests/contact-qurban-redemption-local.sql` diuji dalam transaksi yang di-rollback: token dan input manual, event salah, token tidak valid, kedaluwarsa, dibatalkan, share lama, penebusan ulang, viewer, update langsung, serta pelaku/waktu/audit.
- `node tests/contact-qurban-redemption-concurrency-local.mjs`: dua petugas menebus token sama bersamaan; tepat satu berhasil, satu mendapat `ALREADY_REDEEMED`, dan terdapat satu audit dengan pelaku dan waktu yang sesuai. Data sintetis dibersihkan.
- `npm test -- src/hooks/useQurbanRedemption.test.tsx`: kedua jalur mengirim event terpilih ke RPC yang sama dan pesan penolakan dapat dipahami.
- ESLint dan build dijalankan untuk perubahan terkait.
