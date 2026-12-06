BEGIN;
-- Earlier permissive policies overlap: an active viewer could write receipts
-- despite the staff-only page. Restrictive policies apply to every path.
CREATE POLICY sedekah_staff_only ON public.bukti_sedekah
 AS RESTRICTIVE FOR ALL TO authenticated
 USING (public.loan_is_staff()) WITH CHECK (public.loan_is_staff());
CREATE POLICY sedekah_delete_admin_only ON public.bukti_sedekah
 AS RESTRICTIVE FOR DELETE TO authenticated
 USING (public.loan_is_admin());
COMMIT;
