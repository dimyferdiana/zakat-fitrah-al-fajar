import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { ReportDataTable, ReportViewButtons } from './ReportViews';

vi.mock('@/components/common/TableColumnPicker', () => ({
  useTableColumns: (_page: string, defaults: string[]) => ({ columns: defaults, toggle: vi.fn() }),
  ColumnPicker: () => null,
}));

describe('report table interactions', () => {
  it('sorts all matching rows before pagination and opens a row using the keyboard', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const element = document.createElement('div');
    document.body.append(element);
    const root = createRoot(element);
    const open = vi.fn();
    const rows = Array.from({ length: 25 }, (_, index) => ({ id: String(index), amount: 25 - index }));
    try {
      await act(async () => root.render(<ReportDataTable pageKey="test" rows={rows} getId={row => row.id} onOpen={open} columns={[{ key: 'amount', label: 'Jumlah', value: row => row.amount }]} />));
      const header = element.querySelector('th');
      expect(element.querySelector('tbody tr td')?.textContent).toBe('25');
      await act(async () => header?.click());
      expect(header?.getAttribute('aria-sort')).toBe('ascending');
      expect(element.querySelector('tbody tr td')?.textContent).toBe('1');
      const row = element.querySelector('tbody tr');
      await act(async () => row?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
      expect(open).toHaveBeenCalledWith({ id: '24', amount: 1 });
      await act(async () => (element.querySelector('[aria-label="Halaman berikutnya"]') as HTMLButtonElement).click());
      expect(element.textContent).toContain('Menampilkan 5 dari 25 data');
      expect(element.querySelector('tbody tr td')?.textContent).toBe('21');
      await act(async () => header?.click());
      expect(header?.getAttribute('aria-sort')).toBe('descending');
      expect(element.querySelector('tbody tr td')?.textContent).toBe('25');
      await act(async () => header?.click());
      expect(header?.getAttribute('aria-sort')).toBe('none');
    } finally { await act(async () => root.unmount()); element.remove(); }
  });

  it('indicates the active view and switches between list and summary', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const element = document.createElement('div'); document.body.append(element);
    const root = createRoot(element); const change = vi.fn();
    try {
      await act(async () => root.render(<ReportViewButtons view="list" onChange={change} />));
      expect(element.querySelector('[aria-label="Tampilan daftar"]')?.getAttribute('aria-pressed')).toBe('true');
      await act(async () => (element.querySelector('[aria-label="Tampilan ringkasan"]') as HTMLButtonElement).click());
      expect(change).toHaveBeenCalledWith('summary');
    } finally { await act(async () => root.unmount()); element.remove(); }
  });
});
