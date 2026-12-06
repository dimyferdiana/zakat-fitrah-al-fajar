import { useEffect, useState } from 'react'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAssignQurbanShare, useAvailableAnimalSlots } from '@/hooks/useQurbanShares'
import type { ContactSummary } from '@/hooks/useContacts'
import { isDefinitiveFailure } from '@/lib/requestFailure'
import { useAuth } from '@/lib/auth'
import type { QurbanAnimal } from '@/types/qurban'

type Person = Pick<ContactSummary, 'id' | 'full_name' | 'address' | 'phone'>
type Assignment = { request_id: string; event_id: string; animal_id: string; contact_id: string; urutan: number; nominal: number; status_pembayaran: 'belum_bayar' | 'lunas'; payment_note?: string; registrant_contact_id?: string; payer_contact_id?: string; representative_contact_id?: string; catatan?: string }
type Pending = { assignment: Assignment; participant: Person; registrant: Person | null; payer: Person | null; representative?: Person | null }
type Draft = { participant: Person | null; registrant: Person | null; payer: Person | null; representative: Person | null; nominal: number; status: 'belum_bayar' | 'lunas'; paymentNote: string; note: string }

function PersonChoice({ label, value, disabled, onChange }: { label: string; value: Person | null; disabled: boolean; onChange: (p: Person | null) => void }) {
 return <div className="space-y-1"><Label>{label}</Label>{value && <p className="text-sm">{value.full_name} · {value.address || 'Alamat belum diisi'} · {value.phone || 'Telepon belum diisi'} · {value.id}</p>}
  <div className="flex gap-2"><ContactPicker label={value ? `Ganti ${label}` : `Pilih ${label}`} disabled={disabled} onSelect={onChange} />{value && <Button type="button" variant="ghost" disabled={disabled} onClick={() => onChange(null)}>Hapus pilihan</Button>}</div></div>
}

export function QurbanAssignForm({ eventId, animal, slot, suggestedNominal = 0, onDone }: { eventId?: string; animal?: QurbanAnimal; slot?: number; suggestedNominal?: number; onDone: () => void }) {
 const { user } = useAuth()
 const key = `qurban:assign:${user?.id ?? 'unknown'}`
 const draftKey = `qurban:assign-draft:${user?.id ?? 'unknown'}`
 const [pending, setPending] = useState<Pending | null>(() => { try { const raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) as Pending : null } catch { return null } })
 const [draft] = useState<Draft | null>(() => { try { const raw = sessionStorage.getItem(draftKey); return raw ? JSON.parse(raw) as Draft : null } catch { return null } })
 const [participant, setParticipant] = useState<Person | null>(pending?.participant ?? draft?.participant ?? null)
 const [registrant, setRegistrant] = useState<Person | null>(pending?.registrant ?? draft?.registrant ?? null)
 const [payer, setPayer] = useState<Person | null>(pending?.payer ?? draft?.payer ?? null)
 const [representative, setRepresentative] = useState<Person | null>(pending?.representative ?? draft?.representative ?? null)
 const [animalId, setAnimalId] = useState(pending?.assignment.animal_id ?? animal?.id ?? '')
 const [nominal, setNominal] = useState(pending?.assignment.nominal ?? draft?.nominal ?? suggestedNominal)
 const [status, setStatus] = useState<'belum_bayar' | 'lunas'>(pending?.assignment.status_pembayaran ?? draft?.status ?? 'belum_bayar')
 const [paymentNote, setPaymentNote] = useState(pending?.assignment.payment_note ?? draft?.paymentNote ?? '')
 const [note, setNote] = useState(pending?.assignment.catatan ?? draft?.note ?? '')
 const [error, setError] = useState('')
 const { data: slots = [], isLoading, refetch } = useAvailableAnimalSlots(animal ? animal.event_id : eventId)
 const assign = useAssignQurbanShare()
 const locked = !!pending || assign.isPending
 useEffect(() => { if (!pending && participant) { try { sessionStorage.setItem(draftKey, JSON.stringify({ participant, registrant, payer, representative, nominal, status, paymentNote, note })) } catch { /* Saving is checked before submission. */ } } }, [draftKey, participant, registrant, payer, representative, nominal, status, paymentNote, note, pending])
 const submit = async () => {
  const chosen = slots.find(item => item.id === animalId)
  const entry: Pending | null = pending ?? (participant && (animal || chosen) ? {
   participant, registrant, payer, representative,
   assignment: { request_id: crypto.randomUUID(), event_id: animal?.event_id ?? chosen!.event_id, animal_id: animalId, contact_id: participant.id, urutan: slot ?? chosen!.next_slot, nominal, status_pembayaran: status, payment_note: paymentNote.trim() || undefined, registrant_contact_id: registrant?.id, payer_contact_id: payer?.id, representative_contact_id: representative?.id, catatan: note.trim() || undefined },
  } : null)
  if (!entry || !Number.isFinite(entry.assignment.nominal) || entry.assignment.nominal < 0 || !entry.assignment.urutan) { setError('Pilih Kontak peserta dan slot hewan, lalu isi nominal yang valid.'); return }
  try { sessionStorage.setItem(key, JSON.stringify(entry)) } catch { setError('Tidak dapat menyimpan pemulihan permintaan pada browser. Periksa pengaturan penyimpanan dan coba lagi.'); return }
  setPending(entry); setError('')
  try { await assign.mutateAsync(entry.assignment); sessionStorage.removeItem(key); sessionStorage.removeItem(draftKey); onDone() }
  catch (e) {
   const message = e instanceof Error ? e.message : ''
   if (isDefinitiveFailure(e)) { sessionStorage.removeItem(key); setPending(null); void refetch(); setError(message.includes('QURBAN_SLOT_CONFLICT') || message.includes('QURBAN_ANIMAL_FULL') ? (animal ? 'Slot sudah terisi. Tutup formulir dan pilih slot lain pada hewan.' : 'Slot sudah terisi. Pilih hewan lain, lalu coba lagi.') : `Data belum tersimpan: ${message}`) }
   else setError('Hasil penyimpanan belum pasti. Tekan Coba lagi untuk memeriksa permintaan yang sama; jangan membuat peserta ulang.')
  }
 }
 return <div className="space-y-4">
  {pending && <p role="status" className="text-sm">Permintaan sebelumnya belum dipastikan (hewan {pending.assignment.animal_id}, slot {pending.assignment.urutan}). Data dikunci agar dapat dicoba ulang dengan aman.</p>}
  <PersonChoice label="Peserta Qurban" value={participant} onChange={setParticipant} disabled={locked} />
  <PersonChoice label="Pendaftar (opsional)" value={registrant} onChange={setRegistrant} disabled={locked} />
  <PersonChoice label="Pembayar (opsional)" value={payer} onChange={setPayer} disabled={locked} />
  <PersonChoice label="Kontak perwakilan (opsional)" value={representative} onChange={setRepresentative} disabled={locked} />
  {!animal && <div className="space-y-1"><Label>Hewan dan slot</Label><Select disabled={locked || isLoading} value={animalId} onValueChange={id => { setAnimalId(id); const item=slots.find(s=>s.id===id); if (item) setNominal(item.harga_per_peserta) }}><SelectTrigger><SelectValue placeholder="Pilih hewan" /></SelectTrigger><SelectContent>{slots.map(s => <SelectItem key={s.id} value={s.id}>{s.nomor} — {s.jenis} · slot {s.next_slot} · {s.sisa_slot} tersedia</SelectItem>)}</SelectContent></Select>{!isLoading && !slots.length && <p className="text-sm">Tidak ada slot tersedia.</p>}</div>}
  <div className="space-y-1"><Label htmlFor="qurban-assign-nominal">Nominal (Rp)</Label><Input id="qurban-assign-nominal" type="number" min="0" value={nominal} disabled={locked} onChange={e => setNominal(Number(e.target.value))} /></div>
  <div className="space-y-1"><Label>Status pembayaran</Label><Select disabled={locked} value={status} onValueChange={v => setStatus(v as typeof status)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="belum_bayar">Belum Bayar</SelectItem><SelectItem value="lunas">Lunas</SelectItem></SelectContent></Select></div>
  <div className="space-y-1"><Label htmlFor="qurban-payment-note">Catatan khusus pembayaran (opsional)</Label><Input id="qurban-payment-note" value={paymentNote} maxLength={2000} disabled={locked} onChange={e => setPaymentNote(e.target.value)} /></div>
  <div className="space-y-1"><Label htmlFor="qurban-share-note">Catatan share (opsional)</Label><Input id="qurban-share-note" value={note} maxLength={2000} disabled={locked} onChange={e => setNote(e.target.value)} /></div>
  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  {!locked && <Button type="button" variant="outline" onClick={() => { sessionStorage.removeItem(draftKey); setParticipant(null); setRegistrant(null); setPayer(null); setRepresentative(null); setNominal(suggestedNominal); setStatus('belum_bayar'); setPaymentNote(''); setNote(''); setError('') }}>Bersihkan input</Button>}{' '}
  <Button type="button" disabled={assign.isPending} onClick={() => void submit()}>{assign.isPending ? 'Menyimpan...' : pending ? 'Coba lagi' : 'Simpan peserta'}</Button>
 </div>
}
