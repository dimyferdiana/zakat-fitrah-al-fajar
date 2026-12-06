import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useEffect } from 'react'
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Send,
  FileText,
  Settings,
  LogOut,
  Wallet,
  Receipt,
  Wheat,
  ScrollText,
  Beef,
  ArrowLeft,
  Settings2,
  BarChart3,
  CalendarDays,
  List,
  Truck,
  HandCoins,
  ScanLine,
  Menu,
  Grid2X2,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { PageToolbar } from '@/components/layouts/PageToolbar'
import type { UserRole } from '@/types/database.types'
import { useAppStore } from '@/store/appStore'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem } from '@/components/ui/menubar'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

interface AppLayoutProps {
  children: React.ReactNode
  settingsModule?: 'zakat' | 'qurban' | 'pinjaman' | 'data-master'
  settingsToolbar?: React.ReactNode
  onSettingsLogout?: () => void
  settingsGuarded?: boolean
}

interface NavItem {
  label: string
  path: string
  icon: React.ComponentType<{ className?: string }>
  roles?: UserRole[]
  hidden?: boolean
}

interface NavSection {
  title: string
  items: NavItem[]
}

const zakatNavSections: NavSection[] = [
  {
    title: 'Ringkasan',
    items: [
      {
        label: 'Dashboard',
        path: '/dashboard',
        icon: LayoutDashboard,
      },
    ],
  },
  {
    title: 'Jamaah',
    items: [
      {
        label: 'Muzakki',
        path: '/muzakki',
        icon: Users,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Mustahik',
        path: '/mustahik',
        icon: UserCheck,
        roles: ['admin', 'petugas'],
      },
    ],
  },
  {
    title: 'Transaksi',
    items: [
      {
        label: 'Penerimaan Uang',
        path: '/penerimaan-uang',
        icon: Wallet,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Penerimaan Beras',
        path: '/penerimaan-beras',
        icon: Wheat,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Distribusi Zakat',
        path: '/distribusi',
        icon: Send,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Bukti Sedekah',
        path: '/sedekah-receipt',
        icon: Receipt,
        roles: ['admin', 'petugas'],
      },
    ],
  },
  {
    title: 'Laporan',
    items: [
      { label: 'Pemasukan', path: '/laporan/pemasukan', icon: FileText },
      { label: 'Distribusi', path: '/laporan/distribusi', icon: FileText },
      { label: 'Hak Amil', path: '/laporan/hak-amil', icon: FileText },
      { label: 'Perbandingan Tahun', path: '/laporan/perbandingan', icon: FileText },
      {
        label: 'Surat Pengantar',
        path: '/surat-pengantar',
        icon: ScrollText,
        roles: ['admin'],
        hidden: true,
      },
    ],
  },
  {
    title: 'Sistem',
    items: [
      {
        label: 'Pengaturan',
        path: '/settings#zakat',
        icon: Settings,
        roles: ['admin', 'petugas'],
      },
    ],
  },
]

const qurbanNavSections: NavSection[] = [
  {
    title: 'Qurban',
    items: [
      {
        label: 'Dashboard',
        path: '/qurban/dashboard',
        icon: BarChart3,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Event',
        path: '/qurban/events',
        icon: CalendarDays,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Hewan',
        path: '/qurban',
        icon: Beef,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Peserta',
        path: '/qurban/peserta',
        icon: List,
        roles: ['admin', 'petugas'],
      },
      {
        label: 'Distribusi',
        path: '/qurban/distribusi',
        icon: Truck,
        roles: ['admin', 'petugas'],
      },
      { label: 'Scan Kupon', path: '/qurban/scan', icon: ScanLine, roles: ['admin', 'petugas'] },
      { label: 'Pengaturan', path: '/settings#qurban', icon: Settings, roles: ['admin'] },
    ],
  },
]

const loanNavSections: NavSection[] = [
  { title: 'Operasional', items: [
    { label: 'Dashboard', path: '/pinjaman/dashboard', icon: LayoutDashboard, roles: ['admin', 'petugas'] },
    { label: 'Nasabah', path: '/pinjaman/nasabah', icon: Users, roles: ['admin', 'petugas'] },
    { label: 'Pinjaman', path: '/pinjaman/daftar', icon: HandCoins, roles: ['admin', 'petugas'] },
    { label: 'Pembayaran', path: '/pinjaman/pembayaran', icon: Wallet, roles: ['admin', 'petugas'] },
  ] },
  { title: 'Laporan', items: [
    { label: 'Laporan Pinjaman', path: '/pinjaman/laporan', icon: BarChart3, roles: ['admin', 'petugas'] },
    { label: 'Ringkasan Akses Terbatas', path: '/pinjaman/ringkasan', icon: UserCheck, roles: ['admin', 'petugas', 'viewer'] },
  ] },
  { title: 'Sistem', items: [
    { label: 'Pengaturan', path: '/pinjaman/pengaturan', icon: Settings, roles: ['admin', 'petugas'] },
  ] },
]

const dataMasterNavSections: NavSection[] = [
  {
    title: 'Data Master',
    items: [
      {
        label: 'Kontak',
        path: '/data-master/kontak',
        icon: Users,
        roles: ['admin', 'petugas'],
      },
      { label: 'Antrean Pemeriksaan', path: '/data-master/kontak?issues=1', icon: List, roles: ['admin', 'petugas'] },
      { label: 'Pemeriksaan Data Lama', path: '/data-master/kontak?review=1', icon: ScanLine, roles: ['admin', 'petugas'] },
      {
        label: 'Pengaturan',
        path: '/settings#data-master',
        icon: Settings2,
        roles: ['admin'],
      },
    ],
  },
]

export function AppLayout({ children, settingsModule, settingsToolbar, onSettingsLogout, settingsGuarded = false }: AppLayoutProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout, hasRole, canSwitchCustomer, switchMode } = useAuth()
  const { activeApp, setActiveApp } = useAppStore()
  const loanPath = location.pathname === '/pinjaman' || location.pathname.startsWith('/pinjaman/')
  const currentApp = settingsModule ?? (loanPath ? 'pinjaman' : location.pathname.startsWith('/qurban') ? 'qurban' : location.pathname.startsWith('/data-master') ? 'data-master' : 'zakat')

  useEffect(() => {
    if (activeApp !== currentApp) setActiveApp(currentApp)
  }, [currentApp, activeApp, setActiveApp])

  const handleLogout = async () => {
    if (onSettingsLogout) { onSettingsLogout(); return }
    await logout()
    navigate('/login')
  }

  const allNavSections =
    currentApp === 'zakat' ? zakatNavSections :
    currentApp === 'qurban' ? qurbanNavSections :
    currentApp === 'pinjaman' ? loanNavSections :
    dataMasterNavSections

  const filteredNavSections = allNavSections
    .map((section) => ({
      ...section,
      items: section.items.map(item => item.path === '/pinjaman/pengaturan' ? { ...item, path: '/settings#pinjaman' } : item).filter(
        (item) => !item.hidden && (!item.roles || hasRole(item.roles))
      ),
    }))
    .filter((section) => section.items.length > 0)

  const settingsItem = filteredNavSections.flatMap(section => section.items).find(item => item.label === 'Pengaturan')
  const menuSections = filteredNavSections
    .map(section => ({ ...section, items: section.items.filter(item => item !== settingsItem) }))
    .filter(section => section.items.length > 0)

  const contactParams = new URLSearchParams(location.search)
  const isActive = (item: NavItem) => (settingsModule && item.label === 'Pengaturan' && location.pathname === '/settings') || (item.path === '/data-master/kontak?issues=1' ? location.pathname === '/data-master/kontak' && contactParams.get('issues') === '1' :
    item.path === '/data-master/kontak?review=1' ? location.pathname === '/data-master/kontak' && contactParams.get('review') === '1' && contactParams.get('issues') !== '1' :
    item.path === '/data-master/kontak' ? location.pathname === item.path && contactParams.get('issues') !== '1' && contactParams.get('review') !== '1' : location.pathname === item.path) ||
    (item.path === '/pinjaman/daftar' && (location.pathname.startsWith('/pinjaman/daftar/') || location.pathname === '/pinjaman/baru')) ||
    (item.path === '/pinjaman/nasabah' && location.pathname.startsWith('/pinjaman/nasabah/'))

  const detailTitle = location.pathname === '/pinjaman/baru' ? 'Buat Pinjaman' :
    location.pathname === '/pinjaman/nasabah/baru' ? 'Daftarkan Nasabah' :
    location.pathname.startsWith('/pinjaman/nasabah/') ? 'Profil Nasabah' :
    location.pathname.startsWith('/pinjaman/daftar/') ? 'Rincian Pinjaman' : undefined
  const pageTitle = (location.pathname.startsWith('/muzakki/') ? 'Rincian Muzakki' : location.pathname.startsWith('/mustahik/') ? 'Rincian Mustahik' : detailTitle) ?? allNavSections.flatMap(section => section.items).find(isActive)?.label ?? 'Halaman'

  const appInfo = {
    zakat: { label: 'Zakat', image: '/images/menu/zakat.png' },
    qurban: { label: 'Qurban', image: '/images/menu/qurban.png' },
    pinjaman: { label: 'Pinjaman Jamaah', image: '/images/menu/pinjaman.png' },
    'data-master': { label: 'Kontak', image: '/images/menu/kontak.png' },
  }[currentApp]

  const userInitials = user?.nama_lengkap
    ? user.nama_lengkap
        .split(' ')
        .slice(0, 2)
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
    : 'U'

  return (
    <div className="fixed inset-0 flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <header className="z-20 shrink-0 border-b bg-card">
        <div className="flex min-h-16 items-center gap-3 px-4 sm:px-6">
          <Sheet>
            <SheetTrigger asChild><Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 lg:hidden" aria-label="Buka menu navigasi"><Menu className="h-5 w-5" /></Button></SheetTrigger>
            <SheetContent side="left" className="flex w-[min(90vw,22rem)] flex-col gap-0 p-0">
              <SheetHeader className="border-b px-3 py-2 pr-14 text-left">
                <SheetClose asChild><Button asChild variant="secondary" size="sm" className="w-fit"><Link to="/"><Grid2X2 className="h-4 w-4" />Semua modul</Link></Button></SheetClose>
                <SheetTitle className="sr-only">Menu {appInfo.label}</SheetTitle><SheetDescription className="sr-only">Pilih halaman atau pindah modul.</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
                <div className="mb-4 flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-emerald-50 dark:bg-emerald-950"><img src={appInfo.image} alt="" className="h-7 w-7 object-contain" /></span><span className="text-sm font-semibold">{appInfo.label}</span></div>
                <nav aria-label={`Menu mobile ${appInfo.label}`} className="space-y-4">
                  {menuSections.map(section => <div key={section.title}>
                    {!(currentApp === 'data-master' || currentApp === 'qurban' || section.title === 'Ringkasan' || section.title === 'Operasional') && <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{section.title}</p>}
                    {section.items.map(item => { const Icon = item.icon; return <SheetClose asChild key={item.path}><Link to={item.path} aria-current={isActive(item) ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-accent ${isActive(item) ? 'bg-accent font-semibold text-accent-foreground' : ''}`}><Icon className="h-4 w-4 shrink-0" />{item.label}</Link></SheetClose> })}
                  </div>)}
                  {settingsItem && <SheetClose asChild><Link to={`/settings?from=${currentApp}#${currentApp}`} aria-current={isActive(settingsItem) ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-accent ${isActive(settingsItem) ? 'bg-accent font-semibold text-accent-foreground' : ''}`}><Settings className="h-4 w-4" />Pengaturan</Link></SheetClose>}
                </nav>
              </div>
            </SheetContent>
          </Sheet>
          <span className="min-w-0 truncate text-sm font-semibold lg:hidden">{appInfo.label}</span>
          <Link to="/" aria-label={`Kembali ke menu utama dari ${appInfo.label}`} className="group hidden shrink-0 items-center gap-2 rounded-md p-1 text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:flex">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-md bg-emerald-50">
              <img src={appInfo.image} alt="" className="h-8 w-8 object-contain group-hover:hidden group-focus-visible:hidden" />
              <ArrowLeft className="hidden h-5 w-5 text-primary group-hover:block group-focus-visible:block" />
            </span>
            <span className="max-w-32 truncate sm:max-w-none">{appInfo.label}</span>
          </Link>
          <nav aria-label={`Navigasi ${appInfo.label}`} className="hidden min-w-0 flex-1 overflow-x-auto lg:block">
            <Menubar>
              {menuSections.map(section => currentApp === 'data-master' || currentApp === 'qurban' || (currentApp === 'zakat' && section.title === 'Ringkasan') || (currentApp === 'pinjaman' && section.title === 'Operasional') ? section.items.map(item => (
                <Link key={item.path} to={item.path} aria-current={isActive(item) ? 'page' : undefined} className={`flex select-none items-center rounded-md px-3 py-2 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring ${isActive(item) ? 'bg-accent text-accent-foreground' : ''}`}>{item.label}</Link>
              )) : (
                <MenubarMenu key={section.title}>
                  <MenubarTrigger className={section.items.some(isActive) ? 'bg-accent text-accent-foreground' : undefined}>
                      {section.title}
                  </MenubarTrigger>
                  <MenubarContent>
                    {section.items.map(item => {
                      const Icon = item.icon
                      return <MenubarItem key={item.path} asChild>
                        <Link to={item.path} aria-current={isActive(item) ? 'page' : undefined} className={isActive(item) ? 'bg-accent font-medium' : undefined}>
                          <Icon className="mr-2 h-4 w-4" />{item.label}
                        </Link>
                      </MenubarItem>
                    })}
                  </MenubarContent>
                </MenubarMenu>
              ))}
              {settingsItem && <Link to={settingsItem.path.startsWith('/settings') ? `/settings?from=${currentApp}#${currentApp}` : settingsItem.path} aria-current={isActive(settingsItem) ? 'page' : undefined} className={`flex select-none items-center rounded-md px-3 py-2 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring ${isActive(settingsItem) ? 'bg-accent text-accent-foreground' : ''}`}>Pengaturan</Link>}
            </Menubar>
          </nav>
          <div className="flex-1 lg:hidden" />
          {canSwitchCustomer && <Button variant="outline" className="hidden min-h-11 sm:inline-flex" disabled={settingsGuarded} onClick={() => void switchMode('customer').catch(() => window.location.assign('/login'))}>Mode nasabah</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-auto shrink-0 gap-2 p-1.5" aria-label={`Menu akun ${user?.nama_lengkap ?? 'pengguna'}`}>
                <span className="hidden max-w-40 truncate sm:inline">{user?.nama_lengkap}</span>
                <Avatar className="h-8 w-8 border border-emerald-300"><AvatarFallback className="bg-emerald-100 text-xs font-semibold text-emerald-900">{userInitials}</AvatarFallback></Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel className="font-normal">
                <div className="flex items-center gap-3">
                  <Avatar className="h-9 w-9 border border-emerald-300"><AvatarFallback className="bg-emerald-100 text-xs font-semibold text-emerald-900">{userInitials}</AvatarFallback></Avatar>
                  <div className="min-w-0"><p className="truncate font-semibold">{user?.nama_lengkap}</p><p className="truncate text-xs text-muted-foreground">{user?.email}</p></div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {canSwitchCustomer && <DropdownMenuItem className="sm:hidden" disabled={settingsGuarded} onClick={() => void switchMode('customer').catch(() => window.location.assign('/login'))}>Mode nasabah</DropdownMenuItem>}
              <DropdownMenuItem onClick={handleLogout}><LogOut className="mr-2 h-4 w-4" />Logout</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {settingsToolbar ?? <PageToolbar filterOnly={location.pathname.startsWith('/laporan/') || location.pathname === '/dashboard'} title={pageTitle} muzakki={['/dashboard', '/muzakki', '/mustahik', '/penerimaan-uang', '/penerimaan-beras', '/distribusi', '/sedekah-receipt'].includes(location.pathname) || location.pathname.startsWith('/laporan/') || (location.pathname === '/data-master/kontak' && !new URLSearchParams(location.search).has('contact') && !new URLSearchParams(location.search).has('review') && !new URLSearchParams(location.search).has('issues'))} muzakkiDetail={location.pathname.startsWith('/muzakki/') || location.pathname.startsWith('/mustahik/') || location.pathname.startsWith('/penerimaan-uang/') || location.pathname.startsWith('/sedekah-receipt/') || location.pathname.startsWith('/distribusi/') || location.pathname.startsWith('/penerimaan-beras/') || (location.pathname === '/data-master/kontak' && new URLSearchParams(location.search).has('contact'))} />}
      {location.pathname === '/dashboard' && <div id="dashboard-tabs" className="shrink-0 bg-card" />}
      <main id={settingsModule ? "settings-scroll" : undefined} className={`min-h-0 flex-1 overflow-y-auto ${settingsModule ? '' : location.pathname.startsWith('/muzakki/') || location.pathname.startsWith('/mustahik/') || location.pathname.startsWith('/penerimaan-uang/') || location.pathname.startsWith('/sedekah-receipt/') || location.pathname.startsWith('/distribusi/') || location.pathname.startsWith('/penerimaan-beras/') || (location.pathname === '/data-master/kontak' && new URLSearchParams(location.search).has('contact')) ? 'flex flex-col' : ['/muzakki', '/mustahik', '/penerimaan-uang', '/penerimaan-beras', '/distribusi', '/sedekah-receipt', '/laporan/pemasukan', '/laporan/distribusi', '/laporan/hak-amil', '/laporan/perbandingan'].includes(location.pathname) ? 'px-4 pb-4 lg:px-6 lg:pb-6' : 'p-4 lg:p-6'}`}>{children}</main>
    </div>
  )
}
