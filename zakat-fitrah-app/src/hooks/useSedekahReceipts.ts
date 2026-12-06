import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';

export type SedekahReceiptRow =
  Database['public']['Tables']['bukti_sedekah']['Row'];

export type SedekahReceiptUpdate =
  Database['public']['Tables']['bukti_sedekah']['Update'];

const QUERY_KEY = 'bukti-sedekah-list';

// ──────────────────────────────────────────────────────────────
// Fetch list
// ──────────────────────────────────────────────────────────────
export type SedekahSortColumn = 'receipt_number' | 'tanggal' | 'category' | 'donor_name' | 'amount';
export type SedekahFilters = { search: string; categories: string[]; dateFrom: string; dateTo: string };
export function useSedekahReceiptsList(page = 1, sort: { key: SedekahSortColumn; order: 'asc' | 'desc' } | null = null, filters: SedekahFilters = { search: '', categories: [], dateFrom: '', dateTo: '' }) {
  return useQuery({
    queryKey: [QUERY_KEY, page, sort, filters],
    queryFn: async () => {
      let query = supabase.from('bukti_sedekah')
        .select('id, receipt_number, category, category_key, donor_id, donor_name, donor_address, donor_phone, amount, tanggal, notes, created_by, created_at, updated_at', { count: 'exact' });
      const search = filters.search.replace(/[,()%_\\"*]/g, ' ').trim();
      if (search) query = query.or(`receipt_number.ilike.%${search}%,donor_name.ilike.%${search}%`);
      if (filters.categories.length) query = query.in('category', filters.categories);
      if (filters.dateFrom) query = query.gte('tanggal', filters.dateFrom);
      if (filters.dateTo) query = query.lte('tanggal', filters.dateTo);
      const { data, count, error } = await query.order(sort?.key ?? 'created_at', { ascending: sort ? sort.order === 'asc' : false }).order('id', { ascending: false }).range((page - 1) * 20, page * 20 - 1);
      if (error) throw error;
      return { data: (data ?? []) as SedekahReceiptRow[], count: count ?? 0 };
    },
  });
}

export function useSedekahCategories() {
  return useQuery({ queryKey: [QUERY_KEY, 'categories'], queryFn: async () => {
    const categories = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('bukti_sedekah').select('category').order('id').range(from, from + 999);
      if (error) throw error;
      for (const row of data ?? []) if (row.category) categories.add(row.category);
      if (!data || data.length < 1000) break;
    }
    return [...categories].sort((a, b) => a.localeCompare(b, 'id'));
  } });
}

// ──────────────────────────────────────────────────────────────
// Update existing receipt
// ──────────────────────────────────────────────────────────────
export function useUpdateSedekahReceipt() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: SedekahReceiptUpdate;
    }) => {
      const { data, error } = await supabase
        .from('bukti_sedekah')
        .update(payload as never)
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Bukti tidak ditemukan atau Anda tidak memiliki akses untuk mengubahnya.');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
    },
  });
}

// ──────────────────────────────────────────────────────────────
// Delete receipt
// ──────────────────────────────────────────────────────────────
export function useDeleteSedekahReceipt() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('bukti_sedekah')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Bukti tidak ditemukan atau Anda tidak memiliki akses untuk menghapusnya.');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
    },
  });
}
