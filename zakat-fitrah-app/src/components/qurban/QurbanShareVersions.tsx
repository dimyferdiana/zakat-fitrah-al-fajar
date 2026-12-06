import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Version = { id: number; event: string; recorded_at: string; data: { identitas_snapshot?: { nama?: string } | null; nominal?: number; status_pembayaran?: string; payment_note?: string | null } }
export function QurbanShareVersions({ shareId }: { shareId: string }) {
 const query=useQuery({ queryKey:['qurban-share-versions',shareId], queryFn:async()=>{ const { data,error }=await (supabase as unknown as SupabaseClient).from('qurban_share_versions').select('id,event,recorded_at,data').eq('share_id',shareId).order('id',{ascending:false}); if(error) throw error; return data as Version[] } })
 return <details className="text-xs"><summary>Riwayat perubahan share</summary>{query.isLoading ? <p>Memuat...</p> : query.isError ? <p role="alert">Riwayat belum tersedia. <Button type="button" variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p> : query.data?.length ? query.data.map(item=><p key={item.id}>{new Date(item.recorded_at).toLocaleString('id-ID')} · {item.event} · {item.data.identitas_snapshot?.nama ?? 'Identitas historis tidak tersedia'} · Rp {Number(item.data.nominal ?? 0).toLocaleString('id-ID')} · {item.data.status_pembayaran ?? 'status tidak tersedia'}{item.data.payment_note ? ` · ${item.data.payment_note}` : ''}</p>) : <p>Belum ada versi; kondisi sebelum fitur ini tidak dapat direkonstruksi.</p>}</details>
}
