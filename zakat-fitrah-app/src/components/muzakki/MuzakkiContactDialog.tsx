import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { contactError, useContactMutation } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'
import { isDefinitiveFailure } from '@/lib/requestFailure'

export function MuzakkiContactDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [selected, setSelected] = useState<ContactSummary | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const request = useRef(crypto.randomUUID())
  const mutation = useContactMutation()
  const close = () => { if (mutation.isPending || uncertain) return; if (selected) setConfirmClose(true); else onClose() }
  const submit = async () => {
    if (!selected) { setError('Pilih Kontak terlebih dahulu.'); return }
    setError('')
    try { await mutation.mutateAsync({ name: 'zakat_register_muzakki_v1', args: { p_request: request.current, p_contact: selected.id } }); onSaved() }
    catch (cause) { setError(contactError(cause)); setUncertain(!isDefinitiveFailure(cause)) }
  }
  return <><Dialog open onOpenChange={open => { if (!open) close() }}><DialogContent><DialogHeader><DialogTitle>Tambah Muzakki</DialogTitle><DialogDescription>Pilih Kontak individu yang sudah ada atau tambahkan Kontak baru. Data yang sama dapat digunakan untuk program lain.</DialogDescription></DialogHeader>
    <ContactPicker disabled={uncertain || mutation.isPending} onSelect={contact => { setSelected(contact); request.current = crypto.randomUUID(); setError('') }} />
    {selected && <div className="rounded-md border p-3 text-sm"><strong>{selected.full_name}</strong><p>{selected.address || 'Alamat belum diisi'} · {selected.phone || 'Telepon belum diisi'}</p><p className="break-all text-muted-foreground">ID: {selected.id}</p></div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {uncertain && <p>Hasil pendaftaran belum diketahui. Coba lagi dengan Kontak yang sama.</p>}
    <DialogFooter><Button variant="outline" onClick={close} disabled={mutation.isPending || uncertain}>Batal</Button><Button onClick={() => void submit()} disabled={!selected || mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : uncertain ? 'Coba lagi' : 'Daftarkan Muzakki'}</Button></DialogFooter>
  </DialogContent></Dialog><AlertDialog open={confirmClose} onOpenChange={setConfirmClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Batalkan pendaftaran?</AlertDialogTitle><AlertDialogDescription>Kontak yang sudah dibuat tetap tersimpan, tetapi belum tentu terdaftar sebagai muzakki.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan</AlertDialogCancel><AlertDialogAction onClick={onClose}>Tutup</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>
}
