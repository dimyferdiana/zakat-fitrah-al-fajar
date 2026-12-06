import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { UnsavedNavigationGuard } from '@/components/data-master/UnsavedNavigationGuard'
import { contactError, contactRpc, useContactMutation, useContactSources } from '@/hooks/useContacts'
import type { ContactSummary, SourceRecord } from '@/hooks/useContacts'

export function ContactReview({ onBack, sourceId }: { onBack: () => void; sourceId?: string | null }) {
  const [status, setStatus] = useState('unreviewed')
  const [page, setPage] = useState(1)
  const [source, setSource] = useState<SourceRecord | null>(null)
  const [name, setName] = useState('')
  const [reason, setReason] = useState('')
  const [selected, setSelected] = useState<ContactSummary | null>(null)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [pickerEditorOpen, setPickerEditorOpen] = useState(false)
  const pending = useRef<{ signature: string; id: string; name: string; args: Record<string, unknown> } | null>(null)
  const query = useContactSources(status || null, page)
  const mutation = useContactMutation()
  const openedSource = useRef<string | null>(null)
  useEffect(() => {
    if (!sourceId || openedSource.current === sourceId) return
    openedSource.current = sourceId
    let cancelled = false
    void contactRpc<SourceRecord>('contact_source_get_v1', { p_id: sourceId }).then(item => {
      if (cancelled) return
      setSource(item); setName(item.nama_lengkap || item.nama_kk); setReason(''); setSelected(null); setError(''); pending.current = null
    }).catch(cause => { if (!cancelled) setError(contactError(cause)) })
    return () => { cancelled = true; openedSource.current = null }
  }, [sourceId])
  const dirty = !!source && (!!reason || !!selected || name !== (source.nama_lengkap || source.nama_kk))
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty])
  const close = () => { if (working) return; if (dirty) setConfirmClose(true); else setSource(null) }
  const open = (item: SourceRecord) => { setSource(item); setName(item.nama_lengkap || item.nama_kk); setReason(''); setSelected(null); setError(''); pending.current = null }
  const submit = async (action: 'individual' | 'household' | 'link' | 'member') => {
    if (!source) return
    if (!reason.trim()) { setError('Alasan keputusan wajib diisi.'); document.getElementById('source-reason')?.focus(); return }
    if ((action === 'individual' || action === 'link') && !name.trim()) { setError('Nama lengkap wajib diisi.'); document.getElementById('source-name')?.focus(); return }
    if ((action === 'link' || action === 'member') && !selected) { setError('Pilih kontak terlebih dahulu.'); return }
    setWorking(true); setError('')
    try {
      const signature = JSON.stringify({ source: source.id, action, name: name.trim(), reason: reason.trim(), selected: selected?.id })
      if (pending.current?.signature === signature) {
        await mutation.mutateAsync({ name: pending.current.name, args: { p_request: pending.current.id, ...pending.current.args } })
        setSource(null); await query.refetch(); return
      }
      if (action === 'member') {
        if (!source.mapping_id) throw new Error('Tinjau rumah tangga terlebih dahulu.')
        const args = { p_mapping: source.mapping_id, p_contact: selected!.id, p_reason: reason.trim() }
        pending.current = { signature, id: crypto.randomUUID(), name: 'contact_source_member_v1', args }
        await mutation.mutateAsync({ name: 'contact_source_member_v1', args: { p_request: pending.current.id, ...args } })
      } else {
        if ((action === 'individual' || action === 'link') && !source.identitas_terverifikasi) await contactRpc('loan_confirm_individual', { p_person_id: source.id, p_name: name.trim() })
        if (action === 'household' && source.jenis_identitas !== 'rumah_tangga') await contactRpc('person_confirm_household', { p_person_id: source.id })
        const version = await contactRpc<string>('contact_source_version_v1', { p_id: source.id })
        const args = { p_source: source.id, p_expected: version, p_action: action === 'household' ? 'review' : action === 'link' ? 'link' : 'create', p_contact: action === 'link' ? selected!.id : null, p_reason: reason.trim() }
        pending.current = { signature, id: crypto.randomUUID(), name: 'contact_review_source_v1', args }
        await mutation.mutateAsync({ name: 'contact_review_source_v1', args: { p_request: pending.current.id, ...args } })
      }
      setSource(null); await query.refetch()
    } catch (cause) {
      setError(contactError(cause))
      const refreshed = await query.refetch()
      if (cause instanceof Error && cause.message.includes('SOURCE_CHANGED')) {
        pending.current = null
        const current = refreshed.data?.data.find(item => item.id === source.id)
        if (current) setSource(current)
      }
    } finally { setWorking(false) }
  }
  return <div className="space-y-4">{dirty && !pickerEditorOpen && <UnsavedNavigationGuard title="Buang keputusan yang belum disimpan?" description="Nama, alasan dan pilihan Kontak yang belum disimpan akan hilang." />}<div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-semibold">Pemeriksaan data lama</h2><p className="text-sm text-muted-foreground">Sumber rumah tangga tidak otomatis memindahkan transaksi ke anggota.</p></div><Button variant="outline" onClick={onBack}>Kembali ke Kontak</Button></div>{!source && error && <p role="alert">{error}</p>}
    <div className="max-w-xs text-sm font-medium"><label htmlFor="source-status">Status sumber</label><Select value={status || "all"} onValueChange={value => { setStatus(value === "all" ? "" : value); setPage(1) }}><SelectTrigger id="source-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="unreviewed">Belum ditinjau</SelectItem><SelectItem value="needs_decision">Perlu keputusan</SelectItem><SelectItem value="linked">Terhubung</SelectItem><SelectItem value="all">Semua</SelectItem></SelectContent></Select></div>
    {query.isLoading ? <p>Memuat sumber...</p> : query.isError ? <p role="alert">{contactError(query.error)} <Button variant="link" onClick={() => void query.refetch()}>Coba lagi</Button></p> : <div className="space-y-2">{query.data?.data.length ? query.data.data.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"><div><strong>{item.nama_lengkap || item.nama_kk}</strong><p className="break-all text-sm text-muted-foreground">Sumber: muzakki lama · {item.jenis_identitas.replaceAll('_', ' ')} · {item.status.replaceAll('_', ' ')} · {item.id}</p>{item.decision && <p className="break-all text-sm">Keputusan: {item.decision} · Alasan: {item.reason || 'Tidak tersedia'} · Pelaku: {item.actor_id || 'Tidak tersedia'} · {item.decided_at ? new Date(item.decided_at).toLocaleString('id-ID') : 'Waktu tidak tersedia'}</p>}{item.contact_id && <p className="break-all text-sm">Kontak: {item.contact_id}</p>}</div>{item.status !== 'linked' && <Button size="sm" onClick={() => open(item)}>Tinjau</Button>}</div>) : <p>Tidak ada sumber pada filter ini.</p>}</div>}
    <div className="flex items-center gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button><span>Hal. {page}</span><Button variant="outline" disabled={page * 20 >= (query.data?.total ?? 0)} onClick={() => setPage(page + 1)}>Berikutnya</Button></div>
    {source && <Dialog open onOpenChange={openState => { if (!openState) close() }}><DialogContent><DialogHeader><DialogTitle>Tinjau data sumber</DialogTitle><DialogDescription>{source.nama_kk} · {source.id}. Keputusan tidak memindahkan transaksi lama.</DialogDescription></DialogHeader>
      <label className="block text-sm font-medium" htmlFor="source-name">Nama lengkap individu<Input id="source-name" value={name} onChange={event => setName(event.target.value)} disabled={working} /></label>
      <label className="block text-sm font-medium" htmlFor="source-reason">Alasan keputusan *<Input id="source-reason" value={reason} onChange={event => setReason(event.target.value)} disabled={working} /></label>
      {source.jenis_identitas !== 'rumah_tangga' && <><p className="text-sm">Jika sumber ini satu individu, buat Kontak dari sumber yang sudah diverifikasi atau hubungkan ke Kontak yang ada. Identitas sumber yang terhubung mengikuti Kontak; kontrak pinjaman terkait dapat memerlukan peninjauan.</p><ContactPicker disabled={working} onEditorOpenChange={setPickerEditorOpen} onSelect={setSelected} />{selected && <p className="break-all text-sm">Dipilih: {selected.full_name} · {selected.id}</p>}</>}
      {source.jenis_identitas === 'rumah_tangga' && source.mapping_id && <><p className="text-sm">Pilih atau tambahkan anggota. Riwayat sumber tetap pada rumah tangga.</p><ContactPicker disabled={working} onEditorOpenChange={setPickerEditorOpen} onSelect={setSelected} />{selected && <p className="break-all text-sm">Anggota: {selected.full_name} · {selected.id}</p>}</>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter><Button variant="outline" disabled={working} onClick={close}>Batal</Button>{source.jenis_identitas === 'rumah_tangga' && source.mapping_id ? <Button disabled={working || !selected} onClick={() => void submit('member')}>Hubungkan anggota</Button> : <>{source.jenis_identitas !== 'individu' && source.jenis_identitas !== 'rumah_tangga' && <Button variant="outline" disabled={working} onClick={() => void submit('household')}>Tandai rumah tangga</Button>}{source.jenis_identitas !== 'rumah_tangga' && <><Button variant="outline" disabled={working || !selected} onClick={() => void submit('link')}>Gunakan kontak</Button><Button disabled={working} onClick={() => void submit('individual')}>{working ? 'Menyimpan...' : 'Konfirmasi individu'}</Button></>}{source.jenis_identitas === 'rumah_tangga' && <Button disabled={working} onClick={() => void submit('household')}>Tinjau rumah tangga</Button>}</>}</DialogFooter>
    </DialogContent></Dialog>}
    <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Buang keputusan yang belum disimpan?</AlertDialogTitle><AlertDialogDescription>Nama, alasan dan pilihan Kontak yang belum disimpan akan hilang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan meninjau</AlertDialogCancel><AlertDialogAction onClick={() => setSource(null)}>Buang perubahan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}
