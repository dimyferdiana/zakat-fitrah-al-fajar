import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

// Called only by the upgrade runner, on its disposable database.
export async function testAutoCouponConcurrency(db) {
 if (!/^contact_test_[a-f0-9]{16}$/.test(db)) throw new Error('Database uji tidak valid')
 const actor=randomUUID(),event=randomUUID(),contact=randomUUID(),animal=randomUUID(), requests=[randomUUID(),randomUUID()]
 const args=['exec','-i','supabase_db_zakat-fitrah-app','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d',db]
 const run=sql=>execFileSync('docker',args,{input:sql,encoding:'utf8'})
 const concurrent=sql=>new Promise(resolve=>{const child=spawn('docker',args);let out='',err='';child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>err+=x);child.on('close',code=>resolve({code,out,err}));child.stdin.end(sql)})
 const auth=`SELECT set_config('request.jwt.claim.sub','${actor}',true); SELECT set_config('request.jwt.claims','{"sub":"${actor}","session_id":"${actor}"}',true);`
 run(`BEGIN; INSERT INTO auth.users(id,email) VALUES('${actor}','${actor}@example.test'); INSERT INTO auth.sessions(id,user_id) VALUES('${actor}','${actor}'); INSERT INTO public.users(id,email,nama_lengkap,role,is_active) VALUES('${actor}','${actor}@example.test','Admin Konkuren','admin',true); ${auth} INSERT INTO public.contacts(id,full_name) VALUES('${contact}','Kontak Konkuren'); INSERT INTO public.contact_account_links(auth_user_id,contact_id,created_by,reason) VALUES('${actor}','${contact}','${actor}','Fixture sintetis'); INSERT INTO public.qurban_events(id,nama,tanggal) VALUES('${event}','Event Konkuren','2099-06-01'); INSERT INTO public.qurban_animals(id,event_id,jenis,nomor,harga) VALUES('${animal}','${event}','sapi','SAPI-KONKUREN',7000000); SELECT public.qurban_assign_contact_share_v1('${randomUUID()}','${event}','${animal}','${contact}',1,1000000); SELECT public.qurban_assign_contact_share_v1('${randomUUID()}','${event}','${animal}','${contact}',2,1000000); COMMIT;`)
 const actual=run(`SELECT id FROM public.qurban_shares WHERE event_id='${event}' ORDER BY urutan;`).trim().split(/\s+/)
 if(actual.length!==2) throw new Error('Fixture share tidak tersedia')
 const call=i=>`BEGIN; ${auth} SELECT public.qurban_update_payment_v1('${requests[i]}','${actual[i]}','belum_bayar','lunas',NULL); COMMIT;`
 const results=await Promise.all([concurrent(call(0)),concurrent(call(1))])
 if(results.some(r=>r.code!==0)) throw new Error(`Pelunasan bersamaan gagal: ${JSON.stringify(results)}`)
 const retries=await Promise.all([concurrent(call(0)),concurrent(call(1))])
 if(retries.some(r=>r.code!==0)) throw new Error(`Retry pelunasan gagal: ${JSON.stringify(retries)}`)
 const count=Number(run(`SELECT count(*) FROM public.qurban_coupons WHERE event_id='${event}' AND contact_id='${contact}';`).trim())
 if(count!==10) throw new Error(`Jumlah kupon bersamaan tidak sesuai: ${count}`)
}
