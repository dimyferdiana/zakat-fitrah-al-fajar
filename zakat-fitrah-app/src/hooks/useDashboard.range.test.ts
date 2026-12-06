import { describe, expect, it, vi } from 'vitest';

const trace = vi.hoisted(() => ({ filters: [] as Array<[string, string, string, string]> }));
vi.mock('@tanstack/react-query', () => ({ useQuery: ({ queryFn }: { queryFn: () => unknown }) => queryFn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: (table: string) => {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'gte', 'lte', 'order']) query[method] = (...args: string[]) => { if (method === 'gte' || method === 'lte') trace.filters.push([table, method, ...args] as [string, string, string, string]); return query; };
  query.maybeSingle = async () => ({ data: null, error: null });
  query.then = (resolve: (result: unknown) => void) => Promise.resolve({ data: [], count: 0, error: null }).then(resolve);
  return query;
} } }));
import { useDashboardStats, useMonthlyPemasukan } from './useDashboard';

describe('dashboard date range', () => {
  it('filters every dated source with inclusive boundaries', async () => {
    trace.filters = [];
    const range = { startDate: '2026-03-01', endDate: '2026-03-31', label: 'Maret' };
    await useDashboardStats('tahun', range);
    await useMonthlyPemasukan('tahun', range);
    for (const [table, field] of [['pembayaran_zakat', 'tanggal_bayar'], ['pemasukan_uang', 'tanggal'], ['pemasukan_beras', 'tanggal'], ['distribusi_zakat', 'tanggal_distribusi'], ['rekonsiliasi', 'tanggal']]) {
      expect(trace.filters).toContainEqual([table, 'gte', field, range.startDate]);
      expect(trace.filters).toContainEqual([table, 'lte', field, range.endDate]);
    }
  });
});
