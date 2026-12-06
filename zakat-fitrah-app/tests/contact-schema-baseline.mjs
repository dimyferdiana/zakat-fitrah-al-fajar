import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { localStatus } from './local-supabase.mjs';
localStatus(); // Reject non-local target before any mutation.
const cli = 'node_modules/supabase/dist/supabase.js';
const run = spawnSync(process.execPath, [cli, 'db', 'query', '--local', '--file', 'tests/contact-schema-baseline.sql', '-o', 'json'], { encoding: 'utf8' });
const output = (run.stdout || '') + (run.stderr || '');
const match = output.match(/CONTACT_FIXTURE=(\{[^\n]*\})/);
if (run.status === 0 || !match) {
  console.error(output.replace(/CONTACT_FIXTURE=.*/g, 'CONTACT_FIXTURE=<redacted>'));
  throw new Error('Fixture gagal atau rollback tidak terbukti');
}
const result = JSON.parse(match[1]);
if (result.kupon_referensi_rusak !== 1 || !result.fk_rusak_ditolak || !result.konflik_nik_ditolak) throw new Error('Inventaris tidak sesuai');
const expected = { zakat: 'fe2b904d3cd5428837c4e0a553d61bdd', qurban: 'f3d8436e4fc028461dc962e2b58add3d', pinjaman: '8443e7820204d1a1ae42bcf03059a4fd' };
if (JSON.stringify(result.fingerprint_md5) !== JSON.stringify(expected)) throw new Error('Fingerprint bisnis atau relasi berubah');
writeFileSync('tests/contact-schema-baseline.results.json', JSON.stringify({ rollback: 'P9001: seluruh transaksi fixture dibatalkan', result }, null, 2) + '\n');
console.log('PASS: fixture skema aktual dibatalkan; fingerprint dan inventaris tersimpan.');
