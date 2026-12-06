import { useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, LogOut, Search } from 'lucide-react'
import { AppLayout } from '@/components/layouts/AppLayout'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useAuth } from '@/lib/auth'
import { SettingsDraftProvider, useSettingsDraftRegistry } from '@/components/settings/SettingsDraftContext'
import Settings from '@/pages/Settings'
import { DataMasterUPZSettings } from '@/pages/DataMasterUPZSettings'
import { DataMasterPengguna } from '@/pages/DataMasterPengguna'
import { QurbanEvents } from '@/pages/QurbanEvents'
import { LoanPolicyControls } from '@/components/loans/LoanPolicyControls'
import { LoanCollectibilityControls } from '@/components/loans/LoanCollectibilityControls'
import { LoanContractTemplate } from '@/components/loans/LoanContractTemplate'
import { LoanViewerPermissions } from '@/components/loans/LoanViewerPermissions'
import { ProfileForm } from '@/components/settings/ProfileForm'
import { AccountsManagement } from '@/pages/AccountsManagement'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

type Section = 'global' | 'users' | 'zakat' | 'qurban' | 'data-master' | 'pinjaman'
type Entry = { section: Section; label: string; keywords: string; sub?: string }
const modules: { id: Section; label: string; image: string }[] = [
  { id: 'global', label: 'Umum', image: '/images/menu/pengaturan.png' },
  { id: 'users', label: 'Pengguna & akses', image: '/images/menu/kontak.png' },
  { id: 'zakat', label: 'Zakat', image: '/images/menu/zakat.png' },
  { id: 'qurban', label: 'Qurban', image: '/images/menu/qurban.png' },
  { id: 'data-master', label: 'Kontak', image: '/images/menu/kontak.png' },
  { id: 'pinjaman', label: 'Pinjaman Jamaah', image: '/images/menu/pinjaman.png' },
]
const entries: Entry[] = [
  { section: 'global', sub: 'organization', label: 'Informasi organisasi', keywords: 'umum masjid lembaga alamat telepon email' },
  { section: 'global', sub: 'profile', label: 'Profil akun', keywords: 'profil nama alamat telepon akun' },
  { section: 'users', label: 'Pengguna & akses', keywords: 'pengguna undangan akun peran akses' },
  { section: 'zakat', sub: 'nilai-zakat', label: 'Nilai zakat', keywords: 'zakat tahun nilai beras uang' },
  { section: 'zakat', sub: 'hak-amil', label: 'Hak amil', keywords: 'zakat hak amil persentase' },
  { section: 'zakat', sub: 'rekonsiliasi', label: 'Rekonsiliasi', keywords: 'zakat penyesuaian stok' },
  { section: 'zakat', sub: 'tags', label: 'Tag transaksi', keywords: 'zakat tag transaksi' },
  { section: 'zakat', sub: 'accounts', label: 'Manajemen rekening', keywords: 'zakat rekening bank kas saldo buku besar ledger' },
  { section: 'qurban', label: 'Qurban', keywords: 'kurban qurban acara event kupon' },
  { section: 'data-master', label: 'Unit UPZ / Amil', keywords: 'kontak data master unit upz amil' },
  { section: 'pinjaman', sub: 'policy', label: 'Kebijakan pinjaman', keywords: 'pinjaman kebijakan batas tenor kategori' },
  { section: 'pinjaman', sub: 'collectibility', label: 'Kolektabilitas', keywords: 'pinjaman keterlambatan kolektabilitas' },
  { section: 'pinjaman', sub: 'contract', label: 'Template kontrak', keywords: 'pinjaman template kontrak' },
  { section: 'pinjaman', sub: 'access', label: 'Izin viewer', keywords: 'pinjaman izin akses viewer' },
]
const defaults: Record<Section, string | undefined> = { global: 'organization', users: undefined, zakat: 'nilai-zakat', qurban: undefined, 'data-master': undefined, pinjaman: 'policy' }
const validSection = (value: string): value is Section => modules.some(item => item.id === value)

export default function GlobalSettings() {
  return <SettingsDraftProvider><SettingsScreen /></SettingsDraftProvider>
}

function SettingsScreen() {
  const { hasRole, user, logout } = useAuth()
  const isAdmin = hasRole(['admin'])
  const location = useLocation()
  const navigate = useNavigate()
  const registry = useSettingsDraftRegistry()
  const params = new URLSearchParams(location.search)
  const sourceParam = params.get('from')
  const moduleSource = sourceParam && ['zakat', 'qurban', 'data-master', 'pinjaman'].includes(sourceParam) && (isAdmin || sourceParam === 'zakat' || sourceParam === 'pinjaman') ? sourceParam as 'zakat' | 'qurban' | 'data-master' | 'pinjaman' : undefined
  const limitedSection: Section = moduleSource === 'pinjaman' ? 'pinjaman' : 'zakat'
  const startSection = validSection(location.hash.slice(1)) ? location.hash.slice(1) as Section : 'global'
  const [active, setActive] = useState<Section>(isAdmin ? startSection : limitedSection)
  const [sub, setSub] = useState<string | undefined>(() => !isAdmin ? (limitedSection === 'pinjaman' ? 'policy' : 'accounts') : params.get('tab') || defaults[startSection])
  const [search, setSearch] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [template, setTemplate] = useState('')
  const [pending, setPending] = useState<Entry | null>(null)
  const [pendingLogout, setPendingLogout] = useState(false)
  const [saving, setSaving] = useState(false)
  const allowNavigation = useRef(false)
  const requestedAccountId = params.get('account')
  const returnToPenerimaan = typeof location.state?.returnToPenerimaan === 'string' && /^\/penerimaan-uang\/[a-zA-Z0-9-]+$/.test(location.state.returnToPenerimaan) ? location.state.returnToPenerimaan : null
  const returnToTransaction = active === 'zakat' && returnToPenerimaan ? () => navigate(returnToPenerimaan, { state: location.state?.penerimaanState }) : undefined
  const moduleDrafts = Object.entries(registry?.drafts ?? {}).filter(([key]) => key.startsWith(`${active}-`)).map(([, value]) => value)
  const dirtyDrafts = moduleDrafts.filter(item => item.dirty)
  const dirty = dirtyDrafts.length > 0
  const busy = saving || moduleDrafts.some(item => item.busy)
  const discardDrafts = () => dirtyDrafts.forEach(item => item.discard())
  const scrollToSection = (section: Section, target?: string) => {
    requestAnimationFrame(() => {
      const container = document.getElementById('settings-scroll')
      if (!container || typeof container.scrollTo !== 'function') return
      const element = target && document.getElementById(`settings-${section}-${target}`)
      // Scroll only the content pane: scrollIntoView also moves overflow-hidden ancestors,
      // which can push the navbar and toolbar out of the viewport.
      const top = element && container.contains(element)
        ? Math.max(0, container.scrollTop + element.getBoundingClientRect().top - container.getBoundingClientRect().top - 56)
        : 0
      container.scrollTo({ top, behavior: element ? 'smooth' : 'auto' })
    })
  }
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowNavigation.current && (dirty || busy) && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash))
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => { if (dirty || busy) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty, busy])
  useEffect(() => {
    const requested = location.hash.slice(1)
    if (!isAdmin) { const requestedSub = new URLSearchParams(location.search).get('tab'); setActive(limitedSection); setSub(limitedSection === 'pinjaman' && ['policy', 'collectibility', 'contract'].includes(requestedSub ?? '') ? requestedSub! : limitedSection === 'pinjaman' ? 'policy' : 'accounts'); return }
    if (validSection(requested)) {
      setActive(requested)
      const nextSub = new URLSearchParams(location.search).get('tab')
      setSub(nextSub && entries.some(item => item.section === requested && item.sub === nextSub) ? nextSub : defaults[requested])
    } else { setActive('global'); setSub('organization') }
  }, [location.hash, location.search, isAdmin, limitedSection])
  useEffect(() => { if (sub && params.get('tab')) scrollToSection(active, sub) }, [active, location.search])
  const selectNow = (item: Entry) => {
    const query = new URLSearchParams()
    if (moduleSource) query.set('from', moduleSource)
    if (item.sub) query.set('tab', item.sub)
    setActive(item.section); setSub(item.sub ?? defaults[item.section]); setSearch(''); setSearchFocused(false)
    allowNavigation.current = true
    navigate({ pathname: '/settings', search: query.toString() ? `?${query}` : '', hash: `#${item.section}` }, { replace: true, state: location.state })
    allowNavigation.current = false
    scrollToSection(item.section, item.sub)
  }
  const select = (item: Entry) => {
    if (item.section === active) { setSub(item.sub ?? defaults[item.section]); setSearch(''); setSearchFocused(false); scrollToSection(item.section, item.sub ?? defaults[item.section]); return }
    if (busy) return
    if (dirty) { setPending(item); return }
    selectNow(item)
  }
  const performLogout = () => { allowNavigation.current = true; void logout().then(() => navigate('/login', { replace: true })).finally(() => { allowNavigation.current = false }) }
  const requestLogout = () => { if (busy) return; if (dirty) setPendingLogout(true); else performLogout() }
  const options = isAdmin ? entries : entries.filter(item => limitedSection === 'pinjaman' ? item.section === 'pinjaman' && item.sub !== 'access' : item.section === 'zakat' && item.sub === 'accounts')
  const matches = options.filter(item => `${item.label} ${item.keywords}`.toLocaleLowerCase('id').includes(search.trim().toLocaleLowerCase('id')))
  const initials = user?.nama_lengkap?.split(' ').slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U'
  const toolbar = <div className="relative z-10 shrink-0 border-b bg-card px-4 py-3 sm:px-6"><div className="flex flex-wrap items-center gap-3 lg:grid lg:grid-cols-[1fr_minmax(240px,480px)_1fr]">
    <div className="flex items-center gap-2"><Button size="sm" disabled={!dirty || busy} onClick={() => { setSaving(true); void (async () => { for (const item of dirtyDrafts) await item.save() })().catch(() => {}).finally(() => setSaving(false)) }}>{busy ? 'Menyimpan...' : 'Simpan'}</Button><Button size="sm" variant="outline" disabled={!dirty || busy} onClick={discardDrafts}>Buang</Button><h1 className="ml-1 text-sm font-semibold">Pengaturan</h1></div>
    <div className="relative order-3 w-full lg:order-none" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSearchFocused(false) }}><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Cari pengaturan" placeholder="Cari pengaturan..." value={search} onFocus={() => setSearchFocused(true)} onChange={event => { setSearch(event.target.value); setSearchFocused(true) }} onKeyDown={event => { if (event.key === 'Escape') setSearchFocused(false); if (event.key === 'Enter' && search.trim() && matches[0]) { event.preventDefault(); select(matches[0]) } }} className="h-9 pl-9" />{searchFocused && search.trim() && <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-72 overflow-auto rounded-md border bg-popover p-1 shadow-md" role="region" aria-label="Hasil pencarian pengaturan">{matches.length ? matches.map(item => <button key={`${item.section}-${item.sub ?? ''}`} type="button" className="block w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none" onClick={() => select(item)}><span>{item.label}</span><span className="ml-2 text-xs text-muted-foreground">{modules.find(module => module.id === item.section)?.label}</span></button>) : <p className="px-3 py-2 text-sm text-muted-foreground">Tidak ada pengaturan yang cocok.</p>}</div>}</div><div className="hidden lg:block" />
  </div></div>
  const settingsContent = <Tabs orientation="vertical" value={active} onValueChange={value => { const section = value as Section; if (isAdmin || section === limitedSection) select({ section, label: '', keywords: '' }) }} className="flex min-h-full flex-col md:flex-row">
    <aside className="shrink-0 border-b bg-card md:w-56 md:border-b-0 md:border-r" aria-label="Bagian pengaturan"><TabsList className="flex h-auto w-full flex-col items-stretch gap-1 rounded-none bg-transparent p-2">
      {(isAdmin ? modules : modules.filter(item => item.id === limitedSection)).map(item => <TabsTrigger key={item.id} value={item.id} className="w-full justify-start gap-2 px-3 py-2 text-left data-[state=active]:bg-accent data-[state=active]:text-accent-foreground"><img src={item.image} alt="" className="h-6 w-6 object-contain" />{item.label}</TabsTrigger>)}
    </TabsList>
    </aside>
    <TabsContent value={active} data-settings-panel className="mt-0 min-w-0 flex-1 px-4 py-6 sm:px-6"><div data-settings-content className="mx-auto max-w-6xl space-y-8">
      {options.filter(item => item.section === active && item.sub).length > 1 && <Tabs className="sticky top-0 z-10 bg-background" value={sub} onValueChange={value => select({ section: active, sub: value, label: '', keywords: '' })}>
        <TabsList variant="line" className="overflow-x-auto">{options.filter(item => item.section === active && item.sub).map(item => <TabsTrigger key={item.sub} value={item.sub!}>{item.label}</TabsTrigger>)}</TabsList>
      </Tabs>}
      {isAdmin && active === 'global' && <>
        <section id="settings-global-organization" className="scroll-mt-14"><DataMasterUPZSettings section="organization" externalActions /></section>
        <section id="settings-global-profile" className="scroll-mt-14"><ProfileForm externalActions /></section>
      </>}
      {isAdmin && active === 'users' && <DataMasterPengguna />}
      {active === 'zakat' && <>
        {isAdmin && ['nilai-zakat', 'hak-amil', 'rekonsiliasi', 'tags'].map(id => <section key={id} id={`settings-zakat-${id}`} className="scroll-mt-14"><Settings embedded initialTab={id} selectionVersion={0} /></section>)}
        <section id="settings-zakat-accounts" className="scroll-mt-14"><AccountsManagement embedded initialAccountId={requestedAccountId} onReturnToTransaction={returnToTransaction} /></section>
      </>}
      {isAdmin && active === 'qurban' && <QurbanEvents embedded />}
      {isAdmin && active === 'data-master' && <DataMasterUPZSettings section="units" />}
      {active === 'pinjaman' && (isAdmin || limitedSection === 'pinjaman') && <>
        <section id="settings-pinjaman-policy" className="scroll-mt-14"><LoanPolicyControls isAdmin={isAdmin} externalActions /></section>
        <section id="settings-pinjaman-collectibility" className="scroll-mt-14"><LoanCollectibilityControls isAdmin={isAdmin} externalActions /></section>
        <section id="settings-pinjaman-contract" className="scroll-mt-14"><LoanContractTemplate isAdmin={isAdmin} externalActions draft={null} selected={template} onSelect={setTemplate} /></section>
        {isAdmin && <section id="settings-pinjaman-access" className="scroll-mt-14"><LoanViewerPermissions /></section>}
      </>}
    </div></TabsContent>
  </Tabs>
  const dialog = <AlertDialog open={!!pending || pendingLogout || blocker.state === 'blocked'} onOpenChange={open => { if (!open) { setPending(null); setPendingLogout(false); if (blocker.state === 'blocked') blocker.reset() } }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Buang perubahan?</AlertDialogTitle><AlertDialogDescription>Perubahan pada formulir ini belum disimpan. Buang perubahan untuk melanjutkan, atau kembali untuk menyimpannya.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel onClick={() => { setPending(null); setPendingLogout(false); if (blocker.state === 'blocked') blocker.reset() }}>Kembali</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={() => { discardDrafts(); if (pending) { const next = pending; setPending(null); selectNow(next) } else if (pendingLogout) { setPendingLogout(false); performLogout() } else if (blocker.state === 'blocked') blocker.proceed() }}>Buang perubahan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  if (moduleSource) return <AppLayout settingsModule={moduleSource} settingsToolbar={toolbar} onSettingsLogout={requestLogout} settingsGuarded={dirty || busy}>{settingsContent}{dialog}</AppLayout>
  return <div className="flex h-svh flex-col overflow-hidden bg-muted/50 text-foreground"><header className="z-20 shrink-0 border-b bg-card"><div className="flex min-h-16 items-center gap-3 px-4 sm:px-6"><Link to="/" aria-label="Kembali ke menu utama dari Pengaturan" className="group flex shrink-0 items-center gap-2 rounded-md p-1 text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"><span className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-50"><img src="/images/menu/pengaturan.png" alt="" className="h-8 w-8 object-contain group-hover:hidden group-focus-visible:hidden" /><ArrowLeft className="hidden h-5 w-5 text-primary group-hover:block group-focus-visible:block" /></span><span className="hidden sm:inline">Pengaturan</span></Link><div className="flex-1" /><DropdownMenu><DropdownMenuTrigger className="flex shrink-0 items-center gap-2 rounded-md p-1 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Menu akun ${user?.nama_lengkap ?? 'pengguna'}`}><span className="hidden max-w-40 truncate sm:inline">{user?.nama_lengkap}</span><Avatar className="h-8 w-8 border border-emerald-300"><AvatarFallback className="bg-emerald-100 text-xs font-semibold text-emerald-900">{initials}</AvatarFallback></Avatar></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64"><DropdownMenuLabel className="font-normal"><div className="flex items-center gap-3"><Avatar className="h-9 w-9 border border-emerald-300"><AvatarFallback className="bg-emerald-100 text-xs font-semibold text-emerald-900">{initials}</AvatarFallback></Avatar><div className="min-w-0"><p className="truncate font-semibold">{user?.nama_lengkap}</p><p className="truncate text-xs text-muted-foreground">{user?.email}</p></div></div></DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem onClick={requestLogout}><LogOut className="mr-2 h-4 w-4" />Logout</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div></header>{toolbar}<main id="settings-scroll" className="min-h-0 flex-1 overflow-y-auto">{settingsContent}</main>{dialog}</div>
}
