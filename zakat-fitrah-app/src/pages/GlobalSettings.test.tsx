import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import GlobalSettings from './GlobalSettings';

const auth = vi.hoisted(() => ({ role: 'admin' as 'admin' | 'petugas' }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'u', role: auth.role, nama_lengkap: 'Admin Uji', email: 'uji@example.test' }, hasRole: (roles: string[]) => roles.includes(auth.role), logout: vi.fn() }) }));
vi.mock('@/components/layouts/AppLayout', () => ({ AppLayout: ({ children, settingsModule, settingsToolbar }: { children: React.ReactNode; settingsModule: string; settingsToolbar: React.ReactNode }) => <div data-module={settingsModule}>{settingsToolbar}<main id="settings-scroll">{children}</main></div> }));
vi.mock('@/pages/DataMasterUPZSettings', async () => {
  const React = await import('react');
  const { useRegisterSettingsDraft } = await import('@/components/settings/SettingsDraftContext');
  function FakeOrg({ section, externalActions }: { section?: string; externalActions?: boolean }) {
    const [value, setValue] = React.useState('Awal');
    const [saved, setSaved] = React.useState('Awal');
    useRegisterSettingsDraft('global-organization', !!externalActions, value !== saved, false, async () => { setSaved(value); }, () => setValue(saved));
    return section === 'units' ? <p>Unit Kontak</p> : <input aria-label="Nama organisasi" value={value} onChange={event => setValue(event.target.value)} />;
  }
  return { DataMasterUPZSettings: FakeOrg };
});
vi.mock('@/pages/Settings', () => ({ default: ({ initialTab }: { initialTab: string }) => <p>Konten zakat: {initialTab}</p> }));
vi.mock('@/pages/AccountsManagement', () => ({ AccountsManagement: ({ initialAccountId }: { initialAccountId?: string }) => <p>Rekening: {initialAccountId}</p> }));
vi.mock('@/pages/DataMasterPengguna', () => ({ DataMasterPengguna: () => <p>Daftar pengguna</p> }));
vi.mock('@/pages/QurbanEvents', () => ({ QurbanEvents: () => <p>Pengaturan qurban</p> }));
vi.mock('@/components/settings/ProfileForm', () => ({ ProfileForm: () => <p>Profil</p> }));
vi.mock('@/components/loans/LoanPolicyControls', () => ({ LoanPolicyControls: ({ isAdmin }: { isAdmin: boolean }) => <p>Kebijakan: {isAdmin ? 'edit' : 'baca'}</p> }));
vi.mock('@/components/loans/LoanCollectibilityControls', () => ({ LoanCollectibilityControls: () => <p>Kolektabilitas</p> }));
vi.mock('@/components/loans/LoanContractTemplate', () => ({ LoanContractTemplate: () => <p>Kontrak</p> }));
vi.mock('@/components/loans/LoanViewerPermissions', () => ({ LoanViewerPermissions: () => <p>Izin viewer</p> }));

async function mount(path: string) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
  const router = createMemoryRouter([{ path: '*', element: <GlobalSettings /> }], { initialEntries: [path] });
  await act(async () => root.render(<RouterProvider router={router} />));
  return { node, router, cleanup: async () => { await act(async () => root.unmount()); router.dispose(); node.remove(); } };
}
function button(text: string) { return [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === text) as HTMLButtonElement; }

describe('settings navigation', () => {
  it('keeps the originating module and opens the requested account', async () => {
    auth.role = 'admin'; const app = await mount('/settings?from=zakat&tab=accounts&account=abc#zakat');
    try {
      expect(app.node.querySelector('[data-module="zakat"]')).toBeTruthy();
      expect(app.node.textContent).toContain('Rekening: abc');
      await act(async () => button('Hak amil').click());
      expect(app.node.querySelector('[data-module="zakat"]')).toBeTruthy();
      expect(app.node.textContent).toContain('Konten zakat: hak-amil');
      expect(app.router.state.location.search).toContain('from=zakat');
    } finally { await app.cleanup(); }
  });
  it.each([
    ['/settings?from=zakat#zakat', 'Hak amil', 'settings-zakat-hak-amil'],
    ['/settings#global', 'Profil akun', 'settings-global-profile'],
    ['/settings?from=pinjaman#pinjaman', 'Kolektabilitas', 'settings-pinjaman-collectibility'],
  ])('scrolls only the settings pane for %s', async (path, label, targetId) => {
    auth.role = 'admin'; const app = await mount(path);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 1; });
    try {
      const container = app.node.querySelector('#settings-scroll') as HTMLElement;
      const target = app.node.querySelector(`#${targetId}`) as HTMLElement;
      const scroll = vi.fn(); container.scrollTo = scroll;
      container.scrollTop = 100;
      vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ top: 200 } as DOMRect);
      vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ top: 600 } as DOMRect);
      const outerScroll = vi.fn(); target.scrollIntoView = outerScroll;
      await act(async () => button(label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
      expect(scroll).toHaveBeenCalledWith({ top: 444, behavior: 'smooth' });
      expect(outerScroll).not.toHaveBeenCalled();
    } finally { raf.mockRestore(); await app.cleanup(); }
  });
  it.each([
    ['/settings#zakat', 'Umum', 'global'],
    ['/settings#global', 'Zakat', 'zakat'],
    ['/settings#global', 'Pinjaman Jamaah', 'pinjaman'],
  ])('opens %s to %s at the top without jumping to a subsection', async (path, label, section) => {
    auth.role = 'admin'; const app = await mount(path);
    const callbacks: FrameRequestCallback[] = [];
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callbacks.push(callback); return callbacks.length; });
    try {
      const container = app.node.querySelector('#settings-scroll') as HTMLElement;
      const scroll = vi.fn(); container.scrollTo = scroll;
      await act(async () => button(label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
      await act(async () => { callbacks.splice(0).forEach(callback => callback(0)); });
      expect(app.router.state.location.hash).toBe(`#${section}`);
      expect(new URLSearchParams(app.router.state.location.search).has('tab')).toBe(false);
      expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
      expect(scroll.mock.calls.every(([options]) => options.top === 0)).toBe(true);
    } finally { raf.mockRestore(); await app.cleanup(); }
  });
  it('shows settings together and keeps drafts while moving between anchors', async () => {
    auth.role = 'admin'; const app = await mount('/settings?from=zakat&tab=organization#global');
    try {
      expect(app.node.textContent).toContain('Profil');
      const input = app.node.querySelector('[aria-label="Nama organisasi"]') as HTMLInputElement;
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Belum disimpan'); input.dispatchEvent(new Event('input', { bubbles: true })); });
      await act(async () => button('Profil akun').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
      expect(input.value).toBe('Belum disimpan');
      expect(button('Simpan').disabled).toBe(false);
      expect(document.body.textContent).not.toContain('Buang perubahan?');
    } finally { await app.cleanup(); }
  });
  it('saves, discards and guards an unsaved organization draft', async () => {
    auth.role = 'admin'; const app = await mount('/settings?from=zakat&tab=organization#global');
    try {
      const input = app.node.querySelector('[aria-label="Nama organisasi"]') as HTMLInputElement;
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Masjid Baru'); input.dispatchEvent(new Event('input', { bubbles: true })); });
      expect(button('Simpan').disabled).toBe(false);
      await act(async () => button('Buang').click());
      expect(input.value).toBe('Awal');
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Tersimpan'); input.dispatchEvent(new Event('input', { bubbles: true })); });
      await act(async () => button('Simpan').click());
      expect(button('Simpan').disabled).toBe(true);
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Belum disimpan'); input.dispatchEvent(new Event('input', { bubbles: true })); });
      await act(async () => button('Zakat').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
      expect(document.body.textContent).toContain('Perubahan pada formulir ini belum disimpan');
      await act(async () => button('Buang perubahan').click());
      expect(app.node.textContent).toContain('Konten zakat: nilai-zakat');
    } finally { await app.cleanup(); }
  });
  it('keeps loan settings read-only for petugas', async () => {
    auth.role = 'petugas'; const app = await mount('/settings?from=pinjaman#pinjaman');
    try {
      expect(app.node.querySelector('[data-module="pinjaman"]')).toBeTruthy();
      expect(app.node.textContent).toContain('Kebijakan: baca');
      expect(app.node.textContent).not.toContain('Izin viewer');
      expect(button('Simpan').disabled).toBe(true);
    } finally { await app.cleanup(); }
  });
});
