-- Aggregate-only inventory of the explicitly selected local database.
BEGIN READ ONLY;
SELECT current_database() AS database_name,
 to_regclass('public.contacts') IS NOT NULL AS has_contacts,
 EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='qurban_events' AND column_name='kupon_sapi_per_bagian') AS has_event_coupon_config,
 to_regclass('public.qurban_auto_coupon_issuances') IS NOT NULL AS has_auto_coupon;
SELECT 'contacts' AS source, count(*) AS total FROM public.contacts
UNION ALL SELECT 'muzakki',count(*) FROM public.muzakki
UNION ALL SELECT 'mustahik',count(*) FROM public.mustahik
UNION ALL SELECT 'users',count(*) FROM public.users
UNION ALL SELECT 'payment_zakat',count(*) FROM public.pembayaran_zakat
UNION ALL SELECT 'income_money',count(*) FROM public.pemasukan_uang
UNION ALL SELECT 'income_rice',count(*) FROM public.pemasukan_beras
UNION ALL SELECT 'distribution',count(*) FROM public.distribusi_zakat
UNION ALL SELECT 'reconciliation',count(*) FROM public.rekonsiliasi
UNION ALL SELECT 'qurban_events',count(*) FROM public.qurban_events
UNION ALL SELECT 'qurban_shares',count(*) FROM public.qurban_shares
UNION ALL SELECT 'qurban_coupons',count(*) FROM public.qurban_coupons
UNION ALL SELECT 'loan_customers',count(*) FROM public.loan_customers
UNION ALL SELECT 'loans',count(*) FROM public.loans;
SELECT source_table,status,count(*) AS total FROM public.contact_source_mappings GROUP BY source_table,status ORDER BY source_table,status;
SELECT kategori, count(*) AS total FROM public.rekonsiliasi GROUP BY kategori ORDER BY kategori;
SELECT 'active_account_links' AS item,count(*) AS total FROM public.contact_account_links WHERE active
UNION ALL SELECT 'users_without_active_link',count(*) FROM public.users u WHERE NOT EXISTS (SELECT 1 FROM public.contact_account_links l WHERE l.auth_user_id=u.id AND l.active)
UNION ALL SELECT 'mustahik_without_contact',count(*) FROM public.mustahik WHERE contact_id IS NULL
UNION ALL SELECT 'loan_customers_without_auth',count(*) FROM public.loan_customers WHERE auth_user_id IS NULL
UNION ALL SELECT 'rice_income_with_cash_ledger',count(*) FROM public.account_ledger_entries WHERE source_pemasukan_beras_id IS NOT NULL;
SELECT count(*) AS total_entries,
 coalesce(sum(amount_rp) FILTER (WHERE entry_type='IN'),0) AS money_in_rp,
 coalesce(sum(amount_rp) FILTER (WHERE entry_type='OUT'),0) AS money_out_rp
 FROM public.account_ledger_entries;
SELECT count(*) AS rice_income_count,coalesce(sum(jumlah_beras_kg),0) AS rice_income_kg FROM public.pemasukan_beras;
SELECT version FROM supabase_migrations.schema_migrations ORDER BY version DESC LIMIT 8;
ROLLBACK;
