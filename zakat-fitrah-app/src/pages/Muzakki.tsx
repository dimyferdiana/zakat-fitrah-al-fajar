import { scrollWithinMain } from '@/lib/scrollWithinMain';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { offlineStore } from '@/lib/offlineStore';
import { createPortal } from 'react-dom';
import { ToolbarBreadcrumb } from '@/components/layouts/ToolbarBreadcrumb';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useState, useEffect, useCallback } from 'react';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { EmptyState } from '@/components/common/EmptyState';
import { MuzakkiTable } from '@/components/muzakki/MuzakkiTable';
import { MuzakkiContactDialog } from '@/components/muzakki/MuzakkiContactDialog';
import { useMuzakkiYear } from '@/hooks/useMuzakkiYear';
import { BuktiPembayaran } from '@/components/muzakki/BuktiPembayaran';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Filter, Users, X, List, LayoutGrid, ChevronLeft, ChevronRight, Info, SlidersHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { contactRpc } from '@/hooks/useContacts';
import {
  useMuzakkiList,
  useMuzakkiTransactionHistory,
} from '@/hooks/useMuzakki';
import { useTahunZakatList } from '@/hooks/useDashboard';
import { useTransactionTags } from '@/hooks/useTransactionTags';
import { useMuzakkiPemasukanHistory } from '@/hooks/useMuzakkiPemasukanHistory';

interface Muzakki {
  id: string;
  nama_kk: string;
  alamat: string;
  no_telp: string | null;
}

interface PembayaranZakat {
  id: string;
  muzakki_id: string;
  muzakki: Muzakki;
  tahun_zakat_id: string;
  tanggal_bayar: string;
  jumlah_jiwa: number;
  jenis_zakat: 'beras' | 'uang';
  jumlah_beras_kg: number | null;
  jumlah_uang_rp: number | null;
  akun_uang?: 'kas' | 'bank' | null;
  jumlah_uang_dibayar_rp?: number | null;
  created_at: string;
  updated_at: string;
  sedekah_uang?: number | null;
  sedekah_beras?: number | null;
}

export function Muzakki() {
  const navigate = useNavigate();
  const { id: detailId } = useParams();
  const saved = useLocation().state?.muzakkiContext as { selectedTahun?: string | null; years?: string[]; search: string; page: number; sortBy: 'nama_kk' | 'alamat' | 'no_telp'; sortOrder: 'asc' | 'desc'; view?: 'list' | 'card' } | undefined;
  const [view, setView] = useState<'list' | 'card'>(saved?.view ?? 'list');
  const [selectedYears, setSelectedYears] = useState<string[] | undefined>(saved?.years ?? (saved?.selectedTahun === null ? [] : saved?.selectedTahun ? [saved.selectedTahun] : undefined));
  const [filterOpen, setFilterOpen] = useState(false);
  const [historyDetail, setHistoryDetail] = useState<React.ReactNode>(null);
  const [historyDetailIndex, setHistoryDetailIndex] = useState(-1);
  const [draftYears, setDraftYears] = useState<string[]>([]);
  const [searchInput, setSearchInput] = useState(saved?.search ?? '');
  const [search, setSearch] = useState(saved?.search ?? '');
  const [currentPage, setCurrentPage] = useState(saved?.page ?? 1);
  const [sortBy, setSortBy] = useState<'nama_kk' | 'alamat' | 'no_telp'>(saved?.sortBy ?? 'nama_kk');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(saved?.sortOrder ?? 'asc');
  const [formOpen, setFormOpen] = useState(false);
  const detail = useQuery({ queryKey: ['muzakki-detail-page', detailId], enabled: !!detailId, queryFn: async (): Promise<Muzakki | null> => {
    if (!detailId) return null;
    if (import.meta.env.VITE_OFFLINE_MODE === 'true') return offlineStore.getMuzakkiAll().find(person => person.id === detailId) ?? null;
    const { data, error } = await supabase.from('muzakki').select('id,nama_kk,alamat,no_telp').eq('id', detailId).maybeSingle();
    if (error) throw error;
    return data as Muzakki | null;
  } });
  const historyMuzakki = detail.data ?? null;
  const [printData, setPrintData] = useState<PembayaranZakat | null>(null);
  const [historyType, setHistoryType] = useState<string | null>(null);
  useEffect(() => { setHistoryType(null); }, [detailId]);
  const [historyTagFilter, setHistoryTagFilter] = useState<string | undefined>(undefined);
  const [historyYear, setHistoryYear] = useState(saved?.selectedTahun ?? 'semua');

  const [toolbarTargets, setToolbarTargets] = useState<{ action: HTMLElement; search: HTMLElement; filter: HTMLElement; view: HTMLElement; detail: HTMLElement } | null>(null);
  useEffect(() => {
    const action = document.getElementById('muzakki-toolbar-action');
    const search = document.getElementById('muzakki-toolbar-search');
    const filter = document.getElementById('muzakki-toolbar-filter');
    const viewTarget = document.getElementById('muzakki-toolbar-view');
    const detailTarget = document.getElementById('muzakki-toolbar-detail');
    if (action && search && filter && viewTarget && detailTarget) setToolbarTargets({ action, search, filter, view: viewTarget, detail: detailTarget });
    else setToolbarTargets(null);
  }, [detailId]);

  const pageSize = 20;

  // Debounce search input
  useEffect(() => {
    const timeout = setTimeout(() => {
      setSearch(searchInput);
    }, 500);
    
    return () => clearTimeout(timeout);
  }, [searchInput]);

  const handleSearchChange = useCallback((value: string) => {
    setSearchInput(value);
    setCurrentPage(1);
  }, []);

  const { data: tahunList } = useTahunZakatList();
  const activeTahun = tahunList?.find((t) => t.is_active);
  const years = selectedYears ?? (activeTahun ? [activeTahun.id] : []);
  const selectedTahun = years.length === 1 ? years[0] : null;
  const selectedYear = tahunList?.find(t => t.id === selectedTahun);
  const yearTransactions = useMuzakkiYear(years);

  const {
    data: muzakkiData,
    isLoading,
    isError,
    refetch,
  } = useMuzakkiList({
    search,
    page: currentPage,
    pageSize,
    sortBy,
    sortOrder,
    programOnly: true,
  });

  const previousPage = useMuzakkiList({ search, page: Math.max(1, currentPage - 1), pageSize, sortBy, sortOrder, programOnly: true });
  const nextPage = useMuzakkiList({ search, page: currentPage + 1, pageSize, sortBy, sortOrder, programOnly: true });

  const {
    data: transactionHistory,
    isLoading: isHistoryLoading,
    isError: isHistoryError,
    refetch: retryHistory,
  } = useMuzakkiTransactionHistory({
    muzakkiId: historyMuzakki?.id || null,
    tahunZakatId: historyYear === 'semua' ? undefined : historyYear,
  });

  const { data: tags } = useTransactionTags();
  const incomeHistory = useMuzakkiPemasukanHistory(historyMuzakki?.id ?? null, historyYear === 'semua' ? undefined : historyYear);
  const filteredIncome = historyTagFilter ? (incomeHistory.data ?? []).filter(item => item.tag_id === historyTagFilter) : (incomeHistory.data ?? []);

  const filteredHistory = historyTagFilter
    ? (transactionHistory ?? []).filter((t) => (t as { tag_id?: string | null }).tag_id === historyTagFilter)
    : (transactionHistory ?? []);

  const historyRows = [
    ...filteredHistory.map(item => ({ source: 'pembayaran' as const, date: item.tanggal_bayar, id: item.id, item })),
    ...filteredIncome.map(item => ({ source: 'penerimaan' as const, date: item.tanggal, id: item.id, item })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  const rowType = (row: typeof historyRows[number]) => row.source === 'pembayaran' ? `pembayaran_zakat_fitrah_${row.item.jenis_zakat}` : row.item.kategori;
  const typeNames: Record<string, string> = { zakat_fitrah_uang: 'Zakat Fitrah Uang', zakat_fitrah_beras: 'Zakat Fitrah Beras', fidyah_uang: 'Fidyah Uang', fidyah_beras: 'Fidyah Beras', infak_sedekah_uang: 'Infak/Sedekah Uang', infak_sedekah_beras: 'Infak/Sedekah Beras', maal_penghasilan_uang: 'Maal/Penghasilan Uang', maal_beras: 'Zakat Maal Beras' };
  typeNames.pembayaran_zakat_fitrah_uang = 'Pembayaran Zakat Fitrah Uang';
  typeNames.pembayaran_zakat_fitrah_beras = 'Pembayaran Zakat Fitrah Beras';
  const typeCounts = new Map<string, number>();
  historyRows.forEach(row => { const key = rowType(row); typeCounts.set(key, (typeCounts.get(key) ?? 0) + 1); });
  const visibleHistoryRows = historyType ? historyRows.filter(row => rowType(row) === historyType) : historyRows;
  useEffect(() => { setHistoryDetail(null); setHistoryDetailIndex(-1); }, [historyType, historyYear, historyTagFilter, detailId]);

  const handleOpenForm = () => setFormOpen(true);
  const handleEditIdentity = async (data: Muzakki) => {
    try {
      const result = await contactRpc<{ contact_id: string | null }>('zakat_contact_for_person_v1', { p_person: data.id });
      const context = { selectedTahun, years, search: searchInput, page: currentPage, sortBy, sortOrder, view };
      const origin = detailId ? `/muzakki/${data.id}` : '/muzakki';
      const params = new URLSearchParams({ returnTo: origin });
      if (result.contact_id) params.set('contact', result.contact_id);
      else { params.set('review', '1'); toast.info('Tinjau dan hubungkan data lama terlebih dahulu.'); }
      navigate(`/data-master/kontak?${params}`, { state: { muzakkiContext: context, breadcrumbTrail: detailId ? [{ label: 'Muzakki', to: '/muzakki', state: { muzakkiContext: context } }, { label: data.nama_kk, to: origin, state: { muzakkiContext: context } }] : [] } });
    } catch { toast.error('Identitas Kontak belum dapat dibuka. Coba lagi.'); }
  };

  const handleCloseForm = () => {
    setFormOpen(false);
  };

  const handlePrint = (data: PembayaranZakat) => {
    setPrintData(data);
  };

  if (!detailId && isLoading && !muzakkiData) {
    return <LoadingSpinner text="Memuat data muzakki..." />;
  }

  if (!detailId && isError) return <div role="alert" className="space-y-3"><p>Daftar muzakki belum dapat dimuat.</p><Button variant="outline" onClick={() => void refetch()}>Coba lagi</Button></div>;

  const listContext = { selectedTahun, years, search: searchInput, page: currentPage, sortBy, sortOrder, view };
  const rowIndex = muzakkiData?.data.findIndex(person => person.id === detailId) ?? -1;
  const prior = rowIndex > 0 ? muzakkiData?.data[rowIndex - 1] : rowIndex === 0 && currentPage > 1 ? previousPage.data?.data.at(-1) : undefined;
  const next = rowIndex >= 0 && rowIndex < (muzakkiData?.data.length ?? 0) - 1 ? muzakkiData?.data[rowIndex + 1] : rowIndex >= 0 ? nextPage.data?.data[0] : undefined;
  const goNeighbor = (person: Muzakki, page: number) => { setCurrentPage(page); navigate(`/muzakki/${person.id}`, { state: { muzakkiContext: { ...listContext, page } } }); };
  const scrollToSection = (id: string) => scrollWithinMain(document.getElementById(id), 16);
  const openDetail = (person: Muzakki) => navigate(`/muzakki/${person.id}`, { state: { muzakkiContext: listContext } });

  return (
    <div className={detailId ? "flex flex-1 flex-col" : "space-y-6"}>
      {detailId && toolbarTargets && createPortal(<div className="flex flex-wrap items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 items-center gap-3"><Button variant="secondary" onClick={handleOpenForm}>Baru</Button><div className="min-w-0"><ToolbarBreadcrumb previous="Muzakki" onPrevious={() => navigate('/muzakki', { state: { muzakkiContext: listContext } })} /><h1 className="truncate text-sm font-semibold">{detail.isLoading ? 'Memuat...' : historyMuzakki?.nama_kk ?? 'Rincian Muzakki'}</h1></div></div>
        <ButtonGroup aria-label="Jenis transaksi muzakki" className="flex-wrap">{Array.from(typeCounts, ([type, count]) => <Button key={type} variant={historyType === type ? 'secondary' : 'outline'} size="sm" aria-pressed={historyType === type} onClick={() => { if (['zakat_fitrah_uang', 'fidyah_uang', 'maal_penghasilan_uang', 'infak_sedekah_uang', 'zakat_fitrah_beras', 'fidyah_beras', 'infak_sedekah_beras', 'maal_beras'].includes(type) && historyMuzakki) { const query = new URLSearchParams({ muzakki: historyMuzakki.id, kategori: type, tahun: historyYear }); if (historyTagFilter) query.set('tag', historyTagFilter); navigate(`/penerimaan-${type.endsWith('_beras') ? 'beras' : 'uang'}?${query}`, { state: { breadcrumbTrail: [{ label: 'Muzakki', to: '/muzakki', state: { muzakkiContext: listContext } }, { label: historyMuzakki.nama_kk, to: `/muzakki/${historyMuzakki.id}`, state: { muzakkiContext: listContext } }] } }); } else { setHistoryType(current => current === type ? null : type); scrollToSection('muzakki-riwayat'); } }}>{typeNames[type] ?? type.replaceAll('_', ' ')} <span className="ml-1 text-primary">{count}</span></Button>)}</ButtonGroup>
        <div className="flex items-center justify-end gap-2"><span className="text-xs text-muted-foreground">{rowIndex >= 0 ? `${(currentPage - 1) * pageSize + rowIndex + 1} / ${muzakkiData?.count ?? 0}` : '?'}</span><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Muzakki sebelumnya" disabled={!prior} onClick={() => prior && goNeighbor(prior, rowIndex === 0 ? currentPage - 1 : currentPage)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Muzakki berikutnya" disabled={!next} onClick={() => next && goNeighbor(next, rowIndex === (muzakkiData?.data.length ?? 0) - 1 ? currentPage + 1 : currentPage)}><ChevronRight className="h-4 w-4" /></Button></div>
      </div>, toolbarTargets.detail)}
      {detailId ? <section className="flex flex-1 flex-col">
        {detail.isLoading ? <p>Memuat data...</p> : detail.isError || !historyMuzakki ? <p role="alert">Data muzakki tidak dapat ditemukan atau dimuat.</p> : <>
          <div className={historyDetail !== null ? "grid w-full flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)]" : "w-full flex-1"}>
          <div className="min-w-0 space-y-4 p-4 lg:p-6">
          <div><h2 className="text-xl font-semibold"><button type="button" className="rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => void handleEditIdentity(historyMuzakki)}>{historyMuzakki.nama_kk}</button></h2><p className="text-sm text-muted-foreground">{historyMuzakki.alamat || 'Alamat belum diisi'} {' / '} {historyMuzakki.no_telp || 'Telepon belum diisi'}</p></div>
          <div id="muzakki-riwayat" className="scroll-mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2"><h3 className="font-semibold">Riwayat transaksi</h3>
                <Tooltip><TooltipTrigger asChild><button type="button" aria-label="Informasi riwayat transaksi" className="rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Info className="h-4 w-4" /></button></TooltipTrigger><TooltipContent className="max-w-xs space-y-2"><p>Riwayat bersifat baca saja. Identitas ditampilkan sesuai data terkini.</p><p>Catatan dari sumber berbeda ditampilkan masing-masing. Sebagian mungkin berkaitan; periksa sebelum menjumlahkannya.</p></TooltipContent></Tooltip>
                {historyType && <Button variant="ghost" size="sm" onClick={() => setHistoryType(null)}>Tampilkan semua</Button>}
              </div>
              <Popover><PopoverTrigger asChild><Button variant="outline" size="icon" aria-label="Filter riwayat transaksi" className={historyYear !== 'semua' || historyTagFilter ? 'border-primary text-primary' : undefined}><SlidersHorizontal className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent align="end" className="w-72 space-y-3"><p className="text-sm font-semibold">Filter riwayat</p><div className="space-y-1"><label className="text-sm">Tahun</label><Select value={historyYear} onValueChange={setHistoryYear}><SelectTrigger aria-label="Filter tahun riwayat"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="semua">Semua tahun</SelectItem>{tahunList?.map(tahun => <SelectItem key={tahun.id} value={tahun.id}>{tahun.tahun_hijriah} ({tahun.tahun_masehi})</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><label className="text-sm">Tag</label><Select value={historyTagFilter ?? 'semua'} onValueChange={value => setHistoryTagFilter(value === 'semua' ? undefined : value)}><SelectTrigger aria-label="Filter tag riwayat"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="semua">Semua tag</SelectItem>{(tags ?? []).map(tag => <SelectItem key={tag.id} value={tag.id}>{tag.name}</SelectItem>)}</SelectContent></Select></div></PopoverContent></Popover>
            </div>
            {isHistoryError && <div role="alert" className="text-sm">Sumber pembayaran zakat belum dapat dimuat. <Button variant="outline" size="sm" onClick={() => void retryHistory()}>Coba lagi</Button></div>}
            {incomeHistory.isError && <div role="alert" className="text-sm">Sumber penerimaan belum dapat dimuat. <Button variant="outline" size="sm" onClick={() => void incomeHistory.refetch()}>Coba lagi</Button></div>}
            {(isHistoryLoading || incomeHistory.isLoading) ? <p className="py-8 text-center text-sm text-muted-foreground">Memuat riwayat transaksi...</p> : visibleHistoryRows.length === 0 ? <p className="rounded-md border p-4 text-sm text-muted-foreground">{isHistoryError || incomeHistory.isError ? 'Riwayat yang tersedia kosong; sebagian sumber belum dapat dimuat.' : 'Belum ada transaksi untuk filter ini.'}</p> : <div className="rounded-md border"><Table><TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Tahun</TableHead><TableHead>Jenis</TableHead><TableHead>Sumber</TableHead><TableHead className="text-right">Jumlah</TableHead></TableRow></TableHeader><TableBody>
              {visibleHistoryRows.map((row, index) => {
                const year = tahunList?.find(value => value.id === row.item.tahun_zakat_id);
                const yearLabel = year ? `${year.tahun_hijriah} (${year.tahun_masehi})` : 'Tidak tersedia';
                if (row.source === 'pembayaran') {
                  const item = row.item;
                  const amount = item.jenis_zakat === 'beras' ? `${(item.jumlah_beras_kg || 0).toLocaleString('id-ID')} kg` : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(item.jumlah_uang_rp || 0);
                  return <TableRow key={`pembayaran-${item.id}`} data-history-row={index} className="cursor-pointer" tabIndex={0} onClick={() => { setHistoryDetailIndex(index); setHistoryDetail(<div className="space-y-6"><div className="space-y-1"><p className="text-xs text-muted-foreground">Jumlah pembayaran</p><p className="text-xl font-semibold">{amount}</p></div><section className="space-y-3 border-t pt-4"><h4 className="font-semibold">Informasi pembayaran</h4><dl className="grid grid-cols-[minmax(95px,auto)_1fr] gap-x-4 gap-y-2"><dt className="text-muted-foreground">Jenis</dt><dd>Zakat fitrah ({item.jenis_zakat})</dd><dt className="text-muted-foreground">Tanggal</dt><dd>{format(new Date(item.tanggal_bayar), 'dd MMM yyyy', { locale: idLocale })}</dd><dt className="text-muted-foreground">Tahun zakat</dt><dd>{yearLabel}</dd><dt className="text-muted-foreground">Jumlah jiwa</dt><dd>{item.jumlah_jiwa}</dd></dl><p className="text-muted-foreground">Status koreksi dan cakupan keluarga tidak tersedia pada sumber ini.</p><Button variant="outline" size="sm" onClick={() => handlePrint(item)}>Cetak bukti</Button></section><section className="space-y-1 border-t pt-4"><h4 className="font-semibold">Referensi</h4><p className="break-all text-muted-foreground">{item.id}</p></section></div>); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.currentTarget.click(); } }}><TableCell>{format(new Date(item.tanggal_bayar), 'dd MMM yyyy', { locale: idLocale })}</TableCell><TableCell>{yearLabel}</TableCell><TableCell>Zakat fitrah ({item.jenis_zakat})</TableCell><TableCell>Pembayaran zakat</TableCell><TableCell className="text-right">{amount}</TableCell></TableRow>;
                }
                const item = row.item;
                const amount = item.jenis === 'beras' ? `${item.jumlah.toLocaleString('id-ID')} kg` : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(item.jumlah);
                return <TableRow key={`penerimaan-${item.jenis}-${item.id}`} data-history-row={index} className="cursor-pointer" tabIndex={0} onClick={() => { setHistoryDetailIndex(index); setHistoryDetail(<div className="space-y-6"><div className="space-y-1"><p className="text-xs text-muted-foreground">Jumlah penerimaan</p><p className="text-xl font-semibold">{amount}</p></div><section className="space-y-3 border-t pt-4"><h4 className="font-semibold">Informasi penerimaan</h4><dl className="grid grid-cols-[minmax(95px,auto)_1fr] gap-x-4 gap-y-2"><dt className="text-muted-foreground">Identitas tercatat</dt><dd>{item.identitas_snapshot?.nama ?? 'Tidak tersedia'}</dd><dt className="text-muted-foreground">Jenis</dt><dd className="capitalize">{item.kategori.replaceAll('_', ' ')}</dd><dt className="text-muted-foreground">Tanggal</dt><dd>{item.tanggal}</dd><dt className="text-muted-foreground">Tahun zakat</dt><dd>{yearLabel}</dd></dl></section><section className="space-y-3 border-t pt-4"><h4 className="font-semibold">Cakupan zakat</h4>{item.konteks_zakat ? <dl className="grid grid-cols-[minmax(95px,auto)_1fr] gap-x-4 gap-y-2"><dt className="text-muted-foreground">Cakupan</dt><dd>{item.konteks_zakat.cakupan === 'keluarga' ? 'Keluarga' : 'Diri sendiri'} ? {item.konteks_zakat.jumlah_jiwa} jiwa</dd><dt className="text-muted-foreground">Anggota</dt><dd>{item.konteks_zakat.anggota.length ? item.konteks_zakat.anggota.join(', ') : 'Tidak dirinci'}</dd><dt className="text-muted-foreground">Penanggung jawab</dt><dd className="break-all">{item.konteks_zakat.penanggung_jawab_contact_id ?? 'Tidak tersedia'}</dd></dl> : <p className="text-muted-foreground">Cakupan rumah tangga tidak tersedia.</p>}</section><section className="space-y-1 border-t pt-4"><h4 className="font-semibold">Referensi</h4><p className="break-all text-muted-foreground">{item.id}</p></section></div>); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.currentTarget.click(); } }}><TableCell>{item.tanggal}</TableCell><TableCell>{yearLabel}</TableCell><TableCell>{item.kategori.replaceAll('_', ' ')}</TableCell><TableCell>Penerimaan {item.jenis}</TableCell><TableCell className="text-right">{amount}</TableCell></TableRow>;
              })}
            </TableBody></Table></div>}
          </div>
          </div>
          {historyDetail !== null && <aside className="min-w-0 border-t p-4 lg:border-l lg:border-t-0 lg:p-6" aria-label="Rincian transaksi"><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"><div className="flex justify-start"><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Tutup rincian" onClick={() => setHistoryDetail(null)}><X className="h-4 w-4" /></Button></div><div className="flex flex-col items-center text-center"><h3 className="font-semibold leading-tight">Rincian transaksi</h3>{visibleHistoryRows[historyDetailIndex]?.source === 'penerimaan' && <button type="button" className="text-xs font-medium leading-tight text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { const row = visibleHistoryRows[historyDetailIndex]; if (row?.source === 'penerimaan') navigate(`/penerimaan-${row.item.jenis}/${row.item.id}`, { state: { directFromTrail: true, breadcrumbTrail: [{ label: 'Muzakki', to: '/muzakki', state: { muzakkiContext: listContext } }, { label: historyMuzakki?.nama_kk ?? 'Muzakki', to: `/muzakki/${historyMuzakki?.id}`, state: { muzakkiContext: listContext } }] } }); }}>Lihat detail</button>}</div><div className="flex items-center justify-end gap-2"><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Transaksi sebelumnya" disabled={historyDetailIndex <= 0} onClick={() => document.querySelector<HTMLElement>(`[data-history-row="${historyDetailIndex - 1}"]`)?.click()}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Transaksi berikutnya" disabled={historyDetailIndex >= visibleHistoryRows.length - 1} onClick={() => document.querySelector<HTMLElement>(`[data-history-row="${historyDetailIndex + 1}"]`)?.click()}><ChevronRight className="h-4 w-4" /></Button></div></div><div className="mt-6 text-sm">{historyDetail}</div></aside>}
          </div>
        </>}
      </section> : <>

      {toolbarTargets && createPortal(<Button onClick={handleOpenForm}>Baru</Button>, toolbarTargets.action)}
      {toolbarTargets && createPortal(<div className="flex h-9 min-w-0 items-center gap-1 rounded-md border border-input bg-background pl-9 pr-10">
        {years.length > 0 && <span className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground"><span>{years.length === 1 && selectedYear ? `${selectedYear.tahun_hijriah} (${selectedYear.tahun_masehi})` : `${years.length} tahun`}</span><button type="button" aria-label="Hapus filter tahun zakat" onClick={() => { setSelectedYears([]); setCurrentPage(1); }} className="rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-3.5 w-3.5" /></button></span>}
        <Input aria-label="Cari muzakki" placeholder="Cari nama atau alamat..." value={searchInput} onChange={event => handleSearchChange(event.target.value)} className="h-full min-w-0 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0" />
      </div>, toolbarTargets.search)}
      {toolbarTargets && createPortal(<Popover open={filterOpen} onOpenChange={open => { if (open) setDraftYears(years); setFilterOpen(open); }}>
        <PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label="Filter tahun zakat" className="h-9 w-9"><Filter className="h-4 w-4" /></Button></PopoverTrigger>
        <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
          <p className="font-semibold">Filter Muzakki</p>
          <fieldset className="max-h-64 space-y-2 overflow-y-auto"><legend className="mb-1 text-sm font-medium">Tahun zakat</legend>{tahunList?.map(tahun => <label key={tahun.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draftYears.includes(tahun.id)} onCheckedChange={checked => setDraftYears(current => checked === true ? [...current, tahun.id] : current.filter(id => id !== tahun.id))} />{tahun.tahun_hijriah} ({tahun.tahun_masehi}){tahun.is_active ? ' - Aktif' : ''}</label>)}</fieldset>
          <p className="text-xs text-muted-foreground">Status mencakup transaksi pada salah satu tahun yang dipilih.</p>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button onClick={() => { setSelectedYears(draftYears); setCurrentPage(1); setFilterOpen(false); }}>Terapkan</Button></div>
        </PopoverContent>
      </Popover>, toolbarTargets.filter)}
      {yearTransactions.isError && <p role="alert" className="text-sm text-destructive">Status transaksi tahun ini belum dapat dimuat. <Button variant="link" onClick={() => void yearTransactions.refetch()}>Coba lagi</Button></p>}

      {/* Table */}
      {muzakkiData && muzakkiData.data.length === 0 && !search ? (
        <EmptyState
          icon={Users}
          title="Belum ada data muzakki"
          description="Mulai dengan menambahkan data muzakki pertama"
          action={{
            label: 'Tambah Muzakki',
            onClick: () => handleOpenForm(),
          }}
        />
      ) : (
        <MuzakkiTable
          data={muzakkiData?.data || []}
          paidIds={years.length > 0 && yearTransactions.isSuccess ? new Set(yearTransactions.data) : undefined}
          totalCount={muzakkiData?.count || 0}
          isLoading={isLoading}
          onOpen={openDetail}
          view={view}
          onSortChange={(column, order) => {
            setSortBy(column as 'nama_kk' | 'alamat' | 'no_telp');
            setSortOrder(order);
          }}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
        />
      )}

      {toolbarTargets && createPortal(<><Dialog><DialogTrigger asChild><Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="Informasi status transaksi muzakki"><Info className="h-4 w-4" /></Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Informasi status transaksi</DialogTitle><DialogDescription>Daftar peserta tidak berubah saat tahun dipilih. Status menunjukkan transaksi zakat fitrah pada salah satu tahun yang dipilih, bukan status lunas.</DialogDescription></DialogHeader></DialogContent></Dialog><Button variant={view === 'list' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan daftar" aria-pressed={view === 'list'} onClick={() => setView('list')}><List className="h-4 w-4" /></Button><Button variant={view === 'card' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan kartu" aria-pressed={view === 'card'} onClick={() => setView('card')}><LayoutGrid className="h-4 w-4" /></Button></>, toolbarTargets.view)}
      </>}
      {/* Form Dialog */}
      {formOpen && <MuzakkiContactDialog onClose={handleCloseForm} onSaved={() => { handleCloseForm(); void refetch(); }} />}

      {/* Print Dialog */}
      {printData && (
        <BuktiPembayaran
          open={!!printData}
          onOpenChange={() => setPrintData(null)}
          data={printData}
        />
      )}
    </div>
  );
}
