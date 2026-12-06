// Backup the local database and rehearse 205–206 on a disposable restored copy.
// This script never applies migrations or alters data on the source database.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { localStatus } from './local-supabase.mjs'

localStatus()
const suffix=randomUUID().replaceAll('-','').slice(0,16)
const clone=`contact_restore_${suffix}`
if(!/^contact_restore_[a-f0-9]{16}$/.test(clone)) throw new Error('Nama database salinan tidak valid')
const run=(args,input)=>execFileSync('docker',['exec',...(input?['-i']:[]),'supabase_db_zakat-fitrah-app',...args],{input,stdio:['pipe','pipe','pipe'],maxBuffer:128*1024*1024})
const query=(db,sql)=>run(['psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],Buffer.from(sql)).toString().trim()
const tables=['contacts','contact_source_mappings','contact_account_links','users','muzakki','mustahik','pembayaran_zakat','pemasukan_uang','pemasukan_beras','distribusi_zakat','rekonsiliasi','accounts','account_ledger_entries','qurban_events','qurban_animals','qurban_shares','qurban_coupons','loan_customers','loans']
const fingerprint=db=>query(db,tables.map(table=>`SELECT '${table}'||':'||count(*)::text||':'||md5(coalesce(string_agg(md5((to_jsonb(t)-ARRAY['kupon_sapi_per_bagian','kupon_kambing','kupon_mustahik'])::text),'' ORDER BY md5((to_jsonb(t)-ARRAY['kupon_sapi_per_bagian','kupon_kambing','kupon_mustahik'])::text)),'')) FROM public.${table} t`).join(' UNION ALL '))
let created=false
try {
 const before=fingerprint('postgres')
 const existing=process.env.CONTACT_EXISTING_BACKUP
 if(existing && !/^sebelum-205-206-[a-f0-9]{16}\.dump$/.test(existing)) throw new Error('Nama cadangan tidak valid')
 const path=join('.local-backups',existing || `sebelum-205-206-${suffix}.dump`)
 const dump=existing ? readFileSync(path) : run(['pg_dump','-U','postgres','-d','postgres','-Fc','--no-owner','--no-privileges','--exclude-schema=realtime','--exclude-table-data=vault.*'])
 if(!existing) { mkdirSync('.local-backups',{recursive:true}); writeFileSync(path,dump,{flag:'wx',mode:0o600}) }
 run(['createdb','-U','postgres','-T','template0',clone]); created=true
 run(['pg_restore','-U','postgres','-d',clone,'--no-owner','--no-privileges'],dump)
 if(fingerprint(clone)!==before || fingerprint('postgres')!==before) throw new Error('Salinan atau data sumber berubah; ulangi saat tidak ada aktivitas penulisan')
 for(const file of ['205_qurban_event_coupon_quotas.sql','206_qurban_auto_coupon.sql']) query(clone,readFileSync(`supabase/migrations/${file}`,'utf8'))
 if(fingerprint(clone)!==before || fingerprint('postgres')!==before) throw new Error('Pemeriksaan sebelum/sesudah migrasi salinan tidak cocok')
 console.log(`PASS: cadangan lokal ${path}; restore dan migrasi 205–206 pada salinan menjaga baris dan kolom bisnis yang diperiksa.`)
 console.log('Batas: vault, skema realtime, objek Storage eksternal dan konfigurasi lingkungan tidak dicakup cadangan ini.')
} finally {
 if(created) run(['dropdb','-U','postgres','--if-exists',clone])
}
