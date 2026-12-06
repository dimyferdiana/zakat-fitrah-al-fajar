import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { contactRpc, type ContactSummary } from '@/hooks/useContacts'
import { isDefinitiveFailure } from '@/lib/requestFailure'
import { useAuth } from '@/lib/auth'

type Share = { id:string; version:string; muzakki_id:string; source_name:string; source_kind:string; source_verified:boolean; source_active:boolean; mapping_status:string; mapped_contact_id:string|null; animal_number:string; animal_kind:string; event_name:string; slot:number; nominal:number; payment_status:string; registration_id:string|null; participant_id:string|null }
type Request = { p_request:string; p_share:string; p_expected:string; p_contact:string; p_reason:string }

function ReviewShare({ share }: { share:Share }) {
 const { user }=useAuth(); const cache=useQueryClient(); const key=`qurban:unlinked-review:${user?.id}:${share.id}`
 const [pending,setPending]=useState<Request|null>(()=>{try {const raw=sessionStorage.getItem(key);return raw?JSON.parse(raw) as Request:null}catch{return null}})
 const [contact,setContact]=useState<Pick<ContactSummary,'id'|'full_name'>|null>(pending ? {id:pending.p_contact,full_name:'Kontak pada permintaan tersimpan'} : null)
 const [reason,setReason]=useState(pending?.p_reason ?? ''); const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false)
 const submit=async()=>{
  const entry:Request|null=pending ?? (contact ? {p_request:crypto.randomUUID(),p_share:share.id,p_expected:share.version,p_contact:contact.id,p_reason:reason.trim()} : null)
  if(!entry || entry.p_reason.length<3){setMessage('Pilih Kontak yang telah diverifikasi dan isi alasan minimal tiga karakter.');return}
  try {sessionStorage.setItem(key,JSON.stringify(entry))} catch {setMessage('Penyimpanan pemulihan browser tidak tersedia.');return}
  setPending(entry);setBusy(true);setMessage('')
  try {await contactRpc('qurban_link_unlinked_share_v1',entry);sessionStorage.removeItem(key);setPending(null);await Promise.all([cache.invalidateQueries({queryKey:['qurban-unlinked-shares']}),cache.invalidateQueries({queryKey:['qurban-legacy-queue']}),cache.invalidateQueries({queryKey:['qurban-shares']}),cache.invalidateQueries({queryKey:['qurban-shares-flat']}),cache.invalidateQueries({queryKey:['qurban-dashboard']}),cache.invalidateQueries({queryKey:['contacts','qurban-history']})])}
  catch(e){const m=e instanceof Error?e.message:'';if(isDefinitiveFailure(e)){sessionStorage.removeItem(key);setPending(null);setMessage(m.includes('QURBAN_SOURCE_REVIEW_REQUIRED')?'Sumber muzakki belum terhubung ke Kontak ini. Tinjau sumbernya di Data Master Kontak; rumah tangga tidak otomatis dianggap individu.':m.includes('SOURCE_CHANGED')?'Share berubah. Muat ulang daftar sebelum meninjau.':`Peninjauan belum tersimpan: ${m}`)}else setMessage('Hasil belum pasti. Coba lagi dengan permintaan yang sama.')}
  finally{setBusy(false)}
 }
 return <div className="rounded border p-3 space-y-2"><p><strong>{share.source_name}</strong> · sumber {share.muzakki_id} · {share.source_kind} · {share.source_verified?'identitas terverifikasi':'belum terverifikasi'} · {share.source_active?'aktif':'nonaktif'}</p>
  <p className="text-sm">{share.event_name} · {share.animal_number} ({share.animal_kind}) · slot {share.slot} · Rp {Number(share.nominal).toLocaleString('id-ID')} · {share.payment_status}</p>
  <p className="text-sm">Share {share.id} · {share.participant_id ? `peserta sumber ${share.participant_id}, registrasi ${share.registration_id}` : 'belum ada referensi peserta registrasi lama'} · status pemetaan: {share.mapping_status}{share.mapped_contact_id ? ` · Kontak ${share.mapped_contact_id}` : ''}</p>
  <p className="text-sm">Tinjau sumber muzakki di Data Master Kontak terlebih dahulu. Pilih Kontak yang sama setelah identitas individu terverifikasi; nama bebas atau rumah tangga tetap dalam peninjauan.</p>
  <ContactPicker disabled={!!pending || busy} label="Pilih Kontak terverifikasi" onSelect={setContact} /> {contact && <span className="text-sm">{contact.full_name} · {contact.id}</span>}
  <Label>Alasan peninjauan<Input value={reason} disabled={!!pending || busy} onChange={e=>setReason(e.target.value)} /></Label>
  {message && <p role="status">{message}</p>}<Button type="button" disabled={busy} onClick={()=>void submit()}>{busy?'Menyimpan...':pending?'Coba lagi':'Hubungkan share'}</Button>
 </div>
}

export function QurbanUnlinkedShares() {
 const [page,setPage]=useState(1)
 const query=useQuery({queryKey:['qurban-unlinked-shares',page],queryFn:()=>contactRpc<{total:number;data:Share[]}>('qurban_unlinked_shares_v1',{p_page:page,p_page_size:10})})
 return <section className="space-y-3"><h3 className="font-semibold">Share yang belum terhubung ke Kontak</h3>
  <p className="text-sm">Daftar ini juga mencakup share tanpa pasangan registrasi lama. Hubungan sumber dan nominal tidak diubah hanya berdasarkan kemiripan nama.</p>
  {query.isLoading?<p>Memuat share...</p>:query.isError?<p role="alert">Share belum dapat dimuat. <Button type="button" variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>:query.data?.data.length?query.data.data.map(share=><ReviewShare key={share.id} share={share}/>):<p>Tidak ada share yang belum terhubung pada halaman ini.</p>}
  <div className="flex gap-2"><Button type="button" variant="outline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Sebelumnya</Button><span>Hal. {page} · {query.data?.total ?? 0} share</span><Button type="button" variant="outline" disabled={page*10 >= (query.data?.total ?? 0)} onClick={()=>setPage(p=>p+1)}>Berikutnya</Button></div>
 </section>
}
