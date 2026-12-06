import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { contactRpc, contactError, type ContactSummary } from '@/hooks/useContacts'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { AccountCorrection } from '@/components/settings/AccountCorrection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Account = { auth_user_id:string; email:string|null; staff_role:string|null; staff_active:boolean|null; customer_id:string|null; customer_contact_id:string|null; linked_contact_id:string|null; flags:string[] }
type Detail = { email:string|null; profile_role:string|null; customer_id:string|null; customer_contact_id:string|null; linked_contact_id:string|null; source_version:string; email_confirmed:boolean }
const labels:Record<string,string>={account_unlinked:'Belum terhubung',profile_missing:'Profil belum tersedia',customer_identity_unreviewed:'Identitas nasabah belum dipetakan',customer_contact_mismatch:'Kontak nasabah berbeda',multiple_accounts:'Beberapa akun terindikasi untuk Kontak ini'}

export function AccountReview({ initialUserId }: { initialUserId?:string|null }) {
  const cache=useQueryClient(); const [page,setPage]=useState(1); const [target,setTarget]=useState<Account|null>(()=>initialUserId?{auth_user_id:initialUserId,email:null,staff_role:null,staff_active:null,customer_id:null,customer_contact_id:null,linked_contact_id:null,flags:[]}:null); const [contact,setContact]=useState<ContactSummary|null>(null); const [role,setRole]=useState(''); const [reason,setReason]=useState(''); const [message,setMessage]=useState(''); const request=useRef(crypto.randomUUID())
  const list=useQuery({queryKey:['account-review',page],queryFn:()=>contactRpc<{total:number;data:Account[]}>('contact_account_inventory_v1',{p_page:page,p_page_size:20})})
  const detail=useQuery({queryKey:['account-review-detail',target?.auth_user_id],enabled:!!target,queryFn:()=>contactRpc<Detail>('contact_account_review_detail_v1',{p_user:target!.auth_user_id})})
  const mutation=useMutation({mutationFn:()=>contactRpc('contact_account_link_legacy_v1',{p_request:request.current,p_user:target!.auth_user_id,p_contact:contact!.id,p_expected:detail.data!.source_version,p_role:detail.data!.profile_role || detail.data!.customer_id ? null : role,p_reason:reason.trim()}),
    onSuccess:()=>{setTarget(null);setMessage('Akun berhasil dihubungkan.');void cache.invalidateQueries({queryKey:['account-review']});void cache.invalidateQueries({queryKey:['users-list']})},onError:error=>setMessage(contactError(error))})
  function open(item:Account){setTarget(item);setContact(null);setRole('');setReason('');setMessage('');request.current=crypto.randomUUID()}
  const update=()=>{request.current=crypto.randomUUID();setMessage('')}
  const needsRole=!!detail.data && !detail.data.profile_role && !detail.data.customer_id
  return <div className="space-y-3"><p className="text-sm text-muted-foreground">Tinjau identitas sebelum menghubungkan akun. Nama atau email yang mirip bukan bukti bahwa akun milik orang yang sama.</p>
    {message&&!target&&<p role="status">{message}</p>}
    {list.isLoading?<p>Memuat akun...</p>:list.isError?<p role="alert">Daftar akun tidak dapat dimuat. <Button variant="link" onClick={()=>void list.refetch()}>Coba lagi</Button></p>:<>
      <Table>
        <TableHeader><TableRow><TableHead>Akun</TableHead><TableHead>Peran</TableHead><TableHead>Kontak</TableHead><TableHead>Status pemetaan</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
        <TableBody>
          {list.data?.data.length ? list.data.data.map(item => <TableRow key={item.auth_user_id}>
            <TableCell><p className="font-medium">{item.email || 'Email belum tersedia'}</p><p className="break-all text-xs text-muted-foreground">ID akun: {item.auth_user_id}</p></TableCell>
            <TableCell>{item.staff_role || (item.customer_id ? 'Nasabah' : 'Belum berprofil')}</TableCell>
            <TableCell className="break-all text-muted-foreground">{item.linked_contact_id || 'Belum terhubung'}</TableCell>
            <TableCell>{item.flags.length ? item.flags.map(flag => labels[flag] || flag).join(' ? ') : 'Terhubung'}</TableCell>
            <TableCell className="text-right"><Button variant="outline" size="sm" onClick={() => open(item)}>Tinjau akun</Button></TableCell>
          </TableRow>) : <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">Belum ada akun.</TableCell></TableRow>}
        </TableBody>
      </Table>
      <div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page<=1} onClick={()=>setPage(page-1)}>Sebelumnya</Button><span>Hal. {page}</span><Button variant="outline" size="sm" disabled={page*20 >= (list.data?.total ?? 0)} onClick={()=>setPage(page+1)}>Berikutnya</Button></div>
    </>}
    <Dialog open={!!target} onOpenChange={open=>{if(!open&&!mutation.isPending)setTarget(null)}}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Tinjau hubungan akun</DialogTitle><DialogDescription>Pastikan akun dan Kontak milik individu yang sama. Data akun lama tidak diubah saat ditautkan.</DialogDescription></DialogHeader>
      {detail.isLoading?<p>Memuat rincian...</p>:detail.isError?<p role="alert">Rincian akun tidak dapat dimuat. <Button variant="link" onClick={()=>void detail.refetch()}>Coba lagi</Button></p>:detail.data&&<div className="space-y-3 text-sm">
        <p><strong>{detail.data.email || 'Email belum tersedia'}</strong> · {detail.data.email_confirmed?'Email terkonfirmasi':'Email belum terkonfirmasi'}</p>
        <p>{detail.data.profile_role?`Profil: ${detail.data.profile_role}`:detail.data.customer_id?'Profil nasabah tersedia':'Belum ada profil aplikasi'}</p>
        {detail.data.customer_id && <p>Kontak nasabah: {detail.data.customer_contact_id || 'Belum dipetakan; tinjau identitas nasabah terlebih dahulu.'}</p>}
        {detail.data.linked_contact_id?<><p>Akun sudah terhubung ke Kontak {detail.data.linked_contact_id}.</p><AccountCorrection userId={target!.auth_user_id} onDone={()=>{setTarget(null);setMessage('Koreksi tautan akun berhasil disimpan.')}} /></>:<>
          <ContactPicker disabled={mutation.isPending} onSelect={value=>{setContact(value);update()}} />
          {contact&&<p className="break-all">Kontak dipilih: <strong>{contact.full_name}</strong> · {contact.address || 'Alamat belum diisi'} · {contact.id}</p>}
          {needsRole&&<div className="space-y-1"><label htmlFor="legacy-profile-role">Role profil baru *</label><Select value={role} onValueChange={value=>{setRole(value);update()}}><SelectTrigger id="legacy-profile-role"><SelectValue placeholder="Pilih role" /></SelectTrigger><SelectContent><SelectItem value="admin">Admin</SelectItem><SelectItem value="petugas">Petugas</SelectItem><SelectItem value="viewer">Viewer</SelectItem></SelectContent></Select><p>Profil baru akan langsung aktif setelah disimpan.</p></div>}
          <label htmlFor="account-link-reason" className="block">Alasan penautan *</label><Input id="account-link-reason" value={reason} onChange={event=>{setReason(event.target.value);update()}} />
        </>}
        {message&&<p role="alert" className="text-destructive">{message}</p>}
      </div>}
      <DialogFooter><Button variant="outline" onClick={()=>setTarget(null)} disabled={mutation.isPending}>Tutup</Button>{detail.data&&!detail.data.linked_contact_id&&<Button disabled={!contact||!reason.trim()||(needsRole&&!role)||mutation.isPending} onClick={()=>mutation.mutate()}>{mutation.isPending?'Menyimpan...':'Hubungkan akun'}</Button>}</DialogFooter>
    </DialogContent></Dialog>
  </div>
}
