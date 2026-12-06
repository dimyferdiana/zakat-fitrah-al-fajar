import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const client = supabase as unknown as SupabaseClient
type Operation = { id:string; contact_id:string; email:string; status:'pending'|'completed'|'needs_review'; pending_auth_user_id:string|null; expires_at?:string; revoked_at?:string|null }
type Item = Operation & { kind:'invitation'|'customer' }

export function AccountOperations() {
  const cache=useQueryClient(); const [selected,setSelected]=useState<Item|null>(null); const [reason,setReason]=useState(''); const [error,setError]=useState('')
  const query=useQuery({queryKey:['contact-account-operations'],queryFn:async()=>{
    const [invitations,customers]=await Promise.all([client.rpc('contact_invitation_operations_v1',{p_page:1,p_page_size:100}),client.rpc('contact_customer_account_operations_v1',{p_page:1,p_page_size:100})])
    if(invitations.error)throw invitations.error;if(customers.error)throw customers.error
    return {invitations:invitations.data as {total:number;data:Operation[]},customers:customers.data as {total:number;data:Operation[]}}
  }})
  const review=useMutation({mutationFn:async()=>{
    if(!selected || !reason.trim())throw new Error('Alasan wajib diisi.')
    const name=selected.kind==='invitation'?'contact_invitation_review_v1':'contact_customer_account_review_v1'
    const {error}=await client.rpc(name,{p_operation:selected.id,p_reason:reason.trim()});if(error)throw error
  },onSuccess:()=>{setSelected(null);setReason('');setError('');void cache.invalidateQueries({queryKey:['contact-account-operations']})},onError:()=>setError('Peninjauan gagal. Pastikan undangan sudah dicabut atau kedaluwarsa dan operasi masih tertunda.')})
  if(query.isLoading)return <p>Memuat operasi akun...</p>
  if(query.isError)return <p role="alert">Operasi akun tidak dapat dimuat. <Button variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>
  const items:Item[]=[...(query.data?.invitations.data ?? []).map(o=>({...o,kind:'invitation' as const})),...(query.data?.customers.data ?? []).map(o=>({...o,kind:'customer' as const}))]
  return <div className="space-y-3"><p className="text-sm text-muted-foreground">Operasi tertunda dapat dicoba lagi dengan email dan password yang sama. Tinjau operasi yang tidak dapat dilanjutkan; akun Auth yang terlanjur dibuat tidak dihapus otomatis.</p>
    {items.length === 0 ? <p>Belum ada operasi akun.</p> : <Table>
      <TableHeader><TableRow><TableHead>Email</TableHead><TableHead>Jenis</TableHead><TableHead>Status</TableHead><TableHead>Kontak</TableHead><TableHead>ID akun Auth</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
      <TableBody>{items.map(item => <TableRow key={`${item.kind}:${item.id}`}>
        <TableCell className="font-medium">{item.email}</TableCell>
        <TableCell>{item.kind === 'invitation' ? 'Undangan' : 'Akun nasabah'}</TableCell>
        <TableCell>{item.status === 'pending' ? 'Tertunda' : item.status === 'completed' ? 'Selesai' : 'Perlu pemeriksaan'}</TableCell>
        <TableCell className="break-all text-muted-foreground">{item.contact_id}</TableCell>
        <TableCell className="break-all text-muted-foreground">{item.pending_auth_user_id || '?'}</TableCell>
        <TableCell className="text-right">{item.status === 'pending' && <Button variant="outline" size="sm" onClick={() => { setSelected(item); setReason(''); setError('') }}>Tinjau operasi</Button>}</TableCell>
      </TableRow>)}</TableBody>
    </Table>}
    {((query.data?.invitations.total ?? 0)>100 || (query.data?.customers.total ?? 0)>100) && <p>Menampilkan 100 operasi terbaru dari setiap jenis.</p>}
    <Dialog open={!!selected} onOpenChange={open=>{if(!open&&!review.isPending)setSelected(null)}}><DialogContent><DialogHeader><DialogTitle>Tinjau operasi akun</DialogTitle><DialogDescription>Pastikan proses tidak sedang berjalan. Untuk undangan, cabut dahulu atau tunggu sampai kedaluwarsa. Peninjauan tidak menghapus akun Auth yang sudah dibuat.</DialogDescription></DialogHeader>
      <label htmlFor="account-operation-reason" className="text-sm">Alasan</label><Input id="account-operation-reason" value={reason} onChange={event=>setReason(event.target.value)} />{error&&<p role="alert" className="text-destructive">{error}</p>}
      <DialogFooter><Button variant="outline" onClick={()=>setSelected(null)} disabled={review.isPending}>Batal</Button><Button onClick={()=>review.mutate()} disabled={!reason.trim()||review.isPending}>Tandai untuk pemeriksaan</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>
}
