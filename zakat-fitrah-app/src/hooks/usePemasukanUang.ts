import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
import { toast } from 'sonner';
import {
  fetchBasisModeForTahun,
  mapKategoriToHakAmil,
  upsertHakAmilSnapshot,
} from '@/lib/hakAmilSnapshot';
import { offlineStore } from '@/lib/offlineStore';
import type { ZakatIntakeContextValue } from '@/lib/zakatIntakeContext';

const financeClient = supabase as unknown as SupabaseClient;
const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';

export type PemasukanUangKategori =
  | 'zakat_fitrah_uang'
  | 'fidyah_uang'
  | 'maal_penghasilan_uang'
  | 'infak_sedekah_uang';

export type AkunUang = 'kas' | 'bank';

export interface PemasukanUang {
  identitas_snapshot?: { nama: string; alamat?: string | null; no_telp?: string | null } | null;
  konteks_zakat?: ZakatIntakeContextValue | null;
  id: string;
  tahun_zakat_id: string;
  account_id?: string | null;
  muzakki_id: string | null;
  muzakki?: { id: string; nama_kk: string } | null;
  kategori: PemasukanUangKategori;
  akun: AkunUang;
  jumlah_uang_rp: number;
  tanggal: string;
  catatan: string | null;
  tag_id?: string | null;
  tag?: { id: string; name: string; color?: string } | null;
  created_by: string;
  created_at: string;
  updated_at?: string;
}

export interface PemasukanUangListParams {
  sortBy?: string; sortOrder?: 'asc' | 'desc';
  tahunZakatId?: string;
  allYears?: boolean;
  years?: string[];
  categories?: PemasukanUangKategori[];
  accounts?: AkunUang[];
  tags?: string[];
  search?: string;
  muzakkiId?: string;
  kategori?: PemasukanUangKategori | 'semua';
  akun?: AkunUang | 'semua';
  tagId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  page?: number;
  pageSize?: number;
}

export interface CreatePemasukanInput {
  konteks_zakat?: ZakatIntakeContextValue | null;
  tahun_zakat_id: string;
  account_id: string;
  muzakki_id?: string;
  kategori: PemasukanUangKategori;
  akun: AkunUang;
  jumlah_uang_rp: number;
  tanggal: string;
  catatan?: string;
  tag_id?: string | null;
}

const DEFAULT_KAS_ACCOUNT_NAME = 'KAS';
const DEFAULT_BANK_ACCOUNT_NAME = 'BCA-SYARIAH : MPZ LAZ AL FAJAR ZAKAT';

async function resolveUangAccountId(akun: AkunUang, accountId: string): Promise<string> {
  if (accountId) return accountId;

  const preferredAccountName = akun === 'bank' ? DEFAULT_BANK_ACCOUNT_NAME : DEFAULT_KAS_ACCOUNT_NAME;
  const fallbackAccountName = DEFAULT_KAS_ACCOUNT_NAME;

  const { data: accounts, error } = await financeClient.from('accounts').select('id, account_name')
    .in('account_name', [preferredAccountName, fallbackAccountName])
    .eq('is_active', true);

  if (error) throw error;

  const matched = (accounts || []).find((account: { account_name: string }) => account.account_name === preferredAccountName)
    || (accounts || []).find((account: { account_name: string }) => account.account_name === fallbackAccountName);

  if (!matched?.id) {
    throw new Error(`Akun default tidak ditemukan untuk channel ${akun}`);
  }

  return matched.id as string;
}

interface SyncPemasukanUangLedgerInput {
  pemasukanUangId: string;
  accountId: string;
  amountRp: number;
  tanggal: string;
  catatan?: string | null;
  createdBy: string;
}

export async function createPemasukanUangLedgerEntry(input: SyncPemasukanUangLedgerInput) {
  const { error } = await financeClient.from('account_ledger_entries').insert({
    account_id: input.accountId,
    entry_type: 'IN',
    amount_rp: input.amountRp,
    running_balance_before_rp: 0,
    running_balance_after_rp: input.amountRp,
    entry_date: input.tanggal,
    effective_at: new Date().toISOString(),
    notes: input.catatan || null,
    source_pemasukan_uang_id: input.pemasukanUangId,
    created_by: input.createdBy,
  });

  if (error) throw error;
}

export async function updatePemasukanUangLedgerEntry(input: SyncPemasukanUangLedgerInput) {
  const { data: existingLedger, error: existingLedgerError } = await financeClient.from('account_ledger_entries').select('id')
    .eq('source_pemasukan_uang_id', input.pemasukanUangId)
    .maybeSingle();

  if (existingLedgerError) throw existingLedgerError;

  if (!existingLedger?.id) {
    await createPemasukanUangLedgerEntry(input);
    return;
  }

  const { error } = await financeClient.from('account_ledger_entries').update({
      account_id: input.accountId,
      entry_type: 'IN',
      amount_rp: input.amountRp,
      running_balance_before_rp: 0,
      running_balance_after_rp: input.amountRp,
      entry_date: input.tanggal,
      effective_at: new Date().toISOString(),
      notes: input.catatan || null,
      updated_at: new Date().toISOString(),
      created_by: input.createdBy,
    })
    .eq('source_pemasukan_uang_id', input.pemasukanUangId);

  if (error) throw error;
}

export async function deletePemasukanUangLedgerEntry(pemasukanUangId: string) {
  const { data: existingLedger, error: existingLedgerError } = await financeClient.from('account_ledger_entries').select('id')
    .eq('source_pemasukan_uang_id', pemasukanUangId)
    .maybeSingle();

  if (existingLedgerError) throw existingLedgerError;
  if (!existingLedger?.id) return;

  const { error } = await supabase
    .from('account_ledger_entries')
    .delete()
    .eq('id', existingLedger.id);

  if (error) throw error;
}

export function usePemasukanUangList(params: PemasukanUangListParams) {
  return useQuery({
    queryKey: ['pemasukan-uang', params],
    queryFn: async (): Promise<{ data: PemasukanUang[]; count: number }> => {
      if (!params.tahunZakatId && !params.allYears && !params.years?.length) {
        return { data: [], count: 0 };
      }
      if (OFFLINE_MODE) return offlineStore.getPemasukanUangList(params);

      let query = supabase
        .from('pemasukan_uang')
        .select(
          `*, muzakki:muzakki_id(id, nama_kk), transaction_tags(id, name, color), accounts(account_name)`,
          { count: 'exact' }
        )
        .order(params.sortBy ?? 'tanggal', { ascending: params.sortBy ? params.sortOrder !== 'desc' : false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });

      if (params.tahunZakatId) query = query.eq('tahun_zakat_id', params.tahunZakatId);
      if (params.muzakkiId) query = query.eq('muzakki_id', params.muzakkiId);
      if (params.years?.length) query = query.in('tahun_zakat_id', params.years);
      if (params.categories?.length) query = query.in('kategori', params.categories);
      if (params.accounts?.length) query = query.in('akun', params.accounts);
      if (params.tags?.length) query = query.in('tag_id', params.tags);
      if (params.search?.trim()) {
        const term = params.search.trim().replace(/[\\%_]/g, '\\$&');
        const { data: people, error: peopleError } = await supabase.from('muzakki').select('id').ilike('nama_kk', `%${term}%`);
        if (peopleError) throw peopleError;
        const ids = (people ?? []).map(person => person.id);
        const quotedTerm = term.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        query = ids.length ? query.or(`catatan.ilike."%${quotedTerm}%",muzakki_id.in.(${ids.join(',')})`) : query.ilike('catatan', `%${term}%`);
      }

      if (params.kategori && params.kategori !== 'semua') {
        query = query.eq('kategori', params.kategori);
      }

      if (params.akun && params.akun !== 'semua') {
        query = query.eq('akun', params.akun);
      }

      if (params.tagId) {
        query = query.eq('tag_id', params.tagId);
      }

      if (params.dateFrom) {
        query = query.gte('tanggal', params.dateFrom.toISOString().split('T')[0]);
      }

      if (params.dateTo) {
        query = query.lte('tanggal', params.dateTo.toISOString().split('T')[0]);
      }

      const page = params.page || 1;
      const pageSize = params.pageSize || 20;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;
      if (error) throw error;

      return {
        data: (data || []).map(item => ({ ...item, tag: item.transaction_tags })) as unknown as PemasukanUang[],
        count: count || 0,
      };
    },
  });
}

interface UpdatePemasukanInput extends CreatePemasukanInput {
  id: string;
}

export function useCreatePemasukanUang() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ input, requestId }: { input: CreatePemasukanInput; requestId: string }) => {
      if (OFFLINE_MODE) return offlineStore.addPemasukanUang(input);
      const { data, error } = await financeClient.rpc('zakat_intake_create_v1', { p_request: requestId, p_kind: 'uang', p_data: input });
      if (error) throw error;
      return data as PemasukanUang;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pemasukan-uang'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-pemasukan-history'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['monthly-pemasukan'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-monthly-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-yearly-summary'] });
      toast.success('Pemasukan uang berhasil disimpan');
    },
    onError: (error: Error) => {
      toast.error(`Gagal menyimpan pemasukan: ${error.message}`);
    },
  });
}

export function useUpdatePemasukanUang() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdatePemasukanInput) => {
      if (OFFLINE_MODE) { offlineStore.updatePemasukanUang(input.id, input); return offlineStore.getPemasukanUangList({}).data.find(p => p.id === input.id); }
      const { id, ...updateData } = input;
      const payload = {
        ...updateData,
        account_id: updateData.account_id,
        muzakki_id: updateData.muzakki_id || null,
        catatan: updateData.catatan || null,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await financeClient.from('pemasukan_uang').update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) throw error;

      const accountId = await resolveUangAccountId(updateData.akun, updateData.account_id);
      await updatePemasukanUangLedgerEntry({
        pemasukanUangId: id,
        accountId,
        amountRp: updateData.jumlah_uang_rp,
        tanggal: updateData.tanggal,
        catatan: updateData.catatan || null,
        createdBy: data.created_by,
      });

      const hakAmilKategori = mapKategoriToHakAmil(updateData.kategori);
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;

      if (hakAmilKategori) {
        try {
          const basisMode = await fetchBasisModeForTahun(updateData.tahun_zakat_id);
          await upsertHakAmilSnapshot({
            tahunZakatId: updateData.tahun_zakat_id,
            kategori: hakAmilKategori,
            tanggal: updateData.tanggal,
            grossAmount: updateData.jumlah_uang_rp,
            reconciliationAmount: 0,
            basisMode,
            sourceType: 'pemasukan_uang',
            sourceId: id,
            catatan: updateData.catatan,
            createdBy: userId,
          });
        } catch (snapshotError) {
          console.error('Failed to update hak amil snapshot:', snapshotError);
        }
      }

      return data as PemasukanUang;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pemasukan-uang'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-pemasukan-history'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['monthly-pemasukan'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-monthly-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-yearly-summary'] });
      toast.success('Pemasukan uang berhasil diperbarui');
    },
    onError: (error: Error) => {
      toast.error(`Gagal memperbarui pemasukan: ${error.message}`);
    },
  });
}

export function useDeletePemasukanUang() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      if (OFFLINE_MODE) { offlineStore.deletePemasukanUang(id); return id; }
      await supabase
        .from('hak_amil_snapshots')
        .delete()
        .eq('pemasukan_uang_id', id);

      await deletePemasukanUangLedgerEntry(id);

      const { error } = await supabase
        .from('pemasukan_uang')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pemasukan-uang'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-pemasukan-history'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['monthly-pemasukan'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-monthly-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-yearly-summary'] });
      toast.success('Pemasukan uang berhasil dihapus');
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus pemasukan: ${error.message}`);
    },
  });
}
