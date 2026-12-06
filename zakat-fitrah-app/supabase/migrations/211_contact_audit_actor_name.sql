CREATE OR REPLACE FUNCTION public.contact_audit_list_v1(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
  PERFORM public.contact_require_staff();
  SELECT COALESCE(jsonb_agg(to_jsonb(entry) ORDER BY entry.id DESC), '[]'::jsonb) INTO result
  FROM (SELECT a.*, u.nama_lengkap AS actor_name FROM public.contact_audit a
        LEFT JOIN public.users u ON u.id = a.actor_id
        WHERE a.contact_id = p_id ORDER BY a.id DESC LIMIT 100) entry;
  RETURN result;
END $$;
