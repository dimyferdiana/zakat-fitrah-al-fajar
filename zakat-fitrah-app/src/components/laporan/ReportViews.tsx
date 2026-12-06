import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BarChart3, List, ChevronDown, ChevronUp, ChevronsUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ColumnPicker, useTableColumns } from '@/components/common/TableColumnPicker';

export type ReportView = 'list' | 'summary';
export function ReportViewButtons({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  return <><Button variant={view === 'summary' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan ringkasan" title="Tampilan ringkasan" aria-pressed={view === 'summary'} onClick={() => onChange('summary')}><BarChart3 className="h-4 w-4" /></Button><Button variant={view === 'list' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan daftar" title="Tampilan daftar" aria-pressed={view === 'list'} onClick={() => onChange('list')}><List className="h-4 w-4" /></Button></>;
}

export type ReportTableState = { sort: { key: string; order: 'asc' | 'desc' } | null; page: number };
type Column<T> = { key: string; label: string; value: (row: T) => string | number; render?: (row: T) => ReactNode };
export function ReportDataTable<T>({ pageKey, columns: definitions, rows, getId, isLoading, onOpen, resetKey = '', defaultKeys, initialState, onStateChange }: { pageKey: string; columns: Column<T>[]; rows: T[]; getId: (row: T) => string; isLoading?: boolean; onOpen?: (row: T) => void; resetKey?: string; defaultKeys?: string[]; initialState?: ReportTableState; onStateChange?: (state: ReportTableState) => void }) {
  const defaults = useMemo(() => definitions.map((column) => column.key), [definitions]);
  const { columns, toggle } = useTableColumns(pageKey, defaultKeys ?? defaults);
  const [sort, setSort] = useState<ReportTableState['sort']>(initialState?.sort ?? null);
  const [page, setPage] = useState(initialState?.page ?? 1);
  const mounted = useRef(false);
  const stateChange = useRef(onStateChange);
  stateChange.current = onStateChange;
  useEffect(() => { if (mounted.current) setPage(1); else mounted.current = true; }, [resetKey]);
  useEffect(() => { stateChange.current?.({ sort, page }); }, [sort, page]);
  const selected = definitions.filter((column) => columns.includes(column.key));
  const visible = selected.length ? selected : definitions.slice(0, 1);
  const sorted = useMemo(() => {
    const col = definitions.find((item) => item.key === sort?.key);
    if (!col || !sort) return rows;
    return [...rows].sort((a, b) => {
      const left = col.value(a), right = col.value(b);
      const result = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'id', { numeric: true, sensitivity: 'base' });
      return (sort.order === 'asc' ? result : -result) || getId(a).localeCompare(getId(b));
    });
  }, [rows, sort, definitions, getId]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / 20));
  const currentPage = Math.min(page, totalPages);
  const displayed = sorted.slice((currentPage - 1) * 20, currentPage * 20);
  return <div className="space-y-4"><div className="-mx-4 border-b lg:-mx-6"><Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4 sm:[&_tr>*:first-child]:pl-6 sm:[&_tr>*:last-child]:pr-6"><TableHeader><TableRow>{visible.map(column => <TableHead key={column.key} className="group cursor-pointer hover:bg-muted" tabIndex={0} aria-sort={sort?.key === column.key ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'} onClick={() => { setSort(current => current?.key !== column.key ? { key: column.key, order: 'asc' } : current.order === 'asc' ? { key: column.key, order: 'desc' } : null); setPage(1); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.currentTarget.click(); } }}><span className="inline-flex items-center gap-1">{column.label}{sort?.key === column.key ? (sort.order === 'asc' ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />}</span></TableHead>)}<TableHead className="w-10"><ColumnPicker options={definitions} columns={visible.map(column => column.key)} toggle={toggle} /></TableHead></TableRow></TableHeader><TableBody>{isLoading ? <TableRow><TableCell colSpan={visible.length + 1} className="h-24 text-center">Memuat data...</TableCell></TableRow> : displayed.length === 0 ? <TableRow><TableCell colSpan={visible.length + 1} className="h-24 text-center text-muted-foreground">Tidak ada data untuk filter ini.</TableCell></TableRow> : displayed.map(row => <TableRow key={getId(row)} className={onOpen ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring' : undefined} tabIndex={onOpen ? 0 : undefined} onClick={onOpen ? () => onOpen(row) : undefined} onKeyDown={onOpen ? event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onOpen(row); } } : undefined}>{visible.map(column => <TableCell key={column.key}>{column.render ? column.render(row) : column.value(row)}</TableCell>)}<TableCell /></TableRow>)}</TableBody></Table></div><div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Menampilkan {displayed.length} dari {sorted.length} data</span><div className="flex items-center gap-2"><span className="text-sm text-muted-foreground">Halaman {currentPage} dari {totalPages}</span><Button variant="outline" size="sm" aria-label="Halaman sebelumnya" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" aria-label="Halaman berikutnya" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div></div>;
}
