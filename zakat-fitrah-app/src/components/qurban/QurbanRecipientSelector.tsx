import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { contactRpc } from '@/hooks/useContacts'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export type RecipientChoice = { id: string; contact_id: string; full_name: string; address: string | null; phone: string | null; category: 'mustahik' | 'pengurban'; approved_quota: number; available_quota: number }
type Selection = RecipientChoice & { requested: number }
type Page = { total: number; data: RecipientChoice[] }
type BatchItem = { request_id: string; event_id: string; entitlement_id: string; count: number; expires_at: string; name: string; category: string }
type BatchResult = { request_id: string; status: 'success' | 'failed'; error?: string }
function issuanceError(error?: string) {
  if (error?.includes('QURBAN_QUOTA_EXCEEDED')) return 'kuota tersisa tidak mencukupi; muat ulang dan tinjau kembali'
  if (error?.includes('QURBAN_PAYMENT_OR_ENTITLEMENT_CHANGED')) return 'pembayaran atau bagian berubah; tinjau kembali hak pengurban'
  if (error?.includes('QURBAN_LEGACY_SHARE_REVIEW_REQUIRED')) return 'kupon share lama perlu ditinjau sebelum penerbitan'
  if (error?.includes('QURBAN_MUSTAHIK_CONTACT_MISMATCH')) return 'hubungan mustahik dan Kontak berubah; tinjau kembali hak'
  if (error?.includes('QURBAN_EVENT_MISMATCH')) return 'hak tidak sesuai dengan kegiatan'
  return error || 'periksa kembali hak penerima'
}

export function QurbanRecipientSelector({ eventId, eventName }: { eventId: string; eventName: string }) {
  const { user } = useAuth()
  const cache = useQueryClient()
  const storageKey = `qurban:issue:${user?.id ?? 'unknown'}:${eventId}`
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Record<string, Selection>>({})
  const [review, setReview] = useState(false)
  const [expiry, setExpiry] = useState('')
  const [pending, setPending] = useState<BatchItem[]>(() => { try { return JSON.parse(sessionStorage.getItem(storageKey) || '[]') as BatchItem[] } catch { return [] } })
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<{ name: string; category: string; status: string; error?: string }[]>([])
  const [message, setMessage] = useState('')
  const query = useQuery({ queryKey: ['qurban-recipient-selection', eventId, search, category, page],
    queryFn: ({ signal }) => contactRpc<Page>('qurban_recipient_selection_v1', { p_event: eventId, p_search: search.trim() || null, p_category: category === 'all' ? null : category, p_page: page, p_page_size: 25 }, signal) })
  const rows = query.data?.data ?? []
  const eligible = rows.filter(row => row.available_quota > 0)
  const selectedOnPage = eligible.filter(row => selected[row.id]).length
  const selections = useMemo(() => Object.values(selected), [selected])
  const individuals = new Set(selections.map(row => row.contact_id)).size
  const coupons = selections.reduce((sum, row) => sum + (Number.isSafeInteger(row.requested) ? row.requested : 0), 0)
  const invalid = selections.some(row => !Number.isSafeInteger(row.requested) || row.requested < 1 || row.requested > row.available_quota)
  const setPageSelection = (checked: boolean) => setSelected(previous => {
    const next = { ...previous }
    for (const row of eligible) { if (checked) next[row.id] ??= { ...row, requested: row.available_quota }; else delete next[row.id] }
    return next
  })
  const toggle = (row: RecipientChoice, checked: boolean) => setSelected(previous => {
    const next = { ...previous }; if (checked) next[row.id] = { ...row, requested: row.available_quota }; else delete next[row.id]; return next
  })
  const submit = async () => {
    let items = pending
    if (!items.length) {
      if (invalid || selections.length === 0 || !expiry || !Number.isFinite(new Date(expiry).getTime()) || new Date(expiry).getTime() <= Date.now()) { setMessage('Periksa jumlah kupon dan pilih tanggal berlaku di masa depan.'); return }
      items = selections.map(row => ({ request_id: crypto.randomUUID(), event_id: eventId, entitlement_id: row.id, count: row.requested, expires_at: new Date(expiry).toISOString(), name: row.full_name, category: row.category }))
      try { sessionStorage.setItem(storageKey, JSON.stringify(items)); setPending(items) } catch { setMessage('Penyimpanan pemulihan browser tidak tersedia. Penerbitan belum dikirim.'); return }
    }
    setBusy(true); setMessage('')
    try {
      const responses: BatchResult[] = []
      for (let offset = 0; offset < items.length; offset += 500) {
        const batch = items.slice(offset, offset + 500).map(item => ({ request_id: item.request_id, event_id: item.event_id, entitlement_id: item.entitlement_id, count: item.count, expires_at: item.expires_at }))
        responses.push(...await contactRpc<BatchResult[]>('qurban_issue_batch_v1', { p_items: batch }))
      }
      if (responses.length !== items.length || new Set(responses.map(r => r.request_id)).size !== items.length || responses.some(r => !items.some(item => item.request_id === r.request_id))) throw new Error('Respons batch tidak lengkap')
      const byRequest = new Map(responses.map(row => [row.request_id, row]))
      setResults(items.map(item => ({ name: item.name, category: item.category, status: byRequest.get(item.request_id)!.status, error: byRequest.get(item.request_id)!.error })))
      const success = new Set(items.filter(item => byRequest.get(item.request_id)?.status === 'success').map(item => item.entitlement_id))
      setSelected(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => !success.has(id))))
      sessionStorage.removeItem(storageKey); setPending([])
      setReview(false)
      setMessage('Hasil penerbitan ditampilkan untuk setiap hak. Hak yang gagal tetap dipilih agar dapat ditinjau kembali.')
      await Promise.all(['qurban-coupons', 'qurban-dashboard', 'qurban-muzakki-distribution-status', 'qurban-recipient-selection'].map(key => cache.invalidateQueries({ queryKey: [key] })))
      await cache.invalidateQueries({ queryKey: ['contacts','qurban-history'] })
    } catch {
      setReview(false)
      setMessage('Hasil penerbitan belum pasti. Coba lagi dengan permintaan yang sama; jangan membuat pilihan baru.')
    } finally { setBusy(false) }
  }
  return <section className="space-y-4 rounded-md border p-4" aria-label="Pilih penerima kupon">
    <h3 className="font-semibold">Pilih penerima kupon</h3>
    {pending.length > 0 && <p role="alert" className="text-sm">Ada penerbitan yang hasilnya belum pasti untuk {pending.length} hak. <Button type="button" disabled={busy} onClick={() => void submit()}>Coba lagi dengan permintaan yang sama</Button></p>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {results.length > 0 && <div className="space-y-1 text-sm" aria-label="Hasil penerbitan">{results.map((row, i) => <p key={i}>{row.name} · {row.category} · {row.status === 'success' ? 'berhasil' : `gagal: ${issuanceError(row.error)}`}</p>)}</div>}
    <p className="text-sm text-muted-foreground">Pilih hak yang sudah ditetapkan untuk {eventName}. Pilihan tetap tersimpan saat berpindah halaman atau filter, dan direset jika hak diubah.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm">Cari nama, alamat, atau telepon<Input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} /></label>
      <div className="space-y-1 text-sm"><label htmlFor="recipient-category">Kategori hak</label><Select value={category} onValueChange={value => { setCategory(value); setPage(1) }}><SelectTrigger id="recipient-category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Semua kategori</SelectItem><SelectItem value="mustahik">Mustahik</SelectItem><SelectItem value="pengurban">Pengurban</SelectItem></SelectContent></Select></div>
    </div>
    <div className="flex items-center gap-2"><Checkbox id="choose-recipient-page" disabled={busy || pending.length > 0 || query.isLoading || eligible.length === 0} checked={eligible.length > 0 && selectedOnPage === eligible.length ? true : selectedOnPage > 0 ? 'indeterminate' : false} onCheckedChange={v => setPageSelection(v === true)} /><label htmlFor="choose-recipient-page" className="text-sm">Pilih semua yang berkuota pada halaman ini</label></div>
    {query.isLoading ? <p>Memuat penerima...</p> : query.isError ? <p role="alert">Penerima tidak dapat dimuat. <Button variant="link" onClick={() => void query.refetch()}>Coba lagi</Button></p> : rows.length ? <div className="space-y-1">{rows.map(row => <div key={row.id} className="flex items-center gap-3 border-b py-2 text-sm"><Checkbox aria-label={`Pilih ${row.full_name}, ${row.category}`} disabled={busy || pending.length > 0 || row.available_quota === 0} checked={!!selected[row.id]} onCheckedChange={v => toggle(row, v === true)} /><span>{row.full_name} · {row.address || 'Alamat belum diisi'} · {row.phone || 'Telepon belum diisi'} · {row.category === 'mustahik' ? 'Mustahik' : 'Pengurban'} · tersedia {row.available_quota} dari {row.approved_quota}</span></div>)}</div> : <p className="text-sm">Tidak ada hak yang cocok.</p>}
    <div className="flex items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={page <= 1 || query.isLoading} onClick={() => setPage(p => p - 1)}>Sebelumnya</Button><span className="text-sm">Hal. {page} · {query.data?.total ?? 0} hak</span><Button type="button" size="sm" variant="outline" disabled={query.isLoading || page * 25 >= (query.data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Berikutnya</Button></div>
    <p className="text-sm" aria-live="polite">{individuals} individu · {selections.length} hak dipilih · {coupons} kupon diminta</p>
    <Button type="button" disabled={selections.length === 0 || pending.length > 0 || busy} onClick={() => setReview(true)}>Tinjau pilihan</Button>
    <Dialog open={review} onOpenChange={setReview}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Ringkasan penerima — {eventName}</DialogTitle><DialogDescription>{individuals} individu · {selections.length} hak · {coupons} kupon diminta. Jumlah tersedia akan diperiksa saat penerbitan.</DialogDescription></DialogHeader>
      {selections.map(row => <label key={row.id} className="block border-b pb-2 text-sm">{row.full_name} · {row.category === 'mustahik' ? 'Mustahik' : 'Pengurban'} · tersedia {row.available_quota} dari {row.approved_quota}<Input type="number" min="1" max={row.available_quota} step="1" aria-label={`Jumlah kupon ${row.full_name}, ${row.category}`} value={Number.isNaN(row.requested) ? '' : row.requested} onChange={e => { const value = e.target.value === '' ? NaN : Number(e.target.value); setSelected(previous => ({ ...previous, [row.id]: { ...previous[row.id], requested: value } })) }} /></label>)}
      {invalid && <p role="alert" className="text-sm text-destructive">Isi jumlah kupon antara satu dan kuota yang disetujui untuk setiap hak.</p>}
      <label className="block text-sm">Berlaku hingga<Input type="datetime-local" value={expiry} disabled={busy || pending.length > 0} onChange={e => setExpiry(e.target.value)} /></label>
      <p className="text-sm text-muted-foreground">Server memeriksa hak dan sisa kuota saat penerbitan.</p>
      <Button type="button" disabled={invalid || busy || pending.length > 0} onClick={() => void submit()}>{busy ? 'Menerbitkan...' : 'Terbitkan kupon'}</Button>
      <Button type="button" variant="outline" onClick={() => setReview(false)}>Kembali ke pilihan</Button>
    </DialogContent></Dialog>
  </section>
}
