import { Link } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export type ToolbarBreadcrumbItem = { label: string; to: string; state?: unknown };

export function ToolbarBreadcrumb({ previous, earlier = [], onPrevious }: { previous: string; earlier?: ToolbarBreadcrumbItem[]; onPrevious: () => void }) {
  return <nav aria-label="Jejak halaman" className="flex h-4 min-w-0 items-center gap-1 text-xs font-medium text-primary">
    {earlier.length > 0 && <><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="h-5 w-6 shrink-0" aria-label="Halaman sebelumnya"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="max-w-72">{[...earlier].reverse().map((item, index) => <DropdownMenuItem key={`${item.to}-${index}`} asChild><Link to={item.to} state={item.state} className="truncate">{item.label}</Link></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu><span aria-hidden="true" className="text-muted-foreground">/</span></>}
    <button type="button" onClick={onPrevious} className="min-w-0 truncate text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{previous}</button>
  </nav>;
}
