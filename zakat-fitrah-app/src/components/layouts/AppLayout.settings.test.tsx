import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ role: 'admin' as 'admin' | 'viewer' }));
import { AppLayout } from './AppLayout';

vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'u', role: 'admin', nama_lengkap: 'Admin Uji', email: 'uji@example.test' }, hasRole: (roles: string[]) => roles.includes(auth.role), logout: vi.fn(), canSwitchCustomer: false }) }));
vi.mock('@/store/appStore', () => ({ useAppStore: () => ({ activeApp: 'qurban', setActiveApp: vi.fn() }) }));

it('retains the originating module navigation in settings and carries its source in the settings link', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const element = document.createElement('div'); document.body.append(element); const root = createRoot(element);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/settings?from=qurban#qurban']}><AppLayout settingsModule="qurban" settingsToolbar={<div>Toolbar pengaturan</div>}><p>Isi pengaturan</p></AppLayout></MemoryRouter>));
    const nav = element.querySelector('nav[aria-label="Navigasi Qurban"]');
    expect(nav?.textContent).toContain('Peserta');
    expect(nav?.textContent).toContain('Distribusi');
    expect(nav?.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/settings?from=qurban#qurban');
    expect(element.textContent).toContain('Toolbar pengaturan');
  } finally { await act(async () => root.unmount()); element.remove(); }
});


it('shows mobile navigation and permitted module links', async () => {
  auth.role = 'admin';
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const element = document.createElement('div'); document.body.append(element); const root = createRoot(element);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/dashboard']}><AppLayout><p>Isi</p></AppLayout></MemoryRouter>));
    await act(async () => (element.querySelector('[aria-label="Buka menu navigasi"]') as HTMLButtonElement).click());
    const menu = document.querySelector('nav[aria-label="Menu mobile Zakat"]');
    expect(menu?.textContent).toContain('Muzakki');
    expect(menu?.textContent).toContain('Penerimaan Uang');
    expect(menu?.querySelector('a[href="/settings?from=zakat#zakat"]')).toBeTruthy();
    expect([...document.querySelectorAll('a[href="/"]')].some(link => link.textContent?.includes('Semua modul'))).toBe(true);
    expect(document.querySelector('nav[aria-label="Pindah modul"]')).toBeNull();
  } finally { await act(async () => root.unmount()); element.remove(); }
});


it('does not expose staff-only navigation in the mobile menu to viewers', async () => {
  auth.role = 'viewer';
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const element = document.createElement('div'); document.body.append(element); const root = createRoot(element);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/dashboard']}><AppLayout><p>Isi</p></AppLayout></MemoryRouter>));
    await act(async () => (element.querySelector('[aria-label="Buka menu navigasi"]') as HTMLButtonElement).click());
    const menu = document.querySelector('nav[aria-label="Menu mobile Zakat"]');
    expect(menu?.textContent).not.toContain('Muzakki');
    expect(menu?.textContent).not.toContain('Penerimaan Uang');
    expect(document.querySelector('nav[aria-label="Pindah modul"]')).toBeNull();
  } finally { await act(async () => root.unmount()); element.remove(); auth.role = 'admin'; }
});
