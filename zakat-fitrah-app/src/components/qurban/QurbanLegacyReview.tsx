import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { contactRpc, type ContactSummary } from '@/hooks/useContacts'
import { useQurbanShareList } from '@/hooks/useQurbanShares'
import { supabase } from '@/lib/supabase'
import { isDefinitiveFailure } from '@/lib/requestFailure'
import { useAuth } from '@/lib/auth'
import { QurbanUnlinkedShares } from '@/components/qurban/QurbanUnlinkedShares'

type Participant = { id:string; nama:string; urutan:number; version:string; share_id:string|null; contact_id:string|null }
type Registration = { id:string; no_qurban:string; nama:string; alamat:string; tanggal:string; jenis:string; nominal:number; biaya_perawatan:number|null; sumber_hewan:string; status:string; version:string; animal_id:string|null; participants:Participant[] }
type Review = { p_request:string; p_registration:string; p_registration_version:string; p_animal:string; p_participant:string|null; p_participant_version:string|null; p_share:string|null; p_contact:string|null; p_reason:string }

function ReviewRegistration({ registration, onSaved }: { registration:Registration; onSaved:()=>void }) {
 const { user }=useAuth(); const key=`qurban:legacy-review:${user?.id}:${registration.id}`
 const [pending,setPending]=useState<Review|null>(()=>{ try { const value=sessionStorage.getItem(key); return value ? JSON.parse(value) as Review : null } catch { return null } })
 const [search,setSearch]=useState(''); const [animal,setAnimal]=useState(pending?.p_animal ?? registration.animal_id ?? '')
 const [participant,setParticipant]=useState(pending?.p_participant ?? ''); const [share,setShare]=useState(pending?.p_share ?? '')
 const [contact,setContact]=useState<Pick<ContactSummary,'id'|'full_name'> | null>(pending?.p_contact ? {id:pending.p_contact,full_name:'Kontak pada permintaan tersimpan'} : null)
 const [reason,setReason]=useState(pending?.p_reason ?? ''); const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false)
 const animals=useQuery({ queryKey:['qurban-legacy-animals',search], queryFn:async()=>{ let q=supabase.from('qurban_animals').select('id,nomor,jenis,event_id').order('nomor').limit(50); if(search.trim()) q=q.ilike('nomor',`%${search.trim()}%`); const {data,error}=await q; if(error) throw error; return data } })
 const shares=useQurbanShareList(animal || null); const selected=registration.participants.find(p=>p.id===participant)
 const animalDetails=useQuery({queryKey:['qurban-legacy-animal',animal],enabled:!!animal,queryFn:async()=>{const {data,error}=await supabase.from('qurban_animals').select('id,nomor,jenis,event_id,harga,biaya_perawatan,sumber_hewan,qurban_events(nama,tanggal)').eq('id',animal).single();if(error) throw error;return data}})
 const save=async()=>{
  const entry:Review=pending ?? {p_request:crypto.randomUUID(),p_registration:registration.id,p_registration_version:registration.version,p_animal:animal,p_participant:participant || null,p_participant_version:selected?.version ?? null,p_share:participant ? share || null : null,p_contact:participant ? contact?.id ?? null : null,p_reason:reason.trim()}
  if(!entry.p_animal || entry.p_reason.length<3 || (entry.p_participant && !entry.p_share)) {setMessage('Pilih hewan, share jika meninjau peserta, dan isi alasan minimal tiga karakter.');return}
  try {sessionStorage.setItem(key,JSON.stringify(entry))} catch {setMessage('Penyimpanan pemulihan browser tidak tersedia.');return}
  setPending(entry);setBusy(true);setMessage('')
  try {await contactRpc('qurban_legacy_review_v1',entry);sessionStorage.removeItem(key);setPending(null);setMessage('Pemetaan tersimpan.');onSaved()}
  catch(e){const m=e instanceof Error?e.message:'';if(isDefinitiveFailure(e)){sessionStorage.removeItem(key);setPending(null);setMessage(m.includes('QURBAN_SOURCE_REVIEW_REQUIRED')?'Identitas sumber muzakki belum terhubung ke Kontak tersebut. Tinjau sumber di Data Master Kontak terlebih dahulu.':m.includes('SOURCE_CHANGED')?'Sumber berubah; tutup dan buka ulang peninjauan.':`Pemetaan belum tersimpan: ${m}`)}else setMessage('Hasil belum pasti. Coba lagi dengan permintaan yang sama.')}
  finally{setBusy(false)}
 }
 return <div className="space-y-3 border rounded p-3"><p><strong>{registration.no_qurban}</strong> · {registration.nama} · {registration.alamat} · {registration.tanggal} · {registration.jenis} · {registration.sumber_hewan} · nominal Rp {Number(registration.nominal).toLocaleString('id-ID')} · biaya perawatan {registration.biaya_perawatan == null ? 'tidak dicatat' : `Rp ${Number(registration.biaya_perawatan).toLocaleString('id-ID')}`} · {registration.status}</p>
  <p className="text-sm">Cocokkan sumber dengan hewan dan share menggunakan bukti operasional. Nama sama saja tidak cukup. Identitas yang belum terverifikasi dapat dibiarkan kosong.</p>
  <Label>Filter nomor hewan<Input value={search} disabled={!!pending || !!registration.animal_id} onChange={e=>setSearch(e.target.value)} /></Label>
  {registration.animal_id ? <p className="text-sm">Hewan terhubung: {registration.animal_id}</p> : <Select value={animal} disabled={!!pending || animals.isLoading} onValueChange={v=>{setAnimal(v);setShare('')}}><SelectTrigger><SelectValue placeholder="Pilih hewan yang telah diverifikasi" /></SelectTrigger><SelectContent>{animals.data?.map(a=><SelectItem key={a.id} value={a.id}>{a.nomor} · {a.jenis} · event {a.event_id}</SelectItem>)}</SelectContent></Select>}
  {animals.isError && <p role="alert">Daftar hewan tidak dapat dimuat.</p>}
  {animalDetails.data && <div className="text-sm rounded border p-2"><p>Hewan tujuan: {animalDetails.data.nomor} · {animalDetails.data.jenis} · {animalDetails.data.sumber_hewan} · event {animalDetails.data.qurban_events?.nama ?? animalDetails.data.event_id} ({animalDetails.data.qurban_events?.tanggal ?? 'tanggal tidak tersedia'})</p><p>Harga Rp {Number(animalDetails.data.harga).toLocaleString('id-ID')} · biaya perawatan {animalDetails.data.biaya_perawatan == null ? 'tidak dicatat' : `Rp ${Number(animalDetails.data.biaya_perawatan).toLocaleString('id-ID')}`} · {shares.data?.length ?? 0} share · total nominal share Rp {Number((shares.data ?? []).reduce((sum,s)=>sum+s.nominal,0)).toLocaleString('id-ID')} · {(shares.data ?? []).filter(s=>s.status_pembayaran==='lunas').length} lunas</p><p>Bandingkan dengan sumber di atas; selisih tidak diubah otomatis.</p></div>}
  <Label>Peserta sumber (opsional)</Label><Select value={participant || 'registration-only'} disabled={!!pending} onValueChange={v=>{setParticipant(v==='registration-only'?'':v);setShare('');setContact(null)}}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="registration-only">Hanya tautkan registrasi dan hewan</SelectItem>{registration.participants.map(p=><SelectItem key={p.id} value={p.id}>{p.urutan}. {p.nama}{p.share_id ? ' · ditinjau' : ''}{p.contact_id ? ' · Kontak terhubung' : ''}</SelectItem>)}</SelectContent></Select>
  {selected && <><Label>Share hasil konversi</Label><Select value={share} disabled={!!pending} onValueChange={setShare}><SelectTrigger><SelectValue placeholder="Pilih share yang telah diverifikasi" /></SelectTrigger><SelectContent>{shares.data?.map(s=><SelectItem key={s.id} value={s.id}>Slot {s.urutan} · {s.muzakki.nama_kk} · sumber {s.muzakki.id} · share {s.id}</SelectItem>)}</SelectContent></Select>
   <p className="text-sm">Kontak opsional; sumber muzakki share harus lebih dahulu ditinjau dan dihubungkan ke Kontak yang sama pada Data Master Kontak.</p><ContactPicker disabled={!!pending} label="Pilih Kontak terverifikasi" onSelect={setContact} /> {contact && <span className="text-sm">{contact.full_name} · {contact.id}</span>}</>}
  <Label>Alasan peninjauan<Input value={reason} disabled={!!pending} onChange={e=>setReason(e.target.value)} /></Label>
  {message && <p role="status" className="text-sm">{message}</p>}<Button type="button" disabled={busy} onClick={()=>void save()}>{busy?'Menyimpan...':pending?'Coba lagi':'Simpan hasil peninjauan'}</Button>
 </div>
}
export function QurbanLegacyReview({ open,onClose }: {open:boolean;onClose:()=>void}) {
 const [page,setPage]=useState(1); const cache=useQueryClient()
 const queue=useQuery({queryKey:['qurban-legacy-queue',page],enabled:open,queryFn:()=>contactRpc<{total:number;data:Registration[]}>('qurban_legacy_queue_v1',{p_page:page,p_page_size:10})})
 return <Dialog open={open} onOpenChange={v=>{if(!v)onClose()}}><DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Peninjauan registrasi Qurban lama</DialogTitle></DialogHeader>
  <p className="text-sm">Pemetaan memerlukan pemeriksaan petugas. Sumber lama tidak diubah atau digabung berdasarkan nama.</p>
  {queue.isLoading?<p>Memuat...</p>:queue.isError?<p role="alert">Sumber lama belum dapat dimuat. <Button type="button" onClick={()=>void queue.refetch()}>Coba lagi</Button></p>:queue.data?.data.length?queue.data.data.map(reg=><ReviewRegistration key={reg.id} registration={reg} onSaved={()=>{void queue.refetch();void cache.invalidateQueries({queryKey:['qurban-shares']});void cache.invalidateQueries({queryKey:['qurban-shares-flat']});void cache.invalidateQueries({queryKey:['qurban-dashboard']});void cache.invalidateQueries({queryKey:['contacts','qurban-history']})}} />):<p>Tidak ada registrasi lama.</p>}
  <div className="flex gap-2"><Button type="button" variant="outline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Sebelumnya</Button><span>Hal. {page}</span><Button type="button" variant="outline" disabled={page*10 >= (queue.data?.total ?? 0)} onClick={()=>setPage(p=>p+1)}>Berikutnya</Button></div>
  <QurbanUnlinkedShares />
 </DialogContent></Dialog>
}
