import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { offlineStore } from '@/lib/offlineStore';

const mustahikClient = supabase as unknown as SupabaseClient;
const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';

// Interfaces
export interface KategoriMustahik {
  id: string;
  nama: string;
  deskripsi: string | null;
  created_at: string;
}

export interface Mustahik {
  id: string;
  nama: string;
  alamat: string;
  kategori_id: string;
  jumlah_anggota: number;
  no_telp: string | null;
  catatan: string | null;
  is_active: boolean;
  is_data_lama: boolean;
  created_at: string;
  updated_at: string;
  kategori_mustahik?: KategoriMustahik;
  has_received?: boolean;
  orang_id?: string | null;
  contact_id?: string | null;
}

export interface MustahikListParams {
  sortBy?: 'nama' | 'alamat' | 'jumlah_anggota' | 'is_active' | 'kategori';
  sortOrder?: 'asc' | 'desc';
  search?: string;
  kategori_id?: string;
  kategori_ids?: string[];
  statuses?: ('aktif' | 'non-aktif')[];
  status?: 'aktif' | 'non-aktif' | 'semua';
  page?: number;
  limit?: number;
}

export interface CreateMustahikInput {
  nama: string;
  alamat: string;
  kategori_id: string;
  jumlah_anggota: number;
  no_telp?: string;
  catatan?: string;
  is_active?: boolean;
}

export interface UpdateMustahikInput extends CreateMustahikInput {
  id: string;
}

export interface DistribusiHistory {
  id: string;
  tahun_zakat_id: string;
  jenis_distribusi: string;
  jumlah_beras_kg: number | null;
  jumlah_uang_rp: number | null;
  status: string;
  tanggal_distribusi: string;
  jumlah?: number | null;
  identitas_snapshot?: { nama: string; alamat?: string | null; jumlah_anggota?: number } | null;
  tahun_zakat?: {
    tahun_hijriah: string;
    tahun_masehi: number;
  };
}

// Query: Fetch list mustahik with filters
export function useMustahikList(params: MustahikListParams) {
  return useQuery({
    queryKey: ['mustahik-list', params],
    queryFn: async () => {
      if (OFFLINE_MODE) {
        const result = offlineStore.getMustahikList(params);
        return { data: result.data, totalCount: result.count };
      }
      let query = supabase
        .from('mustahik')
        .select('*, kategori_mustahik(id, nama, deskripsi)', { count: 'exact' })
        .order(params.sortBy === 'kategori' ? 'kategori_mustahik(nama)' : (params.sortBy ?? 'created_at'), { ascending: params.sortBy ? params.sortOrder !== 'desc' : false })
        .order('id', { ascending: false });

      // Search filter
      if (params.search) {
        query = query.or(`nama.ilike.%${params.search}%,alamat.ilike.%${params.search}%`);
      }

      // Kategori filter
      if (params.kategori_ids?.length) query = query.in('kategori_id', params.kategori_ids);
      else if (params.kategori_id) query = query.eq('kategori_id', params.kategori_id);

      // Status filter
      if (params.statuses?.length === 1) {
        query = query.eq('is_active', params.statuses[0] === 'aktif');
      } else if (!params.statuses && params.status === 'aktif') {
        query = query.eq('is_active', true);
      } else if (!params.statuses && params.status === 'non-aktif') {
        query = query.eq('is_active', false);
      }

      // Pagination
      const page = params.page || 1;
      const limit = params.limit || 20;
      const from = (page - 1) * limit;
      const to = from + limit - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) throw error;

      return {
        data: data || [],
        totalCount: count || 0,
      };
    },
  });
}

// Query: Fetch single mustahik details
export function useMustahikDetail(id: string | null) {
  return useQuery({
    queryKey: ['mustahik-detail', id],
    queryFn: async () => {
      if (!id) return null;
      if (OFFLINE_MODE) return offlineStore.getMustahikById(id) ?? null;

      const { data, error } = await supabase
        .from('mustahik')
        .select('*, kategori_mustahik(id, nama, deskripsi)')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
}

// Query: Fetch kategori mustahik (8 asnaf)
export function useKategoriMustahik() {
  return useQuery({
    queryKey: ['kategori-mustahik'],
    queryFn: async () => {
      if (OFFLINE_MODE) return offlineStore.getKategoriMustahikList();
      const { data, error } = await supabase
        .from('kategori_mustahik')
        .select('*')
        .order('nama', { ascending: true });

      if (error) throw error;
      return data as KategoriMustahik[];
    },
  });
}

// Query: Fetch distribusi history for a mustahik
export function useMustahikHistory(mustahikId: string | null) {
  return useQuery({
    queryKey: ['mustahik-history', mustahikId],
    queryFn: async () => {
      if (!mustahikId) return [];
      if (OFFLINE_MODE) return offlineStore.distribusi.filter(item => item.mustahik_id === mustahikId).map(item => ({ ...item, jumlah_beras_kg: item.jenis_distribusi === 'beras' ? item.jumlah : null, jumlah_uang_rp: item.jenis_distribusi === 'uang' ? item.jumlah : null }));

      const query = mustahikClient
        .from('distribusi_zakat')
        .select('id, tahun_zakat_id, jenis_distribusi, jumlah, jumlah_beras_kg, jumlah_uang_rp, status, tanggal_distribusi, identitas_snapshot, tahun_zakat(tahun_hijriah, tahun_masehi)')
        .eq('mustahik_id', mustahikId)
        .order('tanggal_distribusi', { ascending: false }).order('id', { ascending: false });
      const rows: DistribusiHistory[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await query.range(from, from + 999);
        if (error) throw error;
        rows.push(...(data as unknown as DistribusiHistory[]));
        if (data.length < 1000) return rows;
      }
    },
    enabled: !!mustahikId,
  });
}

// Query: Fetch previous year mustahik for import
export function usePreviousYearMustahik(tahunMasehi: number) {
  return useQuery({
    queryKey: ['previous-year-mustahik', tahunMasehi],
    queryFn: async () => {
      if (OFFLINE_MODE) return [];
      // Get tahun_zakat for previous year
      const { data: tahunZakat, error: tahunError } = await supabase
        .from('tahun_zakat')
        .select('id')
        .eq('tahun_masehi', tahunMasehi - 1);

      if (tahunError) throw tahunError;
      if (!tahunZakat?.length) return [];

      // Get mustahik who received distribution last year
      const uniqueMustahik = new Map<string, Mustahik>();
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('distribusi_zakat')
          .select('mustahik_id, mustahik(*, kategori_mustahik(*))')
          .in('tahun_zakat_id', tahunZakat.map(year => year.id))
          .order('id').range(offset, offset + 999);
        if (error) throw error;
        data?.forEach(item => { if (item.mustahik) uniqueMustahik.set(item.mustahik.id, item.mustahik as unknown as Mustahik); });
        if (!data || data.length < 1000) break;
      }

      return Array.from(uniqueMustahik.values());
    },
  });
}

// Mutation: Update mustahik
export function useUpdateMustahik() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateMustahikInput) => {
      if (OFFLINE_MODE) return offlineStore.updateMustahik(input.id, { kategori_id: input.kategori_id, jumlah_anggota: input.jumlah_anggota, catatan: input.catatan || null, ...(input.is_active === undefined ? {} : { is_active: input.is_active }) });
      const { data, error } = await mustahikClient.from('mustahik').update({
          kategori_id: input.kategori_id,
          jumlah_anggota: input.jumlah_anggota,
          catatan: input.catatan || null,
          ...(input.is_active === undefined ? {} : { is_active: input.is_active }),
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.id)
        .select();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mustahik-list'] });
      queryClient.invalidateQueries({ queryKey: ['mustahik-detail'] });
      toast.success('Mustahik berhasil diperbarui');
    },
    onError: (error: Error) => {
      toast.error(`Gagal memperbarui mustahik: ${error.message}`);
    },
  });
}

// Mutation: Toggle active status
export function useToggleMustahikActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      if (OFFLINE_MODE) return offlineStore.updateMustahik(id, { is_active });
      const { data, error } = await mustahikClient.from('mustahik').update({ is_active, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['mustahik-list'] });
      toast.success(
        variables.is_active ? 'Mustahik berhasil diaktifkan' : 'Mustahik berhasil dinonaktifkan'
      );
    },
    onError: (error: Error) => {
      toast.error(`Gagal mengubah status: ${error.message}`);
    },
  });
}

// Mutation: Bulk activate/deactivate
export function useBulkToggleMustahik() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ ids, is_active }: { ids: string[]; is_active: boolean }) => {
      const { data, error } = await mustahikClient.from('mustahik').update({ is_active, updated_at: new Date().toISOString() })
        .in('id', ids)
        .select();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['mustahik-list'] });
      toast.success(
        `${variables.ids.length} mustahik berhasil ${variables.is_active ? 'diaktifkan' : 'dinonaktifkan'}`
      );
    },
    onError: (error: Error) => {
      toast.error(`Gagal mengubah status: ${error.message}`);
    },
  });
}

// Mutation: Delete mustahik
export function useDeleteMustahik() {
  return useMutation<void, Error, string>({
    mutationFn: async () => { throw new Error('Data mustahik tidak dapat dihapus permanen; gunakan penonaktifan.'); },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus mustahik: ${error.message}`);
    },
  });
}
