import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { contactRpc } from '@/hooks/useContacts'

type Summary = { authorized_individuals:number; rights_count:number; approved_quota:number; issued_individuals:number; distribution_issued:number; distribution_active:number; distribution_expired:number; distribution_redeemed:number; distribution_cancelled:number; unmapped_distribution:number; share_proofs:number; share_redeemed_review:number }
export function QurbanDistributionSummary({eventId}:{eventId:string|null}) {
 const query=useQuery({queryKey:['qurban-dashboard','distribution',eventId],queryFn:()=>contactRpc<Summary>('qurban_distribution_summary_v1',{p_event:eventId})})
 if(query.isLoading)return <p>Memuat rekap distribusi...</p>
 if(query.isError)return <p role="alert">Rekap distribusi belum dapat dimuat. <Button variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>
 if(!query.data)return null
 const s=query.data
 return <section className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">Rekonsiliasi distribusi</h3>
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
   <p><strong>{s.authorized_individuals}</strong> individu memiliki hak · {s.rights_count} hak</p>
   <p><strong>{s.approved_quota}</strong> kupon disetujui</p>
   <p><strong>{s.issued_individuals}</strong> individu memiliki kupon aktif atau ditebus</p>
   <p><strong>{s.distribution_issued}</strong> kupon distribusi tercatat</p>
  </div>
  <p className="text-sm">{s.distribution_active} aktif · {s.distribution_redeemed} ditebus · {s.distribution_cancelled} dibatalkan · {s.distribution_expired} kedaluwarsa</p>
  <p className="text-sm text-muted-foreground">{s.unmapped_distribution} kupon distribusi belum lengkap pemetaannya · {s.share_proofs} bukti share dicatat terpisah{s.share_redeemed_review>0 && ` · ${s.share_redeemed_review} bukti share pernah ditebus dan perlu rekonsiliasi`}.</p>
  <p className="text-xs text-muted-foreground">Jumlah individu dihitung unik pada cakupan kegiatan yang dipilih. Jumlah hak dan kuota mencerminkan keputusan pengurus per kegiatan dan kategori.</p>
 </section>
}
