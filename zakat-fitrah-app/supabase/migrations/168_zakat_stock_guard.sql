BEGIN;
-- One stock lock per year serializes completed distributions with income and
-- reconciliation changes. Pending distributions are requests, not stock out.
CREATE FUNCTION public.zakat_stock_raw_v1(p_year uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rice_in numeric; money_in numeric; rice_out numeric; money_out numeric; rice_adjust numeric; money_adjust numeric; unresolved bigint;
BEGIN
 SELECT COALESCE(sum(jumlah_beras_kg) FILTER (WHERE jenis_zakat::text='beras'),0),COALESCE(sum(jumlah_uang_rp) FILTER (WHERE jenis_zakat::text='uang'),0) INTO rice_in,money_in FROM public.pembayaran_zakat WHERE tahun_zakat_id=p_year;
 SELECT rice_in+COALESCE(sum(jumlah_beras_kg),0) INTO rice_in FROM public.pemasukan_beras WHERE tahun_zakat_id=p_year AND kategori::text='zakat_fitrah_beras';
 SELECT money_in+COALESCE(sum(jumlah_uang_rp),0) INTO money_in FROM public.pemasukan_uang WHERE tahun_zakat_id=p_year AND kategori::text='zakat_fitrah_uang';
 SELECT COALESCE(sum(jumlah_beras_kg) FILTER (WHERE jenis::text='beras' AND kategori='zakat_fitrah'),0),COALESCE(sum(jumlah_uang_rp) FILTER (WHERE jenis::text='uang' AND kategori='zakat_fitrah'),0),count(*) FILTER (WHERE kategori IS NULL) INTO rice_adjust,money_adjust,unresolved FROM public.rekonsiliasi WHERE tahun_zakat_id=p_year;
 SELECT COALESCE(sum(COALESCE(jumlah_beras_kg,jumlah,0)) FILTER (WHERE jenis_distribusi::text='beras'),0),COALESCE(sum(COALESCE(jumlah_uang_rp,jumlah,0)) FILTER (WHERE jenis_distribusi::text='uang'),0) INTO rice_out,money_out FROM public.distribusi_zakat WHERE tahun_zakat_id=p_year AND status::text='selesai';
 RETURN jsonb_build_object('total_pemasukan_beras',rice_in,'total_pemasukan_uang',money_in,'total_distribusi_beras',rice_out,'total_distribusi_uang',money_out,'penyesuaian_beras',rice_adjust,'penyesuaian_uang',money_adjust,'rekonsiliasi_belum_ditinjau',unresolved,'sisa_beras',rice_in+rice_adjust-rice_out,'sisa_uang',money_in+money_adjust-money_out);
END $$;
REVOKE ALL ON FUNCTION public.zakat_stock_raw_v1(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.zakat_stok_summary_v1(p_year uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_year IS NULL OR NOT public.loan_has_active_legacy_profile() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN public.zakat_stock_raw_v1(p_year);
END $$;

CREATE FUNCTION public.zakat_stock_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old_year uuid; new_year uuid; yr uuid; amount numeric; available numeric; prior_amount numeric:=0; summary jsonb;
BEGIN
 IF TG_OP<>'INSERT' THEN old_year:=(to_jsonb(OLD)->>'tahun_zakat_id')::uuid; END IF;
 IF TG_OP<>'DELETE' THEN new_year:=(to_jsonb(NEW)->>'tahun_zakat_id')::uuid; END IF;
 FOR yr IN SELECT DISTINCT y FROM unnest(ARRAY[old_year,new_year]) y WHERE y IS NOT NULL ORDER BY y LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended('zakat-stock-year:'||yr::text,0));
 END LOOP;
 IF TG_TABLE_NAME='distribusi_zakat' AND TG_OP<>'DELETE' THEN
 IF NEW.status::text='selesai' THEN
  amount:=CASE WHEN NEW.jenis_distribusi::text='beras' THEN COALESCE(NEW.jumlah_beras_kg,NEW.jumlah,0) ELSE COALESCE(NEW.jumlah_uang_rp,NEW.jumlah,0) END;
  IF TG_OP='UPDATE' THEN
  IF OLD.status::text='selesai' AND OLD.tahun_zakat_id=NEW.tahun_zakat_id AND OLD.jenis_distribusi=NEW.jenis_distribusi THEN
   prior_amount:=CASE WHEN OLD.jenis_distribusi::text='beras' THEN COALESCE(OLD.jumlah_beras_kg,OLD.jumlah,0) ELSE COALESCE(OLD.jumlah_uang_rp,OLD.jumlah,0) END;
   -- Preserve correction of historical rows if it does not increase usage.
   IF amount<=prior_amount THEN RETURN NEW; END IF;
  END IF;
  END IF;
  summary:=public.zakat_stock_raw_v1(new_year);
  available:=CASE WHEN NEW.jenis_distribusi::text='beras' THEN (summary->>'sisa_beras')::numeric ELSE (summary->>'sisa_uang')::numeric END + prior_amount;
  IF amount>available THEN RAISE EXCEPTION 'Stok zakat tidak mencukupi untuk menyelesaikan distribusi. Periksa kembali stok dan penyesuaian.' USING ERRCODE='23514'; END IF;
 END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['pembayaran_zakat','pemasukan_uang','pemasukan_beras','rekonsiliasi','distribusi_zakat'] LOOP
  EXECUTE format('CREATE TRIGGER zakat_stock_guard BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.zakat_stock_guard_v1()',t);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.zakat_stock_guard_v1() FROM PUBLIC,anon,authenticated;
COMMIT;
