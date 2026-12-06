import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { contactError, contactRpc } from '@/hooks/useContacts'

type Right = { id:string; event_name:string; event_date:string; category:'mustahik'|'pengurban'; mustahik_id:string|null; default_quota:number; approved_quota:number; paid_share_ids:string[]; decision_note:string|null }
type Coupon = { id:string; event_name:string; event_date:string; coupon_number:string; status:string; expires_at:string; redeemed_at:string|null; redeemed_by:string|null; recipient_type:string; recipient_id:string; qurban_share_id:string|null; entitlement_id:string|null; mapping_status:string }
type History = { rights_total:number; coupons_total:number; rights:Right[]; coupons:Coupon[] }

export function ContactQurbanDistributionHistory({ id }: { id:string }) {
 const [page,setPage]=useState(1)
 const [viewedAt]=useState(()=>Date.now())
 const offline=import.meta.env.VITE_OFFLINE_MODE==='true'
 const query=useQuery({queryKey:['contacts','qurban-history',id,'distribution',page],enabled:!offline,queryFn:()=>contactRpc<History>('contact_qurban_distribution_history_v1',{p_contact:id,p_page:page,p_page_size:20})})
 return <section className="space-y-3"><h4 className="font-semibold">Hak dan distribusi Qurban</h4>
  <p className="text-sm text-muted-foreground">Hak, kupon distribusi, dan bukti share ditampilkan terpisah. Sumber lama yang belum dipetakan tetap memerlukan peninjauan.</p>
  {offline?<p>Riwayat distribusi tersedia saat terhubung ke server.</p>:query.isLoading?<p>Memuat riwayat distribusi...</p>:query.isError?<p role="alert">{contactError(query.error)} <Button variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>:<>
   <h5 className="text-sm font-medium">Hak penerima</h5>
   {query.data?.rights?.length?<ul className="space-y-2">{query.data.rights.map(right=><li key={right.id} className="rounded border p-3 text-sm"><strong>{right.event_name}</strong> · {right.event_date} · {right.category==='mustahik'?'Mustahik':'Pengurban'}<p>Kuota disetujui {right.approved_quota} · jumlah awal {right.default_quota}{right.decision_note && ` · Keputusan: ${right.decision_note}`}</p><p className="break-all text-muted-foreground">Hak: {right.id}{right.mustahik_id && ` · Sumber mustahik: ${right.mustahik_id}`}{right.paid_share_ids.length>0 && ` · Share lunas: ${right.paid_share_ids.join(', ')}`}</p></li>)}</ul>:<p className="text-sm text-muted-foreground">Tidak ada hak pada halaman ini.</p>}
   <h5 className="text-sm font-medium">Kupon dan bukti share</h5>
   {query.data?.coupons?.length?<ul className="space-y-2">{query.data.coupons.map(c=><li key={c.id} className="rounded border p-3 text-sm"><strong>{c.event_name}</strong> · {c.event_date} · {c.qurban_share_id?'Bukti share':'Kupon distribusi'} · {c.coupon_number}<p>{c.status==='redeemed'?'Ditebus':c.status==='cancelled'?'Dibatalkan':new Date(c.expires_at).getTime()<=viewedAt?'Kedaluwarsa':'Aktif'}{c.redeemed_at && ` · ${new Date(c.redeemed_at).toLocaleString('id-ID')}`}{c.redeemed_by && ` · Petugas ${c.redeemed_by}`}{c.mapping_status==='legacy_review' && ' · Sumber lama perlu ditinjau'}{c.mapping_status==='historical' && ' · Riwayat penerima sebelum koreksi; bukan pemilik saat ini'}</p><p className="break-all text-muted-foreground">Kupon: {c.id} · Sumber {c.recipient_type}: {c.recipient_id}{c.entitlement_id && ` · Hak saat ini: ${c.entitlement_id}`}{c.qurban_share_id && ` · Share: ${c.qurban_share_id}`}</p></li>)}</ul>:<p className="text-sm text-muted-foreground">Tidak ada kupon pada halaman ini.</p>}
   <div className="flex items-center gap-2"><Button variant="outline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Sebelumnya</Button><span>Hal. {page} · {query.data?.rights_total ?? 0} hak · {query.data?.coupons_total ?? 0} kupon/bukti</span><Button variant="outline" disabled={page*20>=Math.max(query.data?.rights_total ?? 0,query.data?.coupons_total ?? 0)} onClick={()=>setPage(p=>p+1)}>Berikutnya</Button></div>
  </>}
 </section>
}
