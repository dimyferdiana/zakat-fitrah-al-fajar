BEGIN;
INSERT INTO public.account_ledger_entries(id,account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,effective_at,manual_reconciliation_ref,created_by) VALUES
 ('00000000-0000-4000-8000-000000000281','00000000-0000-4000-8000-000000000221','IN',100000,0,100000,'2026-01-01','2026-01-01T10:00:00Z','fixture-1','00000000-0000-4000-8000-000000000201'),
 ('00000000-0000-4000-8000-000000000282','00000000-0000-4000-8000-000000000221','OUT',20000,0,-20000,'2026-01-02','2026-01-02T10:00:00Z','fixture-2','00000000-0000-4000-8000-000000000201'),
 ('00000000-0000-4000-8000-000000000283','00000000-0000-4000-8000-000000000221','REKONSILIASI',5000,0,0,'2026-01-03','2026-01-03T10:00:00Z','fixture-3','00000000-0000-4000-8000-000000000201');
DO $$ BEGIN
 IF (SELECT saldo_hitung_rp FROM public.account_ledger_balances_v1 WHERE id='00000000-0000-4000-8000-000000000283')<>85000 THEN RAISE EXCEPTION 'Saldo tidak sesuai penjumlahan mutasi'; END IF;
 INSERT INTO public.account_ledger_entries(id,account_id,entry_type,amount_rp,running_balance_before_rp,running_balance_after_rp,entry_date,effective_at,manual_reconciliation_ref,created_by) VALUES('00000000-0000-4000-8000-000000000284','00000000-0000-4000-8000-000000000221','IN',10000,0,10000,'2025-12-31','2025-12-31T10:00:00Z','fixture-backdate','00000000-0000-4000-8000-000000000201');
 IF (SELECT saldo_hitung_rp FROM public.account_ledger_balances_v1 WHERE id='00000000-0000-4000-8000-000000000283')<>95000 OR (SELECT running_balance_after_rp FROM public.account_ledger_entries WHERE id='00000000-0000-4000-8000-000000000283')<>0 THEN RAISE EXCEPTION 'Koreksi tanggal atau preservasi nilai lama salah'; END IF;
END $$;
ROLLBACK;
