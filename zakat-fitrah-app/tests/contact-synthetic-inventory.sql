-- Dataset sintetis independen, read-only; tidak menggunakan data operasional.
WITH people(id, name, kind, nik, phone) AS (VALUES
 ('p1','Amin','individu','1000000000000001','0800000001'),
 ('p2','Amin','individu','1000000000000002','0800000001'),
 ('p3','Keluarga B','rumah_tangga',NULL,NULL),
 ('p4','Belum jelas','belum_diverifikasi',NULL,NULL),
 ('p5','Konflik','individu','1000000000000001',NULL)),
programs(id, person_id, kind) AS (VALUES ('m1','p1','mustahik'),('m2',NULL,'mustahik'),('m3','missing','mustahik')),
accounts(id, person_id) AS (VALUES ('a1','p1'),('a2',NULL)),
transactions(id, person_id, category, amount, units) AS (VALUES
 ('z1','p1','zakat_uang',100000::numeric,2::numeric),
 ('z2','p3','zakat_beras',0::numeric,3::numeric),
 ('q1','p2','qurban_share',2500000::numeric,1::numeric),
 ('l1','p1','pinjaman',1000000::numeric,1::numeric)),
duplicate_nik AS (SELECT nik FROM people WHERE nik IS NOT NULL GROUP BY nik HAVING count(*) > 1),
duplicate_name AS (SELECT lower(name) FROM people GROUP BY lower(name) HAVING count(*) > 1)
SELECT jsonb_build_object(
 'fixture','contact-task1-synthetic-v1', 'people',(SELECT count(*) FROM people),
 'individuals',(SELECT count(*) FROM people WHERE kind='individu'),
 'households',(SELECT count(*) FROM people WHERE kind='rumah_tangga'),
 'unclear',(SELECT count(*) FROM people WHERE kind='belum_diverifikasi'),
 'duplicate_nik_groups',(SELECT count(*) FROM duplicate_nik),
 'duplicate_name_groups',(SELECT count(*) FROM duplicate_name),
 'shared_phone_people',(SELECT count(*) FROM people WHERE phone='0800000001'),
 'programs',(SELECT count(*) FROM programs),
 'programs_unlinked',(SELECT count(*) FROM programs WHERE person_id IS NULL),
 'broken_program_refs',(SELECT count(*) FROM programs p WHERE person_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM people WHERE id=p.person_id)),
 'accounts_unlinked',(SELECT count(*) FROM accounts WHERE person_id IS NULL),
 'transactions',(SELECT count(*) FROM transactions),
 'business_and_relation_md5',(SELECT md5(string_agg(concat_ws('|',id,person_id,category,amount,units),E'\n' ORDER BY id)) FROM transactions)
) AS inventory;
