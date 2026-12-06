import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { contactError, contactRpc } from '@/hooks/useContacts'
import { ContactQurbanDistributionHistory } from './ContactQurbanDistributionHistory'

type Coupon = { id:string; number:string; status:string; expires_at:string; redeemed_at:string|null }
type Share = { id:string; event_id:string; event_name:string; event_date:string; animal_id:string; animal_number:string; animal_kind:string; slot:number; nominal:number; payment_status:string; identity_snapshot:{nama?:string}|null; source_name:string|null; registration_id:string|null; participant_id:string|null; source_person_id:string; coupons:Coupon[] }
type History = { total:number; shares:Share[] }

export function ContactQurbanHistory({ id }: { id:string }) {
 const [page,setPage]=useState(1)
 const offline=import.meta.env.VITE_OFFLINE_MODE==='true'
 const query=useQuery({queryKey:['contacts','qurban-history',id,page],enabled:!offline,queryFn:()=>contactRpc<History>('contact_profile_qurban_v1',{p_id:id,p_page:page,p_page_size:20})})
 return <section id="kontak-riwayat-qurban" className="scroll-mt-4 space-y-3"><h3 className="text-lg font-semibold">Riwayat Qurban</h3>
  <p className="text-sm text-muted-foreground">Hanya share yang telah dihubungkan ke Kontak ini yang ditampilkan. Registrasi lama dan share hasil konversinya menggunakan satu catatan partisipasi.</p>
  {offline?<p>Riwayat Qurban tersedia saat terhubung ke server.</p>:query.isLoading?<p>Memuat riwayat...</p>:query.isError?<p role="alert">{contactError(query.error)} <Button variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>:<>
   {query.data?.shares.length?<ul className="space-y-2">{query.data.shares.map(share=><li key={share.id} className="rounded border p-3 text-sm">
    <strong>{share.event_name}</strong> · {share.event_date} · {share.animal_kind} {share.animal_number} · slot {share.slot}
    <p>Nominal {new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(share.nominal))} · {share.payment_status==='lunas'?'Lunas':'Belum bayar'}</p>
    <p>{share.identity_snapshot?.nama ? `Identitas saat dicatat: ${share.identity_snapshot.nama}` : 'Identitas saat pencatatan tidak tersedia'}{share.source_name && ` · Nama sumber lama: ${share.source_name}`}</p>
    <p className="break-all text-muted-foreground">Share: {share.id} · Sumber individu: {share.source_person_id}{share.registration_id && ` · Registrasi: ${share.registration_id}`}{share.participant_id && ` · Peserta sumber: ${share.participant_id}`}</p>
    {share.coupons.length?<ul>{share.coupons.map(c=><li key={c.id}>Kupon {c.number} · {c.status==='redeemed'?'Ditebus':c.status==='cancelled'?'Dibatalkan':new Date(c.expires_at).getTime()<Date.now()?'Kedaluwarsa':'Aktif'}{c.redeemed_at && ` · ${new Date(c.redeemed_at).toLocaleString('id-ID')}`}</li>)}</ul>:<p>Belum ada kupon terkait share.</p>}
   </li>)}</ul>:<p className="text-sm text-muted-foreground">Belum ada partisipasi yang terhubung.</p>}
   <div className="flex items-center gap-2"><Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>Sebelumnya</Button><span>Hal. {page} · {query.data?.total ?? 0} share</span><Button variant="outline" disabled={page*20 >= (query.data?.total ?? 0)} onClick={()=>setPage(page+1)}>Berikutnya</Button></div>
  </>}
  <ContactQurbanDistributionHistory id={id} />
 </section>
}
