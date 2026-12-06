import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { contactError, contactRpc, useContactMutation } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'
import type { KategoriMustahik, Mustahik } from '@/hooks/useMustahik'
import { isDefinitiveFailure } from '@/lib/requestFailure'

type Candidate = Pick<Mustahik, 'id' | 'nama' | 'kategori_id' | 'jumlah_anggota' | 'catatan' | 'is_active'> & { contact_id: string | null }
export function MustahikContactDialog({ categories, existing, onClose, onSaved }: { categories: KategoriMustahik[]; existing?: Mustahik | null; onClose: () => void; onSaved: () => void }) {
  const [selected, setSelected] = useState<ContactSummary | null>(null)
  const [candidateId, setCandidateId] = useState<string | null>(existing?.id ?? null)
  const [category, setCategory] = useState(existing?.kategori_id ?? '')
  const [members, setMembers] = useState(String(existing?.jumlah_anggota ?? 1))
  const [note, setNote] = useState(existing?.catatan ?? '')
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const request = useRef<{ signature: string; id: string } | null>(null)
  const mutation = useContactMutation()
  const candidates = useQuery({ queryKey: ['zakat-mustahik-candidates', selected?.id], enabled: !!selected && !existing,
    queryFn: ({ signal }) => contactRpc<Candidate[]>('zakat_mustahik_candidates_v1', { p_contact: selected!.id }, signal) })
  const close = () => { if (mutation.isPending || uncertain) return; if (selected) setConfirmClose(true); else onClose() }
  const chooseCandidate = (item: Candidate) => { setCandidateId(item.id); setCategory(item.kategori_id); setMembers(String(item.jumlah_anggota)); setNote(item.catatan ?? ''); setError('') }
  const submit = async () => {
    const count = Number(members)
    if (!selected) { setError('Pilih Kontak terlebih dahulu.'); return }
    if (!existing && (candidates.isLoading || candidates.isFetching || candidates.isError)) { setError('Pemeriksaan data mustahik harus selesai sebelum menyimpan.'); return }
    if (!existing && candidates.data?.length && !candidateId) { setError('Pilih data mustahik yang ditemukan untuk ditinjau.'); return }
    if (!category) { setError('Pilih kategori mustahik.'); document.getElementById('zakat-mustahik-category')?.focus(); return }
    if (!Number.isInteger(count) || count < 1) { setError('Jumlah anggota minimal satu.'); document.getElementById('zakat-mustahik-members')?.focus(); return }
    const args = { p_contact: selected.id, p_data: { kategori_id: category, jumlah_anggota: count, catatan: note.trim() || null }, p_existing: candidateId }
    const signature = JSON.stringify(args)
    if (!request.current || request.current.signature !== signature) request.current = { signature, id: crypto.randomUUID() }
    setError('')
    try { await mutation.mutateAsync({ name: 'zakat_register_mustahik_v1', args: { p_request: request.current.id, ...args } }); onSaved() }
    catch (cause) { setError(contactError(cause)); setUncertain(!isDefinitiveFailure(cause)) }
  }
  return <><Dialog open onOpenChange={open => { if (!open) close() }}><DialogContent><DialogHeader><DialogTitle>{existing ? 'Hubungkan Mustahik' : 'Tambah Mustahik'}</DialogTitle><DialogDescription>{existing ? `Pilih Kontak untuk data lama ${existing.nama}. Riwayat distribusi tetap pada data mustahik ini.` : 'Pilih individu dan tinjau atribut program mustahik.'}</DialogDescription></DialogHeader>
    <fieldset disabled={uncertain} className="space-y-3"><ContactPicker disabled={mutation.isPending || uncertain} onSelect={contact => { setSelected(contact); if (!existing) setCandidateId(null); setError('') }} />
    {selected && <p className="break-all text-sm"><strong>{selected.full_name}</strong> · {selected.address || 'Alamat belum diisi'} · {selected.phone || 'Telepon belum diisi'} · {selected.id}</p>}
    {!existing && selected && <div className="space-y-2 rounded-md border p-3 text-sm" aria-live="polite"><strong>Pemeriksaan data mustahik</strong>{candidates.isFetching ? <p>Memeriksa hubungan...</p> : candidates.isError ? <p role="alert">Pemeriksaan gagal. <Button type="button" variant="link" onClick={() => void candidates.refetch()}>Coba lagi</Button></p> : candidates.data?.length ? <><p>Pilih data yang sudah ada dan tinjau atribut programnya.</p>{candidates.data.map(item => <Button key={item.id} type="button" variant={candidateId === item.id ? 'default' : 'outline'} className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => chooseCandidate(item)}>{item.nama} · {item.is_active ? 'Aktif' : 'Nonaktif'} · {item.contact_id ? 'Sudah terhubung' : 'Data lama'} · {item.id}</Button>)}</> : <p>Belum ada hubungan mustahik untuk Kontak ini.</p>}</div>}
    <label htmlFor="zakat-mustahik-category" className="text-sm font-medium">Kategori mustahik *<Select value={category} onValueChange={setCategory}><SelectTrigger id="zakat-mustahik-category"><SelectValue placeholder="Pilih kategori" /></SelectTrigger><SelectContent>{categories.map(item => <SelectItem key={item.id} value={item.id}>{item.nama}</SelectItem>)}</SelectContent></Select></label>
    <label htmlFor="zakat-mustahik-members" className="text-sm font-medium">Jumlah anggota *<Input id="zakat-mustahik-members" selectZeroOnFocus type="number" min={1} value={members} onChange={event => setMembers(event.target.value)} /></label>
    <label htmlFor="zakat-mustahik-note" className="text-sm font-medium">Catatan program<Textarea id="zakat-mustahik-note" value={note} onChange={event => setNote(event.target.value)} /></label>
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {uncertain && <p>Hasil pendaftaran belum diketahui. Coba lagi dengan data yang sama.</p>}
    <DialogFooter><Button variant="outline" onClick={close} disabled={mutation.isPending || uncertain}>Batal</Button><Button onClick={() => void submit()} disabled={!selected || mutation.isPending || (!existing && candidates.isFetching)}>{mutation.isPending ? 'Menyimpan...' : uncertain ? 'Coba lagi' : 'Simpan hubungan'}</Button></DialogFooter>
  </DialogContent></Dialog><AlertDialog open={confirmClose} onOpenChange={setConfirmClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Batalkan pendaftaran?</AlertDialogTitle><AlertDialogDescription>Kontak yang sudah dibuat tetap tersimpan, tetapi hubungan mustahik mungkin belum selesai.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan</AlertDialogCancel><AlertDialogAction onClick={onClose}>Tutup</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>
}
