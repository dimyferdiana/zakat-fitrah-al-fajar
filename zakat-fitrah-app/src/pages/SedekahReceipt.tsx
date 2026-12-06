import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Filter, X } from 'lucide-react';
import { ColumnPicker, useTableColumns } from '@/components/common/TableColumnPicker';
import { ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';
import type { SedekahSortColumn } from '@/hooks/useSedekahReceipts';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatRupiah } from '@/lib/terbilang';
import { downloadSedekahReceipt } from '@/utils/sedekahReceipt';
import {
  useSedekahReceiptsList,
  useSedekahCategories,
  useDeleteSedekahReceipt,
  type SedekahReceiptRow,
} from '@/hooks/useSedekahReceipts';
import { toast } from 'sonner';
import { Trash2, Download } from 'lucide-react';

const columnOptions: { key: SedekahSortColumn; label: string }[] = [{ key: 'receipt_number', label: 'No. Bukti' }, { key: 'tanggal', label: 'Tanggal' }, { key: 'category', label: 'Kategori' }, { key: 'donor_name', label: 'Donor' }, { key: 'amount', label: 'Jumlah' }];
const defaultColumns = columnOptions.map(item => item.key);

export function SedekahReceiptPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const saved = location.state?.sedekahContext as { page: number; search: string; categories: string[]; dateFrom: string; dateTo: string; sort: { key: SedekahSortColumn; order: 'asc' | 'desc' } | null } | undefined;
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  const [searchTarget, setSearchTarget] = useState<HTMLElement | null>(null);
  const [filterTarget, setFilterTarget] = useState<HTMLElement | null>(null);
  const [searchInput, setSearchInput] = useState(saved?.search ?? '');
  const [search, setSearch] = useState(saved?.search ?? '');
  const [categories, setCategories] = useState<string[]>(saved?.categories ?? []);
  const [dateFrom, setDateFrom] = useState(saved?.dateFrom ?? '');
  const [dateTo, setDateTo] = useState(saved?.dateTo ?? '');
  const [draft, setDraft] = useState<{ categories: string[]; dateFrom: string; dateTo: string }>({ categories: [], dateFrom: '', dateTo: '' });
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(saved?.page ?? 1);
  const [sort, setSort] = useState<{ key: SedekahSortColumn; order: 'asc' | 'desc' } | null>(saved?.sort ?? null);
  const { columns, toggle } = useTableColumns('sedekah-receipt', defaultColumns);
  useEffect(() => { setToolbar(document.getElementById('muzakki-toolbar-action')); setSearchTarget(document.getElementById('muzakki-toolbar-search')); setFilterTarget(document.getElementById('muzakki-toolbar-filter')); }, []);
  useEffect(() => { const timer = window.setTimeout(() => setSearch(searchInput), 300); return () => window.clearTimeout(timer); }, [searchInput]);
  const [deleteTarget, setDeleteTarget] = useState<SedekahReceiptRow | null>(null);

  const { data: result, isLoading, isError, refetch } = useSedekahReceiptsList(page, sort, { search, categories, dateFrom, dateTo });
  const categoryQuery = useSedekahCategories();
  const receipts = result?.data ?? [];
  const totalCount = result?.count ?? 0;
  const deleteReceipt = useDeleteSedekahReceipt();
  const totalPages = Math.max(1, Math.ceil(totalCount / 20));
  const currentPage = Math.min(page, totalPages);
  const visible = receipts;
  useEffect(() => { if (page > totalPages && result) setPage(totalPages); }, [page, totalPages, result]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteReceipt.mutateAsync(deleteTarget.id);
      toast.success(`Bukti ${deleteTarget.receipt_number} berhasil dihapus`);
    } catch {
      toast.error('Gagal menghapus bukti sedekah');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleRedownload = async (receipt: SedekahReceiptRow) => {
    try {
      await downloadSedekahReceipt({
        receiptNumber: receipt.receipt_number,
        donorName: receipt.donor_name,
        donorAddress: receipt.donor_address,
        donorPhone: receipt.donor_phone ?? undefined,
        category: receipt.category,
        amount: receipt.amount,
        date: new Date(receipt.tanggal),
        notes: receipt.notes ?? undefined,
      });
      toast.success('PDF berhasil diunduh ulang');
    } catch {
      toast.error('Gagal mengunduh PDF');
    }
  };

  return (
    <div className="space-y-6">
      {toolbar && createPortal(<Button onClick={() => navigate('/sedekah-receipt/baru', { state: { sedekahContext: { page: currentPage, search: searchInput, categories, dateFrom, dateTo, sort } } })}>Baru</Button>, toolbar)}
      {searchTarget && createPortal(<div className="flex min-h-9 min-w-0 items-center gap-1 overflow-x-auto rounded-md border border-input bg-background pl-9 pr-10">{categories.map(category => <span key={category} className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{category}<button type="button" aria-label={`Hapus filter ${category}`} onClick={() => { setCategories(items => items.filter(item => item !== category)); setPage(1); }}><X className="h-3 w-3" /></button></span>)}{(dateFrom || dateTo) && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{dateFrom || 'Awal'} ? {dateTo || 'Akhir'}<button type="button" aria-label="Hapus filter tanggal" onClick={() => { setDateFrom(''); setDateTo(''); setPage(1); }}><X className="h-3 w-3" /></button></span>}<Input aria-label="Cari bukti sedekah" placeholder="Cari nomor bukti atau donor..." value={searchInput} onChange={event => { setSearchInput(event.target.value); setPage(1); }} className="h-9 min-w-[130px] flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0" /></div>, searchTarget)}
      {filterTarget && createPortal(<Popover open={filterOpen} onOpenChange={open => { if (open) setDraft({ categories: [...categories], dateFrom, dateTo }); setFilterOpen(open); }}><PopoverTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Filter bukti sedekah"><Filter className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent align="end" className="w-[560px] max-w-[calc(100vw-2rem)] space-y-4"><p className="font-semibold">Filter bukti sedekah</p><div className="grid gap-5 sm:grid-cols-2"><fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Kategori</legend>{categoryQuery.isLoading ? <p className="text-sm text-muted-foreground">Memuat kategori...</p> : categoryQuery.isError ? <p role="alert" className="text-sm text-destructive">Kategori belum dapat dimuat. <Button variant="link" onClick={() => void categoryQuery.refetch()}>Coba lagi</Button></p> : categoryQuery.data?.length ? categoryQuery.data.map(category => <label key={category} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.categories.includes(category)} onCheckedChange={checked => setDraft(current => ({ ...current, categories: checked === true ? [...current.categories, category] : current.categories.filter(item => item !== category) }))} />{category}</label>) : <p className="text-sm text-muted-foreground">Belum ada kategori.</p>}</fieldset><fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Tanggal</legend><label className="block text-sm">Dari<Input type="date" value={draft.dateFrom} onChange={event => setDraft(current => ({ ...current, dateFrom: event.target.value }))} /></label><label className="block text-sm">Sampai<Input type="date" value={draft.dateTo} onChange={event => setDraft(current => ({ ...current, dateTo: event.target.value }))} /></label></fieldset></div>{draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo && <p role="alert" className="text-sm text-destructive">Tanggal awal harus sebelum atau sama dengan tanggal akhir.</p>}<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button disabled={!!draft.dateFrom && !!draft.dateTo && draft.dateFrom > draft.dateTo} onClick={() => { setCategories(draft.categories); setDateFrom(draft.dateFrom); setDateTo(draft.dateTo); setPage(1); setFilterOpen(false); }}>Terapkan</Button></div></PopoverContent></Popover>, filterTarget)}
      <div className="-mx-4 border-b lg:-mx-6"><Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4 sm:[&_tr>*:first-child]:pl-6 sm:[&_tr>*:last-child]:pr-6"><TableHeader><TableRow>{columnOptions.filter(option => columns.includes(option.key)).map(option => <TableHead key={option.key} aria-sort={sort?.key === option.key ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'} className={`group cursor-pointer hover:bg-muted ${option.key === 'amount' ? 'text-right' : ''}`} onClick={() => { setSort(current => current?.key !== option.key ? { key: option.key, order: 'asc' } : current.order === 'asc' ? { key: option.key, order: 'desc' } : null); setPage(1) }}><span className="inline-flex items-center gap-1">{option.label}{sort?.key === option.key ? (sort.order === 'asc' ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>)}<TableHead className="text-center">Aksi</TableHead><TableHead className="w-10"><ColumnPicker options={columnOptions} columns={columns} toggle={toggle} /></TableHead></TableRow></TableHeader><TableBody>{isLoading ? <TableRow><TableCell colSpan={columns.length + 2} className="h-24 text-center">Memuat data bukti sedekah...</TableCell></TableRow> : isError ? <TableRow><TableCell colSpan={columns.length + 2} className="h-24 text-center" role="alert">Gagal memuat bukti sedekah. <Button variant="link" onClick={() => void refetch()}>Coba lagi</Button></TableCell></TableRow> : visible.length === 0 ? <TableRow><TableCell colSpan={columns.length + 2} className="h-24 text-center text-muted-foreground">{search || categories.length || dateFrom || dateTo ? 'Tidak ada bukti sedekah yang sesuai dengan pencarian atau filter.' : 'Belum ada bukti sedekah yang dibuat.'}</TableCell></TableRow> : visible.map(receipt => <TableRow key={receipt.id} className="cursor-pointer" tabIndex={0} aria-label={`Buka detail bukti ${receipt.receipt_number}`} onClick={() => navigate(`/sedekah-receipt/${receipt.id}`, { state: { sedekahContext: { page: currentPage, search: searchInput, categories, dateFrom, dateTo, sort } } })} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); event.currentTarget.click(); } }}>{columns.includes('receipt_number') && <TableCell className="font-medium">{receipt.receipt_number}</TableCell>}{columns.includes('tanggal') && <TableCell>{receipt.tanggal}</TableCell>}{columns.includes('category') && <TableCell>{receipt.category}</TableCell>}{columns.includes('donor_name') && <TableCell>{receipt.donor_name}</TableCell>}{columns.includes('amount') && <TableCell className="text-right">{formatRupiah(receipt.amount)}</TableCell>}<TableCell onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}><div className="flex items-center justify-center gap-1"><Button size="icon" variant="ghost" aria-label={`Unduh bukti ${receipt.receipt_number}`} title="Unduh ulang PDF" onClick={() => void handleRedownload(receipt)}><Download className="h-4 w-4" /></Button><Button size="icon" variant="ghost" aria-label={`Hapus bukti ${receipt.receipt_number}`} title="Hapus bukti" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(receipt)}><Trash2 className="h-4 w-4" /></Button></div></TableCell><TableCell /></TableRow>)}</TableBody></Table></div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="text-muted-foreground">Menampilkan {visible.length} dari {totalCount} data</span><div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</Button><span>Halaman {currentPage} dari {totalPages}</span><Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Berikutnya</Button></div></div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Bukti Sedekah?</AlertDialogTitle>
            <AlertDialogDescription>
              Anda akan menghapus bukti{' '}
              <strong>{deleteTarget?.receipt_number}</strong> atas nama{' '}
              <strong>{deleteTarget?.donor_name}</strong>.
              <br />
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default SedekahReceiptPage;

