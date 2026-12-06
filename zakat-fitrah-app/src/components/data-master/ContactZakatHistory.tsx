import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { contactError, contactRpc } from '@/hooks/useContacts'
import { useAuth } from '@/lib/auth'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SourceCorrection } from '@/components/data-master/SourceCorrection'

type Profile = { total:number; sources:{id:string;source_id:string;source_kind:string;status:string;household_member:boolean}[]; programs:{kind:string;id:string;status:string;mapping:string}[]; transactions:{id:string;kind:string;tanggal:string|null;tahun_hijriah:string|null;tahun_masehi:number|null;jenis:string|null;uang:string|null;beras:string|null;status:string|null;source_id:string;legacy_identity:boolean;identitas_snapshot:{nama?:string}|null}[] }
const labels:Record<string,string>={pembayaran:'Pembayaran zakat',pemasukan_uang:'Pemasukan uang',pemasukan_beras:'Pemasukan beras',distribusi:'Distribusi'}
export function ContactZakatHistory({id, view}:{id:string; view?: 'program' | 'transaksi'}) {
  const [page,setPage]=useState(1)
  const [correction,setCorrection]=useState<string|null>(null)
  const {hasRole}=useAuth()
  const offline=import.meta.env.VITE_OFFLINE_MODE==='true'
  const query=useQuery({queryKey:['contacts','zakat-profile',id,page],enabled:!offline,queryFn:()=>contactRpc<Profile>('contact_profile_zakat_v1',{p_id:id,p_page:page,p_page_size:20})})
  return <section id="kontak-riwayat-zakat" className="scroll-mt-4 space-y-3"><h3 className="text-lg font-semibold">Program dan riwayat Zakat</h3>
    {offline?<p>Riwayat lintas periode tersedia saat terhubung ke server.</p>:query.isLoading?<p>Memuat riwayat...</p>:query.isError?<p role="alert">{contactError(query.error)} <Button variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>:<>
      {view !== 'transaksi' && <><div id="kontak-program-zakat" className="scroll-mt-4 rounded-md border p-3 text-sm"><h4 className="font-semibold">Hubungan program</h4>{query.data?.programs.length?<ul>{query.data.programs.map(p=><li key={`${p.kind}:${p.id}`} className="break-all">{p.kind} · {p.status==='active'?'Aktif':p.status==='historical'?'Sumber lama':'Nonaktif'} · {p.mapping==='linked'?'Terhubung':'Perlu keputusan pemetaan'} · {p.id}</li>)}</ul>:<p>Belum ada hubungan program yang tercatat.</p>}</div>
      <div className="rounded-md border p-3 text-sm"><h4 className="font-semibold">Sumber identitas</h4>{query.data?.sources.length?<ul>{query.data.sources.map(s=><li key={`${s.id}:${s.household_member}`} className="break-all">{s.household_member?'Anggota sumber rumah tangga':'Sumber muzakki'} · {s.status==='linked'?'Terhubung':'Perlu keputusan'} · {s.source_id}{s.household_member&&' · Transaksi rumah tangga tidak otomatis menjadi transaksi anggota'}{!s.household_member&&s.status==='linked'&&hasRole(['admin'])&&<Button variant="outline" size="sm" className="ml-2" onClick={()=>setCorrection(s.source_id)}>Koreksi sumber</Button>}</li>)}</ul>:<p>Belum ada sumber lama yang terhubung.</p>}</div>
      </>}
      {view !== 'program' && <><div id="kontak-transaksi-zakat" className="scroll-mt-4"><h4 className="font-semibold">Transaksi lintas periode</h4><p className="text-sm text-muted-foreground">Identitas yang tidak direkam saat transaksi ditandai sebagai sumber lama. Riwayat rumah tangga yang belum dipetakan tidak otomatis dimasukkan.</p></div>
      {query.data?.transactions.length?<ul className="space-y-2">{query.data.transactions.map(item=><li key={`${item.kind}:${item.id}`} className="rounded-md border p-3 text-sm"><strong>{labels[item.kind] || item.kind}</strong> · {item.tahun_hijriah || 'Tahun tidak tersedia'}{item.tahun_masehi?` (${item.tahun_masehi})`:''} · {item.tanggal || 'Tanggal tidak tersedia'}<p>{item.jenis || 'Jenis tidak tersedia'}{item.uang!=null&&` · ${new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(item.uang))}`}{item.beras!=null&&` · ${Number(item.beras).toLocaleString('id-ID')} kg`}{item.status&&` · ${item.status}`}</p><p>{item.legacy_identity?'Sumber lama: identitas saat transaksi tidak tersedia':`Identitas tercatat: ${item.identitas_snapshot?.nama || 'tidak tersedia'}`}</p><p className="break-all text-muted-foreground">ID transaksi: {item.id} · Sumber: {item.source_id}</p></li>)}</ul>:<p className="text-sm text-muted-foreground">Belum ada transaksi pada hubungan yang terkonfirmasi.</p>}
      <div className="flex items-center gap-2"><Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>Sebelumnya</Button><span>Hal. {page} · {query.data?.total ?? 0} transaksi</span><Button variant="outline" disabled={page*20 >= (query.data?.total ?? 0)} onClick={()=>setPage(page+1)}>Berikutnya</Button></div>
    </>}</>}{correction&&<Dialog open onOpenChange={open=>{if(!open)setCorrection(null)}}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Koreksi tautan sumber</DialogTitle><DialogDescription>Periksa dampak sebelum mengubah hubungan sumber lama.</DialogDescription></DialogHeader><SourceCorrection sourceId={correction} onDone={()=>setCorrection(null)} /></DialogContent></Dialog>}
  </section>
}
