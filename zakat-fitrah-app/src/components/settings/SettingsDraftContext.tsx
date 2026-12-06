import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface SettingsDraft { dirty: boolean; busy: boolean; save: () => Promise<void>; discard: () => void }
type Registry = { drafts: Record<string, SettingsDraft>; update: (key: string, draft: SettingsDraft | null) => void };
const SettingsDraftContext = createContext<Registry | null>(null);

export function SettingsDraftProvider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<Record<string, SettingsDraft>>({});
  const update = useCallback((key: string, draft: SettingsDraft | null) => setDrafts(current => {
    if (!draft) { if (!(key in current)) return current; const next = { ...current }; delete next[key]; return next; }
    return { ...current, [key]: draft };
  }), []);
  const value = useMemo(() => ({ drafts, update }), [drafts, update]);
  return <SettingsDraftContext.Provider value={value}>{children}</SettingsDraftContext.Provider>;
}
export function useSettingsDraftRegistry() { return useContext(SettingsDraftContext); }
export function useRegisterSettingsDraft(key: string, enabled: boolean, dirty: boolean, busy: boolean, save: () => Promise<void>, discard: () => void) {
  const update = useContext(SettingsDraftContext)?.update;
  const handlers = useRef({ save, discard }); handlers.current = { save, discard };
  useEffect(() => {
    if (!update || !enabled) return;
    update(key, { dirty, busy, save: () => handlers.current.save(), discard: () => handlers.current.discard() });
    return () => update(key, null);
  }, [update, key, enabled, dirty, busy]);
}
