import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { contactError, useContactMutation } from '@/hooks/useContacts'
import { useAuth } from '@/lib/auth'
import { isDefinitiveFailure } from '@/lib/requestFailure'
import type { KategoriMustahik, Mustahik } from '@/hooks/useMustahik'

type RowArgs = { p_batch: string; p_row: string; p_source: string; p_contact: string; p_previous_year: number; p_data: { kategori_id: string; jumlah_anggota: number; catatan: string | null } }
type Review = { contactId: string; contactName: string; category: string; members: string; note: string; result?: string; complete?: boolean; pending?: RowArgs }
type Draft = { batch: string; reviews: Record<string, Review> }
const initial = (item: Mustahik): Review => ({ contactId: item.contact_id ?? '', contactName: item.contact_id ? item.nama : '', category: item.kategori_id, members: String(item.jumlah_anggota), note: item.catatan ?? '' })

export function ImportTahunLalu({ open, onOpenChange, previousYearData, isLoading, isError = false, onRetry = () => {}, categories, previousYear }: { open: boolean; onOpenChange: (open: boolean) => void; previousYearData: Mustahik[]; isLoading: boolean; isError?: boolean; onRetry?: () => void; categories: KategoriMustahik[]; previousYear: number }) {
  const { user } = useAuth()
  const key = `previous-import:${user?.id ?? 'unknown'}:${previousYear}`
  const [saved] = useState<Draft | null>(() => { try { if (!user?.id) return null; const value = JSON.parse(sessionStorage.getItem(key) ?? 'null'); return value?.batch && value?.reviews ? value as Draft : null } catch { return null } })
  const batch = useRef(saved?.batch ?? crypto.randomUUID())
  const [reviews, setReviews] = useState<Record<string, Review>>(saved?.reviews ?? {})
  const [confirmReset, setConfirmReset] = useState(false)
  const mutation = useContactMutation()
  useEffect(() => { if (!user?.id) return; try { if (Object.keys(reviews).length) sessionStorage.setItem(key, JSON.stringify({ batch: batch.current, reviews })); else sessionStorage.removeItem(key) } catch { /* Validate storage before sending. */ } }, [key, reviews, user?.id])
  const update = (id: string, change: Partial<Review>) => setReviews(current => { const item = previousYearData.find(value => value.id === id); return item ? { ...current, [id]: { ...(current[id] ?? initial(item)), ...change } } : current })
  const save = async (item: Mustahik) => {
    const row = reviews[item.id] ?? initial(item); if (row.complete) return
    const count = Number(row.members)
    if (!row.contactId || !row.category || !Number.isInteger(count) || count < 1) { update(item.id, { result: 'Pilih Kontak dan kategori, lalu isi jumlah anggota minimal satu.' }); return }
    if (!user?.id) { update(item.id, { result: 'Sesi petugas tidak tersedia.' }); return }
    const args: RowArgs = row.pending ?? { p_batch: batch.current, p_row: item.id, p_source: item.id, p_contact: row.contactId, p_previous_year: previousYear, p_data: { kategori_id: row.category, jumlah_anggota: count, catatan: row.note.trim() || null } }
    try { sessionStorage.setItem(key, JSON.stringify({ batch: batch.current, reviews: { ...reviews, [item.id]: { ...row, pending: args } } })) } catch { update(item.id, { result: 'Penyimpanan sesi tidak tersedia; baris belum dikirim.' }); return }
    update(item.id, { result: '', pending: args })
    try { await mutation.mutateAsync({ name: 'zakat_import_previous_row_v1', args }); update(item.id, { complete: true, pending: undefined, result: 'Berhasil ditinjau dan digunakan kembali.' }) }
    catch (error) { update(item.id, { result: contactError(error), ...(isDefinitiveFailure(error) ? { pending: undefined } : {}) }) }
  }
  const completed = previousYearData.filter(item => reviews[item.id]?.complete).length
  return <><Dialog open={open} onOpenChange={value => { if (!mutation.isPending) onOpenChange(value) }}><DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Tinjau Mustahik Tahun Lalu</DialogTitle><DialogDescription>Tinjau tiap penerima dan atribut program. Data yang sudah ada digunakan kembali agar riwayat tetap terhubung. Penerima yang belum ditinjau dapat ditunda.</DialogDescription></DialogHeader>
    {isLoading ? <p>Memuat data...</p> : isError ? <div role="alert"><p>Data mustahik tahun lalu belum dapat dimuat.</p><Button variant="outline" onClick={onRetry}>Coba muat lagi</Button></div> : !previousYearData.length ? <p>Tidak ada data mustahik tahun lalu.</p> : <><div className="flex flex-wrap items-center gap-2"><p className="text-sm">{completed} selesai · {previousYearData.length - completed} belum selesai</p>{!!Object.keys(reviews).length && <Button type="button" size="sm" variant="outline" disabled={mutation.isPending || Object.values(reviews).some(row => !!row.pending)} onClick={() => setConfirmReset(true)}>Mulai tinjauan baru</Button>}</div><div className="space-y-3">{previousYearData.map(item => { const row = reviews[item.id] ?? initial(item); const locked = row.complete || !!row.pending || mutation.isPending; return <div key={item.id} className="space-y-2 rounded-md border p-3 text-sm"><p><strong>{item.nama}</strong> · {item.alamat || 'Alamat belum diisi'} · ID {item.id}</p>
      <p>{row.contactId ? `Kontak: ${row.contactName} · ${row.contactId}` : 'Belum terhubung ke Kontak; pilih secara eksplisit.'}</p>
      {!item.contact_id && !row.complete && <ContactPicker label="Pilih Kontak untuk penerima ini" disabled={locked} onSelect={contact => update(item.id, { contactId: contact.id, contactName: contact.full_name, result: '' })} />}
      <label className="block">Kategori<select aria-label={`Kategori ${item.nama}`} className="mt-1 w-full rounded-md border bg-background p-2" value={row.category} disabled={locked} onChange={event => update(item.id, { category: event.target.value })}><option value="">Pilih kategori</option>{categories.map(category => <option key={category.id} value={category.id}>{category.nama}</option>)}</select></label>
      <label className="block">Jumlah anggota<Input aria-label={`Jumlah anggota ${item.nama}`} selectZeroOnFocus type="number" min={1} value={row.members} disabled={locked} onChange={event => update(item.id, { members: event.target.value })} /></label>
      <label className="block">Catatan program<Textarea aria-label={`Catatan ${item.nama}`} value={row.note} disabled={locked} onChange={event => update(item.id, { note: event.target.value })} /></label>
      {row.pending && <p>Hasil baris belum diketahui. Coba lagi dengan tinjauan yang sama.</p>}
      {row.result && <p role={row.complete ? 'status' : 'alert'}>{row.result}</p>}
      {!row.complete && <Button type="button" disabled={mutation.isPending} onClick={() => void save(item)}>{row.result || row.pending ? 'Coba lagi' : 'Simpan hasil tinjauan'}</Button>}
    </div> })}</div></>}
    <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Tutup</Button></DialogFooter></DialogContent></Dialog><AlertDialog open={confirmReset} onOpenChange={setConfirmReset}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Mulai tinjauan baru?</AlertDialogTitle><AlertDialogDescription>Hasil yang sudah disimpan tetap ada. Isian yang belum disimpan pada tab ini akan dihapus.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={() => { batch.current = crypto.randomUUID(); setReviews({}); setConfirmReset(false) }}>Mulai baru</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>
}
