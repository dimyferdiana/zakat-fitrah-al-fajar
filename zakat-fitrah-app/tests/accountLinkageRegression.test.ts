import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function read(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf-8');
}

describe('transaction account linkage regression', () => {
  it('persists account_id for pemasukan uang inserts and updates', () => {
    const source = read('src/hooks/usePemasukanUang.ts');

    expect(source).toContain("rpc('zakat_intake_create_v1'");
    const migration = read('supabase/migrations/161_zakat_intake_idempotent.sql');
    expect(migration).toContain("account:=NULLIF(p_data->>'account_id','')::uuid");
    expect(source).toContain('account_id: updateData.account_id');
  });

  it('persists account_id for rekonsiliasi inserts', () => {
    const source = read('src/hooks/useRekonsiliasi.ts');

    expect(source).toContain("input.jenis === 'uang' ? await resolveRekonsiliasiAccountId(input.jenis, input.akun) : null");
    expect(source).toContain('account_id: accountId');
  });
});
