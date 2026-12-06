import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { offlineStore } from '@/lib/offlineStore'

type Row = { muzakki_id: string | null }
export function useMuzakkiYear(yearIds: string[]) {
  return useQuery({
    queryKey: ['muzakki-year', yearIds],
    enabled: yearIds.length > 0,
    queryFn: async (): Promise<string[]> => {
      if (!yearIds.length) return []
      if (import.meta.env.VITE_OFFLINE_MODE === 'true') {
        const items = [
          ...offlineStore.pembayaran.filter(x => yearIds.includes(x.tahun_zakat_id)),
          ...offlineStore.pemasukanUang.filter(x => yearIds.includes(x.tahun_zakat_id) && x.kategori === 'zakat_fitrah_uang'),
          ...offlineStore.pemasukanBeras.filter(x => yearIds.includes(x.tahun_zakat_id) && x.kategori === 'zakat_fitrah_beras'),
        ]
        return [...new Set(items.map(x => x.muzakki_id).filter((id): id is string => !!id))]
      }
      const client = supabase as unknown as SupabaseClient
      const fetchRows = async (table: string, category?: string) => {
        let query = client.from(table).select('id,muzakki_id').in('tahun_zakat_id', yearIds).order('id')
        if (category) query = query.eq('kategori', category)
        const rows: Row[] = []
        for (let from = 0; ; from += 1000) {
          const { data, error } = await query.range(from, from + 999)
          if (error) throw error
          rows.push(...(data as Row[]))
          if (data.length < 1000) return rows
        }
      }
      const rows = await Promise.all([fetchRows('pembayaran_zakat'), fetchRows('pemasukan_uang', 'zakat_fitrah_uang'), fetchRows('pemasukan_beras', 'zakat_fitrah_beras')])
      return [...new Set(rows.flat().map(row => row.muzakki_id).filter((id): id is string => !!id))]
    },
  })
}
