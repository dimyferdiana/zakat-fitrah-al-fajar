CREATE FUNCTION public.zakat_version_actor_names(p_version_ids bigint[])
RETURNS TABLE(version_id bigint, actor_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT v.id, u.nama_lengkap FROM public.zakat_document_versions v
  LEFT JOIN public.users u ON u.id = v.actor_id
  WHERE public.get_current_user_is_active() AND v.id = ANY(p_version_ids);
$$;
REVOKE ALL ON FUNCTION public.zakat_version_actor_names(bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zakat_version_actor_names(bigint[]) TO authenticated;
