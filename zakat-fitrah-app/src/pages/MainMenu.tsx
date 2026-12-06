import { Link, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export function MainMenu() {
  const { user, hasRole, logout, canSwitchCustomer, switchMode } = useAuth()
  const navigate = useNavigate()
  const isStaff = hasRole(['admin', 'petugas'])
  const items = [
    { label: 'Kontak', path: '/data-master/kontak', image: '/images/menu/kontak.png', visible: isStaff },
    { label: 'Zakat', path: '/dashboard', image: '/images/menu/zakat.png', visible: true },
    { label: 'Qurban', path: '/qurban/dashboard', image: '/images/menu/qurban.png', visible: isStaff },
    { label: 'Pinjaman Jamaah', path: isStaff ? '/pinjaman/dashboard' : '/pinjaman/ringkasan', image: '/images/menu/pinjaman.png', visible: true },
    { label: 'Pengaturan', path: '/settings', image: '/images/menu/pengaturan.png', visible: hasRole(['admin', 'petugas']) },
  ]
  const initials = user?.nama_lengkap?.split(' ').slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U'

  return (
    <div className="min-h-svh bg-zinc-100 text-foreground dark:bg-background">
      <header className="flex h-16 items-center justify-between border-b bg-card px-5 sm:px-8">
        <span className="text-sm font-semibold">Sistem Informasi Al-Fajar</span>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 rounded-md p-1 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Menu akun ${user?.nama_lengkap ?? 'pengguna'}`}>
            <span className="hidden sm:inline">{user?.nama_lengkap}</span>
            <Avatar className="h-8 w-8 border border-emerald-300"><AvatarFallback className="bg-emerald-100 text-xs font-semibold text-emerald-900">{initials}</AvatarFallback></Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="truncate">{user?.nama_lengkap}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {canSwitchCustomer && <DropdownMenuItem onClick={() => void switchMode('customer').catch(() => window.location.assign('/login'))}>Mode nasabah</DropdownMenuItem>}
            <DropdownMenuItem onClick={() => void logout().then(() => navigate('/login', { replace: true }))}><LogOut className="mr-2 h-4 w-4" />Logout</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <main className="mx-auto mt-16 w-full max-w-5xl px-5 pb-16 sm:mt-24 sm:px-8">
        <div className="mb-8 sm:mb-10">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Menu utama</h1>
          <p className="mt-2 text-sm text-muted-foreground">Pilih layanan yang ingin Anda buka.</p>
        </div>
        <nav aria-label="Menu utama" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {items.filter(item => item.visible).map(({ label, path, image }) => (
            <Link key={label} to={path} className="group flex min-h-40 flex-col items-start justify-between gap-5 rounded-lg border bg-card p-4 text-card-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-100 dark:focus-visible:ring-offset-background sm:min-h-44 sm:p-5">
              <span className="flex h-16 w-16 items-center justify-center rounded-lg bg-emerald-50">
                <img src={image} alt="" className="h-14 w-14 object-contain" />
              </span>
              <span className="text-sm font-semibold">{label}</span>
            </Link>
          ))}
        </nav>
      </main>
    </div>
  )
}
