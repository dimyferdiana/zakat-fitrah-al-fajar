import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { offlineStore } from '@/lib/offlineStore';
import { isUuid } from '@/lib/utils';

type DistributionAmount = { jenis_distribusi: string; jumlah: number | null; jumlah_beras_kg: number | null; jumlah_uang_rp: number | null };
const distributionAmount = (d: DistributionAmount) => Number((d.jenis_distribusi === 'beras' ? d.jumlah_beras_kg : d.jumlah_uang_rp) ?? d.jumlah ?? 0);
const distributionClient = supabase as unknown as SupabaseClient;

const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';
async function fetchOnlineStok(tahunZakatId: string): Promise<StokSummary> {
  const { data, error } = await distributionClient.rpc('zakat_stok_summary_v1', { p_year: tahunZakatId });
  if (error) throw error;
  return data as StokSummary;
}
// Interfaces
export interface Distribusi {
  identitas_snapshot?: { nama: string; alamat?: string | null; jumlah_anggota?: number } | null;
  id: string;
  mustahik_id: string;
  tahun_zakat_id: string;
  jenis_distribusi: 'beras' | 'uang';
  jumlah: number;
  tanggal_distribusi: string;
  status: 'pending' | 'selesai';
  catatan: string | null;
  tag_id?: string | null;
  tag?: { id: string; name: string; color?: string } | null;
  created_at: string;
  updated_at: string;
  mustahik?: {
    id: string;
    nama: string;
    alamat: string;
    kategori_id?: string | null;
    kategori_mustahik?: {
      nama: string;
    };
  };
  tahun_zakat?: {
    tahun_hijriah: string;
    tahun_masehi: number;
  };
}

export interface DistribusiListParams {
  tahun_zakat_id?: string;
  jenisFilters?: string[]; statusFilters?: string[]; tagIds?: string[];
  jenis_distribusi?: string;
  status?: string;
  tagId?: string;
  page?: number;
  limit?: number;
}

export interface CreateDistribusiInput {
  mustahik_id: string;
  tahun_zakat_id: string;
  jenis_distribusi: 'beras' | 'uang';
  jumlah: number;
  tanggal_distribusi: string;
  catatan?: string;
  tag_id?: string | null;
}

export interface StokSummary {
  penyesuaian_beras?: number;
  penyesuaian_uang?: number;
  rekonsiliasi_belum_ditinjau?: number;
  total_pemasukan_beras: number;
  total_pemasukan_uang: number;
  total_distribusi_beras: number;
  total_distribusi_uang: number;
  sisa_beras: number;
  sisa_uang: number;
}

// Query: Fetch list distribusi with filters
export function useDistribusiList(params: DistribusiListParams, options?: { enabled?: boolean }) {
  return useQuery({
    enabled: options?.enabled ?? true,
    queryKey: ['distribusi-list', params],
    queryFn: async () => {
      if (OFFLINE_MODE) {
        const result = offlineStore.getDistribusiList(params);
        return { data: result.data, totalCount: result.count };
      }

      if (params.tahun_zakat_id && !isUuid(params.tahun_zakat_id)) {
        throw new Error('Tahun zakat tidak valid.');
      }

      let query = supabase
        .from('distribusi_zakat')
        .select(
          '*, mustahik(id, nama, alamat, kategori_id, kategori_mustahik(nama)), tahun_zakat(tahun_hijriah, tahun_masehi), transaction_tags(id, name, color)',
          { count: 'exact' }
        )
        .order('tanggal_distribusi', { ascending: false });

      // Tahun filter
      if (params.tahun_zakat_id) {
        query = query.eq('tahun_zakat_id', params.tahun_zakat_id);
      }

      // Jenis distribusi filter
      if (params.jenis_distribusi && params.jenis_distribusi !== 'semua') {
        query = query.eq('jenis_distribusi', params.jenis_distribusi);
      }

      // Status filter
      if (params.status && params.status !== 'semua') {
        query = query.eq('status', params.status);
      }

      // Tag filter
      if (params.tagId) {
        query = query.eq('tag_id', params.tagId);
      }

      if (params.jenisFilters?.length) query = query.in('jenis_distribusi', params.jenisFilters as ('beras' | 'uang')[]);
      if (params.statusFilters?.length) query = query.in('status', params.statusFilters as ('pending' | 'selesai')[]);
      if (params.tagIds?.length) query = query.in('tag_id', params.tagIds);

      // Pagination
      const page = params.page || 1;
      const limit = params.limit || 20;
      const from = (page - 1) * limit;
      const to = from + limit - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) throw error;

      return {
        data: (data || []).map(row => ({ ...row, jumlah: distributionAmount(row as DistributionAmount) })) as Distribusi[],
        totalCount: count || 0,
      };
    },
  });
}

// Query: Fetch single distribusi details
export function useDistribusiDetail(id: string | null) {
  return useQuery({
    queryKey: ['distribusi-detail', id],
    queryFn: async () => {
      if (!id) return null;
      if (OFFLINE_MODE) return offlineStore.getDistribusiById(id) ?? null;

      const { data, error } = await supabase
        .from('distribusi_zakat')
        .select(
          '*, mustahik(id, nama, alamat, jumlah_anggota, kategori_mustahik(nama)), tahun_zakat(tahun_hijriah, tahun_masehi)'
        )
        .eq('id', id)
        .single();

      if (error) throw error;
      return data ? { ...data, jumlah: distributionAmount(data as DistributionAmount) } : data;
    },
    enabled: !!id,
  });
}

// Query: Check stok availability for a tahun
export function useStokCheck(tahunZakatId: string | null) {
  return useQuery({
    queryKey: ['stok-check', tahunZakatId],
    queryFn: async (): Promise<StokSummary> => {
      if (!tahunZakatId) {
        return {
          total_pemasukan_beras: 0,
          total_pemasukan_uang: 0,
          total_distribusi_beras: 0,
          total_distribusi_uang: 0,
          sisa_beras: 0,
          sisa_uang: 0,
        };
      }
      if (OFFLINE_MODE) return offlineStore.getStokSummary(tahunZakatId);
      if (!isUuid(tahunZakatId)) throw new Error('Tahun zakat tidak valid.');

      return fetchOnlineStok(tahunZakatId);
    },
    enabled: !!tahunZakatId,
  });
}

// Mutation: Create distribusi
export function useCreateDistribusi() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateDistribusiInput) => {
      if (OFFLINE_MODE) {
        return offlineStore.addDistribusi({
          ...input,
          catatan: input.catatan ?? null,
          status: 'pending',
        });
      }
      if (!isUuid(input.tahun_zakat_id)) throw new Error('Tahun zakat tidak valid.');
      // Prevent double distribution to the same mustahik in the same year
      const { data: existingDistribusi, error: existingError } = await supabase
        .from('distribusi_zakat')
        .select('id')
        .eq('mustahik_id', input.mustahik_id)
        .eq('tahun_zakat_id', input.tahun_zakat_id)
        .in('status', ['pending', 'selesai'])
        .limit(1);

      if (existingError) throw existingError;
      if (existingDistribusi && existingDistribusi.length > 0) {
        throw new Error('Mustahik ini sudah menerima zakat fitrah di tahun ini.');
      }

      const stock = await fetchOnlineStok(input.tahun_zakat_id);
      const sisaStok = input.jenis_distribusi === 'beras' ? stock.sisa_beras : stock.sisa_uang;

      if (input.jumlah > sisaStok) {
        throw new Error(
          `Stok tidak mencukupi! Sisa stok: ${sisaStok.toFixed(2)} ${input.jenis_distribusi === 'beras' ? 'kg' : 'Rp'}`
        );
      }

      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { data, error } = await distributionClient.from('distribusi_zakat').insert({
          mustahik_id: input.mustahik_id,
          tahun_zakat_id: input.tahun_zakat_id,
          jenis_distribusi: input.jenis_distribusi,
          jumlah: input.jumlah, // Legacy column (NOT NULL in prod)
          jumlah_beras_kg: input.jenis_distribusi === 'beras' ? input.jumlah : null,
          jumlah_uang_rp: input.jenis_distribusi === 'uang' ? input.jumlah : null,
          tanggal_distribusi: input.tanggal_distribusi,
          catatan: input.catatan || null,
          tag_id: input.tag_id ?? null,
          status: 'pending',
          petugas_distribusi: user.id,
          created_by: user.id,
        })
        .select();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['distribusi-list'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      toast.success('Distribusi berhasil ditambahkan');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Gagal menambahkan distribusi');
    },
  });
}

// Mutation: Update distribusi status
export function useUpdateDistribusiStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'pending' | 'selesai' }) => {
      if (OFFLINE_MODE) { if (status === 'selesai' && offlineStore.getDistribusiById(id)?.status !== 'pending') throw new Error('Distribusi sudah berubah. Muat ulang data.'); return offlineStore.updateDistribusiStatus(id, status); }
      const { data, error } = await distributionClient.from('distribusi_zakat').update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('status', 'pending')
        .select();

      if (error) throw error;
      if (!data?.length) throw new Error('Distribusi tidak tersedia atau statusnya sudah berubah. Muat ulang data.');
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['distribusi-list'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      toast.success(
        variables.status === 'selesai'
          ? 'Distribusi ditandai selesai'
          : 'Status distribusi diperbarui'
      );
    },
    onError: (error: Error) => {
      toast.error(`Gagal memperbarui status: ${error.message}`);
    },
  });
}

// Mutation: Delete distribusi
export function useDeleteDistribusi() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      if (OFFLINE_MODE) { if (offlineStore.getDistribusiById(id)?.status !== 'pending') throw new Error('Distribusi tidak tersedia atau sudah selesai.'); offlineStore.deleteDistribusi(id); return; }
      const { data, error } = await supabase
        .from('distribusi_zakat')
        .delete()
        .eq('id', id)
        .eq('status', 'pending')
        .select('id');

      if (error) throw error;
      if (!data?.length) throw new Error('Distribusi tidak tersedia, sudah selesai, atau Anda tidak memiliki akses.');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['distribusi-list'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      toast.success('Distribusi berhasil dihapus');
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus distribusi: ${error.message}`);
    },
  });
}
