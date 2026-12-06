import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { offlineStore } from '@/lib/offlineStore'
import type { ZakatIntakeContextValue } from '@/lib/zakatIntakeContext'

export interface PemasukanHistoryItem {
  id: string
  tahun_zakat_id: string
  tanggal: string
  kategori: string
  tag_id: string | null
  jenis: 'uang' | 'beras'
  jumlah: number
  konteks_zakat: ZakatIntakeContextValue | null
  identitas_snapshot: { nama: string; alamat?: string | null } | null
}

type RawIncome = { id: string; tahun_zakat_id: string; tanggal: string; kategori: string; tag_id?: string | null; jumlah_uang_rp?: number; jumlah_beras_kg?: number; konteks_zakat?: ZakatIntakeContextValue | null; identitas_snapshot?: { nama: string; alamat?: string | null } | null }
export function mergeIncomeHistory(uang: RawIncome[], beras: RawIncome[]): PemasukanHistoryItem[] {
  return [...uang.map(item => ({ id: item.id, tahun_zakat_id: item.tahun_zakat_id, tanggal: item.tanggal, kategori: item.kategori, tag_id: item.tag_id ?? null, konteks_zakat: item.konteks_zakat ?? null, identitas_snapshot: item.identitas_snapshot ?? null, jenis: 'uang' as const, jumlah: Number(item.jumlah_uang_rp ?? 0) })),
    ...beras.map(item => ({ id: item.id, tahun_zakat_id: item.tahun_zakat_id, tanggal: item.tanggal, kategori: item.kategori, tag_id: item.tag_id ?? null, konteks_zakat: item.konteks_zakat ?? null, identitas_snapshot: item.identitas_snapshot ?? null, jenis: 'beras' as const, jumlah: Number(item.jumlah_beras_kg ?? 0) }))]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.id.localeCompare(b.id))
}

export function useMuzakkiPemasukanHistory(person: string | null, year?: string) {
  return useQuery({ queryKey: ['muzakki-pemasukan-history', person, year], enabled: !!person,
    queryFn: async (): Promise<PemasukanHistoryItem[]> => {
      if (!person) return []
      if (import.meta.env.VITE_OFFLINE_MODE === 'true') {
        return mergeIncomeHistory(offlineStore.pemasukanUang.filter(item => item.muzakki_id === person && (!year || item.tahun_zakat_id === year)), offlineStore.pemasukanBeras.filter(item => item.muzakki_id === person && (!year || item.tahun_zakat_id === year)))
      }
      const client = supabase as unknown as SupabaseClient
      const fetchAll = async (table: 'pemasukan_uang' | 'pemasukan_beras'): Promise<RawIncome[]> => {
        const rows: RawIncome[] = []
        let query = client.from(table).select('*').eq('muzakki_id', person).order('tanggal', { ascending: false }).order('id', { ascending: false })
        if (year) query = query.eq('tahun_zakat_id', year)
        for (let from = 0; ; from += 1000) {
          const { data, error } = await query.range(from, from + 999)
          if (error) throw error
          rows.push(...(data as RawIncome[]))
          if (data.length < 1000) return rows
        }
      }
      const [money, rice] = await Promise.all([fetchAll('pemasukan_uang'), fetchAll('pemasukan_beras')])
      return mergeIncomeHistory(money, rice)
    } })
}
