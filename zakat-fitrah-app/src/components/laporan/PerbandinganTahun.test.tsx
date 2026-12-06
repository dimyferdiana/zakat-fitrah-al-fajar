import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { PerbandinganTahun } from './PerbandinganTahun';

const mocked = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/hooks/useDashboard', () => ({ useTahunZakatList: () => ({ data: [
  { id: 'old', tahun_hijriah: '1446', tahun_masehi: 2025, is_active: false },
  { id: 'active', tahun_hijriah: '1447', tahun_masehi: 2026, is_active: true },
] }) }));
vi.mock('@/lib/offlineStore', () => ({ offlineStore: {} }));
vi.mock('@/lib/supabase', () => {
  const query = { eq: () => query, then: (resolve: (value: unknown) => void) => resolve({ count: 1, error: null }) };
  return { supabase: { rpc: mocked.rpc, from: () => ({ select: () => query }) } };
});
vi.mock('@/components/laporan/ReportToolbar', () => ({
  ReportToolbar: ({ children }: { children: ReactNode }) => <>{children}</>,
  ReportExport: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/common/TableColumnPicker', () => ({ useTableColumns: (_page: string, columns: string[]) => ({ columns, toggle: vi.fn() }), ColumnPicker: () => null }));

describe('year comparison overview', () => {
  it('starts with the active and previous year and compares the authoritative stock totals', async () => {
    vi.stubEnv('VITE_OFFLINE_MODE', 'false');
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    mocked.rpc.mockImplementation((_name: string, { p_year }: { p_year: string }) => Promise.resolve({ data: {
      total_pemasukan_uang: p_year === 'old' ? 100 : 200,
      total_pemasukan_beras: p_year === 'old' ? 10 : 20,
      total_distribusi_uang: 10, total_distribusi_beras: 2,
      sisa_uang: p_year === 'old' ? 95 : 195,
      sisa_beras: p_year === 'old' ? 9 : 19,
    }, error: null }));
    const element = document.createElement('div'); document.body.append(element);
    const root = createRoot(element); const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    try {
      await act(async () => { root.render(<QueryClientProvider client={client}><PerbandinganTahun /></QueryClientProvider>); });
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 80)); });
      expect(mocked.rpc).toHaveBeenCalledWith('zakat_stok_summary_v1', { p_year: 'old' });
      expect(mocked.rpc).toHaveBeenCalledWith('zakat_stok_summary_v1', { p_year: 'active' });
      expect(element.textContent).toContain('Perbandingan zakat fitrah');
      expect(element.textContent).toContain('1447 H dibanding 1446 H: +100%');
      expect(element.textContent).toContain('Sisa uang');
    } finally { await act(async () => root.unmount()); client.clear(); element.remove(); vi.unstubAllEnvs(); }
  });
});
