import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { contactError, contactRpc } from '@/hooks/useContacts'

type Issue = { id:string; kind:string; status:'open'|'resolved'; source:string; label:string; source_id:string|null; contact_id:string|null; other_contact_id:string|null; decision:string|null; reason:string|null; actor_id:string|null; decided_at:string|null }
const kinds:Record<string,string> = { identity:'Identitas belum dipetakan', program:'Hubungan program', account:'Hubungan akun', conflict:'Konflik identitas', duplicate:'Kandidat nama sama' }
const sources:Record<string,string> = { muzakki:'Muzakki lama', mustahik:'Mustahik', account:'Akun', contacts:'Kontak' }

export function ContactIssueQueue({ onBack }: { onBack:()=>void }) {
  const cache=useQueryClient()
  const [kind,setKind]=useState('all'); const [status,setStatus]=useState('open'); const [source,setSource]=useState('all'); const [page,setPage]=useState(1)
  const [target,setTarget]=useState<Issue|null>(null); const [reason,setReason]=useState(''); const [error,setError]=useState('')
  const request=useRef(crypto.randomUUID())
  const offline=import.meta.env.VITE_OFFLINE_MODE === 'true'
  const query=useQuery({queryKey:['contacts','issues',kind,status,source,page],enabled:!offline,queryFn:()=>contactRpc<{total:number;data:Issue[]}>('contact_issue_queue_v1',{p_kind:kind==='all'?null:kind,p_status:status==='all'?null:status,p_source:source==='all'?null:source,p_page:page,p_page_size:20})})
  const mutation=useMutation({mutationFn:()=>contactRpc('contact_distinct_decide_v1',{p_request:request.current,p_first:target!.contact_id,p_second:target!.other_contact_id,p_reason:reason.trim()}),onSuccess:async()=>{setTarget(null);setReason('');await cache.invalidateQueries({queryKey:['contacts','issues']})},onError:err=>{setError(contactError(err));void query.refetch()}})
  const change=(fn:(value:string)=>void)=>(value:string)=>{fn(value);setPage(1)}
  return <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-semibold">Antrean pemeriksaan</h2><p className="text-sm text-muted-foreground">Periksa sumber dan identitas sebelum mengambil keputusan. Nama sama belum tentu orang yang sama.</p></div><Button variant="outline" onClick={onBack}>Kembali ke Kontak</Button></div>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="text-sm font-medium">Jenis masalah<Select value={kind} onValueChange={change(setKind)}><SelectTrigger aria-label="Jenis masalah"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Semua jenis</SelectItem>{Object.entries(kinds).map(([value,label])=><SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></label>
      <label className="text-sm font-medium">Status<Select value={status} onValueChange={change(setStatus)}><SelectTrigger aria-label="Status masalah"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Perlu ditinjau</SelectItem><SelectItem value="resolved">Sudah ditinjau</SelectItem><SelectItem value="all">Semua status</SelectItem></SelectContent></Select></label>
      <label className="text-sm font-medium">Sumber<Select value={source} onValueChange={change(setSource)}><SelectTrigger aria-label="Sumber masalah"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Semua sumber</SelectItem>{Object.entries(sources).map(([value,label])=><SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></label>
    </div>
    {offline?<p>Antrean pemeriksaan tersedia saat aplikasi terhubung ke server.</p>:query.isLoading?<p>Memuat antrean...</p>:query.isError?<p role="alert">{contactError(query.error)} <Button variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>:<div className="space-y-2">{query.data?.data.length?query.data.data.map(item=><article key={item.id} className="space-y-2 rounded-md border p-3 text-sm"><strong>{item.label}</strong><p>{kinds[item.kind]} · {sources[item.source]} · {item.status==='open'?'Perlu ditinjau':'Sudah ditinjau'}</p><p className="break-all text-muted-foreground">ID sumber: {item.source_id || 'Tidak tersedia'}{item.other_contact_id && ` · Kontak pembanding: ${item.other_contact_id}`}</p>{item.decision?<p className="break-all">Keputusan: {item.decision==='distinct'?'Individu berbeda':item.decision} · Alasan: {item.reason || 'Tidak tersedia'} · Pelaku: {item.actor_id || 'Tidak tersedia'} · {item.decided_at?new Date(item.decided_at).toLocaleString('id-ID'):'Waktu tidak tersedia'}</p>:item.reason&&<p className="break-all">Keterangan: {item.reason}</p>}<div className="flex flex-wrap gap-2">
      {item.source==='muzakki'&&item.source_id&&item.status==='open'&&<Button asChild size="sm" variant="outline"><Link to={`/data-master/kontak?review=1&source=${encodeURIComponent(item.source_id)}`}>Tinjau sumber</Link></Button>}
      {item.source==='mustahik'&&<Button asChild size="sm" variant="outline"><Link to="/data-master/mustahik" state={{masterMustahikContext:{search:item.label,status:'semua',page:1},reviewMustahikId:item.source_id}}>Buka mustahik</Link></Button>}
      {item.source==='account'&&item.source_id&&<Button asChild size="sm" variant="outline"><Link to={`/data-master/pengguna?tab=account-review&account=${encodeURIComponent(item.source_id)}`}>Tinjau akun</Link></Button>}
      {item.contact_id&&<Button asChild size="sm" variant="outline"><Link to={`/data-master/kontak?contact=${encodeURIComponent(item.contact_id)}`}>Buka Kontak</Link></Button>}
      {item.other_contact_id&&<Button asChild size="sm" variant="outline"><Link to={`/data-master/kontak?contact=${encodeURIComponent(item.other_contact_id)}`}>Buka pembanding</Link></Button>}
      {item.kind==='duplicate'&&item.status==='open'&&<Button size="sm" onClick={()=>{setTarget(item);setReason('');setError('');request.current=crypto.randomUUID()}}>Tandai individu berbeda</Button>}
    </div></article>):<p>Tidak ada masalah pada filter ini.</p>}</div>}
    <div className="flex items-center gap-2"><Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>Sebelumnya</Button><span>Hal. {page} · {query.data?.total ?? 0} hasil</span><Button variant="outline" disabled={page*20 >= (query.data?.total ?? 0)} onClick={()=>setPage(page+1)}>Berikutnya</Button></div>
    <Dialog open={!!target} onOpenChange={open=>{if(!open&&!mutation.isPending)setTarget(null)}}><DialogContent><DialogHeader><DialogTitle>Konfirmasi individu berbeda</DialogTitle><DialogDescription>Pastikan kedua Kontak adalah orang yang berbeda. Keputusan dan alasannya akan dicatat.</DialogDescription></DialogHeader><p className="break-all text-sm">{target?.label} · {target?.contact_id} · {target?.other_contact_id}</p><label className="text-sm font-medium" htmlFor="distinct-reason">Alasan keputusan *</label><Input id="distinct-reason" value={reason} onChange={event=>{setReason(event.target.value);request.current=crypto.randomUUID()}} disabled={mutation.isPending}/>{error&&<p role="alert" className="text-destructive">{error}</p>}<DialogFooter><Button variant="outline" onClick={()=>setTarget(null)} disabled={mutation.isPending}>Batal</Button><Button disabled={!reason.trim()||mutation.isPending} onClick={()=>mutation.mutate()}>Simpan keputusan</Button></DialogFooter></DialogContent></Dialog>
  </div>
}
