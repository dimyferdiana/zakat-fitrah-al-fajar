import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useUpdateSharePayment } from '@/hooks/useQurbanShares'
import { useAuth } from '@/lib/auth'
import { isDefinitiveFailure } from '@/lib/requestFailure'

type Payment = { id: string; animal_id: string; expected_status: 'lunas' | 'belum_bayar'; status_pembayaran: 'lunas' | 'belum_bayar'; payment_note: string | null; request_id: string }
export function QurbanPaymentDialog({ share, onClose }: { share: { id: string; animal_id: string; status_pembayaran: 'lunas' | 'belum_bayar'; payment_note?: string | null }; onClose: () => void }) {
 const { user } = useAuth(); const key=`qurban:payment:${user?.id}:${share.id}`
 const [pending,setPending]=useState<Payment | null>(()=>{ try { const value=sessionStorage.getItem(key); return value ? JSON.parse(value) as Payment : null } catch { return null } })
 const [status,setStatus]=useState(pending?.status_pembayaran ?? share.status_pembayaran)
 const [note,setNote]=useState(pending?.payment_note ?? share.payment_note ?? '')
 const [error,setError]=useState(''); const update=useUpdateSharePayment()
 const submit=async()=>{
  const entry: Payment=pending ?? { id:share.id, animal_id:share.animal_id, expected_status:share.status_pembayaran, status_pembayaran:status, payment_note:note.trim() || null, request_id:crypto.randomUUID() }
  try { sessionStorage.setItem(key,JSON.stringify(entry)) } catch { setError('Penyimpanan pemulihan tidak tersedia pada browser.'); return }
  setPending(entry); setError('')
  try { await update.mutateAsync(entry); sessionStorage.removeItem(key); setPending(null); onClose() }
  catch(e) { if(isDefinitiveFailure(e)) { sessionStorage.removeItem(key); setPending(null); setError(e instanceof Error && e.message.includes('QURBAN_PAYMENT_CONFLICT') ? 'Status pembayaran telah diubah petugas lain. Tutup dan buka kembali untuk memuat data terbaru.' : 'Pembayaran belum tersimpan. Periksa kembali dan coba lagi.') } else setError('Hasil belum pasti. Coba lagi dengan permintaan yang sama.') }
 }
 return <Dialog open onOpenChange={open=>{ if(!open) onClose() }}><DialogContent><DialogHeader><DialogTitle>Pembayaran Qurban</DialogTitle></DialogHeader>
  {pending && <p role="status">Permintaan sebelumnya belum dipastikan. Coba lagi untuk memeriksa hasilnya.</p>}
  <Label>Status pembayaran</Label><Select value={status} disabled={!!pending || update.isPending} onValueChange={v=>setStatus(v as typeof status)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="belum_bayar">Belum Bayar</SelectItem><SelectItem value="lunas">Lunas</SelectItem></SelectContent></Select>
  <Label htmlFor="qurban-payment-dialog-note">Catatan khusus pembayaran</Label><Input id="qurban-payment-dialog-note" value={note} maxLength={2000} disabled={!!pending || update.isPending} onChange={e=>setNote(e.target.value)} />
  {error && <p role="alert" className="text-destructive">{error}</p>}
  <Button type="button" onClick={()=>void submit()} disabled={update.isPending}>{pending ? 'Coba lagi' : 'Simpan pembayaran'}</Button>
 </DialogContent></Dialog>
}
