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

export type PemasukanBerasKategori =
  | 'fidyah_beras'
  | 'infak_sedekah_beras'
  | 'zakat_fitrah_beras'
  | 'maal_beras';

export interface PemasukanBeras {
  identitas_snapshot?: { nama: string; alamat?: string | null; no_telp?: string | null } | null;
  konteks_zakat?: ZakatIntakeContextValue | null;
  id: string;
  tahun_zakat_id: string;
  muzakki_id: string | null;
  muzakki?: { id: string; nama_kk: string } | null;
  kategori: PemasukanBerasKategori;
  jumlah_beras_kg: number;
  tanggal: string;
  catatan: string | null;
  tag_id?: string | null;
  tag?: { id: string; name: string; color?: string } | null;
  created_by: string;
  created_at: string;
  updated_at?: string;
}

export interface PemasukanBerasListParams {
  sortBy?: string; sortOrder?: 'asc' | 'desc';
  tahunZakatId?: string;
  allYears?: boolean;
  muzakkiId?: string;
  years?: string[];
  categories?: PemasukanBerasKategori[];
  tags?: string[];
  search?: string;
  kategori?: PemasukanBerasKategori | 'semua';
  tagId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  page?: number;
  pageSize?: number;
}

export interface CreatePemasukanInput {
  konteks_zakat?: ZakatIntakeContextValue | null;
  tahun_zakat_id: string;
  muzakki_id?: string;
  kategori: PemasukanBerasKategori;
  jumlah_beras_kg: number;
  tanggal: string;
  catatan?: string;
  tag_id?: string | null;
}

export async function ensureRiceHasNoLegacyCashEntry(pemasukanBerasId: string) {
  const { data: existingLedger, error: existingLedgerError } = await financeClient.from('account_ledger_entries').select('id')
    .eq('source_pemasukan_beras_id', pemasukanBerasId)
    .limit(1);

  if (existingLedgerError) throw existingLedgerError;
  if (existingLedger?.length) throw new Error('Penerimaan beras ini memiliki catatan kas lama. Tinjau dan rekonsiliasi catatan tersebut terlebih dahulu.');
}

export function usePemasukanBerasList(params: PemasukanBerasListParams) {
  return useQuery({
    queryKey: ['pemasukan-beras', params],
    queryFn: async (): Promise<{ data: PemasukanBeras[]; count: number }> => {
      if (!params.tahunZakatId && !params.allYears) {
        return { data: [], count: 0 };
      }
      if (OFFLINE_MODE) return offlineStore.getPemasukanBerasList(params);

      let query = supabase
        .from('pemasukan_beras')
        .select(
          `*, muzakki:muzakki_id(id, nama_kk), transaction_tags(id, name, color)`,
          { count: 'exact' }
        )
        .order(params.sortBy ?? 'tanggal', { ascending: params.sortBy ? params.sortOrder !== 'desc' : false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });

      if (params.tahunZakatId) query = query.eq('tahun_zakat_id', params.tahunZakatId);
      if (params.muzakkiId) query = query.eq('muzakki_id', params.muzakkiId);
      if (params.years?.length) query = query.in('tahun_zakat_id', params.years);
      if (params.categories?.length) query = query.in('kategori', params.categories);
      if (params.tags?.length) query = query.in('tag_id', params.tags);
      if (params.search?.trim()) {
        const term = params.search.trim().replace(/[\\%_]/g, '\\$&');
        const { data: people, error } = await supabase.from('muzakki').select('id').ilike('nama_kk', `%${term}%`);
        if (error) throw error;
        const ids = (people ?? []).map(person => person.id);
        const quoted = term.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        query = ids.length ? query.or(`catatan.ilike."%${quoted}%",muzakki_id.in.(${ids.join(',')})`) : query.ilike('catatan', `%${term}%`);
      }

      if (params.kategori && params.kategori !== 'semua') {
        query = query.eq('kategori', params.kategori);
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
        data: (data || []).map(item => ({ ...item, tag: item.transaction_tags })) as unknown as PemasukanBeras[],
        count: count || 0,
      };
    },
  });
}

interface UpdatePemasukanInput extends CreatePemasukanInput {
  id: string;
}

export function useCreatePemasukanBeras() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ input, requestId }: { input: CreatePemasukanInput; requestId: string }) => {
      if (OFFLINE_MODE) return offlineStore.addPemasukanBeras(input);
      const { data, error } = await financeClient.rpc('zakat_intake_create_v1', { p_request: requestId, p_kind: 'beras', p_data: input });
      if (error) throw error;
      return data as PemasukanBeras;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pemasukan-beras'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-pemasukan-history'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['monthly-pemasukan'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-monthly-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-yearly-summary'] });
      toast.success('Pemasukan beras berhasil disimpan');
    },
    onError: (error: Error) => {
      toast.error(`Gagal menyimpan pemasukan: ${error.message}`);
    },
  });
}

export function useUpdatePemasukanBeras() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdatePemasukanInput) => {
      if (OFFLINE_MODE) { offlineStore.updatePemasukanBeras(input.id, input); return offlineStore.getPemasukanBerasList({}).data.find(p => p.id === input.id); }
      const { id, ...updateData } = input;
      await ensureRiceHasNoLegacyCashEntry(id);
      const payload = {
        ...updateData,
        muzakki_id: updateData.muzakki_id || null,
        catatan: updateData.catatan || null,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await financeClient.from('pemasukan_beras').update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) throw error;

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
            grossAmount: updateData.jumlah_beras_kg,
            reconciliationAmount: 0,
            basisMode,
            sourceType: 'pemasukan_beras',
            sourceId: id,
            catatan: updateData.catatan,
            createdBy: userId,
          });
        } catch (snapshotError) {
          console.error('Failed to update hak amil snapshot:', snapshotError);
        }
      }

      return data as PemasukanBeras;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pemasukan-beras'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-pemasukan-history'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['monthly-pemasukan'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-monthly-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-yearly-summary'] });
      toast.success('Pemasukan beras berhasil diperbarui');
    },
    onError: (error: Error) => {
      toast.error(`Gagal memperbarui pemasukan: ${error.message}`);
    },
  });
}

export function useDeletePemasukanBeras() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      if (OFFLINE_MODE) { offlineStore.deletePemasukanBeras(id); return id; }
      await ensureRiceHasNoLegacyCashEntry(id);
      await supabase
        .from('hak_amil_snapshots')
        .delete()
        .eq('pemasukan_beras_id', id);

      const { error } = await supabase
        .from('pemasukan_beras')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pemasukan-beras'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-pemasukan-history'] });
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['monthly-pemasukan'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-monthly-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hak-amil-yearly-summary'] });
      toast.success('Pemasukan beras berhasil dihapus');
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus pemasukan: ${error.message}`);
    },
  });
}
