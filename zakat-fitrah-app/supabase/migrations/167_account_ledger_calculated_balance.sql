BEGIN;
-- Calculate balances from visible entries; preserve original rows and their old
-- stored balance fields for audit. Signed REKONSILIASI adds or subtracts.
CREATE VIEW public.account_ledger_balances_v1 WITH (security_invoker=true) AS
SELECT e.*,
 sum(CASE e.entry_type::text WHEN 'IN' THEN e.amount_rp WHEN 'OUT' THEN -e.amount_rp ELSE e.amount_rp END)
 OVER (PARTITION BY e.account_id ORDER BY e.entry_date,e.effective_at,e.created_at,e.id ROWS UNBOUNDED PRECEDING) AS saldo_hitung_rp
FROM public.account_ledger_entries e;
GRANT SELECT ON public.account_ledger_balances_v1 TO authenticated;
COMMIT;
