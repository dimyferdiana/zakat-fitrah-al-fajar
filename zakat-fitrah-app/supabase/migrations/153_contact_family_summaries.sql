BEGIN;
CREATE INDEX contact_family_first_idx ON public.contact_family_relationships(contact_id) WHERE active;
CREATE INDEX contact_family_second_idx ON public.contact_family_relationships(related_contact_id) WHERE active;
CREATE FUNCTION public.contact_family_summary(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',other.id,'name',other.full_name,'relationship',f.relationship,'active',other.active) ORDER BY lower(other.full_name),other.id),'[]'::jsonb)
 FROM public.contact_family_relationships f JOIN public.contacts other ON other.id=CASE WHEN f.contact_id=p_id THEN f.related_contact_id ELSE f.contact_id END
 WHERE f.active AND (f.contact_id=p_id OR f.related_contact_id=p_id);
$$;
REVOKE ALL ON FUNCTION public.contact_family_summary(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.contact_list_v1(p_search text DEFAULT NULL,p_active boolean DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 25) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; q text:=NULLIF(btrim(p_search),'');
BEGIN
 PERFORM public.contact_require_staff();
 IF p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 OR length(COALESCE(q,''))>200 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.contacts c WHERE (p_active IS NULL OR c.active=p_active) AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%' OR c.id::text=q)),
 'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY lower(t.full_name),t.id) FROM (SELECT c.id,c.full_name,c.address,c.phone,c.active,c.version,public.contact_family_summary(c.id) AS family FROM public.contacts c WHERE (p_active IS NULL OR c.active=p_active) AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%' OR c.id::text=q) ORDER BY lower(c.full_name),c.id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.contact_candidates_v1(p_name text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_name IS NULL OR length(btrim(p_name))=0 OR length(p_name)>200 THEN RAISE EXCEPTION 'VALIDATION_ERROR: name'; END IF;
 SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.id),'[]'::jsonb) INTO result FROM (SELECT c.id,c.full_name,c.address,c.phone,c.active,c.version,public.contact_family_summary(c.id) AS family FROM public.contacts c WHERE lower(btrim(c.full_name))=lower(btrim(p_name)) ORDER BY c.id LIMIT 50) t;
 RETURN result;
END $$;
COMMIT;
