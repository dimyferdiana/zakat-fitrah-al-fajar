import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { PemasukanForm } from './PemasukanForm';

vi.mock('@/hooks/useTransactionTags', () => ({ useTransactionTags: () => ({ data: [] }) }));
vi.mock('@/components/pemasukan/MuzakkiCreatableCombobox', () => ({ MuzakkiCreatableCombobox: () => null }));
vi.mock('./ZakatIntakeContext', () => ({ ZakatIntakeContext: () => null }));

it('menandai perubahan dan mengirim nilai tersunting melalui tombol di luar form', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const element = document.createElement('div'); document.body.append(element);
  const root = createRoot(element); const onDirtyChange = vi.fn(); const onSubmit = vi.fn();
  const defaults = { tahun_zakat_id: 'year', kategori: 'fidyah_uang' as const, akun: 'kas' as const, account_id: 'account', jumlah_uang_rp: 10000, tanggal: '2026-01-05', catatan: 'awal' };
  try {
    await act(async () => root.render(<><PemasukanForm inline formId="test-form" open onOpenChange={() => {}} onSubmit={onSubmit} onDirtyChange={onDirtyChange} tahunOptions={[{ id: 'year', tahun_hijriah: '1447', tahun_masehi: 2026, is_active: true }]} defaultValues={defaults} accountOptions={[{ id: 'account', account_name: 'Kas', account_channel: 'kas' }]} isSubmitting={false} /><button type="submit" form="test-form">Simpan luar</button></>));
    const notes = element.querySelector('textarea')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(notes, 'baru'); notes.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await act(async () => { element.querySelector<HTMLButtonElement>('button[form="test-form"]')!.click(); });
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ catatan: 'baru', account_id: 'account', tanggal: '2026-01-05' }));
  } finally { await act(async () => root.unmount()); element.remove(); }
});
