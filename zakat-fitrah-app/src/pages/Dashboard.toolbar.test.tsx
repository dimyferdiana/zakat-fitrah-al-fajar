import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageToolbar } from '@/components/layouts/PageToolbar';
import { Dashboard } from './Dashboard';

const state = vi.hoisted(() => ({ role: 'admin', refresh: vi.fn(), statsArgs: vi.fn(), dashboardCount: 2 }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { role: state.role, nama_lengkap: 'Admin' } }) }));
vi.mock('@/hooks/useDashboard', () => ({
  useTahunZakatList: () => ({ data: [{ id: 'y1', tahun_hijriah: '1447', tahun_masehi: 2027, is_active: true }] }),
  useDashboardStats: (...args: unknown[]) => { state.statsArgs(...args); return { data: {}, isLoading: false, refetch: state.refresh }; },
  useMonthlyPemasukan: () => ({ data: [], isLoading: false, refetch: state.refresh }),
}));
vi.mock('@/hooks/useDashboardConfig', () => ({
  useDashboardConfigs: () => ({ data: [{ id: 'd1', title: 'Utama' }, { id: 'd2', title: 'Lainnya' }].slice(0, state.dashboardCount), isLoading: false, refetch: state.refresh }),
  useDashboardWidgets: () => ({ data: [], refetch: state.refresh }),
}));
vi.mock('@/hooks/useHakAmil', () => ({ getDateRangeForPeriod: () => ({ startDate: '2026-01-01', endDate: '2026-01-31', label: 'Januari 2026' }), useHakAmilDateRangeSummary: () => ({ data: { grand_total_hak_amil: 0 }, isLoading: false, refetch: state.refresh }) }));
vi.mock('@/components/dashboard/DashboardRenderer', () => ({ DashboardRenderer: () => <p>Isi dashboard</p> }));
vi.mock('@/pages/DashboardSettings', () => ({ DashboardSettings: () => <p>Kelola konfigurasi</p> }));

function LocationProbe() { const location = useLocation(); return <span data-testid="url">{location.search}</span>; }

afterEach(() => { state.role = 'admin'; state.dashboardCount = 2; state.refresh.mockClear(); state.statsArgs.mockClear(); });
describe('dashboard toolbar', () => {
  it('places selectors and admin actions in section 2', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
    try {
      await act(async () => root.render(<MemoryRouter initialEntries={['/dashboard']}><PageToolbar title="Dashboard" muzakki filterOnly /><div id="dashboard-tabs" /><Dashboard /><LocationProbe /></MemoryRouter>));
      expect(node.querySelector('#muzakki-toolbar-view [aria-label="Tahun zakat"]')).toBeNull();
      await act(async () => (node.querySelector('[aria-label="Filter periode dashboard"]') as HTMLButtonElement).click());
      expect(document.querySelector('[aria-label="Tahun zakat"]')).toBeTruthy();
      await act(async () => (node.querySelector('[aria-label="Filter periode dashboard"]') as HTMLButtonElement).click());
      expect(node.querySelector('#muzakki-toolbar-search [aria-label="Pilih dashboard"]')).toBeNull();
      const tabs = node.querySelector('#dashboard-tabs nav[aria-label="Pilih dashboard"]')!;
      expect(tabs.textContent).toContain('Utama');
      expect(tabs.textContent).toContain('Lainnya');
      await act(async () => ([...tabs.querySelectorAll('button')].find(button => button.textContent === 'Lainnya') as HTMLButtonElement).click());
      expect([...tabs.querySelectorAll('button')].find(button => button.textContent === 'Lainnya')?.getAttribute('aria-current')).toBe('page');
      expect(node.querySelector('[data-testid="url"]')?.textContent).toContain('d=d2');
      expect(node.querySelector('[aria-label="Filter periode dashboard"]')?.textContent).not.toContain('?');
      const manage = node.querySelector('#muzakki-toolbar-view [aria-label="Kelola dashboard"]') as HTMLButtonElement;
      expect(manage).toBeTruthy();
      await act(async () => manage.click());
      expect(node.textContent).toContain('Kelola konfigurasi');
      await act(async () => (node.querySelector('[aria-label="Muat ulang dashboard"]') as HTMLButtonElement).click());
      expect(state.refresh).toHaveBeenCalledTimes(4);
    } finally { await act(async () => root.unmount()); node.remove(); }
  });
  it('applies a custom date range to dashboard data', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
    try {
      await act(async () => root.render(<MemoryRouter><PageToolbar title="Dashboard" muzakki filterOnly /><div id="dashboard-tabs" /><Dashboard /><LocationProbe /></MemoryRouter>));
      await act(async () => (node.querySelector('[aria-label="Filter periode dashboard"]') as HTMLButtonElement).click());
      expect(document.querySelector('#dashboard-start')).toBeNull();
      HTMLElement.prototype.scrollIntoView = vi.fn();
      const periodSelect = document.querySelector('[aria-label="Pilih periode"]') as HTMLButtonElement;
      await act(async () => periodSelect.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })));
      const custom = [...document.querySelectorAll('[role="option"]')].find(option => option.textContent === 'Rentang khusus') as HTMLElement;
      expect(custom).toBeTruthy();
      await act(async () => custom.click());
      const start = document.querySelector('#dashboard-start') as HTMLInputElement;
      const end = document.querySelector('#dashboard-end') as HTMLInputElement;
      await act(async () => { const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; setter.call(start, '2026-03-01'); start.dispatchEvent(new Event('input', { bubbles: true })); setter.call(end, '2026-03-31'); end.dispatchEvent(new Event('input', { bubbles: true })); });
      const apply = [...document.querySelectorAll('button')].find(button => button.textContent === 'Terapkan')!;
      expect(apply.disabled).toBe(false);
      await act(async () => apply.click());
      expect(state.statsArgs).toHaveBeenCalledWith('y1', expect.objectContaining({ startDate: '2026-03-01', endDate: '2026-03-31' }));
      expect(node.textContent).toContain('Saldo stok dan jumlah mustahik');
      const filterText = node.querySelector('[aria-label="Filter periode dashboard"]')?.textContent;
      await act(async () => ([...node.querySelectorAll('#dashboard-tabs button')].find(button => button.textContent === 'Lainnya') as HTMLButtonElement).click());
      expect(node.querySelector('[aria-label="Filter periode dashboard"]')?.textContent).toBe(filterText);
      expect(node.querySelector('[data-testid="url"]')?.textContent).toContain('d=d2');
    } finally { await act(async () => root.unmount()); node.remove(); }
  });
  it('hides the dashboard navigation when there is only one dashboard', async () => {
    state.dashboardCount = 1; Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
    try {
      await act(async () => root.render(<MemoryRouter><PageToolbar title="Dashboard" muzakki filterOnly /><div id="dashboard-tabs" /><Dashboard /></MemoryRouter>));
      expect(node.querySelector('#dashboard-tabs nav')).toBeNull();
    } finally { await act(async () => root.unmount()); node.remove(); }
  });
  it('does not expose dashboard management to non-admins', async () => {
    state.role = 'petugas'; Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
    try {
      await act(async () => root.render(<MemoryRouter><PageToolbar title="Dashboard" muzakki filterOnly /><div id="dashboard-tabs" /><Dashboard /><LocationProbe /></MemoryRouter>));
      expect(node.querySelector('[aria-label="Kelola dashboard"]')).toBeNull();
    } finally { await act(async () => root.unmount()); node.remove(); }
  });
});
