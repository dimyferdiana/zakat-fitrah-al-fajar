BEGIN;

CREATE FUNCTION public.qurban_recipient_selection_v1(
 p_event uuid,p_search text DEFAULT NULL,p_category text DEFAULT NULL,
 p_page integer DEFAULT 1,p_page_size integer DEFAULT 25
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; q text:=NULLIF(btrim(p_search),'');
BEGIN
 PERFORM public.contact_require_staff();
 IF p_event IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100
  OR length(coalesce(q,''))>200 OR (p_category IS NOT NULL AND p_category NOT IN ('mustahik','pengurban')) THEN
  RAISE EXCEPTION 'VALIDATION_ERROR: pencarian penerima';
 END IF;
 SELECT jsonb_build_object(
  'total',(SELECT count(*) FROM public.qurban_distribution_entitlements e JOIN public.contacts c ON c.id=e.contact_id
   WHERE e.event_id=p_event AND c.active AND (p_category IS NULL OR e.category=p_category)
    AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.address ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%')),
  'data',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY lower(t.full_name),t.id) FROM (
   SELECT e.id,e.contact_id,e.category,e.approved_quota,c.full_name,c.address,c.phone
   FROM public.qurban_distribution_entitlements e JOIN public.contacts c ON c.id=e.contact_id
   WHERE e.event_id=p_event AND c.active AND (p_category IS NULL OR e.category=p_category)
    AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.address ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%')
   ORDER BY lower(c.full_name),e.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size
  ) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.qurban_recipient_selection_v1(uuid,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_recipient_selection_v1(uuid,text,text,integer,integer) TO authenticated;
COMMIT;
