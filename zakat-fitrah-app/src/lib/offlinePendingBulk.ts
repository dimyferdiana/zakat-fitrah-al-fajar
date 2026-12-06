import type { BulkZakatRow } from '@/types/bulkZakat'

export type OfflineBulkDraft = { rows: BulkZakatRow[]; batch: { id: string; receipt: string; date: string; year: string } }
const drafts = new Map<string, OfflineBulkDraft>()
export const readOfflineBulkDraft = (key: string) => drafts.get(key) ?? null
export const writeOfflineBulkDraft = (key: string, draft: OfflineBulkDraft | null) => { if (draft) drafts.set(key, structuredClone(draft)); else drafts.delete(key) }
