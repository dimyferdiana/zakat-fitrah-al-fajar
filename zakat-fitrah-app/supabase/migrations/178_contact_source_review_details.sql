BEGIN;

-- Include the recorded decision without exposing account inventory to staff.
CREATE OR REPLACE FUNCTION public.contact_source_queue_v1(p_status text DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 25) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF (p_status IS NOT NULL AND p_status NOT IN('unreviewed','needs_decision','linked')) OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: queue'; END IF;
 WITH sources AS (
  SELECT m.id,m.nama_kk,m.nama_lengkap,m.jenis_identitas,m.identitas_terverifikasi,m.aktif,
   md5(to_jsonb(m)::text) AS source_version,COALESCE(s.status,'unreviewed') AS status,
   s.id AS mapping_id,s.contact_id,s.decision,s.reason,s.actor_id,s.decided_at
  FROM public.muzakki m LEFT JOIN public.contact_source_mappings s
   ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text
 ), filtered AS (SELECT * FROM sources WHERE p_status IS NULL OR status=p_status)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),
  'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY lower(t.nama_kk),t.id)
   FROM (SELECT * FROM filtered ORDER BY lower(nama_kk),id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
COMMIT;
