import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { contactRpc } from '@/hooks/useContacts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const client=supabase as unknown as SupabaseClient
type Status={status:'pending'|'failed'|'completed';operation_id:string;kind:string}
export function StaffAccountRecovery({userId,onClose}:{userId:string;onClose:()=>void}) {
 const [kind,setKind]=useState<'email'|'password'>('password');const [email,setEmail]=useState('');const [reason,setReason]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const password=useRef<HTMLInputElement>(null)
 const status=useQuery({queryKey:['staff-recovery',userId],queryFn:()=>contactRpc<Status|null>('contact_staff_recovery_status_v1',{p_user:userId})})
 const account=useQuery({queryKey:['account-review-detail',userId],queryFn:()=>contactRpc<{customer_id:string|null}>('contact_account_review_detail_v1',{p_user:userId})})
 const save=async()=>{
  const secret=password.current?.value ?? ''; const normalized=email.trim().toLowerCase()
  if(kind==='email'?!/^\S+@\S+\.\S+$/.test(normalized):secret.length<8||secret.length>72){setError('Isi email yang valid atau password 8–72 karakter.');return}
  const storageKey=`staff-recovery:${userId}:${kind}:${kind==='email'?normalized:''}`;let operationId=sessionStorage.getItem(storageKey);if(!operationId){operationId=crypto.randomUUID();sessionStorage.setItem(storageKey,operationId)}
  setBusy(true);setError('');setSuccess('')
  try {const {data,error:failure}=await client.functions.invoke('staff-account-recovery',{body:{userId,operationId,kind,...(kind==='email'?{email:normalized}:{password:secret})}});if(failure||!data?.success)throw new Error();sessionStorage.removeItem(storageKey);if(password.current)password.current.value='';setEmail('');setSuccess('Akses diperbarui. Pengguna harus masuk kembali.');await status.refetch()}
  catch {setError('Pemulihan belum selesai. Akses mungkin ditangguhkan; ulangi dengan data yang sama atau tinjau operasi tertunda.');await status.refetch()}finally{setBusy(false)}
 }
 const abort=async()=>{if(!status.data||!reason.trim())return;setBusy(true);setError('');try{await contactRpc('contact_staff_recovery_abort_v1',{p_user:userId,p_operation:status.data.operation_id,p_reason:reason.trim()});setReason('');await status.refetch()}catch{setError('Operasi tidak dapat ditinjau. Muat ulang dan coba lagi.')}finally{setBusy(false)}}
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}><DialogContent><DialogHeader><DialogTitle>Pemulihan akses akun</DialogTitle><DialogDescription>Pastikan identitas pemilik akun. Sesi lama dicabut; perubahan email login tidak mengubah data Kontak.</DialogDescription></DialogHeader>
  {account.isLoading||status.isLoading?<p>Memeriksa akun...</p>:account.isError||status.isError?<p role="alert">Status akun belum dapat diperiksa.</p>:account.data?.customer_id?<p>Akun ini juga nasabah. Gunakan pemulihan akun pada profil nasabah agar kedua mode ditangani bersama.</p>:<div className="space-y-3">
   {status.data?.status==='pending'&&<div className="rounded-md border p-3 text-sm"><p>Operasi masih tertunda. Ulangi dengan data yang sama. Jika proses dipastikan sudah berhenti, tandai untuk ditinjau; akses tetap ditangguhkan.</p><label htmlFor="staff-recovery-reason">Alasan peninjauan</label><Input id="staff-recovery-reason" value={reason} onChange={event=>setReason(event.target.value)} /><Button variant="outline" disabled={!reason.trim()||busy} onClick={()=>void abort()}>Tandai untuk ditinjau</Button></div>}
   {status.data?.status==='failed'&&<p role="alert">Akses masih ditangguhkan karena pemulihan belum berhasil.</p>}
   <label htmlFor="staff-recovery-kind">Tindakan</label><Select value={kind} onValueChange={value=>{setKind(value as typeof kind);setError('')}}><SelectTrigger id="staff-recovery-kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="password">Atur ulang password</SelectItem><SelectItem value="email">Ubah email login</SelectItem></SelectContent></Select>
   {kind==='email'?<label htmlFor="staff-recovery-email">Email baru<Input id="staff-recovery-email" type="email" value={email} onChange={event=>setEmail(event.target.value)} /></label>:<label htmlFor="staff-recovery-password">Password baru<Input id="staff-recovery-password" ref={password} type="password" autoComplete="new-password" minLength={8} maxLength={72}/></label>}
   {error&&<p role="alert" className="text-destructive">{error}</p>}{success&&<p role="status">{success}</p>}
   <Button disabled={busy} onClick={()=>void save()}>{busy?'Menyimpan...':'Simpan perubahan akses'}</Button>
  </div>}
  <DialogFooter><Button variant="outline" onClick={onClose} disabled={busy}>Tutup</Button></DialogFooter>
 </DialogContent></Dialog>
}
