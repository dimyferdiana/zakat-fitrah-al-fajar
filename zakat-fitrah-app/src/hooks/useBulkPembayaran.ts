import { supabase } from '@/lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createHakAmilSnapshot,
  ensureHakAmilSnapshot,
  fetchBasisModeForTahun,
  mapKategoriToHakAmil,
} from '@/lib/hakAmilSnapshot';
import type { BulkRow, BulkSubmissionMeta, BulkResult } from '@/types/bulk';
import type { BulkZakatRow } from '@/types/bulkZakat';
import { format } from 'date-fns';
import { offlineStore } from '@/lib/offlineStore';
import { mockAuthService } from '@/lib/mockAuth';

const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';
const demoOperations = new Map<string, string>();
type BulkMeta = BulkSubmissionMeta & { legacyBatch?: boolean };
function coverage(row: BulkRow, category: string) {
  if (!category.startsWith('zakat_fitrah_')) return null;
  const context = row as Partial<BulkZakatRow>;
  const names = (context.namaCakupan ?? '').split(',').map(name => name.trim()).filter(Boolean);
  if (!Number.isInteger(context.jumlahJiwa) || !context.jumlahJiwa || context.jumlahJiwa > 10000 || !context.cakupan || !['diri_sendiri', 'keluarga'].includes(context.cakupan) || (context.cakupan === 'diri_sendiri' && context.jumlahJiwa !== 1) || names.length > context.jumlahJiwa || names.some(name => name.length > 200)) throw new Error('Periksa jumlah jiwa dan cakupan zakat.');
  return { jumlah_jiwa: context.jumlahJiwa, cakupan: context.cakupan, penanggung_jawab_contact_id: context.penanggungJawabId ?? null, anggota: names };
}

// ─── Internal type helpers ────────────────────────────────────────────────────

type UangKategori =
  | 'zakat_fitrah_uang'
  | 'fidyah_uang'
  | 'maal_penghasilan_uang'
  | 'infak_sedekah_uang';

type BerasKategori =
  | 'fidyah_beras'
  | 'infak_sedekah_beras'
  | 'zakat_fitrah_beras'
  | 'maal_beras';

interface UangEntry {
  kategori: UangKategori;
  jumlah: number;
}

interface BerasEntry {
  kategori: BerasKategori;
  jumlah: number;
}

// ─── Row-to-entry mapping ─────────────────────────────────────────────────────

function getUangEntries(row: BulkRow): UangEntry[] {
  const entries: UangEntry[] = [];
  if (row.zakatFitrahUang && row.zakatFitrahUang > 0)
    entries.push({ kategori: 'zakat_fitrah_uang', jumlah: row.zakatFitrahUang });
  if (row.zakatMaalUang && row.zakatMaalUang > 0)
    entries.push({ kategori: 'maal_penghasilan_uang', jumlah: row.zakatMaalUang });
  if (row.infakUang && row.infakUang > 0)
    entries.push({ kategori: 'infak_sedekah_uang', jumlah: row.infakUang });
  return entries;
}

function getBerasEntries(row: BulkRow): BerasEntry[] {
  const entries: BerasEntry[] = [];
  if (row.zakatFitrahBeras && row.zakatFitrahBeras > 0)
    entries.push({ kategori: 'zakat_fitrah_beras', jumlah: row.zakatFitrahBeras });
  if (row.zakatMaalBeras && row.zakatMaalBeras > 0)
    entries.push({ kategori: 'maal_beras', jumlah: row.zakatMaalBeras });
  if (row.infakBeras && row.infakBeras > 0)
    entries.push({ kategori: 'infak_sedekah_beras', jumlah: row.infakBeras });
  return entries;
}

// ─── Core submit function (plain async, no React dependency) ─────────────────

/**
 * Submit a bulk transaction: inserts individual pemasukan rows per muzakki
 * and triggers hak amil auto-split for each. Logs the submission to
 * bulk_submission_logs on completion.
 *
 * @returns BulkResult — success:true only if all rows persisted without error.
 *          Partial saves are kept; errors are listed per-row.
 */
export async function submitBulk(
  rows: BulkRow[],
  meta: BulkMeta
): Promise<BulkResult> {
  if (OFFLINE_MODE) {
    const session = await mockAuthService.getSession();
    if (!session?.user?.is_active || !['admin', 'petugas'].includes(session.user.role)) throw new Error('User tidak terautentikasi');
    if (!meta.batchId || !offlineStore.getTahunZakatList().some(year => year.id === meta.tahunZakatId)) throw new Error('Referensi batch atau tahun zakat tidak valid.');
    const errors: string[] = []; const date = meta.transactionDate ?? format(new Date(), 'yyyy-MM-dd');
    for (const row of rows) {
      const entries = [...getUangEntries(row).map(entry => ({ ...entry, kind: 'uang' as const })), ...getBerasEntries(row).map(entry => ({ ...entry, kind: 'beras' as const }))];
      if (!entries.length) { errors.push(`Muzakki "${row.muzakkiNama}" tidak memiliki transaksi — baris dilewati.`); continue; }
      for (const entry of entries) {
        try {
          const key = `${session.user.id}:${meta.batchId}:${row.muzakkiId}:${entry.kind}:${entry.kategori}`;
          const context = coverage(row, entry.kategori);
          const signature = JSON.stringify({ year: meta.tahunZakatId, receipt: meta.receiptNo, date, amount: entry.jumlah, context });
          const previous = demoOperations.get(key);
          if (previous) { if (previous !== signature) throw new Error('REQUEST_MISMATCH'); continue; }
          const common = { tahun_zakat_id: meta.tahunZakatId, muzakki_id: row.muzakkiId ?? undefined, tanggal: date, catatan: `Bulk #${meta.receiptNo}` };
          if (entry.kind === 'uang') offlineStore.addPemasukanUang({ ...common, kategori: entry.kategori as UangKategori, akun: 'kas', jumlah_uang_rp: entry.jumlah, konteks_zakat: context });
          else offlineStore.addPemasukanBeras({ ...common, kategori: entry.kategori as BerasKategori, jumlah_beras_kg: entry.jumlah, konteks_zakat: context });
          demoOperations.set(key, signature);
        } catch (error) { errors.push(`Muzakki "${row.muzakkiNama}" — ${entry.kategori}: ${(error as Error).message}`); }
      }
    }
    return { success: errors.length === 0, receiptNo: meta.receiptNo, rows, errors };
  }
  if (!meta.batchId) throw new Error('Referensi batch wajib tersedia untuk transaksi massal.');
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;

  if (!userId) {
    throw new Error('User tidak terautentikasi');
  }

  const today = meta.transactionDate ?? format(new Date(), 'yyyy-MM-dd');
  const errors: string[] = [];

  // Fetch basis mode once for the whole batch (same tahun_zakat for all rows)
  const basisMode = meta.legacyBatch ? await fetchBasisModeForTahun(meta.tahunZakatId) : undefined;
  const catatanRef = `Bulk #${meta.receiptNo}`;

  for (const row of rows) {
    if (!row.muzakkiId) {
      errors.push(
        `Muzakki "${row.muzakkiNama}" belum memiliki ID — baris dilewati.`
      );
      continue;
    }

    const uangEntries = getUangEntries(row);
    const berasEntries = getBerasEntries(row);

    if (uangEntries.length === 0 && berasEntries.length === 0) {
      errors.push(
        `Muzakki "${row.muzakkiNama}" tidak memiliki transaksi — baris dilewati.`
      );
      continue;
    }

    // ── Insert pemasukan_uang rows ──────────────────────────────────────────
    for (const entry of uangEntries) {
      try {
        const params = { p_batch: meta.batchId, p_person: row.muzakkiId, p_year: meta.tahunZakatId, p_kind: 'uang', p_category: entry.kategori, p_amount: entry.jumlah, p_date: today, p_receipt: meta.receiptNo };
        const { data, error } = await (supabase as unknown as SupabaseClient).rpc(meta.legacyBatch ? 'zakat_bulk_item_v1' : 'zakat_bulk_item_v2', meta.legacyBatch ? params : { ...params, p_context: coverage(row, entry.kategori) });

        if (error) throw error;

        // Hak amil snapshot (non-blocking)
        const hakAmilKategori = mapKategoriToHakAmil(entry.kategori);
        if (meta.legacyBatch && hakAmilKategori && data?.id) {
          await (meta.batchId ? ensureHakAmilSnapshot : createHakAmilSnapshot)({
            tahunZakatId: meta.tahunZakatId,
            kategori: hakAmilKategori,
            tanggal: today,
            grossAmount: entry.jumlah,
            reconciliationAmount: 0,
            basisMode,
            sourceType: 'pemasukan_uang',
            sourceId: data.id,
            catatan: catatanRef,
            createdBy: userId,
          });
        }
      } catch (err) {
        errors.push(
          `Muzakki "${row.muzakkiNama}" — ${entry.kategori}: ${(err as Error).message}`
        );
      }
    }

    // ── Insert pemasukan_beras rows ─────────────────────────────────────────
    for (const entry of berasEntries) {
      try {
        const params = { p_batch: meta.batchId, p_person: row.muzakkiId, p_year: meta.tahunZakatId, p_kind: 'beras', p_category: entry.kategori, p_amount: entry.jumlah, p_date: today, p_receipt: meta.receiptNo };
        const { data, error } = await (supabase as unknown as SupabaseClient).rpc(meta.legacyBatch ? 'zakat_bulk_item_v1' : 'zakat_bulk_item_v2', meta.legacyBatch ? params : { ...params, p_context: coverage(row, entry.kategori) });

        if (error) throw error;

        const hakAmilKategori = mapKategoriToHakAmil(entry.kategori);
        if (meta.legacyBatch && hakAmilKategori && data?.id) {
          await (meta.batchId ? ensureHakAmilSnapshot : createHakAmilSnapshot)({
            tahunZakatId: meta.tahunZakatId,
            kategori: hakAmilKategori,
            tanggal: today,
            grossAmount: entry.jumlah,
            reconciliationAmount: 0,
            basisMode,
            sourceType: 'pemasukan_beras',
            sourceId: data.id,
            catatan: catatanRef,
            createdBy: userId,
          });
        }
      } catch (err) {
        errors.push(
          `Muzakki "${row.muzakkiNama}" — ${entry.kategori}: ${(err as Error).message}`
        );
      }
    }
  }

  // ── Log bulk submission (non-blocking) ─────────────────────────────────────
  if (errors.length === 0) try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.from('bulk_submission_logs').insert as any)({
      operator_id: userId,
      tahun_zakat_id: meta.tahunZakatId,
      receipt_no: meta.receiptNo,
      row_count: rows.length,
    });
  } catch (logErr) {
    console.error('[bulk] Failed to log submission:', logErr);
  }

  return {
    success: errors.length === 0,
    receiptNo: meta.receiptNo,
    rows,
    errors,
  };
}
