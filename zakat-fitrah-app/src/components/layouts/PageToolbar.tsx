import { Filter, LayoutGrid, List, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function PageToolbar({ title, muzakki = false, muzakkiDetail = false, hideListControls = false, filterOnly = false }: { title: string; muzakki?: boolean; muzakkiDetail?: boolean; hideListControls?: boolean; filterOnly?: boolean }) {
  return <div className="relative z-10 shrink-0 border-b bg-card px-4 py-3 sm:px-6 [&:has([data-intake-form])_.toolbar-list-search]:hidden">
    <div id="muzakki-toolbar-detail" hidden={!muzakkiDetail} />
    <div className={muzakkiDetail ? "hidden" : "flex flex-wrap items-center gap-3 lg:grid lg:grid-cols-[1fr_minmax(240px,480px)_1fr]"}>
      <div className="flex min-w-0 flex-1 items-center gap-3 lg:flex-none"><div id="muzakki-toolbar-action" className="empty:hidden" hidden={!muzakki} /><div className="min-w-0"><div id="muzakki-toolbar-breadcrumb" /><h1 className="truncate text-sm font-semibold">{title}</h1></div></div>
      <div className={hideListControls ? "hidden" : "toolbar-list-search relative order-3 w-full lg:order-none"}>{!filterOnly && <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />}<div id="muzakki-toolbar-search" hidden={!muzakki} />{!muzakki && <Input disabled aria-label="Pencarian belum tersedia" placeholder="Pencarian" className="h-9 pl-9 pr-10" />}<div id="muzakki-toolbar-filter" hidden={!muzakki} className="absolute right-0 top-0" />{!muzakki && <Button disabled variant="ghost" size="icon" aria-label="Filter belum tersedia" className="absolute right-0 top-0 h-9 w-9"><Filter className="h-4 w-4" /></Button>}</div>
      <div className={hideListControls ? "hidden" : "toolbar-list-view flex items-center justify-end gap-1 lg:col-start-3"}><div id="muzakki-toolbar-view" className={muzakki ? "flex gap-1" : "hidden"} />{!muzakki && <><Button disabled variant="outline" size="icon" className="h-9 w-9" aria-label="Tampilan daftar belum tersedia"><List className="h-4 w-4" /></Button><Button disabled variant="outline" size="icon" className="h-9 w-9" aria-label="Tampilan kisi belum tersedia"><LayoutGrid className="h-4 w-4" /></Button></>}</div>
    </div>
  </div>
}
