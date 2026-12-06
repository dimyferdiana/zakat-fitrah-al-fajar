BEGIN;
CREATE FUNCTION public.contact_profile_zakat_v1(p_id uuid,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_id IS NULL OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: profile'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.contacts WHERE id=p_id) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 WITH legacy AS (
  SELECT source_id::uuid AS id FROM public.contact_source_mappings WHERE source_system='legacy' AND source_table='muzakki' AND status='linked' AND contact_id=p_id
 ), source_rows AS (
  SELECT s.id,s.source_id,s.source_kind,s.status,s.decision,s.reason,s.decided_at,false AS household_member FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.contact_id=p_id
  UNION ALL SELECT s.id,s.source_id,s.source_kind,s.status,s.decision,s.reason,s.decided_at,true FROM public.contact_source_members m JOIN public.contact_source_mappings s ON s.id=m.source_mapping_id WHERE m.contact_id=p_id
 ), programs AS (
  SELECT 'muzakki'::text AS kind,l.muzakki_id AS id,CASE WHEN l.is_active THEN 'active' ELSE 'inactive' END AS status,'linked'::text AS mapping FROM public.zakat_muzakki_contacts l WHERE l.contact_id=p_id
  UNION ALL SELECT 'muzakki',legacy.id,'historical','needs_decision' FROM legacy WHERE EXISTS(SELECT 1 FROM public.pembayaran_zakat z WHERE z.muzakki_id=legacy.id) AND NOT EXISTS(SELECT 1 FROM public.zakat_muzakki_contacts l WHERE l.muzakki_id=legacy.id)
  UNION ALL SELECT 'mustahik',m.id,CASE WHEN m.is_active THEN 'active' ELSE 'inactive' END,CASE WHEN m.contact_id=p_id THEN 'linked' ELSE 'needs_decision' END FROM public.mustahik m WHERE m.contact_id=p_id OR m.orang_id IN(SELECT id FROM legacy)
 ), transactions AS (
  SELECT p.id,'pembayaran'::text AS kind,p.tahun_zakat_id,to_jsonb(p)->>'tanggal_bayar' AS tanggal,to_jsonb(p)->>'jenis_zakat' AS jenis,to_jsonb(p)->>'jumlah_uang_rp' AS uang,to_jsonb(p)->>'jumlah_beras_kg' AS beras,to_jsonb(p)->>'status' AS status,p.identitas_snapshot, p.muzakki_id AS source_id
  FROM public.pembayaran_zakat p WHERE p.muzakki_id IN(SELECT id FROM legacy)
  UNION ALL SELECT p.id,'pemasukan_uang',p.tahun_zakat_id,to_jsonb(p)->>'tanggal',to_jsonb(p)->>'kategori',to_jsonb(p)->>'jumlah_uang_rp',NULL,NULL,p.identitas_snapshot,p.muzakki_id FROM public.pemasukan_uang p WHERE p.muzakki_id IN(SELECT id FROM legacy)
  UNION ALL SELECT p.id,'pemasukan_beras',p.tahun_zakat_id,to_jsonb(p)->>'tanggal',to_jsonb(p)->>'kategori',NULL,to_jsonb(p)->>'jumlah_beras_kg',NULL,p.identitas_snapshot,p.muzakki_id FROM public.pemasukan_beras p WHERE p.muzakki_id IN(SELECT id FROM legacy)
  UNION ALL SELECT d.id,'distribusi',d.tahun_zakat_id,to_jsonb(d)->>'tanggal_distribusi',to_jsonb(d)->>'jenis_distribusi',to_jsonb(d)->>'jumlah_uang_rp',to_jsonb(d)->>'jumlah_beras_kg',to_jsonb(d)->>'status',d.identitas_snapshot,d.mustahik_id FROM public.distribusi_zakat d JOIN public.mustahik m ON m.id=d.mustahik_id WHERE m.contact_id=p_id
 ), enriched AS (
  SELECT t.*,y.tahun_hijriah,y.tahun_masehi,(t.identitas_snapshot IS NULL) AS legacy_identity FROM transactions t LEFT JOIN public.tahun_zakat y ON y.id=t.tahun_zakat_id
 )
 SELECT jsonb_build_object('sources',COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.source_id) FROM source_rows s),'[]'::jsonb),
  'programs',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.kind,p.id) FROM programs p),'[]'::jsonb),
  'total',(SELECT count(*) FROM enriched),
  'transactions',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.tanggal DESC NULLS LAST,t.id DESC) FROM (SELECT * FROM enriched ORDER BY tanggal DESC NULLS LAST,id DESC LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.contact_profile_zakat_v1(uuid,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_profile_zakat_v1(uuid,integer,integer) TO authenticated;
COMMIT;
