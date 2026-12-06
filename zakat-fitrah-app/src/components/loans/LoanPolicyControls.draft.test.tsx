import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { SettingsDraftProvider, useSettingsDraftRegistry } from '@/components/settings/SettingsDraftContext';
import { LoanPolicyControls } from './LoanPolicyControls';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: () => ({ data: null }),
  useMutation: ({ mutationFn, onSuccess }: { mutationFn: (...args: never[]) => Promise<unknown>; onSuccess?: () => void }) => ({ isPending: false, mutateAsync: async (...args: never[]) => { const value = await mutationFn(...args); onSuccess?.(); return value }, mutate: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function Actions() {
  const draft = useSettingsDraftRegistry()?.drafts['pinjaman-policy'];
  return <><button disabled={!draft?.dirty} onClick={() => void draft?.save()}>Simpan uji</button><button disabled={!draft?.dirty} onClick={() => draft?.discard()}>Buang uji</button></>;
}

describe('loan settings draft', () => {
  it('discards a draft and saves only after an explicit action', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    mocks.rpc.mockResolvedValue({ error: null });
    const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
    const change = async (value: string) => { const input = node.querySelector('#loan-policy-min') as HTMLInputElement; await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); }); return input; };
    const action = (name: string) => [...node.querySelectorAll('button')].find(item => item.textContent === name)!;
    try {
      await act(async () => root.render(<SettingsDraftProvider><Actions /><LoanPolicyControls isAdmin externalActions /></SettingsDraftProvider>));
      const input = await change('100000');
      expect(action('Simpan uji').disabled).toBe(false);
      expect(mocks.rpc).not.toHaveBeenCalled();
      await act(async () => action('Buang uji').click());
      expect(input.value).toBe('');
      await change('250000');
      await act(async () => action('Simpan uji').click());
      expect(mocks.rpc).toHaveBeenCalledWith('loan_set_policy', expect.objectContaining({ p_min: 250000 }));
      expect(action('Simpan uji').disabled).toBe(true);
    } finally { await act(async () => root.unmount()); node.remove(); }
  });
});
