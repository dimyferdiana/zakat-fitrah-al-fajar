import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { localStatus } from './local-supabase.mjs';
localStatus();
const migrations = ['150_contact_foundation.sql', '151_contact_mapping.sql', '152_contact_batches.sql', '153_contact_family_summaries.sql', '178_contact_source_review_details.sql'];
const sql = migrations.map(name => readFileSync(`supabase/migrations/${name}`, 'utf8').replace(/^\uFEFF/, '').replace(/^\s*BEGIN\s*;/i, '').replace(/COMMIT\s*;\s*$/i, '')).join('\n');
const fixtures = ['contact-foundation-local.sql', 'people-foundation-local.sql', 'loan-contract-local.sql'];
const tests = fixtures.map(name => readFileSync(`tests/${name}`, 'utf8').replace(/^\uFEFF/, '').replace(/^BEGIN;\s*$/gmi, '').replace(/^ROLLBACK;\s*$/gmi, '')).join('\n');
const input = `BEGIN;\n${sql}\n${tests}\nROLLBACK;\n`;
const run = spawnSync('docker', ['exec', '-i', 'supabase_db_zakat-fitrah-app', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], { input, encoding:'utf8', maxBuffer: 8*1024*1024 });
if (run.error || run.status !== 0) { console.error(run.stderr); throw run.error ?? new Error('Regresi Kontak gagal'); }
console.log(run.stdout.trim());
console.log('PASS: migrasi dan fixture Kontak dibatalkan setelah pengujian.');
