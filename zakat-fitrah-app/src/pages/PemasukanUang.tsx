import { ColumnPicker, useTableColumns } from '@/components/common/TableColumnPicker';
import { ChevronDown as SortDown, ChevronUp as SortUp, ChevronsUpDown } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { PenerimaanUangContext } from '@/pages/PenerimaanUangDetail';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { offlineStore } from '@/lib/offlineStore';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ToolbarBreadcrumb, type ToolbarBreadcrumbItem } from '@/components/layouts/ToolbarBreadcrumb';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PemasukanForm } from '@/components/pemasukan/PemasukanForm';
import { BulkPemasukanForm } from '@/components/pemasukan/BulkPemasukanForm';
import {
  useCreatePemasukanUang,
  useUpdatePemasukanUang,
  useDeletePemasukanUang,
  usePemasukanUangList,
} from '@/hooks/usePemasukanUang';
import { useAccountsList } from '@/hooks/useAccountsLedger';
import type { PemasukanUang, CreatePemasukanInput, PemasukanUangKategori, AkunUang } from '@/hooks/usePemasukanUang';
import { useAuth } from '@/lib/auth';
import { intakeStorageKey, readPendingIntake, writePendingIntake } from '@/lib/pendingIntake';
import { useTahunZakatList } from '@/hooks/useDashboard';
import { useTransactionTags } from '@/hooks/useTransactionTags';
import { Plus, Trash2, MoreVertical, ChevronLeft, ChevronRight, Filter, List, LayoutGrid, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { isDefinitiveFailure } from '@/lib/requestFailure';

function formatCurrency(value: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(value);
}

const kategoriLabels: Record<string, string> = {
  fidyah_uang: 'Fidyah Uang',
  maal_penghasilan_uang: 'Maal/Penghasilan',
  infak_sedekah_uang: 'Infak/Sedekah',
  zakat_fitrah_uang: 'Zakat Fitrah (Uang)',
};

const tableColumns = [{key:'tanggal',label:'Tanggal'},{key:'kategori',label:'Kategori'},{key:'akun',label:'Akun'},{key:'nominal',label:'Nominal'},{key:'muzakki',label:'Muzakki'},{key:'tag',label:'Tag'},{key:'catatan',label:'Catatan'}];
const tableDefaults = tableColumns.map(item => item.key);
export function PemasukanUang() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const saved = location.state?.penerimaanContext as PenerimaanUangContext | undefined;
  const [params, setParams] = useSearchParams();
  const personId = params.get('muzakki') || undefined;
  const personQuery = useQuery({ queryKey: ['penerimaan-uang-person', personId], enabled: !!personId, queryFn: async () => {
    if (!personId) return null;
    if (import.meta.env.VITE_OFFLINE_MODE === 'true') return offlineStore.getMuzakkiAll().find(person => person.id === personId) ?? null;
    const { data, error } = await supabase.from('muzakki').select('id,nama_kk').eq('id', personId).maybeSingle();
    if (error) throw error;
    return data;
  } });
  const storageKey = intakeStorageKey(user?.id || 'unknown', 'uang');
  const [restored] = useState(() => import.meta.env.VITE_OFFLINE_MODE === 'true' ? null : readPendingIntake<CreatePemasukanInput>(storageKey));
  const { data: tahunList, isLoading: tahunLoading } = useTahunZakatList();
  const activeTahun = useMemo(() => tahunList?.find((t) => t.is_active), [tahunList]);
  const initialCategory = params.get('kategori');
  const [years, setYears] = useState<string[] | undefined>(() => saved?.years ?? (params.get('tahun') === 'semua' ? [] : params.get('tahun') ? [params.get('tahun')!] : undefined));
  const [categories, setCategories] = useState<PemasukanUangKategori[]>(() => saved?.categories ?? (initialCategory && initialCategory in kategoriLabels ? [initialCategory as PemasukanUangKategori] : []));
  const [accounts, setAccounts] = useState<AkunUang[]>(() => saved?.accounts ?? []);
  const [tagIds, setTagIds] = useState<string[]>(() => saved?.tags ?? (params.get('tag') ? [params.get('tag')!] : []));
  const selectedYears = years ?? (activeTahun ? [activeTahun.id] : []);
  const selectedTahun = selectedYears.length === 1 ? selectedYears[0] : 'semua';
  const [draft, setDraft] = useState<{ years: string[]; categories: PemasukanUangKategori[]; accounts: AkunUang[]; tags: string[] }>({ years: [], categories: [], accounts: [], tags: [] });
  const [filterOpen, setFilterOpen] = useState(false);
  const { columns, toggle: toggleColumn } = useTableColumns('penerimaan-uang', tableDefaults);
  const [tableSort, setTableSort] = useState<{ key: string; order: 'asc' | 'desc' } | null>(null);
  const [searchInput, setSearchInput] = useState(saved?.search ?? '');
  const [search, setSearch] = useState(saved?.search ?? '');
  const [view, setView] = useState<'list' | 'card'>(saved?.view ?? 'list');
  const [targets, setTargets] = useState<{ action: HTMLElement; search: HTMLElement; filter: HTMLElement; view: HTMLElement; breadcrumb: HTMLElement } | null>(null);
  useEffect(() => {
    const action = document.getElementById('muzakki-toolbar-action');
    const searchTarget = document.getElementById('muzakki-toolbar-search');
    const filter = document.getElementById('muzakki-toolbar-filter');
    const viewTarget = document.getElementById('muzakki-toolbar-view');
    const breadcrumb = document.getElementById('muzakki-toolbar-breadcrumb');
    if (action && searchTarget && filter && viewTarget && breadcrumb) setTargets({ action, search: searchTarget, filter, view: viewTarget, breadcrumb });
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => setSearch(searchInput), 300); return () => window.clearTimeout(timer); }, [searchInput]);
  const [formOpen, setFormOpen] = useState(!!restored || !!location.state?.openPenerimaanForm);
  const [formDirty, setFormDirty] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'discard' | 'switch' | null>(null);
  useEffect(() => { if (!formOpen || !formDirty) return; const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; }; window.addEventListener('beforeunload', handler); return () => window.removeEventListener('beforeunload', handler); }, [formOpen, formDirty]);
  const [page, setPage] = useState(saved?.page ?? 1);
  const [editingItem, setEditingItem] = useState<PemasukanUang | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<PemasukanUang | null>(null);
  const [bulkMode, setBulkMode] = useState(false);

  const { data: tags } = useTransactionTags();

  const {
    data: pemasukan,
    isLoading,
    isError,
    refetch,
  } = usePemasukanUangList({
    sortBy: tableSort?.key, sortOrder: tableSort?.order,
    allYears: true,
    years: selectedYears,
    muzakkiId: personId,
    categories,
    accounts,
    tags: tagIds,
    search,
    page,
    pageSize: 20,
  });

  const createMutation = useCreatePemasukanUang();
  const pendingRequest = useRef(restored);
  const [retryPending, setRetryPending] = useState(!!restored);
  const updateMutation = useUpdatePemasukanUang();
  const deleteMutation = useDeletePemasukanUang();
  const accountsQuery = useAccountsList({ is_active: true });

  const accountOptions = useMemo(() => accountsQuery.data || [], [accountsQuery.data]);
  const accountNameMap = useMemo(
    () => new Map(accountOptions.map((account) => [account.id, account.account_name])),
    [accountOptions]
  );

  const handleSubmit = async (values: {
    tahun_zakat_id: string;
    kategori: PemasukanUang['kategori'];
    akun: PemasukanUang['akun'];
    account_id: string;
    jumlah_uang_rp: number;
    tanggal: string;
    catatan?: string;
    muzakki_id?: string;
  }) => {
    try {
      if (editingItem) {
        await updateMutation.mutateAsync({ ...values, id: editingItem.id });
        setEditingItem(null);
      } else {
        pendingRequest.current ??= { requestId: crypto.randomUUID(), input: values };
        if (import.meta.env.VITE_OFFLINE_MODE !== 'true') writePendingIntake(storageKey, pendingRequest.current);
        await createMutation.mutateAsync(pendingRequest.current);
        if (import.meta.env.VITE_OFFLINE_MODE !== 'true') writePendingIntake(storageKey, null);
        pendingRequest.current = null; setRetryPending(false);
      }
      setFormOpen(false); refetch();
    } catch (error) {
      if (import.meta.env.VITE_OFFLINE_MODE === 'true' || isDefinitiveFailure(error)) { if (import.meta.env.VITE_OFFLINE_MODE !== 'true') writePendingIntake(storageKey, null); pendingRequest.current = null; setRetryPending(false); }
      else if (!editingItem) setRetryPending(true);
    }
  };

  const trail: ToolbarBreadcrumbItem[] = Array.isArray(location.state?.breadcrumbTrail) ? location.state.breadcrumbTrail.filter((item: unknown): item is ToolbarBreadcrumbItem => !!item && typeof item === 'object' && typeof (item as ToolbarBreadcrumbItem).label === 'string' && typeof (item as ToolbarBreadcrumbItem).to === 'string' && (item as ToolbarBreadcrumbItem).to.startsWith('/') && !(item as ToolbarBreadcrumbItem).to.startsWith('//')) : [];
  const previous = trail.at(-1);
  const listContext: PenerimaanUangContext = { years: selectedYears, categories, accounts, tags: tagIds, search: searchInput, view, page, personId };
  const openDetail = (item: PemasukanUang) => navigate(`/penerimaan-uang/${item.id}`, { state: { penerimaanContext: listContext, listSearch: location.search, breadcrumbTrail: location.state?.breadcrumbTrail } });

  const handleDeleteClick = (item: PemasukanUang) => {
    setItemToDelete(item);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (itemToDelete) {
      await deleteMutation.mutateAsync(itemToDelete.id);
      setDeleteConfirmOpen(false);
      setItemToDelete(null);
      refetch();
    }
  };


  const tahunOptions = tahunList || [];

  if (tahunLoading && !tahunList) {
    return <LoadingSpinner text="Memuat tahun zakat..." />;
  }

  if (formOpen && !editingItem) {
    const discard = () => { if (retryPending || createMutation.isPending || formBusy) return; if (formDirty || bulkMode) { setConfirmAction('discard'); return; } setFormDirty(false); setBulkMode(false); setFormOpen(false); };
    return <div className="w-full p-4 lg:p-6">{targets && createPortal(<div data-intake-form className="flex items-center gap-2">{!bulkMode && <Button type="submit" form="penerimaan-uang-baru" disabled={createMutation.isPending || formBusy}>{createMutation.isPending ? 'Menyimpan...' : retryPending ? 'Coba lagi' : 'Simpan'}</Button>}<Button type="button" variant="outline" onClick={discard} disabled={createMutation.isPending || retryPending || formBusy}>Buang</Button></div>, targets.action)}{targets && createPortal(<Button variant={bulkMode ? 'default' : 'outline'} disabled={retryPending || createMutation.isPending || formBusy} onClick={() => { if (formDirty || bulkMode) { setConfirmAction('switch'); return; } setFormDirty(false); setBulkMode(value => !value); }}>{bulkMode ? 'Kembali ke satu penerimaan' : '+ Buat Banyak Sekaligus'}</Button>, targets.view)}<AlertDialog open={confirmAction !== null} onOpenChange={open => { if (!open) setConfirmAction(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirmAction === 'switch' ? 'Ganti mode penerimaan?' : 'Buang penerimaan baru?'}</AlertDialogTitle><AlertDialogDescription>Isian yang belum disimpan akan hilang. Pastikan data sudah disimpan sebelum melanjutkan.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan mengisi</AlertDialogCancel><AlertDialogAction onClick={() => { setFormDirty(false); if (confirmAction === 'switch') setBulkMode(value => !value); else { setBulkMode(false); setFormOpen(false); } setConfirmAction(null); }}>{confirmAction === 'switch' ? 'Ganti mode' : 'Buang perubahan'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog><div className="w-full space-y-8">{bulkMode ? <BulkPemasukanForm onBusyChange={setFormBusy} tahunZakatId={(selectedTahun === 'semua' ? activeTahun?.id : selectedTahun || activeTahun?.id) || ''} /> : <><PemasukanForm inline formId="penerimaan-uang-baru" open onOpenChange={() => {}} onDirtyChange={setFormDirty} onBusyChange={setFormBusy} tahunOptions={tahunOptions} defaultTahunId={pendingRequest.current?.input.tahun_zakat_id || (selectedTahun === 'semua' ? activeTahun?.id : selectedTahun || activeTahun?.id)} defaultValues={retryPending ? restored?.input : undefined} accountOptions={accountOptions.map(account => ({ id: account.id, account_name: account.account_name, account_channel: account.account_channel }))} isSubmitting={createMutation.isPending} retryPending={retryPending} onSubmit={handleSubmit} /></>}</div></div>;
  }

  const hasFilters = !!personId || categories.length > 0 || accounts.length > 0 || tagIds.length > 0 || !!search.trim();

  return (
    <div className="space-y-6">
      {targets && createPortal(<Button onClick={() => { setBulkMode(false); setFormOpen(true); }}>Baru</Button>, targets.action)}
      {targets && previous && createPortal(<ToolbarBreadcrumb previous={previous.label} earlier={trail.slice(0, -1)} onPrevious={() => navigate(previous.to, { state: previous.state })} />, targets.breadcrumb)}
      {targets && createPortal(<div className="flex min-h-9 min-w-0 items-center gap-1 overflow-x-auto rounded-md border border-input bg-background pl-9 pr-10">
        {personId && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{personQuery.isLoading ? 'Memuat...' : personQuery.data?.nama_kk ?? 'Kontak tidak ditemukan'}<button type="button" aria-label="Hapus filter muzakki" onClick={() => { const next = new URLSearchParams(params); next.delete('muzakki'); setParams(next); setPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        {selectedYears.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{selectedYears.length === 1 ? (tahunOptions.find(year => year.id === selectedYears[0])?.tahun_hijriah ?? 'Tahun') : `${selectedYears.length} tahun`}<button type="button" aria-label="Hapus filter tahun" onClick={() => { setYears([]); setPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        {categories.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{categories.length === 1 ? kategoriLabels[categories[0]] : `${categories.length} kategori`}<button type="button" aria-label="Hapus filter kategori" onClick={() => { setCategories([]); setPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        {accounts.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{accounts.length} akun<button type="button" aria-label="Hapus filter akun" onClick={() => { setAccounts([]); setPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        {tagIds.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{tagIds.length} tag<button type="button" aria-label="Hapus filter tag" onClick={() => { setTagIds([]); setPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        <Input aria-label="Cari penerimaan uang" placeholder="Cari nama atau catatan..." value={searchInput} onChange={event => { setSearchInput(event.target.value); setPage(1); }} className="h-9 min-w-[110px] flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0" />
      </div>, targets.search)}
      {targets && createPortal(<Popover open={filterOpen} onOpenChange={open => { if (open) setDraft({ years: selectedYears, categories, accounts, tags: tagIds }); setFilterOpen(open); }}>
        <PopoverTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Filter penerimaan uang"><Filter className="h-4 w-4" /></Button></PopoverTrigger>
        <PopoverContent align="end" className="w-[760px] max-w-[calc(100vw-2rem)] space-y-4"><p className="font-semibold">Filter Penerimaan Uang</p>
          <div className="grid max-h-[55vh] grid-cols-1 gap-5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-4">
            <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Tahun zakat</legend>{tahunOptions.map(year => <label key={year.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.years.includes(year.id)} onCheckedChange={checked => setDraft(d => ({ ...d, years: checked === true ? [...d.years, year.id] : d.years.filter(id => id !== year.id) }))} />{year.tahun_hijriah} ({year.tahun_masehi}){year.is_active ? ' - Aktif' : ''}</label>)}</fieldset>
            <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Kategori</legend>{(Object.entries(kategoriLabels) as [PemasukanUangKategori, string][]).map(([id, label]) => <label key={id} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.categories.includes(id)} onCheckedChange={checked => setDraft(d => ({ ...d, categories: checked === true ? [...d.categories, id] : d.categories.filter(value => value !== id) }))} />{label}</label>)}</fieldset>
            <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Akun</legend>{(['kas', 'bank'] as const).map(id => <label key={id} className="flex items-center gap-2 text-sm capitalize"><Checkbox checked={draft.accounts.includes(id)} onCheckedChange={checked => setDraft(d => ({ ...d, accounts: checked === true ? [...d.accounts, id] : d.accounts.filter(value => value !== id) }))} />{id}</label>)}</fieldset>
            <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Tag</legend>{(tags ?? []).map(tag => <label key={tag.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.tags.includes(tag.id)} onCheckedChange={checked => setDraft(d => ({ ...d, tags: checked === true ? [...d.tags, tag.id] : d.tags.filter(id => id !== tag.id) }))} />{tag.name}</label>)}</fieldset>
          </div><p className="text-xs text-muted-foreground">Pilihan dalam kelompok yang sama cocok dengan salah satu nilai.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button onClick={() => { setYears(draft.years); setCategories(draft.categories); setAccounts(draft.accounts); setTagIds(draft.tags); setPage(1); setFilterOpen(false); }}>Terapkan</Button></div>
        </PopoverContent></Popover>, targets.filter)}
      {targets && createPortal(<><Button variant={view === 'list' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan daftar" aria-pressed={view === 'list'} onClick={() => setView('list')}><List className="h-4 w-4" /></Button><Button variant={view === 'card' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan kartu" aria-pressed={view === 'card'} onClick={() => setView('card')}><LayoutGrid className="h-4 w-4" /></Button></>, targets.view)}
      
        <div>
          {bulkMode ? (
            <BulkPemasukanForm tahunZakatId={(selectedTahun === 'semua' ? activeTahun?.id : selectedTahun || activeTahun?.id) || ''} />
          ) : (
            <>
          {isLoading && <LoadingSpinner text="Memuat penerimaan..." />}

          {!isLoading && isError && (
            <div role="alert" className="space-y-2 text-sm">
              <p>Gagal memuat penerimaan uang.</p>
              <Button variant="outline" onClick={() => refetch()}>Coba lagi</Button>
            </div>
          )}

          {!isLoading && !isError && pemasukan?.data.length === 0 && (
            <EmptyState
              icon={Plus}
              title={hasFilters ? 'Tidak ada penerimaan yang sesuai filter' : 'Belum ada penerimaan'}
              description={hasFilters ? 'Coba ubah atau hapus filter untuk melihat transaksi lainnya.' : 'Belum ada penerimaan uang untuk periode ini.'}
              action={hasFilters ? undefined : { label: 'Tambah Penerimaan', onClick: () => setFormOpen(true) }}
            />
          )}

          {!isLoading && pemasukan && pemasukan.data.length > 0 && (
            <>
              {view === 'list' ? <div className="-mx-4 border-b lg:-mx-6">
                <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4 sm:[&_tr>*:first-child]:pl-6 sm:[&_tr>*:last-child]:pr-6">
                  <TableHeader>
                    <TableRow>
                      {columns.includes('tanggal') && <TableHead className="group cursor-pointer hover:bg-muted" onClick={() => { setTableSort(current => current?.key !== 'tanggal' ? { key: 'tanggal', order: 'asc' } : current.order === 'asc' ? { key: 'tanggal', order: 'desc' } : null); setPage(1); }}><span className="inline-flex items-center gap-1">Tanggal {tableSort?.key === 'tanggal' ? (tableSort.order === 'asc' ? <SortDown className="h-4 w-4" /> : <SortUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>}
                      {columns.includes('kategori') && <TableHead className="group cursor-pointer hover:bg-muted" onClick={() => { setTableSort(current => current?.key !== 'kategori' ? { key: 'kategori', order: 'asc' } : current.order === 'asc' ? { key: 'kategori', order: 'desc' } : null); setPage(1); }}><span className="inline-flex items-center gap-1">Kategori {tableSort?.key === 'kategori' ? (tableSort.order === 'asc' ? <SortDown className="h-4 w-4" /> : <SortUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>}
                      {columns.includes('akun') && <TableHead className="group cursor-pointer hover:bg-muted" onClick={() => { setTableSort(current => current?.key !== 'accounts(account_name)' ? { key: 'accounts(account_name)', order: 'asc' } : current.order === 'asc' ? { key: 'accounts(account_name)', order: 'desc' } : null); setPage(1); }}><span className="inline-flex items-center gap-1">Akun {tableSort?.key === 'accounts(account_name)' ? (tableSort.order === 'asc' ? <SortDown className="h-4 w-4" /> : <SortUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>}
                      {columns.includes('nominal') && <TableHead className="group cursor-pointer hover:bg-muted" onClick={() => { setTableSort(current => current?.key !== 'jumlah_uang_rp' ? { key: 'jumlah_uang_rp', order: 'asc' } : current.order === 'asc' ? { key: 'jumlah_uang_rp', order: 'desc' } : null); setPage(1); }}><span className="inline-flex items-center gap-1">Nominal {tableSort?.key === 'jumlah_uang_rp' ? (tableSort.order === 'asc' ? <SortDown className="h-4 w-4" /> : <SortUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>}
                      {columns.includes('muzakki') && <TableHead className="group cursor-pointer hover:bg-muted" onClick={() => { setTableSort(current => current?.key !== 'muzakki(nama_kk)' ? { key: 'muzakki(nama_kk)', order: 'asc' } : current.order === 'asc' ? { key: 'muzakki(nama_kk)', order: 'desc' } : null); setPage(1); }}><span className="inline-flex items-center gap-1">Muzakki {tableSort?.key === 'muzakki(nama_kk)' ? (tableSort.order === 'asc' ? <SortDown className="h-4 w-4" /> : <SortUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>}
                      {columns.includes('tag') && <TableHead className="group cursor-pointer hover:bg-muted" onClick={() => { setTableSort(current => current?.key !== 'transaction_tags(name)' ? { key: 'transaction_tags(name)', order: 'asc' } : current.order === 'asc' ? { key: 'transaction_tags(name)', order: 'desc' } : null); setPage(1); }}><span className="inline-flex items-center gap-1">Tag {tableSort?.key === 'transaction_tags(name)' ? (tableSort.order === 'asc' ? <SortDown className="h-4 w-4" /> : <SortUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>}
                      {columns.includes('catatan') && <TableHead className="group cursor-pointer hover:bg-muted" onClick={() => { setTableSort(current => current?.key !== 'catatan' ? { key: 'catatan', order: 'asc' } : current.order === 'asc' ? { key: 'catatan', order: 'desc' } : null); setPage(1); }}><span className="inline-flex items-center gap-1">Catatan {tableSort?.key === 'catatan' ? (tableSort.order === 'asc' ? <SortDown className="h-4 w-4" /> : <SortUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span></TableHead>}
                      <TableHead className="w-10"><ColumnPicker options={tableColumns} columns={columns} toggle={toggleColumn} /></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pemasukan.data.map((item) => (
                      <TableRow key={item.id} className="cursor-pointer" tabIndex={0} aria-label={`Buka detail penerimaan ${item.muzakki?.nama_kk || 'tanpa nama'}`} onClick={() => openDetail(item)} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openDetail(item); } }}>
                        {columns.includes('tanggal') && <TableCell className="whitespace-nowrap">
                          {new Date(item.tanggal).toLocaleDateString('id-ID')}
                        </TableCell>}
                        {columns.includes('kategori') && <TableCell>{kategoriLabels[item.kategori] || item.kategori}</TableCell>}
                        {columns.includes('akun') && <TableCell className="capitalize">
                          {accountNameMap.get(item.account_id || '') || item.akun}
                        </TableCell>}
                        {columns.includes('nominal') && <TableCell className="font-medium">{formatCurrency(Number(item.jumlah_uang_rp))}</TableCell>}
                        {columns.includes('muzakki') && <TableCell>{item.muzakki?.nama_kk || '-'}</TableCell>}
                        {columns.includes('tag') && <TableCell>
                          {item.tag?.name ? (
                            <Badge variant="outline" className="text-xs">{item.tag.name}</Badge>
                          ) : (
                            <span className="text-muted-foreground text-xs">-</span>
                          )}
                        </TableCell>}
                        {columns.includes('catatan') && <TableCell className="text-muted-foreground">{item.catatan || '-'}</TableCell>}
                        
                      <TableCell /></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{pemasukan.data.map(item => <article key={item.id} className="relative space-y-3 rounded-md border bg-card p-4 pr-12 text-card-foreground transition-colors hover:bg-accent/50"><Link to={`/penerimaan-uang/${item.id}`} state={{ penerimaanContext: listContext, listSearch: location.search, breadcrumbTrail: location.state?.breadcrumbTrail }} aria-label={`Buka detail penerimaan ${item.muzakki?.nama_kk || 'tanpa nama'}`} className="absolute inset-0 z-10 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /><div className="absolute right-2 top-2 z-20"><DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="Aksi penerimaan"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => handleDeleteClick(item)}><Trash2 className="mr-2 h-4 w-4" />Hapus</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div><div className="flex justify-between gap-3"><div><p className="font-semibold">{item.muzakki?.nama_kk || 'Tanpa nama'}</p><p className="text-sm text-muted-foreground">{kategoriLabels[item.kategori] || item.kategori}</p></div><p className="font-semibold">{formatCurrency(Number(item.jumlah_uang_rp))}</p></div><p className="text-sm text-muted-foreground">{new Date(item.tanggal).toLocaleDateString('id-ID')} ? {accountNameMap.get(item.account_id || '') || item.akun}</p>{item.tag?.name && <Badge variant="outline">{item.tag.name}</Badge>}{item.catatan && <p className="text-sm">{item.catatan}</p>}</article>)}</div>}

              {/* Pagination and Total Count */}
              <div className="mt-6 flex items-center justify-between">
                <div className="text-sm text-muted-foreground">
                  Total: <span className="font-semibold">{pemasukan.count}</span> penerimaan
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(Math.max(1, page - 1))}
                    disabled={page === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Sebelumnya
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Halaman {page}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={page * 20 >= pemasukan.count}
                  >
                    Selanjutnya
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
            </>
          )}
        </div>

      {formOpen && <PemasukanForm
        open={formOpen}
        onOpenChange={(open) => {
          if (!open && (retryPending || createMutation.isPending)) return;
          setFormOpen(open);
          if (!open) {
            setEditingItem(null);
          }
        }}
        tahunOptions={tahunOptions}
        defaultTahunId={pendingRequest.current?.input.tahun_zakat_id || editingItem?.tahun_zakat_id || (selectedTahun === 'semua' ? activeTahun?.id : selectedTahun || activeTahun?.id)}
        defaultValues={editingItem ? {
          tahun_zakat_id: editingItem.tahun_zakat_id,
          kategori: editingItem.kategori,
          akun: editingItem.akun,
          account_id: editingItem.account_id || undefined,
          jumlah_uang_rp: editingItem.jumlah_uang_rp,
          tanggal: editingItem.tanggal,
          catatan: editingItem.catatan || undefined,
          muzakki_id: editingItem.muzakki_id || undefined,
          konteks_zakat: editingItem.konteks_zakat,
        } : retryPending ? restored?.input : undefined}
        accountOptions={accountOptions.map((account) => ({
          id: account.id,
          account_name: account.account_name,
          account_channel: account.account_channel,
        }))}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        retryPending={retryPending}
        onSubmit={(values) => handleSubmit(values)}
      />}


      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Penerimaan?</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus penerimaan ini? Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirmDelete}
            className="bg-red-600 hover:bg-red-700"
          >
            Hapus
          </AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}

export default PemasukanUang;
