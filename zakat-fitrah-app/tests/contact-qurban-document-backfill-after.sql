DO $$ DECLARE docs jsonb; BEGIN
 docs:=public.qurban_coupon_documents_v1(ARRAY[current_setting('test.coupon_id')::uuid]);
 IF docs->0->>'identity_name'<>'Nama Ketika Dikoreksi' OR docs->0->>'identity_action'<>'corrected' THEN RAISE EXCEPTION 'backfill koreksi menggunakan identitas yang salah'; END IF;
 docs:=public.qurban_coupon_documents_v1(ARRAY[current_setting('test.missing_id')::uuid]);
 IF (docs->0->>'verified')::boolean OR docs->0->>'identity_name' IS NOT NULL THEN RAISE EXCEPTION 'koreksi tanpa bukti memakai nama penerbitan'; END IF;
END $$;
