import { useState, useCallback, useId, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Loader2, Trash2, Receipt } from 'lucide-react';
import { format } from 'date-fns';
import { submitBulk } from '@/hooks/useBulkPembayaran';
import { BulkTandaTerima } from './BulkTandaTerima';
import type { BulkRow, BulkResult } from '@/types/bulk';
import type { BulkZakatRow } from '@/types/bulkZakat';
import { ContactPicker } from '@/components/data-master/ContactPicker';
import { contactError, useContactMutation } from '@/hooks/useContacts';
import type { ContactSummary } from '@/hooks/useContacts';
import { useAuth } from '@/lib/auth';
import { readOfflineBulkDraft, writeOfflineBulkDraft } from '@/lib/offlinePendingBulk';

const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';

interface BulkHistoryItem {
  id: string;
  receipt_no: string;
  row_count: number;
  created_at: string;
}

interface BulkUangRecord {
  muzakki_id: string | null;
  kategori: string;
  jumlah_uang_rp: number;
  muzakki?: { id: string; nama_kk: string } | null;
}

interface BulkBerasRecord {
  muzakki_id: string | null;
  kategori: string;
  jumlah_beras_kg: number;
  muzakki?: { id: string; nama_kk: string } | null;
}

interface BulkPemasukanFormProps {
  tahunZakatId: string;
  onBusyChange?: (busy: boolean) => void;
  /** Max rows per submission. Reads from admin settings; default 10. */
  rowLimit?: number;
}

function makeEmptyRow(muzakkiId: string | null, muzakkiNama: string): BulkZakatRow {
  return {
    muzakkiId,
    muzakkiNama,
    jumlahJiwa: 1,
    cakupan: 'diri_sendiri',
    penanggungJawabId: null,
    penanggungJawabNama: null,
    namaCakupan: '',
    zakatFitrahBeras: null,
    zakatFitrahUang: null,
    zakatMaalBeras: null,
    zakatMaalUang: null,
    infakBeras: null,
    infakUang: null,
  };
}

function generateReceiptNo(): string {
  const date = format(new Date(), 'yyyyMMdd');
  const rand = crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
  return `BULK-${date}-${rand}`;
}

function parsePosFloat(raw: string): number | null {
  const v = parseFloat(raw.replace(',', '.'));
  if (isNaN(v) || v < 0) return null;
  return v > 0 ? v : null;
}

const NUM_COLS = [
  { key: 'zakatFitrahBeras', label: 'ZF Beras (kg)', short: 'ZF Beras' },
  { key: 'zakatFitrahUang', label: 'ZF Uang (Rp)', short: 'ZF Uang' },
  { key: 'zakatMaalBeras', label: 'ZM Beras (kg)', short: 'ZM Beras' },
  { key: 'zakatMaalUang', label: 'ZM Uang (Rp)', short: 'ZM Uang' },
  { key: 'infakBeras', label: 'Infak Beras (kg)', short: 'Inf Beras' },
  { key: 'infakUang', label: 'Infak Uang (Rp)', short: 'Inf Uang' },
] as const;

type NumColKey = (typeof NUM_COLS)[number]['key'];

export function BulkPemasukanForm({ tahunZakatId, rowLimit = 10, onBusyChange }: BulkPemasukanFormProps) {
  const formId = useId();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const storageKey = `zakat-bulk-pending:${user?.id ?? 'unknown'}`;
  const [saved] = useState(() => {
    if (!user?.id) return null;
    if (OFFLINE_MODE) return readOfflineBulkDraft(storageKey);
    try { const value = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null'); return value && Array.isArray(value.rows) && value.batch?.id && value.batch?.receipt && value.batch?.date && value.batch?.year ? value as { rows: BulkZakatRow[]; batch: { id: string; receipt: string; date: string; year: string } } : null; } catch { return null; }
  });

  const [rows, setRows] = useState<BulkZakatRow[]>(saved?.rows ?? []);
  const [legacyBatch, setLegacyBatch] = useState(!!saved?.rows.some(row => row.jumlahJiwa === undefined));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [result, setResult] = useState<BulkResult | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [lockedBatch, setLockedBatch] = useState<{ id: string; receipt: string; date: string; year: string } | null>(saved?.batch ?? null);
  const [contactCandidate, setContactCandidate] = useState<ContactSummary | null>(null);
  const [contactProblem, setContactProblem] = useState('');
  const contactRequest = useRef(crypto.randomUUID());
  const contactMutation = useContactMutation();
  useEffect(() => { onBusyChange?.(isSubmitting || contactMutation.isPending); return () => onBusyChange?.(false); }, [isSubmitting, contactMutation.isPending, onBusyChange]);

  const [reprintLoadingReceiptNo, setReprintLoadingReceiptNo] = useState<string | null>(null);

  const { data: bulkHistory = [], isLoading: historyLoading } = useQuery<BulkHistoryItem[]>({
    queryKey: ['bulk-submission-history', tahunZakatId],
    enabled: Boolean(tahunZakatId) && !OFFLINE_MODE,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bulk_submission_logs')
        .select('id, receipt_no, row_count, created_at')
        .eq('tahun_zakat_id', tahunZakatId)
        .order('created_at', { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data ?? []) as BulkHistoryItem[];
    },
    staleTime: 10_000,
  });

  // ── Row mutations ─────────────────────────────────────────────────────────

  const addRow = useCallback((muzakkiId: string, muzakkiNama: string) => {
    setRows((prev) => [...prev, makeEmptyRow(muzakkiId, muzakkiNama)]);
  }, []);

  const addContact = async (contact: ContactSummary, fresh: boolean) => {
    if (fresh) { contactRequest.current = crypto.randomUUID(); setContactCandidate(contact); }
    setContactProblem('');
    try {
      const result = await contactMutation.mutateAsync({ name: 'zakat_contact_person_v1', args: { p_request: contactRequest.current, p_contact: contact.id } }) as { muzakki_id: string };
      if (rows.some(row => row.muzakkiId === result.muzakki_id)) { setContactCandidate(null); toast.error('Kontak ini sudah ada dalam daftar.'); return; }
      addRow(result.muzakki_id, contact.full_name); setContactCandidate(null);
    } catch (error) { setContactProblem(contactError(error)); }
  };

  const removeRow = useCallback((idx: number) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  }, []);

  const updateCell = useCallback((idx: number, key: NumColKey, raw: string) => {
    const value = raw === '' ? null : parsePosFloat(raw);
    setRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [key]: value } : row))
    );
    // Clear error for this row when user edits
    setRowErrors((prev) => {
      if (!prev[idx]) return prev;
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  }, []);

  const handleReprintFromHistory = async (receiptNo: string) => {
    setReprintLoadingReceiptNo(receiptNo);
    try {
      const catatanRef = `Bulk #${receiptNo}`;

      const [uangRes, berasRes] = await Promise.all([
        supabase
          .from('pemasukan_uang')
          .select('muzakki_id, kategori, jumlah_uang_rp, muzakki:muzakki_id(id, nama_kk)')
          .eq('tahun_zakat_id', tahunZakatId)
          .eq('catatan', catatanRef),
        supabase
          .from('pemasukan_beras')
          .select('muzakki_id, kategori, jumlah_beras_kg, muzakki:muzakki_id(id, nama_kk)')
          .eq('tahun_zakat_id', tahunZakatId)
          .eq('catatan', catatanRef),
      ]);

      if (uangRes.error) throw uangRes.error;
      if (berasRes.error) throw berasRes.error;

      const uangRows = (uangRes.data ?? []) as BulkUangRecord[];
      const berasRows = (berasRes.data ?? []) as BulkBerasRecord[];

      const grouped = new Map<string, BulkRow>();

      const ensureRow = (muzakkiId: string | null, muzakkiNama: string): BulkRow => {
        const key = muzakkiId ?? `unknown-${muzakkiNama}`;
        const existing = grouped.get(key);
        if (existing) return existing;
        const created = makeEmptyRow(muzakkiId, muzakkiNama || 'Tanpa Nama');
        grouped.set(key, created);
        return created;
      };

      for (const r of uangRows) {
        const row = ensureRow(r.muzakki_id, r.muzakki?.nama_kk ?? 'Tanpa Nama');
        const nominal = Number(r.jumlah_uang_rp ?? 0);
        if (r.kategori === 'zakat_fitrah_uang') row.zakatFitrahUang = (row.zakatFitrahUang ?? 0) + nominal;
        else if (r.kategori === 'maal_penghasilan_uang') row.zakatMaalUang = (row.zakatMaalUang ?? 0) + nominal;
        else if (r.kategori === 'infak_sedekah_uang' || r.kategori === 'fidyah_uang') {
          row.infakUang = (row.infakUang ?? 0) + nominal;
        }
      }

      for (const r of berasRows) {
        const row = ensureRow(r.muzakki_id, r.muzakki?.nama_kk ?? 'Tanpa Nama');
        const jumlah = Number(r.jumlah_beras_kg ?? 0);
        if (r.kategori === 'zakat_fitrah_beras') row.zakatFitrahBeras = (row.zakatFitrahBeras ?? 0) + jumlah;
        else if (r.kategori === 'maal_beras') row.zakatMaalBeras = (row.zakatMaalBeras ?? 0) + jumlah;
        else if (r.kategori === 'infak_sedekah_beras' || r.kategori === 'fidyah_beras') {
          row.infakBeras = (row.infakBeras ?? 0) + jumlah;
        }
      }

      const rebuiltRows = Array.from(grouped.values());
      if (rebuiltRows.length === 0) {
        toast.error('Data transaksi untuk receipt ini tidak ditemukan');
        return;
      }

      setResult({
        success: true,
        receiptNo,
        rows: rebuiltRows,
        errors: [],
      });
      setReceiptOpen(true);
      toast.success(`Receipt ${receiptNo} berhasil dibuka kembali`);
    } catch (err) {
      toast.error('Gagal membuka receipt: ' + (err as Error).message);
    } finally {
      setReprintLoadingReceiptNo(null);
    }
  };

  // ── Validation ────────────────────────────────────────────────────────────

  function validate(): boolean {
    const errors: Record<number, string> = {};
    rows.forEach((row, idx) => {
      const vals = NUM_COLS.map((c) => row[c.key]);
      const allEmpty = vals.every((v) => v === null || v === 0);
      if (allEmpty) {
        errors[idx] = 'Minimal satu kolom harus diisi';
      } else if (!legacyBatch && (row.zakatFitrahBeras || row.zakatFitrahUang) && (!Number.isInteger(row.jumlahJiwa) || row.jumlahJiwa < 1 || row.jumlahJiwa > 10000 || !['diri_sendiri', 'keluarga'].includes(row.cakupan) || (row.cakupan === 'diri_sendiri' && row.jumlahJiwa !== 1) || (row.namaCakupan ?? '').split(',').filter(name => name.trim()).length > row.jumlahJiwa)) {
        errors[idx] = 'Periksa jumlah jiwa dan nama yang dicakup.';
      }
    });
    setRowErrors(errors);
    return Object.keys(errors).length === 0;
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    if (contactCandidate || contactMutation.isPending) return;
    if (!tahunZakatId) { toast.error('Pilih tahun zakat sebelum menyimpan transaksi.'); return; }
    if (lockedBatch && lockedBatch.year !== tahunZakatId) { toast.error('Kembalikan tahun zakat semula sebelum mencoba ulang transaksi ini.'); return; }
    if (rows.length === 0) {
      toast.error('Tambahkan minimal satu muzakki');
      return;
    }
    if (!validate()) {
      toast.error('Ada baris yang belum diisi — silakan periksa kembali');
      return;
    }

    const userId = OFFLINE_MODE ? user?.id : (await supabase.auth.getUser()).data.user?.id;
    if (!userId) {
      toast.error('Sesi tidak valid, silakan login ulang');
      return;
    }

    setIsSubmitting(true);
    try {
      const batch = lockedBatch ?? { id: crypto.randomUUID(), receipt: generateReceiptNo(), date: format(new Date(), 'yyyy-MM-dd'), year: tahunZakatId };
      if (OFFLINE_MODE) writeOfflineBulkDraft(storageKey, { rows, batch });
      else {
        if (!user?.id) throw new Error('Sesi petugas tidak tersedia.');
        try { sessionStorage.setItem(storageKey, JSON.stringify({ rows, batch })); } catch { throw new Error('Penyimpanan sesi tidak tersedia; transaksi belum dikirim.'); }
      }
      setLockedBatch(batch);
      const receiptNo = batch.receipt;
      const bulkResult = await submitBulk(rows, {
        operatorId: userId,
        tahunZakatId,
        receiptNo,
        rowLimit,
        batchId: batch.id, transactionDate: batch.date, legacyBatch,
      });

      await Promise.all(['pemasukan-uang', 'pemasukan-beras', 'muzakki-list', 'muzakki-pemasukan-history', 'bulk-submission-history', 'dashboard-stats', 'monthly-pemasukan', 'stok-check'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));

      setResult(bulkResult);

      if (bulkResult.success) {
        toast.success(`Berhasil menyimpan ${rows.length} muzakki — No. ${receiptNo}`);
        setReceiptOpen(true);
        setRows([]);
        setRowErrors({});
        setLockedBatch(null);
        setLegacyBatch(false);
        if (OFFLINE_MODE) writeOfflineBulkDraft(storageKey, null);
        if (!OFFLINE_MODE) { try { sessionStorage.removeItem(storageKey); } catch { /* Retry remains safe if the stored batch cannot be removed. */ } }
      } else {
        toast.warning(
          `Tersimpan dengan ${bulkResult.errors.length} error — cek detail di bawah`
        );
      }
    } catch (err) {
      toast.error('Gagal submit: ' + (err as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Summary calculations ──────────────────────────────────────────────────

  const totalUang = rows.reduce(
    (sum, r) =>
      sum +
      (r.zakatFitrahUang ?? 0) +
      (r.zakatMaalUang ?? 0) +
      (r.infakUang ?? 0),
    0
  );
  const totalBeras = rows.reduce(
    (sum, r) =>
      sum +
      (r.zakatFitrahBeras ?? 0) +
      (r.zakatMaalBeras ?? 0) +
      (r.infakBeras ?? 0),
    0
  );

  const formatRp = (v: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(v);

  const atLimit = rows.length >= rowLimit;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4" id={formId}>
      {lockedBatch && <p role="status" className="rounded-md border p-3 text-sm">Transaksi {lockedBatch.receipt} belum selesai. Pilih tahun semula dan coba lagi untuk melanjutkan tanpa mencatat ulang transaksi yang sudah berhasil.</p>}
      {legacyBatch && <p className="text-sm text-muted-foreground">Batch lama akan dilanjutkan dengan referensi sebelumnya; cakupan yang tidak dicatat tetap tidak diketahui.</p>}
      {/* Responsive notice for small screens */}
      <div className="block sm:hidden rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
        Mode bulk lebih nyaman digunakan pada layar yang lebih besar.
      </div>

      {/* Toolbar: muzakki search + add new */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="space-y-2">
          <ContactPicker label="Tambah Kontak" disabled={atLimit || contactMutation.isPending || !!lockedBatch || isSubmitting} onSelect={contact => void addContact(contact, true)} />
          {contactCandidate && <div className="rounded-md border p-2 text-sm"><p>Kontak dipilih: {contactCandidate.full_name} · {contactCandidate.id}</p>{contactMutation.isPending ? <p>Menyiapkan hubungan...</p> : contactProblem ? <div role="alert"><p>{contactProblem}</p><Button type="button" size="sm" variant="outline" onClick={() => void addContact(contactCandidate, false)}>Coba lagi</Button> <Button type="button" size="sm" variant="ghost" onClick={() => { setContactCandidate(null); setContactProblem(''); }}>Batalkan pilihan</Button></div> : null}</div>}
        </div>

        {atLimit && (
          <span className="text-xs text-muted-foreground">
            Batas {rowLimit} muzakki per resi tercapai
          </span>
        )}
      </div>

      {/* Spreadsheet table */}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-md border">
          <table className="min-w-full text-xs">
            <thead>
              <tr className="bg-muted/50 border-b">
                <th className="px-2 py-2 text-left font-medium w-8">No</th>
                <th className="px-2 py-2 text-left font-medium w-40">Nama Muzakki</th>
                {NUM_COLS.map((col) => (
                  <th key={col.key} className="px-2 py-2 text-right font-medium min-w-[90px]">
                    {col.short}
                  </th>
                ))}
                <th className="px-2 py-2 w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <>
                  <tr
                    key={`${row.muzakkiId ?? row.muzakkiNama}-${idx}`}
                    className={`border-b last:border-0 ${rowErrors[idx] ? 'bg-red-50' : ''}`}
                  >
                    <td className="px-2 py-1 text-muted-foreground">{idx + 1}</td>
                    <td className="px-2 py-1 font-medium">{row.muzakkiNama}</td>
                    {NUM_COLS.map((col) => (
                      <td key={col.key} className="px-1 py-1">
                        <Input
                          selectZeroOnFocus type="number"
                          min="0"
                          step={col.key.endsWith('Beras') ? '0.01' : '1000'}
                          className="h-7 text-right text-xs w-full font-mono"
                          placeholder="—"
                          value={row[col.key] ?? ''}
                          disabled={!!lockedBatch || isSubmitting}
                          onChange={(e) => updateCell(idx, col.key, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="px-1 py-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-red-600"
                        onClick={() => removeRow(idx)}
                        disabled={!!lockedBatch || isSubmitting}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </td>
                  </tr>
                  {!legacyBatch && (row.zakatFitrahBeras || row.zakatFitrahUang) && <tr><td /><td colSpan={NUM_COLS.length + 2} className="space-y-2 px-2 py-2"><div className="flex flex-wrap items-end gap-2"><label>Jumlah jiwa<Input aria-label={`Jumlah jiwa ${row.muzakkiNama}`} selectZeroOnFocus type="number" min={1} max={10000} value={row.jumlahJiwa ?? ''} disabled={!!lockedBatch || isSubmitting || row.cakupan === 'diri_sendiri'} onChange={e => setRows(current => current.map((item, i) => i === idx ? { ...item, jumlahJiwa: Number(e.target.value) } : item))} /></label><label>Cakupan<select aria-label={`Cakupan ${row.muzakkiNama}`} value={row.cakupan ?? ''} disabled={!!lockedBatch || isSubmitting} onChange={e => setRows(current => current.map((item, i) => i === idx ? { ...item, cakupan: e.target.value as BulkZakatRow['cakupan'], jumlahJiwa: e.target.value === 'diri_sendiri' ? 1 : item.jumlahJiwa, namaCakupan: e.target.value === 'diri_sendiri' ? '' : item.namaCakupan } : item))}><option value="diri_sendiri">Diri sendiri</option><option value="keluarga">Keluarga</option></select></label><span>Penanggung jawab: {row.penanggungJawabNama || 'sama dengan pembayar'}</span><ContactPicker label={`Pilih penanggung jawab ${row.muzakkiNama}`} disabled={!!lockedBatch || isSubmitting} onSelect={contact => setRows(current => current.map((item, i) => i === idx ? { ...item, penanggungJawabId: contact.id, penanggungJawabNama: contact.full_name } : item))} />{row.penanggungJawabId && <Button type="button" variant="ghost" size="sm" disabled={!!lockedBatch || isSubmitting} onClick={() => setRows(current => current.map((item, i) => i === idx ? { ...item, penanggungJawabId: null, penanggungJawabNama: null } : item))}>Sama dengan pembayar</Button>}</div>{row.cakupan === 'keluarga' && <label>Nama yang dicakup (opsional, pisahkan dengan koma)<Input aria-label={`Nama yang dicakup ${row.muzakkiNama}`} value={row.namaCakupan ?? ''} disabled={!!lockedBatch || isSubmitting} onChange={e => setRows(current => current.map((item, i) => i === idx ? { ...item, namaCakupan: e.target.value } : item))} /></label>}</td></tr>}
                  {rowErrors[idx] && (
                    <tr key={`err-${idx}`} className="bg-red-50">
                      <td />
                      <td colSpan={NUM_COLS.length + 2} className="px-2 pb-1 text-[10px] text-red-600">
                        {rowErrors[idx]}
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rows.length === 0 && (
        <div className="rounded-md border border-dashed py-10 text-center text-sm text-muted-foreground">
          Belum ada muzakki — klik "Tambah Kontak" untuk mulai
        </div>
      )}

      {/* Summary bar */}
      {rows.length > 0 && (
        <>
          <Separator />
          <div className="flex flex-wrap gap-6 text-sm">
            <div>
              <span className="text-muted-foreground">Jumlah Muzakki: </span>
              <Badge variant="secondary">{rows.length}</Badge>
            </div>
            <div>
              <span className="text-muted-foreground">Total Uang: </span>
              <span className="font-semibold">{formatRp(totalUang)}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Total Beras: </span>
              <span className="font-semibold">{totalBeras.toFixed(2)} kg</span>
            </div>
          </div>
        </>
      )}

      {/* Submit + re-open receipt */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {result?.success && (
          <Button
            variant="outline"
            onClick={() => setReceiptOpen(true)}
            className="gap-2"
          >
            <Receipt className="h-4 w-4" />
            Lihat Tanda Terima ({result.receiptNo})
          </Button>
        )}
        <Button
          onClick={handleSubmit}
          disabled={isSubmitting || rows.length === 0 || !!contactCandidate || contactMutation.isPending}
          className="min-w-[140px]"
        >
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {isSubmitting ? 'Menyimpan...' : lockedBatch ? 'Coba lagi transaksi' : 'Simpan & Cetak Resi'}
        </Button>
      </div>

      {/* Bulk receipt history */}
      <div className="rounded-md border p-3 space-y-2">
        <p className="text-sm font-medium">Riwayat Bulk Receipt</p>
        {historyLoading && (
          <p className="text-xs text-muted-foreground">Memuat riwayat...</p>
        )}
        {!historyLoading && bulkHistory.length === 0 && (
          <p className="text-xs text-muted-foreground">Belum ada riwayat bulk untuk tahun ini.</p>
        )}
        {!historyLoading && bulkHistory.length > 0 && (
          <div className="space-y-2">
            {bulkHistory.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2"
              >
                <div className="text-xs">
                  <p className="font-medium">{item.receipt_no}</p>
                  <p className="text-muted-foreground">
                    {new Date(item.created_at).toLocaleString('id-ID')} • {item.row_count} muzakki
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleReprintFromHistory(item.receipt_no)}
                  disabled={reprintLoadingReceiptNo === item.receipt_no}
                >
                  {reprintLoadingReceiptNo === item.receipt_no && (
                    <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                  )}
                  Reprint
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Submission errors */}
      {result && result.errors.length > 0 && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs space-y-1">
          <p className="font-semibold text-red-700">Beberapa baris gagal disimpan:</p>
          <p>Gunakan Coba lagi transaksi. Data yang sudah tersimpan tidak akan dicatat dua kali. Jangan tutup halaman sebelum hasilnya diperiksa.</p>
          {result.errors.map((e, i) => (
            <p key={i} className="text-red-600">{e}</p>
          ))}
        </div>
      )}

      {/* Receipt dialog */}
      {result?.success && (
        <BulkTandaTerima
          open={receiptOpen}
          onOpenChange={setReceiptOpen}
          result={result}
        />
      )}
    </div>
  );
}
