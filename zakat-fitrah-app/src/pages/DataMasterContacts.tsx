import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { ButtonGroup } from '@/components/ui/button-group'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { AlertTriangle, Filter, LayoutGrid, List, Settings, X } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ToolbarBreadcrumb, type ToolbarBreadcrumbItem } from '@/components/layouts/ToolbarBreadcrumb'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { ContactEditor } from '@/components/data-master/ContactEditor'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { ContactReview } from '@/components/data-master/ContactReview'
import { ContactIssueQueue } from '@/components/data-master/ContactIssueQueue'
import { ContactZakatHistory } from '@/components/data-master/ContactZakatHistory'
import { ContactQurbanHistory } from '@/components/data-master/ContactQurbanHistory'
import { FamilyCorrection } from '@/components/data-master/FamilyCorrection'
import { WargaImportDialog } from '@/components/data-master/WargaImportDialog'
import { useAuth } from '@/lib/auth'
import { contactError, contactRpc, useContact, useContactAudit, useContactFamily, useContactImpact, useContactMutation, useContacts } from '@/hooks/useContacts'
import type { ContactFamily, ContactSummary } from '@/hooks/useContacts'

function ContactName({ id }: { id: string }) {
  const contact = useContact(id)
  if (contact.isLoading) return <span>Memuat anggota...</span>
  return <span>{contact.data?.full_name ?? 'Kontak tidak tersedia'} · {id}</span>
}
function ContactProfile({ id, onBack, onNew, previousLabel = 'Kontak', earlier = [] }: { id: string; onBack: () => void; onNew: () => void; previousLabel?: string; earlier?: ToolbarBreadcrumbItem[] }) {
  const { hasRole } = useAuth()
  const query = useContact(id)
  const family = useContactFamily(id)
  const audit = useContactAudit(id)
  const impact = useContactImpact(id)
  const mutation = useContactMutation()
  const [profileTab, setProfileTab] = useState('identitas')
  const zakatSummary = useQuery({ queryKey: ['contacts', 'zakat-profile', id, 1], enabled: import.meta.env.VITE_OFFLINE_MODE !== 'true', queryFn: () => contactRpc<{ total: number; programs: unknown[] }>('contact_profile_zakat_v1', { p_id: id, p_page: 1, p_page_size: 20 }) })
  const qurbanSummary = useQuery({ queryKey: ['contacts', 'qurban-history', id, 1], enabled: import.meta.env.VITE_OFFLINE_MODE !== 'true', queryFn: () => contactRpc<{ total: number }>('contact_profile_qurban_v1', { p_id: id, p_page: 1, p_page_size: 20 }) })
  const [historyView, setHistoryView] = useState<'program' | 'transaksi' | 'qurban' | null>(null)
  const qurbanDistribution = useQuery({ queryKey: ['contacts', 'qurban-history', id, 'distribution', 1], enabled: import.meta.env.VITE_OFFLINE_MODE !== 'true', queryFn: () => contactRpc<{ rights_total: number; coupons_total: number }>('contact_qurban_distribution_history_v1', { p_contact: id, p_page: 1, p_page_size: 20 }) })
  const [editorVersion, setEditorVersion] = useState(0)
  const [identityDirty, setIdentityDirty] = useState(false)
  const [identityBusy, setIdentityBusy] = useState(false)
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
  useEffect(() => { setToolbar(document.getElementById('muzakki-toolbar-detail')) }, [id])
  const [statusOpen, setStatusOpen] = useState(false)
  const [confirmStatusClose, setConfirmStatusClose] = useState(false)
  const [statusReason, setStatusReason] = useState('')
  const [familyTarget, setFamilyTarget] = useState<ContactFamily | null>(null)
  const [familyCorrection, setFamilyCorrection] = useState<ContactFamily | null>(null)
  const [latestRelation, setLatestRelation] = useState<ContactFamily | null>(null)
  const [relationConflict, setRelationConflict] = useState(false)
  const [relationReason, setRelationReason] = useState('')
  const [confirmRelationClose, setConfirmRelationClose] = useState(false)
  const [selectedFamily, setSelectedFamily] = useState<ContactSummary | null>(null)
  const [familyType, setFamilyType] = useState('keluarga')
  const [familyReason, setFamilyReason] = useState('')
  const [responsible, setResponsible] = useState('')
  const [pickerEditorOpen, setPickerEditorOpen] = useState(false)
  const [error, setError] = useState('')
  const [statusRequest, setStatusRequest] = useState(() => crypto.randomUUID())
  const [statusConflict, setStatusConflict] = useState(false)
  const [familyRequest, setFamilyRequest] = useState(() => crypto.randomUUID())
  const [relationRequest, setRelationRequest] = useState(() => crypto.randomUUID())
  const familyDirty = !!(selectedFamily || familyReason || familyType !== 'keluarga' || responsible)
  useEffect(() => {
    if (!familyDirty && !(statusOpen && statusReason) && !(familyTarget && relationReason)) return
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [familyDirty, statusOpen, statusReason, familyTarget, relationReason])
  if (query.isLoading) return <p>Memuat rincian Kontak...</p>
  if (query.isError || !query.data) return <div><p role="alert">{contactError(query.error)}</p><Button variant="outline" onClick={() => void query.refetch()}>Coba lagi</Button> <Button variant="outline" onClick={onBack}>Kembali</Button></div>
  const contact = query.data
  const closeStatus = () => { if (mutation.isPending) return; if (statusReason) setConfirmStatusClose(true); else { setStatusOpen(false); setError('') } }
  const closeRelation = () => { if (mutation.isPending) return; if (relationReason) setConfirmRelationClose(true); else { setFamilyTarget(null); setError('') } }
  const changeStatus = async () => {
    if (!statusReason.trim()) { setError('Alasan perubahan status wajib diisi.'); document.getElementById('status-reason')?.focus(); return }
    setError('')
    try { await mutation.mutateAsync({ name: 'contact_set_active_v1', args: { p_request: statusRequest, p_id: contact.id, p_expected_version: contact.version, p_active: !contact.active, p_reason: statusReason.trim() } }); setStatusOpen(false); setStatusReason(''); setStatusRequest(crypto.randomUUID()); setEditorVersion(value => value + 1) } catch (cause) { setError(contactError(cause)); if (cause instanceof Error && cause.message.includes('VERSION_CONFLICT')) { setStatusConflict(true); void Promise.all([query.refetch(), impact.refetch()]) } }
  }
  const addFamily = async () => {
    if (!selectedFamily) { setError('Pilih anggota keluarga.'); return }
    if (!familyType.trim()) { setError('Jenis hubungan wajib diisi.'); document.getElementById('family-type')?.focus(); return }
    if (!familyReason.trim()) { setError('Alasan hubungan wajib diisi.'); document.getElementById('family-reason')?.focus(); return }
    if (selectedFamily.id === contact.id) { setError('Kontak tidak dapat menjadi anggota keluarganya sendiri.'); return }
    setError('')
    try { await mutation.mutateAsync({ name: 'contact_family_create_v1', args: { p_request: familyRequest, p_contact: contact.id, p_related: selectedFamily.id, p_relationship: familyType.trim(), p_responsible: responsible === 'self' ? contact.id : responsible === 'member' ? selectedFamily.id : null, p_reason: familyReason.trim() } }); setSelectedFamily(null); setFamilyReason(''); setFamilyType('keluarga'); setResponsible(''); setFamilyRequest(crypto.randomUUID()) } catch (cause) { setError(contactError(cause)) }
  }
  const changeRelation = async () => {
    if (!familyTarget) return
    if (!relationReason.trim()) { setError('Alasan perubahan hubungan wajib diisi.'); document.getElementById('relation-reason')?.focus(); return }
    setError('')
    try { await mutation.mutateAsync({ name: 'contact_family_status_v1', args: { p_request: relationRequest, p_id: familyTarget.id, p_expected_version: familyTarget.version, p_active: !familyTarget.active, p_reason: relationReason.trim() } }); setFamilyTarget(null); setRelationReason(''); setRelationRequest(crypto.randomUUID()) } catch (cause) { setError(contactError(cause)); if (cause instanceof Error && cause.message.includes('VERSION_CONFLICT')) { setRelationConflict(true); const latest = await family.refetch(); setLatestRelation(latest.data?.find(item => item.id === familyTarget.id) ?? null) } }
  }
  return <div className="flex flex-1 flex-col">{toolbar && createPortal(<div className="flex flex-wrap items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr]"><div className="flex min-w-0 items-center gap-3"><Button variant="secondary" onClick={onNew} disabled={identityBusy}>Baru</Button><div className="min-w-0"><ToolbarBreadcrumb previous={previousLabel} earlier={earlier} onPrevious={onBack} /><div className="flex h-5 min-w-0 items-center gap-1"><h1 className="truncate text-sm font-semibold">{contact.full_name}</h1><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-5 w-7" aria-label="Aksi kontak" disabled={identityDirty || identityBusy || pickerEditorOpen}><Settings className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => { setError(''); setStatusConflict(false); setStatusOpen(true) }}>{contact.active ? 'Nonaktifkan' : 'Aktifkan'}</DropdownMenuItem></DropdownMenuContent></DropdownMenu><span id="contact-editor-actions" className="inline-flex h-5 shrink-0" /></div></div></div><ButtonGroup aria-label="Program dan riwayat kontak" className="flex-wrap">{(zakatSummary.data?.programs.length ?? 0) > 0 && <Button variant="outline" size="sm" onClick={() => setHistoryView('program')}>Program Zakat <span className="ml-1 text-primary">{zakatSummary.data?.programs.length}</span></Button>}{(zakatSummary.data?.total ?? 0) > 0 && <Button variant="outline" size="sm" onClick={() => setHistoryView('transaksi')}>Transaksi Zakat <span className="ml-1 text-primary">{zakatSummary.data?.total}</span></Button>}{((qurbanSummary.data?.total ?? 0) > 0 || (qurbanDistribution.data?.rights_total ?? 0) > 0 || (qurbanDistribution.data?.coupons_total ?? 0) > 0) && <Button variant="outline" size="sm" onClick={() => setHistoryView('qurban')}>Qurban <span className="ml-1 text-primary">{qurbanSummary.data?.total ?? 0} partisipasi ? {qurbanDistribution.data?.rights_total ?? 0} hak ? {qurbanDistribution.data?.coupons_total ?? 0} kupon</span></Button>}</ButtonGroup><div /></div>, toolbar)}<div className="grid w-full flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(260px,320px)]"><div className="min-w-0 space-y-6 p-4 lg:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-semibold">{contact.full_name}</h2><p className="break-all text-sm text-muted-foreground">ID {contact.id} · {contact.active ? 'Aktif' : 'Nonaktif'}</p></div></div>
    {!!impact.data?.loan_customers && <Alert className="border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"><AlertTriangle className="h-4 w-4 !text-amber-700 dark:!text-amber-300" /><AlertDescription>Kontak ini terkait nasabah Pinjaman. Perubahan identitas dapat memerlukan peninjauan kontrak.</AlertDescription></Alert>}
    <Tabs value={profileTab} onValueChange={setProfileTab} className="w-full"><TabsList variant="line" className="mb-4 flex-wrap"><TabsTrigger value="identitas">Identitas</TabsTrigger><TabsTrigger value="alamat">Kontak dan Alamat</TabsTrigger><TabsTrigger value="tambahan">Informasi Tambahan</TabsTrigger><TabsTrigger value="keluarga">Keluarga</TabsTrigger></TabsList>
    {toolbar && !pickerEditorOpen && <ContactEditor key={`${contact.id}-${editorVersion}`} inline sectionTabs activeSection={profileTab} onReveal={setProfileTab} contact={contact} onDirtyChange={setIdentityDirty} onBusyChange={setIdentityBusy} externalDirty={familyDirty || !!(statusOpen && statusReason) || !!(familyTarget && relationReason)} onClose={() => setEditorVersion(value => value + 1)} onSaved={() => setEditorVersion(value => value + 1)} />}
    <TabsContent value="keluarga" forceMount hidden={profileTab !== 'keluarga'} className="mt-4"><section className="space-y-3">{family.isLoading ? <p>Memuat keluarga...</p> : family.isError ? <p role="alert">{contactError(family.error)} <Button variant="link" onClick={() => void family.refetch()}>Coba lagi</Button></p> : family.data?.length ? <ul className="space-y-2">{family.data.map(item => <li key={item.id} className="rounded-md border p-3 text-sm"><ContactName id={item.contact_id === id ? item.related_contact_id : item.contact_id} /> · {item.relationship} · {item.active ? 'Aktif' : 'Nonaktif'}{item.responsible_contact_id && <span> · Penanggung jawab: <ContactName id={item.responsible_contact_id} /></span>}<div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => { setError(''); setLatestRelation(null); setRelationConflict(false); setRelationReason(''); setRelationRequest(crypto.randomUUID()); setFamilyTarget(item) }}>{item.active ? 'Nonaktifkan hubungan' : 'Aktifkan hubungan'}</Button>{item.active && hasRole(['admin']) && <Button variant="outline" size="sm" onClick={()=>setFamilyCorrection(item)}>Koreksi anggota</Button>}</div></li>)}</ul> : <p className="text-sm text-muted-foreground">Belum ada hubungan keluarga.</p>}
      {contact.active && <div className="space-y-2 rounded-md border p-3"><ContactPicker label="Pilih anggota keluarga" disabled={identityDirty || identityBusy} onEditorOpenChange={setPickerEditorOpen} onSelect={item => { setSelectedFamily(item); setResponsible(""); setFamilyRequest(crypto.randomUUID()) }} />{selectedFamily && <p className="break-all text-sm">Dipilih: {selectedFamily.full_name} · {selectedFamily.id}</p>}<label className="block text-sm" htmlFor="family-type">Jenis hubungan<Input id="family-type" value={familyType} onChange={event => { setFamilyType(event.target.value); setFamilyRequest(crypto.randomUUID()) }} /></label><div className="text-sm"><label htmlFor="family-responsible">Penanggung jawab</label><Select value={responsible || "none"} onValueChange={value => { setResponsible(value === "none" ? "" : value); setFamilyRequest(crypto.randomUUID()) }}><SelectTrigger id="family-responsible"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Belum ditentukan</SelectItem><SelectItem value="self">{contact.full_name}</SelectItem>{selectedFamily && <SelectItem value="member">{selectedFamily.full_name}</SelectItem>}</SelectContent></Select></div><label className="block text-sm" htmlFor="family-reason">Alasan<Input id="family-reason" value={familyReason} onChange={event => { setFamilyReason(event.target.value); setFamilyRequest(crypto.randomUUID()) }} /></label><Button disabled={!selectedFamily || mutation.isPending} onClick={() => void addFamily()}>Tambahkan hubungan</Button></div>}
    </section></TabsContent></Tabs>
    {historyView && <Dialog open onOpenChange={open => { if (!open) setHistoryView(null) }}><DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>{historyView === 'program' ? 'Program Zakat' : historyView === 'transaksi' ? 'Transaksi Zakat' : 'Riwayat Qurban'}</DialogTitle><DialogDescription>Riwayat yang terhubung dengan kontak {contact.full_name}.</DialogDescription></DialogHeader>{historyView === 'qurban' ? <ContactQurbanHistory key={id} id={id} /> : <ContactZakatHistory id={id} view={historyView} />}</DialogContent></Dialog>}

    </div><aside className="min-w-0 border-t p-4 lg:border-l lg:border-t-0 lg:p-6">    <section className="space-y-2"><h3 className="text-lg font-semibold">Riwayat perubahan</h3>{audit.isLoading ? <p>Memuat riwayat...</p> : audit.isError ? <p role="alert">{contactError(audit.error)} <Button variant="link" onClick={() => void audit.refetch()}>Coba lagi</Button></p> : audit.data?.length ? <ul className="space-y-4">{audit.data.map((item, index, items) => <li key={item.id} className="space-y-4 text-sm">{(index === 0 || new Date(item.created_at).toLocaleDateString('id-ID') !== new Date(items[index - 1].created_at).toLocaleDateString('id-ID')) && <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><span>{new Date(item.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</span><span className="h-px flex-1 bg-border" /></div>}<div className="flex gap-3"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-muted text-xs font-medium text-muted-foreground">{item.actor_name?.trim().split(/\s+/).slice(0, 2).map(part => part[0].toUpperCase()).join('') || '–'}</span><div className="min-w-0 space-y-1"><p className="text-xs text-muted-foreground"><span className="font-medium">{item.actor_name || 'Nama akun tidak tersedia'}</span> <span aria-hidden="true">&middot;</span> {new Date(item.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p><p className="font-medium">{item.action.replaceAll('_', ' ')}</p>{item.reason && <p>{item.reason}</p>}<p className="text-xs text-muted-foreground">Sumber: {item.source}</p><details><summary className="cursor-pointer text-xs text-primary">Lihat perubahan</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-muted p-2 text-xs">{JSON.stringify({ sebelum: item.before_value, sesudah: item.after_value }, null, 2)}</pre></details></div></div></li>)}</ul> : <p className="text-sm text-muted-foreground">Belum ada riwayat perubahan.</p>}</section></aside></div>
    {error && !statusOpen && !familyTarget && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {familyCorrection && <Dialog open onOpenChange={open=>{if(!open)setFamilyCorrection(null)}}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Koreksi hubungan keluarga</DialogTitle><DialogDescription>Periksa dampak dan alasan sebelum memperbaiki anggota yang salah.</DialogDescription></DialogHeader><FamilyCorrection relationId={familyCorrection.id} replaceId={familyCorrection.contact_id===id?familyCorrection.related_contact_id:familyCorrection.contact_id} onDone={()=>setFamilyCorrection(null)} /></DialogContent></Dialog>}
    {statusOpen && <Dialog open onOpenChange={open => { if (!open) closeStatus() }}><DialogContent><DialogHeader><DialogTitle>{contact.active ? 'Nonaktifkan Kontak' : 'Aktifkan Kontak'}</DialogTitle><DialogDescription>Kontak nonaktif tidak dapat dipilih untuk hubungan dan transaksi baru pada alur yang sudah terintegrasi. Riwayat tetap tersedia; status program dan akses akun tidak berubah otomatis.</DialogDescription></DialogHeader>
      {impact.isLoading ? <p>Memeriksa dampak...</p> : impact.isError ? <p role="alert">Dampak belum dapat dimuat. <Button variant="link" onClick={() => void impact.refetch()}>Coba lagi</Button></p> : <p className="text-sm">Dampak terkait: {impact.data?.family} hubungan keluarga, {impact.data?.zakat} transaksi zakat, {impact.data?.mustahik} data mustahik, {impact.data?.qurban_shares} share Qurban, {impact.data?.loan_customers} nasabah dan {impact.data?.linked_accounts} akun.</p>}
      <label htmlFor="status-reason" className="text-sm font-medium">Alasan *<Input id="status-reason" value={statusReason} onChange={event => { setStatusReason(event.target.value); setStatusRequest(crypto.randomUUID()) }} /></label>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{statusConflict && <Button variant="outline" disabled={query.isFetching || impact.isFetching || impact.isError} onClick={() => { setStatusConflict(false); setStatusRequest(crypto.randomUUID()); setError('Tinjau status dan dampak terbaru sebelum konfirmasi.') }}>Tinjau status terbaru</Button>}<DialogFooter><Button variant="outline" onClick={closeStatus} disabled={mutation.isPending}>Batal</Button><Button disabled={mutation.isPending || impact.isLoading || impact.isError || statusConflict} onClick={() => void changeStatus()}>{mutation.isPending ? 'Menyimpan...' : 'Konfirmasi'}</Button></DialogFooter></DialogContent></Dialog>}
    <AlertDialog open={confirmStatusClose} onOpenChange={setConfirmStatusClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Buang perubahan status?</AlertDialogTitle><AlertDialogDescription>Alasan yang belum disimpan akan hilang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan mengedit</AlertDialogCancel><AlertDialogAction onClick={() => { setStatusOpen(false); setStatusReason(''); setError('') }}>Buang perubahan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    {familyTarget && <Dialog open onOpenChange={open => { if (!open) closeRelation() }}><DialogContent><DialogHeader><DialogTitle>{familyTarget.active ? 'Nonaktifkan hubungan' : 'Aktifkan hubungan'}</DialogTitle><DialogDescription>Perubahan hubungan keluarga dicatat dalam riwayat.</DialogDescription></DialogHeader><label htmlFor="relation-reason" className="text-sm font-medium">Alasan *<Input id="relation-reason" value={relationReason} onChange={event => { setRelationReason(event.target.value); setRelationRequest(crypto.randomUUID()) }} /></label>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{relationConflict && !latestRelation && <Button variant="outline" onClick={() => { void family.refetch().then(result => setLatestRelation(result.data?.find(item => item.id === familyTarget.id) ?? null)) }}>Muat ulang hubungan</Button>}{latestRelation && <div className="text-sm"><p>Status terbaru: {latestRelation.active ? "Aktif" : "Nonaktif"} - versi {latestRelation.version}</p><Button variant="outline" onClick={() => { setFamilyTarget(latestRelation); setLatestRelation(null); setRelationConflict(false); setRelationRequest(crypto.randomUUID()); setError("Tinjau hubungan terbaru sebelum konfirmasi.") }}>Gunakan versi terbaru untuk meninjau</Button></div>}<DialogFooter><Button variant="outline" onClick={closeRelation} disabled={mutation.isPending}>Batal</Button><Button disabled={mutation.isPending || relationConflict} onClick={() => void changeRelation()}>{mutation.isPending ? 'Menyimpan...' : 'Konfirmasi'}</Button></DialogFooter></DialogContent></Dialog>}
    <AlertDialog open={confirmRelationClose} onOpenChange={setConfirmRelationClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Buang perubahan hubungan?</AlertDialogTitle><AlertDialogDescription>Alasan yang belum disimpan akan hilang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan mengedit</AlertDialogCancel><AlertDialogAction onClick={() => { setFamilyTarget(null); setRelationReason(''); setError('') }}>Buang perubahan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}

export function DataMasterContacts() {
  const navigate = useNavigate()
  const location = useLocation()
  const { hasRole } = useAuth()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(() => params.get('q') ?? '')
  useEffect(() => { setSearch(params.get('q') ?? '') }, [params])
  const filter = params.get('status') ?? 'all'
  const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1)
  const id = params.get('contact')
  const review = params.get('review') === '1'
  const issues = params.get('issues') === '1'
  const [adding, setAdding] = useState(false)
  useEffect(() => { if (!id && params.get('baru') === '1') { setAdding(true); const next = new URLSearchParams(params); next.delete('baru'); setParams(next, { replace: true }) } }, [id, params, setParams])
  const [importOpen, setImportOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draftStatus, setDraftStatus] = useState<string[]>([])
  const view = params.get('view') === 'card' ? 'card' : 'list'
  const [targets, setTargets] = useState<{ action: HTMLElement; search: HTMLElement; filter: HTMLElement; view: HTMLElement } | null>(null)
  useEffect(() => {
    const action = document.getElementById('muzakki-toolbar-action'), searchTarget = document.getElementById('muzakki-toolbar-search'), filterTarget = document.getElementById('muzakki-toolbar-filter'), viewTarget = document.getElementById('muzakki-toolbar-view')
    if (action && searchTarget && filterTarget && viewTarget) setTargets({ action, search: searchTarget, filter: filterTarget, view: viewTarget })
  }, [id, review, issues])
  const query = useContacts(search.trim(), filter === 'active' ? true : filter === 'inactive' ? false : null, page, !id && !review && !issues)
  const update = (values: Record<string, string | null>, replace = false) => { const next = new URLSearchParams(params); Object.entries(values).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key) }); setParams(next, { replace }) }
  const back = (key: 'review' | 'contact') => { const target = params.get('returnTo'); if (target && (['/muzakki', '/mustahik', '/data-master/mustahik'].includes(target) || /^\/(?:penerimaan-(?:uang|beras)|sedekah-receipt|distribusi|mustahik|muzakki)\/[a-zA-Z0-9-]+$/.test(target))) navigate(target, { state: location.state }); else update({ [key]: null }) }
  if (issues) return <ContactIssueQueue onBack={() => update({ issues: null })} />
  if (review) return <ContactReview sourceId={params.get('source')} onBack={() => { if (params.get('source')) update({ review: null, source: null, issues: '1' }); else back('review') }} />
  if (id) {
    const source = params.get('returnTo') || ''
    const trail: ToolbarBreadcrumbItem[] = Array.isArray(location.state?.breadcrumbTrail) ? location.state.breadcrumbTrail.filter((item: unknown): item is ToolbarBreadcrumbItem => !!item && typeof item === 'object' && typeof (item as ToolbarBreadcrumbItem).label === 'string' && typeof (item as ToolbarBreadcrumbItem).to === 'string' && /^\/muzakki(?:\/[a-zA-Z0-9-]+)?$/.test((item as ToolbarBreadcrumbItem).to)) : []
    const last = trail.at(-1)
    const matchesSource = !!last && last.to === source
    const previousLabel = matchesSource ? last.label : source.startsWith('/mustahik') ? 'Mustahik' : source.startsWith('/muzakki') ? 'Muzakki' : source.startsWith('/penerimaan-uang') ? 'Penerimaan Uang' : source.startsWith('/penerimaan-beras') ? 'Penerimaan Beras' : source.startsWith('/distribusi/') ? 'Rincian distribusi' : source.startsWith('/sedekah-receipt/') ? 'Bukti Sedekah' : 'Kontak'
    return <ContactProfile key={id} id={id} previousLabel={previousLabel} earlier={matchesSource ? trail.slice(0, -1) : []} onBack={() => back('contact')} onNew={() => update({ contact: null, returnTo: null, baru: '1' })} />
  }
  return <div className="space-y-4">
    {targets && createPortal(<Button onClick={() => setAdding(true)}>Baru</Button>, targets.action)}
    {targets && createPortal(<div className="flex min-h-9 min-w-0 items-center gap-1 rounded-md border border-input bg-background pl-9 pr-10">{filter !== 'all' && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{filter === 'active' ? 'Aktif' : 'Nonaktif'}<button type="button" aria-label="Hapus filter status" onClick={() => update({ status: null, page: null }, true)}><X className="h-3.5 w-3.5" /></button></span>}<Input aria-label="Cari kontak" placeholder="Cari nama, telepon, atau ID..." value={search} onChange={event => { const value = event.target.value; setSearch(value); update({ q: value || null, page: null }, true) }} className="h-9 min-w-0 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0" /></div>, targets.search)}
    {targets && createPortal(<Popover open={filterOpen} onOpenChange={open => { if (open) setDraftStatus(filter === 'all' ? [] : [filter]); setFilterOpen(open) }}><PopoverTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Filter kontak"><Filter className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent align="end" className="w-72 space-y-4"><p className="font-semibold">Filter Kontak</p><fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Status</legend>{[['active', 'Aktif'], ['inactive', 'Nonaktif']].map(([value, label]) => <label key={value} className="flex items-center gap-2 text-sm"><Checkbox checked={draftStatus.includes(value)} onCheckedChange={checked => setDraftStatus(current => checked === true ? [...current, value] : current.filter(item => item !== value))} />{label}</label>)}</fieldset><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button onClick={() => { update({ status: draftStatus.length === 1 ? draftStatus[0] : null, page: null }, true); setFilterOpen(false) }}>Terapkan</Button></div></PopoverContent></Popover>, targets.filter)}
    {targets && createPortal(<><Button variant={view === 'list' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan daftar" aria-pressed={view === 'list'} onClick={() => update({ view: null }, true)}><List className="h-4 w-4" /></Button><Button variant={view === 'card' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan kartu" aria-pressed={view === 'card'} onClick={() => update({ view: 'card' }, true)}><LayoutGrid className="h-4 w-4" /></Button></>, targets.view)}
    {hasRole(['admin']) && <div className="flex justify-end"><Button variant="outline" onClick={() => setImportOpen(true)}>Import CSV/Excel</Button></div>}
    {query.isLoading ? <p>Memuat Kontak...</p> : query.isError ? <p role="alert">{contactError(query.error)} <Button variant="link" onClick={() => void query.refetch()}>Coba lagi</Button></p> : view === 'list' ? <div className="overflow-x-auto rounded-md border"><Table><TableHeader><TableRow><TableHead>Nama / ID</TableHead><TableHead>Alamat</TableHead><TableHead>Telepon</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{query.data?.data.length ? query.data.data.map(item => <TableRow key={item.id} tabIndex={0} className="cursor-pointer" aria-label={`Buka detail ${item.full_name}`} onClick={() => update({ contact: item.id })} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); update({ contact: item.id }) } }}><TableCell><strong>{item.full_name}</strong><div className="break-all text-xs text-muted-foreground">{item.id}</div></TableCell><TableCell>{item.address || 'Belum diisi'}</TableCell><TableCell>{item.phone || 'Belum diisi'}</TableCell><TableCell>{item.active ? 'Aktif' : 'Nonaktif'}</TableCell></TableRow>) : <TableRow><TableCell colSpan={4} className="p-8 text-center text-muted-foreground">Tidak ada Kontak yang cocok.</TableCell></TableRow>}</TableBody></Table></div> : query.data?.data.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{query.data.data.map(item => <button key={item.id} type="button" onClick={() => update({ contact: item.id })} className="space-y-2 rounded-md border bg-card p-4 text-left hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="block font-semibold">{item.full_name}</span><span className="block text-sm text-muted-foreground">{item.address || 'Alamat belum diisi'}</span><span className="block text-sm text-muted-foreground">{item.phone || 'Telepon belum diisi'} ? {item.active ? 'Aktif' : 'Nonaktif'}</span></button>)}</div> : <p className="rounded-md border p-8 text-center text-sm text-muted-foreground">Tidak ada Kontak yang cocok.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{query.data?.total ?? 0} Kontak · filter {filter === 'active' ? 'aktif' : filter === 'inactive' ? 'nonaktif' : 'semua'}</span><div className="flex items-center gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Sebelumnya</Button><span>Hal. {page}</span><Button variant="outline" disabled={page * 20 >= (query.data?.total ?? 0)} onClick={() => update({ page: String(page + 1) })}>Berikutnya</Button></div></div>
    {adding && <ContactEditor onClose={() => setAdding(false)} onChoose={item => { setAdding(false); update({ contact: item.id }) }} onSaved={id => { setAdding(false); update({ contact: id }) }} />}
    {importOpen && <WargaImportDialog open onOpenChange={setImportOpen} />}
  </div>
}
