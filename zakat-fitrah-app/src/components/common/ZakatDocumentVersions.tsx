import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

type Version = { id: number; source_table: string; source_id: string; event: 'created' | 'baseline' | 'corrected' | 'deleted'; recorded_at: string; data: Record<string, unknown>; actor_name?: string | null }
const labels: Record<string, string> = { pembayaran_zakat: 'Pembayaran zakat', pemasukan_uang: 'Penerimaan uang', pemasukan_beras: 'Penerimaan beras', distribusi_zakat: 'Distribusi' }
const events: Record<Version['event'], string> = { created: 'Dicatat', baseline: 'Kondisi sebelum perubahan pertama yang tercatat', corrected: 'Diubah / dikoreksi', deleted: 'Dihapus' }

export function ZakatDocumentVersions({ personId, recipient = false, year, source }: { personId?: string | null; recipient?: boolean; year?: string; source?: { table: 'pemasukan_uang' | 'pemasukan_beras' | 'distribusi_zakat'; id: string } }) {
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['zakat-document-versions', personId, recipient, source?.table, source?.id], enabled: (!!personId || !!source?.id) && import.meta.env.VITE_OFFLINE_MODE !== 'true',
    queryFn: async () => {
      const client = supabase as unknown as SupabaseClient
      const tables = recipient ? ['distribusi_zakat'] : ['pembayaran_zakat', 'pemasukan_uang', 'pemasukan_beras']
      const rows: Version[] = []
      for (let from = 0; ; from += 1000) {
        let query = client.from('zakat_document_versions').select('id,source_table,source_id,event,recorded_at,data')
        query = source ? query.eq('source_table', source.table).eq('source_id', source.id) : query.eq('person_id', personId).in('source_table', tables)
        const result = await query.order('id', { ascending: false }).range(from, from + 999)
        if (result.error) throw result.error
        rows.push(...(result.data as Version[]))
        if (result.data.length < 1000) {
          if (!rows.length) return rows
          const names = await client.rpc('zakat_version_actor_names', { p_version_ids: rows.map(row => row.id) })
          if (names.error) throw names.error
          const actors = new Map((names.data as { version_id: number; actor_name: string | null }[]).map(entry => [entry.version_id, entry.actor_name]))
          return rows.map(row => ({ ...row, actor_name: actors.get(row.id) ?? null }))
        }
      }
    },
  })
  if (import.meta.env.VITE_OFFLINE_MODE === 'true') return <section className="space-y-2"><h4 className="font-semibold">Versi catatan dan dokumen</h4><p className="text-sm text-muted-foreground">Versi perubahan tidak tersedia di mode demo; data demo hanya tersimpan sementara.</p></section>
  const visible = year ? data.filter(row => row.data.tahun_zakat_id === year) : data
  return <section className="space-y-2"><div className="flex items-center gap-2"><h4 className="font-semibold">Versi catatan dan dokumen</h4><Tooltip><TooltipTrigger asChild><button type="button" aria-label="Informasi versi catatan dan dokumen" className="rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Info className="h-4 w-4" /></button></TooltipTrigger><TooltipContent className="max-w-xs">Perubahan dan penghapusan dicatat sejak fitur versi diaktifkan. Riwayat sebelum itu tidak dapat direkonstruksi.</TooltipContent></Tooltip></div>
    {isLoading ? <p>Memuat versi...</p> : isError ? <div role="alert">Versi belum dapat dimuat. <Button variant="outline" onClick={() => void refetch()}>Coba lagi</Button></div> : !visible.length ? <p className="text-sm text-muted-foreground">Belum ada versi yang tercatat.</p> : <div className="space-y-4">{visible.map((row, index) => {
      const snapshot = row.data.identitas_snapshot as { nama?: string; alamat?: string } | null
      const context = row.data.konteks_zakat as { jumlah_jiwa?: number; cakupan?: string; anggota?: string[] } | null
      const amount = row.data.jumlah_uang_rp != null ? `Rp ${Number(row.data.jumlah_uang_rp).toLocaleString('id-ID')}` : row.data.jumlah_beras_kg != null ? `${Number(row.data.jumlah_beras_kg).toLocaleString('id-ID')} kg` : row.data.jumlah != null ? String(row.data.jumlah) : 'Nominal tidak tersedia'
      return <div key={row.id} className="space-y-4 text-sm">{(index === 0 || new Date(row.recorded_at).toLocaleDateString('id-ID') !== new Date(visible[index - 1].recorded_at).toLocaleDateString('id-ID')) && <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><span>{new Date(row.recorded_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</span><span className="h-px flex-1 bg-border" /></div>}<div className="flex gap-3"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-muted text-xs text-muted-foreground">{row.actor_name?.trim().split(/\s+/).slice(0, 2).map(part => part[0].toUpperCase()).join('') || '–'}</span><div className="min-w-0 space-y-1"><p className="text-xs text-muted-foreground"><span className="font-medium">{row.actor_name || 'Nama akun tidak tersedia'}</span> &middot; {new Date(row.recorded_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p><p className="font-medium">{labels[row.source_table]} &middot; {events[row.event]}</p><details><summary className="cursor-pointer text-xs text-primary">Lihat rincian</summary><div className="mt-2 space-y-1"><p>Referensi: {row.source_id}</p><p>Tanggal transaksi: {String(row.data.tanggal_bayar ?? row.data.tanggal_distribusi ?? row.data.tanggal ?? 'Tidak tersedia')} · {amount}</p><p>Jenis: {String(row.data.kategori ?? row.data.jenis_zakat ?? row.data.jenis_distribusi ?? 'tidak tersedia').replaceAll('_', ' ')} · Status sumber: {String(row.data.status ?? 'tidak tersedia')}</p><p>{snapshot ? `Identitas tercatat: ${snapshot.nama ?? 'Tidak tersedia'} · ${snapshot.alamat ?? 'Alamat tidak tersedia'}` : 'Identitas saat pencatatan tidak tersedia pada sumber ini.'}</p>{row.data.jumlah_jiwa != null && <p>Jumlah jiwa: {String(row.data.jumlah_jiwa)}</p>}{context && <p>Cakupan: {context.cakupan === 'keluarga' ? 'Keluarga' : 'Diri sendiri'} · {context.jumlah_jiwa} jiwa{context.anggota?.length ? ` · ${context.anggota.join(', ')}` : ''}</p>}{row.data.catatan != null && <p>Catatan: {String(row.data.catatan)}</p>}</div></details></div></div></div>
    })}</div>}
  </section>
}
