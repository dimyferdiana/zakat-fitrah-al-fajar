import { CategoryBreakdown } from '@/components/laporan/CategoryBreakdown';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { ColumnPicker, useTableColumns } from '@/components/common/TableColumnPicker';
import { ReportToolbar, ReportExport } from '@/components/laporan/ReportToolbar';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import {
  FileText,
  BarChart3,
  List,
  Calendar as CalendarIcon,
  Package,
  DollarSign,
  ChevronsUpDown,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { usePemasukanUangList } from '@/hooks/usePemasukanUang';
import { usePemasukanBerasList } from '@/hooks/usePemasukanBeras';
import { exportPemasukanPDF, exportPemasukanExcel } from '@/utils/export';

const PAGE_SIZE = 20;
const tableOptions = [{ key: 'tanggal', label: 'Tanggal' }, { key: 'kategori', label: 'Kategori' }, { key: 'muzakki', label: 'Muzakki' }, { key: 'tag', label: 'Tag' }, { key: 'jenis', label: 'Jenis' }, { key: 'nominal', label: 'Nominal' }];
const defaultColumns = tableOptions.map((column) => column.key);
type SortKey = 'tanggal' | 'kategori' | 'muzakki' | 'tag' | 'jenis' | 'nominal';
type ReportContext = { tahunZakatId: string; dateFrom?: string; dateTo?: string; jenisFilter: 'semua' | 'beras' | 'uang'; currentPage: number; view: 'list' | 'summary'; sort: { key: SortKey; order: 'asc' | 'desc' } | null };

interface LaporanPemasukanProps {
  tahunZakatId: string;
  tahunSelector: React.ReactNode;
  tahunLabel: string;
  onFilterOpen: () => void;
  onApplyTahun: () => void;
}

const kategoriLabels: Record<string, string> = {
  fidyah_uang: 'Fidyah Uang',
  maal_penghasilan_uang: 'Maal/Penghasilan',
  infak_sedekah_uang: 'Infak/Sedekah',
  zakat_fitrah_uang: 'Zakat Fitrah (Uang)',
  fidyah_beras: 'Fidyah Beras',
  infak_sedekah_beras: 'Infak/Sedekah Beras',
  zakat_fitrah_beras: 'Zakat Fitrah (Beras)',
  maal_beras: 'Zakat Maal (Beras)',
};

export function LaporanPemasukan({ tahunZakatId, tahunSelector, tahunLabel, onFilterOpen, onApplyTahun }: LaporanPemasukanProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const canOpenDetails = user?.role === 'admin' || user?.role === 'petugas';
  const saved = location.state?.laporanPemasukanContext as ReportContext | undefined;
  const { columns, toggle: toggleColumn } = useTableColumns('laporan-pemasukan', defaultColumns);
  const [sort, setSort] = useState<ReportContext['sort']>(saved?.sort ?? null);
  const [dateFrom, setDateFrom] = useState<Date | undefined>(() => saved?.dateFrom ? new Date(saved.dateFrom) : undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(() => saved?.dateTo ? new Date(saved.dateTo) : undefined);
  const [jenisFilter, setJenisFilter] = useState<'semua' | 'beras' | 'uang'>(saved?.jenisFilter ?? 'semua');
  const [currentPage, setCurrentPage] = useState(saved?.currentPage ?? 1);
  const [draftFrom, setDraftFrom] = useState<Date | undefined>();
  const [draftTo, setDraftTo] = useState<Date | undefined>();
  const [draftJenis, setDraftJenis] = useState<'semua' | 'beras' | 'uang'>('semua');
  const [filterOpen, setFilterOpen] = useState(false);
  const [view, setView] = useState<'list' | 'summary'>(saved?.view ?? 'summary');

  const showUang = jenisFilter === 'semua' || jenisFilter === 'uang';
  const showBeras = jenisFilter === 'semua' || jenisFilter === 'beras';

  // Fetch all filtered data (large page size, client-side pagination)
  const { data: uangData, isLoading: isLoadingUang, isError: errorUang, refetch: retryUang } = usePemasukanUangList({
    tahunZakatId: tahunZakatId || undefined,
    dateFrom,
    dateTo,
    pageSize: 5000,
  });

  const { data: berasData, isLoading: isLoadingBeras, isError: errorBeras, refetch: retryBeras } = usePemasukanBerasList({
    tahunZakatId: tahunZakatId || undefined,
    dateFrom,
    dateTo,
    pageSize: 5000,
  });

  const isLoading = (showUang && isLoadingUang) || (showBeras && isLoadingBeras);
  const isError = (showUang && errorUang) || (showBeras && errorBeras);
  const incomplete = (showUang && !!uangData && uangData.count > uangData.data.length) || (showBeras && !!berasData && berasData.count > berasData.data.length);

  // Summary totals from fetched data
  const totalBerasKg = useMemo(
    () => (berasData?.data || []).reduce((sum, item) => sum + Number(item.jumlah_beras_kg), 0),
    [berasData]
  );
  const totalUangRp = useMemo(
    () => (uangData?.data || []).reduce((sum, item) => sum + Number(item.jumlah_uang_rp), 0),
    [uangData]
  );

  // Combine and sort all rows
  const allRows = useMemo(() => {
    const uangRows = showUang
      ? (uangData?.data || []).map((item) => ({
          id: item.id,
          tanggal: item.tanggal,
          muzakki: item.muzakki?.nama_kk || '-',
          kategori: kategoriLabels[item.kategori] || item.kategori,
          jenis: 'Uang' as const,
          nominal: Number(item.jumlah_uang_rp),
          nominalDisplay: new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
          }).format(Number(item.jumlah_uang_rp)),
          tag: item.tag,
          catatan: item.catatan,
        }))
      : [];

    const berasRows = showBeras
      ? (berasData?.data || []).map((item) => ({
          id: item.id,
          tanggal: item.tanggal,
          muzakki: item.muzakki?.nama_kk || '-',
          kategori: kategoriLabels[item.kategori] || item.kategori,
          jenis: 'Beras' as const,
          nominal: Number(item.jumlah_beras_kg),
          nominalDisplay: `${Number(item.jumlah_beras_kg).toFixed(2)} kg`,
          tag: item.tag,
          catatan: item.catatan,
        }))
      : [];

    return [...uangRows, ...berasRows].sort(
      (a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime()
    );
  }, [uangData, berasData, showUang, showBeras]);

  const sortedRows = useMemo(() => {
    if (!sort) return allRows;
    return [...allRows].sort((a, b) => {
      let comparison: number;
      if (sort.key === 'nominal') comparison = a.jenis.localeCompare(b.jenis, 'id') || a.nominal - b.nominal;
      else if (sort.key === 'tag') comparison = (a.tag?.name ?? '').localeCompare(b.tag?.name ?? '', 'id');
      else comparison = String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), 'id', { numeric: true, sensitivity: 'base' });
      return (sort.order === 'asc' ? comparison : -comparison) || a.id.localeCompare(b.id);
    });
  }, [allRows, sort]);
  const totalCount = sortedRows.length;
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const paginatedRows = sortedRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const openDetail = (row: (typeof allRows)[number]) => {
    if (!canOpenDetails) return;
    const context: ReportContext = { tahunZakatId, dateFrom: dateFrom?.toISOString(), dateTo: dateTo?.toISOString(), jenisFilter, currentPage, view, sort };
    navigate(`/penerimaan-${row.jenis === 'Uang' ? 'uang' : 'beras'}/${row.id}`, { state: { directFromTrail: true, breadcrumbTrail: [{ label: 'Laporan Pemasukan', to: '/laporan/pemasukan', state: { laporanPemasukanContext: context } }] } });
  };
  const sortHead = (key: SortKey, label: string) => <TableHead key={key} className="group cursor-pointer hover:bg-muted" tabIndex={0} aria-sort={sort?.key === key ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'} onClick={() => { setSort(current => current?.key !== key ? { key, order: 'asc' } : current.order === 'asc' ? { key, order: 'desc' } : null); setCurrentPage(1); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.currentTarget.click(); } }}><span className="inline-flex items-center gap-1">{label}{sort?.key === key ? (sort.order === 'asc' ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />}</span></TableHead>;

  const handleExportPDF = () => {
    exportPemasukanPDF(sortedRows, {
      dateFrom,
      dateTo,
      jenisFilter,
      totalBeras: showBeras ? totalBerasKg : 0,
      totalUang: showUang ? totalUangRp : 0,
      totalMuzakki: new Set(allRows.map((r) => r.muzakki).filter((m) => m !== '-')).size,
    });
  };

  const handleExportExcel = () => {
    exportPemasukanExcel(sortedRows, {
      dateFrom,
      dateTo,
      jenisFilter,
      totalBeras: showBeras ? totalBerasKg : 0,
      totalUang: showUang ? totalUangRp : 0,
      totalMuzakki: new Set(allRows.map((r) => r.muzakki).filter((m) => m !== '-')).size,
    });
  };

  return (
    <div className="space-y-6">
      {/* Data Table */}
      <section className="space-y-4">
            <ReportToolbar><Popover open={filterOpen} onOpenChange={(open) => { setFilterOpen(open); if (open) { onFilterOpen(); setDraftFrom(dateFrom); setDraftTo(dateTo); setDraftJenis(jenisFilter); } }}>
              <PopoverTrigger asChild><Button variant="outline" className="h-9 w-full justify-between font-normal" aria-label="Filter penerimaan"><span className="truncate">{tahunLabel}</span><Filter className="h-4 w-4" /></Button></PopoverTrigger>
              <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
                <p className="font-medium">Filter penerimaan</p><div className="space-y-2"><p className="text-sm font-medium">Tahun zakat</p>{tahunSelector}</div>
          <div className="flex flex-col gap-4">
            {/* Date From */}
            <div className="flex-1">
              <label className="text-sm font-medium mb-2 block">Dari Tanggal</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'w-full justify-start text-left font-normal',
                      !draftFrom && 'text-muted-foreground'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {draftFrom ? format(draftFrom, 'PPP', { locale: localeId }) : 'Semua tanggal'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={draftFrom}
                    onSelect={(d) => { setDraftFrom(d); }}
                    locale={localeId}
                    initialFocus
                  />
                  {draftFrom && (
                    <div className="p-2 border-t">
                      <Button variant="ghost" size="sm" className="w-full" onClick={() => { setDraftFrom(undefined); }}>
                        Hapus filter tanggal
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>

            {/* Date To */}
            <div className="flex-1">
              <label className="text-sm font-medium mb-2 block">Sampai Tanggal</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'w-full justify-start text-left font-normal',
                      !draftTo && 'text-muted-foreground'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {draftTo ? format(draftTo, 'PPP', { locale: localeId }) : 'Semua tanggal'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={draftTo}
                    onSelect={(d) => { setDraftTo(d); }}
                    locale={localeId}
                    initialFocus
                  />
                  {draftTo && (
                    <div className="p-2 border-t">
                      <Button variant="ghost" size="sm" className="w-full" onClick={() => { setDraftTo(undefined); }}>
                        Hapus filter tanggal
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>

            {/* Jenis Filter */}
            <div className="flex-1">
              <label className="text-sm font-medium mb-2 block">Jenis Penerimaan</label>
              <Select
                value={draftJenis}
                onValueChange={(value: 'semua' | 'beras' | 'uang') => {
                  setDraftJenis(value);
                 
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="semua">Semua</SelectItem>
                  <SelectItem value="uang">Uang</SelectItem>
                  <SelectItem value="beras">Beras</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

                {draftFrom && draftTo && draftFrom > draftTo && <p className="text-sm text-destructive">Tanggal awal harus sebelum tanggal akhir.</p>}
                <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button disabled={!!draftFrom && !!draftTo && draftFrom > draftTo} onClick={() => { onApplyTahun(); setDateFrom(draftFrom); setDateTo(draftTo); setJenisFilter(draftJenis); setCurrentPage(1); setFilterOpen(false); }}>Terapkan</Button></div>
              </PopoverContent>
            </Popover></ReportToolbar>
            <ReportExport info="Laporan menampilkan penerimaan uang dan beras sesuai tahun zakat, rentang tanggal, dan jenis yang dipilih. Ringkasan dan ekspor mengikuti filter yang diterapkan." onPDF={handleExportPDF} onExcel={handleExportExcel} disabled={isLoading || isError || !tahunZakatId}>
              <Button variant={view === 'summary' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan ringkasan" title="Tampilan ringkasan" aria-pressed={view === 'summary'} onClick={() => setView('summary')}><BarChart3 className="h-4 w-4" /></Button>
              <Button variant={view === 'list' ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan daftar" title="Tampilan daftar" aria-pressed={view === 'list'} onClick={() => setView('list')}><List className="h-4 w-4" /></Button>
            </ReportExport>
      {isError && <p role="alert" className="pt-4 text-sm text-destructive">Data penerimaan belum dapat dimuat. <Button variant="link" onClick={() => { if (errorUang && showUang) void retryUang(); if (errorBeras && showBeras) void retryBeras(); }}>Coba lagi</Button></p>}
      {incomplete && <p role="status" className="pt-4 text-sm text-muted-foreground">Sebagian transaksi belum termuat; ringkasan dan ekspor hanya mencakup data yang tersedia. Persempit rentang tanggal.</p>}
      {/* Summary Cards */}
      {!isError && view === 'summary' && <><p className="pt-4 text-xs text-muted-foreground">Ringkasan mencakup transaksi penerimaan uang dan beras; pembayaran zakat lama tidak termasuk.</p><div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Beras</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {!tahunZakatId || !showBeras ? '-' : isLoadingBeras ? '...' : `${totalBerasKg.toFixed(2)} kg`}
            </div>
            <p className="text-xs text-muted-foreground">{!tahunZakatId ? 'Pilih tahun zakat' : !showBeras ? 'Beras tidak termasuk filter' : isLoadingBeras ? 'Memuat...' : `${allRows.filter(row => row.jenis === 'Beras').length} transaksi beras`}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Uang</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {!tahunZakatId || !showUang ? '-' : isLoadingUang
                ? '...'
                : new Intl.NumberFormat('id-ID', {
                    style: 'currency',
                    currency: 'IDR',
                    minimumFractionDigits: 0,
                  }).format(showUang ? totalUangRp : 0)}
            </div>
            <p className="text-xs text-muted-foreground">{!tahunZakatId ? 'Pilih tahun zakat' : !showUang ? 'Uang tidak termasuk filter' : isLoadingUang ? 'Memuat...' : `${allRows.filter(row => row.jenis === 'Uang').length} transaksi uang`}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Transaksi</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{!tahunZakatId ? '-' : isLoading ? '...' : totalCount}</div>
            <p className="text-xs text-muted-foreground">Jumlah penerimaan</p>
          </CardContent>
        </Card>
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">Memuat rincian penerimaan...</p> : !tahunZakatId ? <p className="text-sm text-muted-foreground">Pilih tahun zakat untuk melihat ringkasan.</p> : <div className="grid gap-4 md:grid-cols-2">
        {showUang && <CategoryBreakdown title="Penerimaan uang per kategori" records={allRows.filter(row => row.jenis === 'Uang').map(row => ({ kategori: row.kategori, jumlah: row.nominal }))} formatAmount={value => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value)} />}
        {showBeras && <CategoryBreakdown title="Penerimaan beras per kategori" records={allRows.filter(row => row.jenis === 'Beras').map(row => ({ kategori: row.kategori, jumlah: row.nominal }))} formatAmount={value => `${value.toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg`} />}
      </div>}</>}

        {!isError && view === 'list' && <><div className="-mx-4 border-b lg:-mx-6">
          <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4 sm:[&_tr>*:first-child]:pl-6 sm:[&_tr>*:last-child]:pr-6">
            <TableHeader><TableRow>
              {tableOptions.filter(option => columns.includes(option.key)).map(option => sortHead(option.key as SortKey, option.label))}
              <TableHead className="w-10"><ColumnPicker options={tableOptions} columns={columns} toggle={toggleColumn} /></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={columns.length + 1} className="h-24 text-center">Memuat data...</TableCell></TableRow> : paginatedRows.length === 0 ? <TableRow><TableCell colSpan={columns.length + 1} className="h-24 text-center text-muted-foreground">{!tahunZakatId ? 'Pilih tahun zakat untuk melihat data' : 'Tidak ada data penerimaan'}</TableCell></TableRow> : paginatedRows.map(row => <TableRow key={`${row.jenis}:${row.id}`} className={canOpenDetails ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring' : undefined} tabIndex={canOpenDetails ? 0 : undefined} aria-label={canOpenDetails ? `Buka detail penerimaan ${row.jenis.toLowerCase()} ${row.muzakki}` : undefined} onClick={canOpenDetails ? () => openDetail(row) : undefined} onKeyDown={canOpenDetails ? (event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openDetail(row); } } : undefined}>
                {columns.includes('tanggal') && <TableCell>{row.tanggal && !isNaN(new Date(row.tanggal).getTime()) ? format(new Date(row.tanggal), 'dd MMM yyyy', { locale: localeId }) : '-'}</TableCell>}
                {columns.includes('kategori') && <TableCell>{row.kategori}</TableCell>}
                {columns.includes('muzakki') && <TableCell>{row.muzakki}</TableCell>}
                {columns.includes('tag') && <TableCell>{row.tag?.name ? <Badge variant="outline" className="text-xs">{row.tag.name}</Badge> : <span className="text-muted-foreground text-xs">-</span>}</TableCell>}
                {columns.includes('jenis') && <TableCell><Badge variant={row.jenis === 'Beras' ? 'default' : 'secondary'}>{row.jenis}</Badge></TableCell>}
                {columns.includes('nominal') && <TableCell className="font-medium">{row.nominalDisplay}</TableCell>}
                <TableCell />
              </TableRow>)}
            </TableBody>
          </Table>
        </div>

          {/* Pagination */}
          { !isLoading && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">
                Menampilkan {paginatedRows.length} dari {totalCount} data
              </p>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Halaman {currentPage} dari {Math.max(1, totalPages)}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}</>}
      </section>
    </div>
  );
}
