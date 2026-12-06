import { scrollWithinMain } from '@/lib/scrollWithinMain';
import { MustahikSummaryActions, MustahikSummaryView } from '@/components/mustahik/MustahikSummaryActions';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { createPortal } from 'react-dom';
import { ToolbarBreadcrumb } from '@/components/layouts/ToolbarBreadcrumb';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Filter, X, List, LayoutGrid, ChevronLeft, ChevronRight, Settings, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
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
import { MustahikTable } from '@/components/mustahik/MustahikTable';
import { MustahikProgramFields } from '@/components/mustahik/MustahikProgramFields';
import { MustahikContactDialog } from '@/components/mustahik/MustahikContactDialog';
import {
  useMustahikList,
  useMustahikDetail,
  useKategoriMustahik,
  useToggleMustahikActive,
  useBulkToggleMustahik,
  useMustahikHistory,
  type Mustahik,
} from '@/hooks/useMustahik';
import { useTahunZakatList } from '@/hooks/useDashboard';
import { offlineStore } from '@/lib/offlineStore';
import { supabase } from '@/lib/supabase';
import { isUuid } from '@/lib/utils';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';

export default function MustahikPage() {
  const navigate = useNavigate();
  const { id: detailId } = useParams();
  // State for filters and pagination
  const saved = useLocation().state?.mustahikContext as { search: string; kategori: string; status: 'aktif' | 'non-aktif' | 'semua'; page: number; selectedTahun?: string | null; view?: 'list' | 'card' | 'summary'; years?: string[]; categories?: string[]; statuses?: ('aktif' | 'non-aktif')[] } | undefined;
  const [view, setView] = useState<'list' | 'card' | 'summary'>(saved?.view ?? 'list');
  const [search, setSearch] = useState(saved?.search ?? '');
  const [categories, setCategories] = useState<string[]>(saved?.categories ?? (saved?.kategori ? [saved.kategori] : []));
  const [statuses, setStatuses] = useState<('aktif' | 'non-aktif')[]>(saved?.statuses ?? (saved?.status && saved.status !== 'semua' ? [saved.status] : []));
  const [filterOpen, setFilterOpen] = useState(false);
  const [tableSort, setTableSort] = useState<{ key: 'nama' | 'alamat' | 'jumlah_anggota' | 'is_active' | 'kategori'; order: 'asc' | 'desc' } | null>(null);
  const [draftYears, setDraftYears] = useState<string[]>([]);
  const [draftCategories, setDraftCategories] = useState<string[]>([]);
  const [draftStatuses, setDraftStatuses] = useState<('aktif' | 'non-aktif')[]>([]);
  const [currentPage, setCurrentPage] = useState(saved?.page ?? 1);
  const [selectedYears, setSelectedYears] = useState<string[] | undefined>(saved?.years ?? (saved?.selectedTahun === null ? [] : saved?.selectedTahun ? [saved.selectedTahun] : undefined));

  // State for form
  const [contactFormOpen, setContactFormOpen] = useState(false);
  const [contactTarget, setContactTarget] = useState<Mustahik | null>(null);

  // State for history
  const detail = useMustahikDetail(detailId ?? null);
  const selectedMustahik = detail.data as Mustahik | null | undefined;
  const [historyYear, setHistoryYear] = useState('semua');
  const [historySelection, setHistorySelection] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState('riwayat');
  const [targets, setTargets] = useState<{ action: HTMLElement; search: HTMLElement; filter: HTMLElement; view: HTMLElement; detail: HTMLElement } | null>(null);
  useEffect(() => {
    const action = document.getElementById('muzakki-toolbar-action'), searchTarget = document.getElementById('muzakki-toolbar-search'), filter = document.getElementById('muzakki-toolbar-filter'), viewTarget = document.getElementById('muzakki-toolbar-view'), detailTarget = document.getElementById('muzakki-toolbar-detail');
    if (action && searchTarget && filter && viewTarget && detailTarget) setTargets({ action, search: searchTarget, filter, view: viewTarget, detail: detailTarget });
  }, [detailId]);

  // State for bulk actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<'activate' | 'deactivate' | null>(null);

  // Queries
  const { data: mustahikData, isLoading: loadingMustahik, isError: mustahikError, refetch: retryMustahik } = useMustahikList({
    search,
    sortBy: tableSort?.key, sortOrder: tableSort?.order,
    kategori_ids: categories,
    statuses,
    page: currentPage,
    limit: 20,
  });

  const { data: kategoriList = [] } = useKategoriMustahik();
  const { data: tahunList = [] } = useTahunZakatList();
  const activeTahun = tahunList.find((t) => t.is_active);
  const years = selectedYears ?? (activeTahun ? [activeTahun.id] : []);
  const yearKey = [...years].sort().join(',');
  const { data: historyData = [], isLoading: loadingHistory, isError: historyError, refetch: retryHistory } = useMustahikHistory(
    selectedMustahik?.id || null
  );
  const [received, setReceived] = useState<{ yearKey: string; ids: Set<string> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchReceived = async () => {
      if (!yearKey) { setReceived(null); return; }
      const selected = yearKey.split(',');
      const ids = new Set<string>();
      if (OFFLINE_MODE || selected.some(year => !isUuid(year))) {
        for (const year of selected) for (let page = 1; ; page++) {
          const batch = offlineStore.getDistribusiList({ tahun_zakat_id: year, status: 'semua', page, limit: 1000 }).data;
          batch.filter(item => item.status === 'pending' || item.status === 'selesai').forEach(item => ids.add(item.mustahik_id));
          if (batch.length < 1000) break;
        }
      } else {
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabase.from('distribusi_zakat').select('mustahik_id').in('tahun_zakat_id', selected).in('status', ['pending', 'selesai']).order('id').range(from, from + 999);
          if (error) { if (!cancelled) setReceived(null); return; }
          data.forEach(item => ids.add(item.mustahik_id));
          if (data.length < 1000) break;
        }
      }
      if (!cancelled) setReceived({ yearKey, ids });
    };
    void fetchReceived();
    return () => { cancelled = true; };
  }, [yearKey]);

  // Mutations
  const toggleActiveMutation = useToggleMustahikActive();
  const bulkToggleMutation = useBulkToggleMustahik();

  // Handlers
  const handleOpenForm = () => { setContactTarget(null); setContactFormOpen(true); };

  const handleToggleActive = async (id: string, currentStatus: boolean) => {
    await toggleActiveMutation.mutateAsync({ id, is_active: !currentStatus });
  };

  const handleBulkAction = async () => {
    if (bulkAction && selectedIds.length > 0) {
      await bulkToggleMutation.mutateAsync({
        ids: selectedIds,
        is_active: bulkAction === 'activate',
      });
      setSelectedIds([]);
      setBulkAction(null);
    }
  };

  const mustahikList = (mustahikData?.data || []).map((m) => ({
    ...m,
    has_received: received && received.yearKey === yearKey ? received.ids.has(m.id) : undefined,
  })) as unknown as Mustahik[];
  const totalCount = mustahikData?.totalCount || 0;

  const [detailToggleOpen, setDetailToggleOpen] = useState(false);
  const listContext = { search, kategori: '', status: 'semua' as const, page: currentPage, selectedTahun: years[0] ?? null, years, categories, statuses, view };
  const filteredHistory = historyYear === 'semua' ? historyData : historyData.filter(item => item.tahun_zakat_id === historyYear);
  const historyIndex = filteredHistory.findIndex(item => item.id === historySelection);
  const historyItem = historyIndex >= 0 ? filteredHistory[historyIndex] : null;
  useEffect(() => { setHistorySelection(null); }, [historyYear, detailId]);
  const previousPage = useMustahikList({ search, sortBy: tableSort?.key, sortOrder: tableSort?.order, kategori_ids: categories, statuses, page: Math.max(1, currentPage - 1), limit: 20 });
  const nextPage = useMustahikList({ search, sortBy: tableSort?.key, sortOrder: tableSort?.order, kategori_ids: categories, statuses, page: currentPage + 1, limit: 20 });
  const rowIndex = mustahikList.findIndex(item => item.id === detailId);
  const previous = rowIndex > 0 ? mustahikList[rowIndex - 1] : rowIndex === 0 && currentPage > 1 ? previousPage.data?.data.at(-1) : undefined;
  const next = rowIndex >= 0 && rowIndex < mustahikList.length - 1 ? mustahikList[rowIndex + 1] : rowIndex >= 0 ? nextPage.data?.data[0] : undefined;
  const goNeighbor = (item: Mustahik, page: number) => { setCurrentPage(page); navigate(`/mustahik/${item.id}`, { state: { mustahikContext: { ...listContext, page } } }); };

  return (
    <div className={detailId ? "flex flex-1 flex-col" : "space-y-6"}>
      {detailId && targets && createPortal(<div className="flex flex-wrap items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr]"><div className="flex min-w-0 items-center gap-3"><Button variant="secondary" onClick={() => handleOpenForm()}>Baru</Button><div><ToolbarBreadcrumb previous="Mustahik" onPrevious={() => navigate('/mustahik', { state: { mustahikContext: listContext } })} /><div className="flex h-5 min-w-0 items-center gap-1"><h1 className="truncate text-sm font-semibold">{detail.isLoading ? 'Memuat...' : selectedMustahik?.nama ?? 'Rincian Mustahik'}</h1><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-5 w-7 shrink-0" aria-label="Aksi mustahik" disabled={!selectedMustahik}><Settings className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => setDetailToggleOpen(true)}>{selectedMustahik?.is_active ? 'Nonaktifkan' : 'Aktifkan'}</DropdownMenuItem></DropdownMenuContent></DropdownMenu><span id="mustahik-program-actions" className="inline-flex h-5 shrink-0" /></div></div></div><Button variant="outline" size="sm" disabled={loadingHistory || historyError || !selectedMustahik} onClick={() => { setDetailTab('riwayat'); requestAnimationFrame(() => scrollWithinMain(document.getElementById('mustahik-riwayat'), 16)); }}>Distribusi <span className="ml-1 text-primary">{filteredHistory.length}</span></Button><div className="flex items-center justify-end gap-2"><span className="text-xs text-muted-foreground">{rowIndex >= 0 ? `${(currentPage - 1) * 20 + rowIndex + 1} / ${totalCount}` : '-'}</span><Button variant="outline" size="icon" aria-label="Mustahik sebelumnya" disabled={!previous} onClick={() => previous && goNeighbor(previous as Mustahik, rowIndex === 0 ? currentPage - 1 : currentPage)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Mustahik berikutnya" disabled={!next} onClick={() => next && goNeighbor(next as Mustahik, rowIndex === mustahikList.length - 1 ? currentPage + 1 : currentPage)}><ChevronRight className="h-4 w-4" /></Button></div></div>, targets.detail)}

      {detailId ? <section className="flex flex-1 flex-col">
        {detail.isLoading ? <p className="p-4 lg:p-6">Memuat data...</p> : detail.isError || !selectedMustahik ? <p role="alert" className="p-4 lg:p-6">Data mustahik belum dapat dimuat.</p> : <>
          <div className={historyItem && detailTab === 'riwayat' ? "grid w-full flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)]" : "w-full flex-1"}><div className="min-w-0 space-y-4 p-4 lg:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">{selectedMustahik.contact_id ? <Link className="text-primary hover:underline" to={`/data-master/kontak?contact=${encodeURIComponent(selectedMustahik.contact_id)}&returnTo=${encodeURIComponent(`/mustahik/${selectedMustahik.id}`)}`} state={{ mustahikContext: listContext }}>{selectedMustahik.nama}</Link> : selectedMustahik.nama}</h2><p className="text-sm text-muted-foreground">{selectedMustahik.alamat || 'Alamat belum diisi'} {' / '} {selectedMustahik.kategori_mustahik?.nama || 'Kategori belum diisi'}</p></div><div className="flex flex-wrap gap-2">{!selectedMustahik.contact_id && <Button variant="outline" onClick={() => { setContactTarget(selectedMustahik); setContactFormOpen(true); }}>Hubungkan Kontak</Button>}</div></div>
          <Tabs value={detailTab} onValueChange={setDetailTab} className="w-full"><TabsList variant="line"><TabsTrigger value="riwayat">Riwayat Distribusi</TabsTrigger><TabsTrigger value="informasi">Informasi Mustahik</TabsTrigger></TabsList>
          <TabsContent value="riwayat" className="mt-4"><div id="mustahik-riwayat" className="space-y-3"><h3 className="font-semibold">Riwayat distribusi</h3><Select value={historyYear} onValueChange={setHistoryYear}><SelectTrigger className="w-[220px]" aria-label="Tahun riwayat"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="semua">Semua tahun</SelectItem>{tahunList.map(year => <SelectItem key={year.id} value={year.id}>{year.tahun_hijriah} ({year.tahun_masehi})</SelectItem>)}</SelectContent></Select>{loadingHistory ? <p>Memuat riwayat...</p> : historyError ? <div role="alert">Riwayat belum dapat dimuat. <Button variant="outline" onClick={() => void retryHistory()}>Coba lagi</Button></div> : filteredHistory.length === 0 ? <p className="rounded-md border p-4 text-sm text-muted-foreground">Belum ada distribusi untuk filter ini.</p> : <div className="rounded-md border">{filteredHistory.map(item => <button type="button" key={item.id} onClick={() => setHistorySelection(item.id)} className="block w-full border-b p-4 text-left text-sm last:border-0 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><p className="font-medium">{item.tahun_zakat?.tahun_hijriah || 'Tahun tidak tersedia'} ? {item.status}</p><p>{item.jenis_distribusi === 'beras' ? `${Number(item.jumlah_beras_kg ?? item.jumlah ?? 0).toLocaleString('id-ID')} kg beras` : new Intl.NumberFormat('id-ID', {style:'currency', currency:'IDR', minimumFractionDigits:0}).format(Number(item.jumlah_uang_rp ?? item.jumlah ?? 0))}</p><p className="text-muted-foreground">{item.tanggal_distribusi}</p><p>{item.identitas_snapshot ? `Identitas tercatat: ${item.identitas_snapshot.nama}` : 'Identitas saat pencatatan tidak tersedia.'}</p></button>)}</div>}</div></TabsContent><TabsContent value="informasi" forceMount hidden={detailTab !== 'informasi'} className="mt-4"><MustahikProgramFields key={selectedMustahik.id} mustahik={selectedMustahik} kategoriList={kategoriList} onReveal={() => setDetailTab('informasi')} /></TabsContent></Tabs>
          </div>{historyItem && detailTab === 'riwayat' && <aside className="min-w-0 border-t p-4 lg:border-l lg:border-t-0 lg:p-6" aria-label="Rincian distribusi"><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"><div className="flex justify-start"><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Tutup rincian" onClick={() => setHistorySelection(null)}><X className="h-4 w-4" /></Button></div><div className="flex flex-col items-center text-center"><h3 className="font-semibold leading-tight">Rincian distribusi</h3><button type="button" className="text-xs font-medium leading-tight text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => navigate(`/distribusi/${historyItem.id}`, { state: { origin: { label: selectedMustahik.nama, to: `/mustahik/${selectedMustahik.id}`, state: { mustahikContext: listContext } } } })}>Lihat detail</button></div><div className="flex items-center justify-end gap-2"><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Distribusi sebelumnya" disabled={historyIndex <= 0} onClick={() => setHistorySelection(filteredHistory[historyIndex - 1].id)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Distribusi berikutnya" disabled={historyIndex >= filteredHistory.length - 1} onClick={() => setHistorySelection(filteredHistory[historyIndex + 1].id)}><ChevronRight className="h-4 w-4" /></Button></div></div><div className="mt-6 space-y-6 text-sm"><div className="space-y-1"><p className="text-xs text-muted-foreground">Jumlah distribusi</p><p className="text-xl font-semibold">{historyItem.jenis_distribusi === 'beras' ? `${Number(historyItem.jumlah_beras_kg ?? historyItem.jumlah ?? 0).toLocaleString('id-ID')} kg beras` : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(Number(historyItem.jumlah_uang_rp ?? historyItem.jumlah ?? 0))}</p><p className="text-muted-foreground">{historyItem.status === 'pending' ? 'Menunggu' : historyItem.status === 'selesai' ? 'Selesai' : historyItem.status}</p></div><section className="space-y-3 border-t pt-4"><h4 className="font-semibold">Informasi distribusi</h4><dl className="grid grid-cols-[minmax(95px,auto)_1fr] gap-x-4 gap-y-2"><dt className="text-muted-foreground">Penerima</dt><dd>{historyItem.identitas_snapshot?.nama ?? 'Tidak tercatat'}</dd><dt className="text-muted-foreground">Jenis</dt><dd className="capitalize">{historyItem.jenis_distribusi}</dd><dt className="text-muted-foreground">Tanggal</dt><dd>{new Date(`${historyItem.tanggal_distribusi}T00:00:00`).toLocaleDateString('id-ID', { dateStyle: 'long' })}</dd><dt className="text-muted-foreground">Tahun zakat</dt><dd>{historyItem.tahun_zakat?.tahun_hijriah ?? 'Tidak tersedia'}{historyItem.tahun_zakat?.tahun_masehi ? ` (${historyItem.tahun_zakat.tahun_masehi})` : ''}</dd></dl></section><section className="space-y-1 border-t pt-4"><h4 className="font-semibold">Referensi</h4><p className="break-all text-muted-foreground">{historyItem.id}</p></section></div></aside>}</div>
        </>}
      </section> : <>
      {targets && createPortal(<Button onClick={() => handleOpenForm()}>Baru</Button>, targets.action)}
      {targets && selectedIds.length > 0 && createPortal(<div className="relative z-10 flex min-h-9 w-full flex-wrap items-center justify-center gap-2 bg-card" aria-live="polite"><div className="inline-flex h-9 items-center gap-2 rounded-md border border-primary px-3 text-sm font-medium text-primary">{selectedIds.length} dipilih<button type="button" aria-label="Batalkan semua pilihan" onClick={() => setSelectedIds([])} className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-4 w-4" /></button></div><Button variant="outline" size="sm" onClick={() => setBulkAction('activate')}><CheckCircle2 className="mr-1 h-4 w-4" />Aktifkan</Button><Button variant="outline" size="sm" onClick={() => setBulkAction('deactivate')}><XCircle className="mr-1 h-4 w-4" />Nonaktifkan</Button></div>, targets.search)}
      {targets && selectedIds.length === 0 && createPortal(<div className="flex min-h-9 min-w-0 items-center gap-1 rounded-md border border-input bg-background pl-9 pr-10">
        {years.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{years.length === 1 ? (tahunList.find(year => year.id === years[0])?.tahun_hijriah ?? 'Tahun') : `${years.length} tahun`}<button type="button" aria-label="Hapus filter tahun" onClick={() => { setSelectedYears([]); setCurrentPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        {categories.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{categories.length} kategori<button type="button" aria-label="Hapus filter kategori" onClick={() => { setCategories([]); setCurrentPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        {statuses.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium">{statuses.length} status<button type="button" aria-label="Hapus filter status" onClick={() => { setStatuses([]); setCurrentPage(1); }}><X className="h-3.5 w-3.5" /></button></span>}
        <Input aria-label="Cari mustahik" placeholder="Cari nama atau alamat..." value={search} onChange={event => { setSearch(event.target.value); setCurrentPage(1); }} className="h-9 min-w-0 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0" />
      </div>, targets.search)}
      {targets && selectedIds.length === 0 && createPortal(<Popover open={filterOpen} onOpenChange={open => { if (open) { setDraftYears(years); setDraftCategories(categories); setDraftStatuses(statuses); } setFilterOpen(open); }}><PopoverTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Filter mustahik"><Filter className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent align="end" className="w-[660px] max-w-[calc(100vw-2rem)] space-y-4"><p className="font-semibold">Filter Mustahik</p><div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Tahun zakat</legend>{tahunList.map(year => <label key={year.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draftYears.includes(year.id)} onCheckedChange={checked => setDraftYears(checked === true ? [...draftYears, year.id] : draftYears.filter(id => id !== year.id))} />{year.tahun_hijriah} ({year.tahun_masehi}){year.is_active ? ' - Aktif' : ''}</label>)}</fieldset>
        <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Kategori</legend>{kategoriList.map(category => <label key={category.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draftCategories.includes(category.id)} onCheckedChange={checked => setDraftCategories(checked === true ? [...draftCategories, category.id] : draftCategories.filter(id => id !== category.id))} />{category.nama}</label>)}</fieldset>
        <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">Status program</legend>{(['aktif', 'non-aktif'] as const).map(status => <label key={status} className="flex items-center gap-2 text-sm"><Checkbox checked={draftStatuses.includes(status)} onCheckedChange={checked => setDraftStatuses(checked === true ? [...draftStatuses, status] : draftStatuses.filter(value => value !== status))} />{status === 'aktif' ? 'Aktif' : 'Nonaktif'}</label>)}</fieldset>
      </div><p className="text-xs text-muted-foreground">Pilihan dalam kategori yang sama cocok dengan salah satu nilai. Status distribusi mencakup salah satu tahun yang dipilih.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button onClick={() => { setSelectedYears(draftYears); setCategories(draftCategories); setStatuses(draftStatuses); setCurrentPage(1); setSelectedIds([]); setFilterOpen(false); }}>Terapkan</Button></div></PopoverContent></Popover>, targets.filter)}
      {targets && createPortal(<><MustahikSummaryActions active={view === 'summary'} onSelect={() => { setSelectedIds([]); setView('summary'); }} search={search} categories={categories} statuses={statuses} kategoriList={kategoriList} info={<Dialog><DialogTrigger asChild><Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="Informasi status distribusi mustahik"><Info className="h-4 w-4" /></Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Informasi status distribusi</DialogTitle><DialogDescription>Daftar peserta tetap sama. Status distribusi mencakup distribusi menunggu dan selesai pada salah satu tahun yang dipilih; kategori dan status program adalah data saat ini.</DialogDescription></DialogHeader></DialogContent></Dialog>} /><Button variant={view === 'list' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan daftar" aria-pressed={view === 'list'} onClick={() => setView('list')}><List className="h-4 w-4" /></Button><Button variant={view === 'card' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan kartu" aria-pressed={view === 'card'} onClick={() => setView('card')}><LayoutGrid className="h-4 w-4" /></Button></>, targets.view)}

      {/* Table */}
      {view === 'summary' ? <MustahikSummaryView search={search} categories={categories} statuses={statuses} kategoriList={kategoriList} /> : mustahikError ? <div role="alert"><p>Daftar mustahik belum dapat dimuat.</p><Button variant="outline" onClick={() => void retryMustahik()}>Coba lagi</Button></div> : <MustahikTable sort={tableSort} onSortChange={value => { setTableSort(value); setCurrentPage(1); }} data={mustahikList} totalCount={totalCount} isLoading={loadingMustahik} view={view} onOpen={item => navigate(`/mustahik/${item.id}`, { state: { mustahikContext: listContext } })} currentPage={currentPage} onPageChange={setCurrentPage} selectedIds={selectedIds} onSelectionChange={setSelectedIds} />}
      </>}

      {contactFormOpen && <MustahikContactDialog categories={kategoriList} existing={contactTarget} onClose={() => setContactFormOpen(false)} onSaved={() => { setContactFormOpen(false); setContactTarget(null); }} />}

      <AlertDialog open={detailToggleOpen} onOpenChange={setDetailToggleOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Ubah status mustahik?</AlertDialogTitle><AlertDialogDescription>Status menentukan kelayakan untuk distribusi baru. Riwayat tetap tersedia.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={() => { if (selectedMustahik) void handleToggleActive(selectedMustahik.id, selectedMustahik.is_active).then(() => { setDetailToggleOpen(false); void detail.refetch(); }); }}>Lanjutkan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      {/* Bulk Action Confirmation */}
      <AlertDialog open={!!bulkAction} onOpenChange={() => setBulkAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {bulkAction === 'activate' ? 'Aktifkan' : 'Nonaktifkan'} Mustahik
            </AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin {bulkAction === 'activate' ? 'mengaktifkan' : 'menonaktifkan'}{' '}
              {selectedIds.length} mustahik yang dipilih?
              Mustahik nonaktif tidak dapat dipilih untuk distribusi baru. Riwayat tetap tersedia; status Kontak dan akun tidak berubah.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkAction}>
              {bulkAction === 'activate' ? 'Aktifkan' : 'Nonaktifkan'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
