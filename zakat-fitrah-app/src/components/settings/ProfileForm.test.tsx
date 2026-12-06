import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ProfileForm } from './ProfileForm';

const store = vi.hoisted(() => ({ profile: { id: 'u1', nama_lengkap: 'Nama', address: 'Alamat awal', phone: '08123456' }, linked: false }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'u1', nama_lengkap: 'Nama', email: 'test@example.test', role: 'admin' } }) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ isLoading: false, isError: false, data: store.linked ? { contact_id: 'c1', full_name: 'Kontak', active: true, address: 'Alamat kontak', phone: '08199999' } : null }) }));
vi.mock('@/hooks/useProfile', () => ({
  useOwnProfile: () => ({ data: store.profile, isLoading: false, isError: false }),
  useUpdateProfile: () => ({ isPending: false, mutateAsync: async (values: typeof store.profile) => { store.profile = { ...store.profile, ...values }; } }),
}));

async function renderProfile() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
  await act(async () => root.render(<MemoryRouter><ProfileForm /></MemoryRouter>));
  return { node, cleanup: async () => { await act(async () => root.unmount()); node.remove(); } };
}
function setInput(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('profile details', () => {
  it('loads saved address and phone again after saving and reopening', async () => {
    store.linked = false; store.profile = { id: 'u1', nama_lengkap: 'Nama', address: 'Alamat awal', phone: '08123456' };
    const first = await renderProfile();
    const address = first.node.querySelector('#address') as HTMLTextAreaElement;
    const phone = first.node.querySelector('#phone') as HTMLInputElement;
    expect(address.value).toBe('Alamat awal'); expect(phone.value).toBe('08123456');
    await act(async () => { setInput(address, 'Alamat baru'); setInput(phone, '081234567890'); });
    await act(async () => first.node.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await first.cleanup();
    const reopened = await renderProfile();
    try {
      expect((reopened.node.querySelector('#address') as HTMLTextAreaElement).value).toBe('Alamat baru');
      expect((reopened.node.querySelector('#phone') as HTMLInputElement).value).toBe('081234567890');
    } finally { await reopened.cleanup(); }
  });
  it('displays the linked contact as the source of identity', async () => {
    store.linked = true; const app = await renderProfile();
    try { expect(app.node.textContent).toContain('Alamat kontak'); expect(app.node.querySelector('#address')).toBeNull(); }
    finally { await app.cleanup(); store.linked = false; }
  });
});
