import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { contactRpc } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'
import { useMustahikList } from '@/hooks/useMustahik'
import type { Mustahik } from '@/hooks/useMustahik'

type Entitlement = { id: string; contact_id: string; full_name: string; address: string | null; phone: string | null; category: 'mustahik' | 'pengurban'; approved_quota: number; default_quota: number; decision_note: string | null; mustahik_id: string | null }
type EntitlementPage = { data: Entitlement[]; total: number }

export function QurbanEntitlements({ eventId, eventName, onSaved }: { eventId: string; eventName: string; onSaved?: () => void }) {
  const cache = useQueryClient()
  const request = useRef(crypto.randomUUID())
  const [contact, setContact] = useState<ContactSummary | null>(null)
  const [candidateId, setCandidateId] = useState<string | null>(null)
  const [category, setCategory] = useState<'mustahik' | 'pengurban'>('mustahik')
  const [quota, setQuota] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [candidateSearch, setCandidateSearch] = useState('')
  const [candidatePage, setCandidatePage] = useState(1)
  const [listSearch, setListSearch] = useState('')
  const [page, setPage] = useState(1)
  const candidates = useMustahikList({ status: 'aktif', search: candidateSearch || undefined, page: candidatePage, limit: 10 })
  const candidatesList = (candidates.data?.data ?? []) as Mustahik[]
  const entitlements = useQuery({ queryKey: ['qurban-entitlements', eventId, listSearch, page],
    queryFn: ({ signal }) => contactRpc<EntitlementPage>('qurban_entitlement_list_v1', { p_event: eventId, p_search: listSearch || null, p_page: page, p_page_size: 20 }, signal) })
  const setEntitlement = useMutation({ mutationFn: (args: Record<string, unknown>) => contactRpc<Entitlement>('qurban_set_entitlement_v1', args),
    onSuccess: async () => { await Promise.all([cache.invalidateQueries({ queryKey: ['qurban-entitlements', eventId] }), cache.invalidateQueries({ queryKey: ['qurban-recipient-selection', eventId] }), cache.invalidateQueries({queryKey:['qurban-dashboard']}), cache.invalidateQueries({queryKey:['contacts','qurban-history']})]) } })

  const changed = () => { request.current = crypto.randomUUID(); setMessage('') }
  const submit = async () => {
    if (!contact) { setMessage('Pilih Kontak atau kandidat mustahik yang sudah terhubung.'); return }
    const number = quota.trim() === '' ? null : Number(quota)
    if (number !== null && (!Number.isSafeInteger(number) || number < 0 || number > 2147483647)) { setMessage('Kuota harus berupa bilangan bulat nol atau lebih.'); return }
    try {
      const result = await setEntitlement.mutateAsync({ p_request: request.current, p_event: eventId, p_contact: contact.id, p_category: category, p_quota: number, p_mustahik: category === 'mustahik' ? candidateId : null, p_note: note.trim() || null })
      setMessage(`Hak ${result.full_name || contact.full_name} disimpan: ${result.approved_quota} kupon.`)
      onSaved?.()
      request.current = crypto.randomUUID()
    } catch (error) {
      const detail = error instanceof Error ? error.message : ''
      setMessage(detail.includes('QURBAN_CATEGORY_DECISION_REQUIRED') ? 'Orang ini juga pengurban atau sudah memiliki kategori hak lain. Isi catatan keputusan pengurus.' : detail.includes('QURBAN_NO_PAID_SHARE') ? 'Belum ada bagian Qurban lunas untuk Kontak ini pada kegiatan tersebut.' : detail.includes('QURBAN_QUOTA_BELOW_ISSUED') ? 'Jumlah lebih kecil dari kupon yang sudah terbit. Tinjau atau batalkan kupon yang belum ditebus terlebih dahulu.' : detail.includes('QURBAN_MUSTAHIK_CONTACT_MISMATCH') ? 'Data mustahik sudah berubah atau belum terhubung ke Kontak. Tinjau kembali kandidat.' : `Gagal menyimpan hak: ${detail}`)
    }
  }

  return <section className="space-y-5" aria-label="Penetapan hak distribusi">
    <div className="space-y-3 rounded-md border p-4">
      <h3 className="font-semibold">Tetapkan penerima — {eventName}</h3>
      <p className="text-sm text-muted-foreground">Memilih penerima menetapkan hak untuk kegiatan ini; kupon belum diterbitkan.</p>
      <ContactPicker onSelect={value => { changed(); setContact(value); setCandidateId(null); setQuota(''); setNote('') }} label="Pilih atau tambah Kontak" disabled={setEntitlement.isPending} />
      {contact && <p className="text-sm">Kontak: {contact.full_name} · {contact.address || 'Alamat belum diisi'} · {contact.phone || 'Telepon belum diisi'}</p>}
      <details className="space-y-2"><summary className="cursor-pointer text-sm font-medium">Tinjau kandidat mustahik</summary>
        <label className="block text-sm">Cari kandidat<Input value={candidateSearch} onChange={e => { setCandidateSearch(e.target.value); setCandidatePage(1) }} /></label>
        {candidates.isError ? <p role="alert">Kandidat gagal dimuat.</p> : candidates.isLoading ? <p>Memuat kandidat...</p> : <div className="space-y-1">{candidatesList.map(m => <div key={m.id} className="flex items-center justify-between gap-2 text-sm"><span>{m.nama} · {m.alamat || 'Alamat belum diisi'}{!m.contact_id && ' · perlu ditautkan ke Kontak'}</span><Button type="button" size="sm" variant="outline" disabled={!m.contact_id} onClick={() => { if (!m.contact_id) return; changed(); setCategory('mustahik'); setCandidateId(m.id); setQuota(''); setNote(''); setContact({ id: m.contact_id, full_name: m.nama, address: m.alamat, phone: m.no_telp, active: true, version: 1 }) }}>Pilih</Button></div>)}</div>}
        <div className="flex items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={candidatePage <= 1} onClick={() => setCandidatePage(p => p - 1)}>Sebelumnya</Button><span className="text-sm">Hal. {candidatePage}</span><Button type="button" size="sm" variant="outline" disabled={candidatePage * 10 >= (candidates.data?.totalCount ?? 0)} onClick={() => setCandidatePage(p => p + 1)}>Berikutnya</Button></div>
      </details>
      <div className="space-y-1 text-sm"><label htmlFor="entitlement-category">Kategori hak</label><Select value={category} onValueChange={value => { changed(); setCategory(value as 'mustahik' | 'pengurban'); setCandidateId(null); setQuota(''); setNote('') }}><SelectTrigger id="entitlement-category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mustahik">Mustahik</SelectItem><SelectItem value="pengurban">Pengurban</SelectItem></SelectContent></Select></div>
      <label className="block text-sm">Kuota yang disetujui <span className="text-muted-foreground">(kosongkan untuk jumlah awal)</span><Input type="number" min="0" step="1" value={quota} onChange={e => { changed(); setQuota(e.target.value) }} /></label>
      <p className="text-sm text-muted-foreground">Jumlah awal mengikuti pengaturan event. Pengurus dapat menyesuaikan jumlah untuk orang ini.</p>
      <label className="block text-sm">Catatan keputusan pengurus<Input value={note} maxLength={2000} onChange={e => { changed(); setNote(e.target.value) }} placeholder="Wajib jika orang memiliki kedua kategori hak" /></label>
      {message && <p role="status" className="text-sm">{message}</p>}
      <Button type="button" disabled={setEntitlement.isPending || !contact} onClick={() => void submit()}>{setEntitlement.isPending ? 'Menyimpan...' : 'Simpan hak penerima'}</Button>
    </div>
    <div className="space-y-3 rounded-md border p-4"><h3 className="font-semibold">Hak penerima yang ditetapkan</h3>
      <label className="block text-sm">Cari penerima<Input value={listSearch} onChange={e => { setListSearch(e.target.value); setPage(1) }} /></label>
      {entitlements.isError ? <p role="alert">Daftar hak gagal dimuat.</p> : entitlements.isLoading ? <p>Memuat hak...</p> : entitlements.data?.data.length ? entitlements.data.data.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm"><span>{item.full_name} · {item.address || 'Alamat belum diisi'} · {item.category === 'mustahik' ? 'Mustahik' : 'Pengurban'}</span><span>{item.approved_quota} kupon (awal {item.default_quota})</span><Button type="button" size="sm" variant="outline" onClick={() => { changed(); setContact({ id: item.contact_id, full_name: item.full_name, address: item.address, phone: item.phone, active: true, version: 1 }); setCandidateId(item.mustahik_id); setCategory(item.category); setQuota(String(item.approved_quota)); setNote(item.decision_note ?? '') }}>Ubah hak</Button></div>) : <p className="text-sm">Belum ada hak yang ditetapkan.</p>}
      <div className="flex items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Sebelumnya</Button><span className="text-sm">Hal. {page} · {entitlements.data?.total ?? 0} hak</span><Button type="button" size="sm" variant="outline" disabled={page * 20 >= (entitlements.data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Berikutnya</Button></div>
    </div>
  </section>
}
