BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","session_id":"00000000-0000-4000-8000-000000000201"}',true);
DO $$
DECLARE e uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); representative uuid:=gen_random_uuid(); target uuid:=gen_random_uuid(); coupon uuid:=gen_random_uuid(); token_id uuid:=gen_random_uuid(); req uuid:=gen_random_uuid(); payment_req uuid:=gen_random_uuid(); x jsonb; y jsonb; sid uuid; person uuid; preview jsonb;
BEGIN
 INSERT INTO public.contacts(id,full_name,address) VALUES(p,'Peserta Snapshot','Alamat saat dicatat'),(representative,'Perwakilan Uji','Alamat Uji'),(target,'Peserta Koreksi Uji','Alamat Koreksi');
 INSERT INTO public.qurban_events(id,nama,tanggal) VALUES(e,'Event Snapshot','2026-06-01');
 INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES(a,e,'kambing','SNAP',1000000);
 x:=public.qurban_assign_payment_v1(req,e,a,p,1,1000000,'lunas','Dibayarkan oleh wakil',NULL,NULL,NULL,representative);
 y:=public.qurban_assign_payment_v1(req,e,a,p,1,1000000,'lunas','Dibayarkan oleh wakil',NULL,NULL,NULL,representative);
 IF x IS DISTINCT FROM y OR x->>'status_pembayaran'<>'lunas' OR x->>'payment_note'<>'Dibayarkan oleh wakil' OR x->'identitas_snapshot'->>'nama'<>'Peserta Snapshot' OR x->'context_snapshot'->'representative'->>'nama'<>'Perwakilan Uji' THEN RAISE EXCEPTION 'alokasi, catatan, snapshot atau retry salah'; END IF;
 sid:=(x->>'id')::uuid;
 INSERT INTO public.qurban_coupons(id,event_id,recipient_type,recipient_id,qurban_share_id,token,status,expires_at,redeemed_at) VALUES(coupon,e,'muzakki',(x->>'muzakki_id')::uuid,sid,token_id,'redeemed','2030-01-01',now());
 UPDATE public.contacts SET full_name='Nama Setelah Koreksi' WHERE id=p;
 IF (SELECT identitas_snapshot->>'nama' FROM public.qurban_shares WHERE id=sid)<>'Peserta Snapshot' THEN RAISE EXCEPTION 'snapshot historis berubah'; END IF;
 x:=public.qurban_update_payment_v1(payment_req,sid,'lunas','belum_bayar','Dikoreksi');
 y:=public.qurban_update_payment_v1(payment_req,sid,'lunas','belum_bayar','Dikoreksi');
 IF x IS DISTINCT FROM y OR x->>'payment_note'<>'Dikoreksi' THEN RAISE EXCEPTION 'retry pembayaran salah'; END IF;
 BEGIN PERFORM public.qurban_update_payment_v1(gen_random_uuid(),sid,'lunas','lunas',''); RAISE EXCEPTION 'status lama diterima'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%QURBAN_PAYMENT_CONFLICT%' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM public.qurban_share_versions WHERE share_id=sid)<2 THEN RAISE EXCEPTION 'versi perubahan tidak tercatat'; END IF;
 SELECT muzakki_id INTO person FROM public.qurban_shares WHERE id=sid;
 preview:=public.contact_source_correction_preview_v1(person,target);
 PERFORM public.contact_source_correct_v1(gen_random_uuid(),person,target,preview->>'version','Koreksi individu peserta');
 IF NOT EXISTS(SELECT 1 FROM public.qurban_shares WHERE id=sid AND contact_id=target AND identitas_snapshot->>'nama'='Peserta Snapshot' AND context_snapshot->'representative'->>'nama'='Perwakilan Uji' AND nominal=1000000 AND payment_note='Dikoreksi') OR NOT EXISTS(SELECT 1 FROM public.qurban_coupons WHERE id=coupon AND token=token_id AND qurban_share_id=sid AND status='redeemed' AND redeemed_at IS NOT NULL) THEN RAISE EXCEPTION 'koreksi share tidak mempertahankan snapshot, pembayaran atau kupon'; END IF;
END $$;
ROLLBACK;
