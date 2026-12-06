import { ReportDataTable, ReportViewButtons, type ReportView, type ReportTableState } from '@/components/laporan/ReportViews';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { ReportToolbar, ReportExport } from '@/components/laporan/ReportToolbar';
import { RingkasanStokDistribusi } from '@/components/laporan/RingkasanStokDistribusi';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Filter, Calendar as CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { useDistribusiList, type Distribusi } from '@/hooks/useDistribusi';
import { useKategoriMustahik } from '@/hooks/useMustahik';
import { exportDistribusiPDF, exportDistribusiExcel } from '@/utils/export';

interface LaporanDistribusiProps {
  tahunZakatId: string;
  tahunSelector: React.ReactNode;
  tahunLabel: string;
  onFilterOpen: () => void;
  onApplyTahun: () => void;
}

export function LaporanDistribusi({ tahunZakatId, tahunSelector, tahunLabel, onFilterOpen, onApplyTahun }: LaporanDistribusiProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const saved = location.state?.laporanDistribusiContext as { tahunZakatId: string; dateFrom?: string; dateTo?: string; kategoriFilter: string; view: ReportView; tableState?: ReportTableState } | undefined;
  const [view, setView] = useState<ReportView>(saved?.view ?? 'summary');
  const [tableState, setTableState] = useState<ReportTableState>(saved?.tableState ?? { sort: null, page: 1 });
  const [dateFrom, setDateFrom] = useState<Date | undefined>(() => saved?.dateFrom ? new Date(saved.dateFrom) : undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(() => saved?.dateTo ? new Date(saved.dateTo) : undefined);
  const [kategoriFilter, setKategoriFilter] = useState<string>(saved?.kategoriFilter ?? 'semua');
  const [draftFrom, setDraftFrom] = useState<Date | undefined>();
  const [draftTo, setDraftTo] = useState<Date | undefined>();
  const [draftKategori, setDraftKategori] = useState('semua');
  const [filterOpen, setFilterOpen] = useState(false);

  const { data: distribusiData, isLoading, isError, refetch } = useDistribusiList({
    tahun_zakat_id: tahunZakatId,
    page: 1,
    limit: 5000,
  }, { enabled: !!tahunZakatId });

  const { data: kategoriData } = useKategoriMustahik();
  const kategoriList = kategoriData || [];

  const distribusiList = distribusiData?.data || [];


  // Filter by kategori (client-side for now)
  const filteredList = distribusiList.filter((d) =>
    (kategoriFilter === 'semua' || d.mustahik?.kategori_id === kategoriFilter) &&
    (!dateFrom || d.tanggal_distribusi >= format(dateFrom, 'yyyy-MM-dd')) &&
    (!dateTo || d.tanggal_distribusi <= format(dateTo, 'yyyy-MM-dd'))
  );

  // Calculate summary per kategori
  const summaryByKategori = kategoriList.map((kategori) => {
    const distribusiKategori = filteredList.filter(
      (d) => d.mustahik?.kategori_id === kategori.id
    );

    const totalBeras = distribusiKategori
      .filter((d) => d.jenis_distribusi === 'beras')
      .reduce((sum, d) => sum + (d.jumlah || 0), 0);

    const totalUang = distribusiKategori
      .filter((d) => d.jenis_distribusi === 'uang')
      .reduce((sum, d) => sum + (d.jumlah || 0), 0);

    const count = new Set(distribusiKategori.map((item) => item.mustahik_id).filter(Boolean)).size;

    return {
      kategori: kategori.nama,
      totalBeras,
      totalUang,
      count,
    };
  });

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number | null | undefined) => {
    if (value == null || isNaN(value)) return '0.00';
    return value.toFixed(2);
  };

  const handleExportPDF = () => {
    exportDistribusiPDF(filteredList, summaryByKategori);
  };

  const handleExportExcel = () => {
    exportDistribusiExcel(filteredList, summaryByKategori);
  };


  return (
    <div className="space-y-6">
      {/* Detail Table */}
      <section className="space-y-4">
            <ReportToolbar><Popover open={filterOpen} onOpenChange={(open) => { setFilterOpen(open); if (open) { onFilterOpen(); setDraftFrom(dateFrom); setDraftTo(dateTo); setDraftKategori(kategoriFilter); } }}>
              <PopoverTrigger asChild><Button variant="outline" className="h-9 w-full justify-between font-normal" aria-label="Filter distribusi"><span className="truncate">{tahunLabel}</span><Filter className="h-4 w-4" /></Button></PopoverTrigger>
              <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
                <p className="font-medium">Filter distribusi</p><div className="space-y-2"><p className="text-sm font-medium">Tahun zakat</p>{tahunSelector}</div>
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
                    {draftFrom ? format(draftFrom, 'PPP', { locale: localeId }) : 'Pilih tanggal'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={draftFrom}
                    onSelect={setDraftFrom}
                    locale={localeId}
                    initialFocus
                  />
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
                    {draftTo ? format(draftTo, 'PPP', { locale: localeId }) : 'Pilih tanggal'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={draftTo}
                    onSelect={setDraftTo}
                    locale={localeId}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Kategori Filter */}
            <div className="flex-1">
              <label className="text-sm font-medium mb-2 block">Kategori</label>
              <Select value={draftKategori} onValueChange={setDraftKategori}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="semua">Semua Kategori</SelectItem>
                  {kategoriList.map((kategori) => (
                    <SelectItem key={kategori.id} value={kategori.id}>
                      {kategori.nama}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

                <Button variant="ghost" className="w-full" onClick={() => { setDraftFrom(undefined); setDraftTo(undefined); setDraftKategori('semua'); }}>Hapus filter</Button>
                {draftFrom && draftTo && draftFrom > draftTo && <p className="text-sm text-destructive">Tanggal awal harus sebelum tanggal akhir.</p>}
                <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button disabled={!!draftFrom && !!draftTo && draftFrom > draftTo} onClick={() => { onApplyTahun(); setDateFrom(draftFrom); setDateTo(draftTo); setKategoriFilter(draftKategori); setFilterOpen(false); }}>Terapkan</Button></div>
              </PopoverContent>
            </Popover></ReportToolbar>
            <ReportExport info="Ringkasan stok untuk tahun zakat yang dipilih; tidak dipengaruhi filter tanggal dan kategori. Rincian distribusi dan ekspor mengikuti filter yang diterapkan." onPDF={handleExportPDF} onExcel={handleExportExcel} disabled={isLoading || isError || !tahunZakatId}><ReportViewButtons view={view} onChange={setView} /></ReportExport>
      {!tahunZakatId && <p className="pt-4 text-sm text-muted-foreground">Pilih tahun zakat untuk melihat ringkasan.</p>}
      {isError && <div role="alert" className="pt-4 text-sm">Laporan distribusi belum dapat dimuat. <Button variant="link" onClick={() => void refetch()}>Coba lagi</Button></div>}
      {!isError && distribusiData && distribusiData.totalCount > distribusiData.data.length && <p role="status" className="pt-4 text-sm text-muted-foreground">Laporan dan ekspor hanya memuat {distribusiData.data.length} dari {distribusiData.totalCount} distribusi pada tahun ini.</p>}
      {!isError && !!tahunZakatId && view === 'summary' && <div className="space-y-4 pt-4">
        {!isLoading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Distribusi tercatat</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{filteredList.length}</p><p className="text-xs text-muted-foreground">Sesuai filter yang dipilih</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Menunggu</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{filteredList.filter(item => item.status === 'pending').length}</p><p className="text-xs text-muted-foreground">{formatNumber(filteredList.filter(item => item.status === 'pending' && item.jenis_distribusi === 'beras').reduce((sum, item) => sum + item.jumlah, 0))} kg / {formatCurrency(filteredList.filter(item => item.status === 'pending' && item.jenis_distribusi === 'uang').reduce((sum, item) => sum + item.jumlah, 0))}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Selesai</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{filteredList.filter(item => item.status === 'selesai').length}</p><p className="text-xs text-muted-foreground">{formatNumber(filteredList.filter(item => item.status === 'selesai' && item.jenis_distribusi === 'beras').reduce((sum, item) => sum + item.jumlah, 0))} kg / {formatCurrency(filteredList.filter(item => item.status === 'selesai' && item.jenis_distribusi === 'uang').reduce((sum, item) => sum + item.jumlah, 0))}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Penerima unik</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{new Set(filteredList.map(item => item.mustahik_id).filter(Boolean)).size}</p><p className="text-xs text-muted-foreground">Termasuk menunggu dan selesai</p></CardContent></Card>
        </div>}
        <div><h2 className="text-sm font-semibold">Stok zakat fitrah</h2><p className="mt-1 text-xs text-muted-foreground">Untuk seluruh periode tahun zakat yang dipilih; tidak mengikuti filter tanggal atau kategori. Distribusi menunggu belum mengurangi stok.</p></div>
        <RingkasanStokDistribusi tahunZakatId={tahunZakatId} />
      <section aria-label="Ringkasan distribusi per asnaf" className="space-y-3">
        <div><h2 className="text-sm font-semibold">Distribusi per asnaf</h2><p className="mt-1 text-xs text-muted-foreground">Mencakup distribusi menunggu dan selesai sesuai filter.</p></div>
        {isLoading ? <p className="text-sm text-muted-foreground">Memuat ringkasan...</p> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {summaryByKategori.map((item) => <Card key={item.kategori}>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-medium">{item.kategori}</CardTitle></CardHeader>
            <CardContent><dl className="space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Jumlah penerima</dt><dd className="font-medium">{item.count}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Beras (kg)</dt><dd className="font-medium">{formatNumber(item.totalBeras)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Uang (Rp)</dt><dd className="font-medium">{formatCurrency(item.totalUang)}</dd></div></dl></CardContent>
          </Card>)}
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-medium">Total</CardTitle></CardHeader>
            <CardContent><dl className="space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Jumlah penerima</dt><dd className="font-medium">{new Set(filteredList.filter((item) => kategoriList.some((kategori) => kategori.id === item.mustahik?.kategori_id)).map((item) => item.mustahik_id).filter(Boolean)).size}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Beras (kg)</dt><dd className="font-medium">{formatNumber(summaryByKategori.reduce((total, item) => total + item.totalBeras, 0))}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Uang (Rp)</dt><dd className="font-medium">{formatCurrency(summaryByKategori.reduce((total, item) => total + item.totalUang, 0))}</dd></div></dl></CardContent>
          </Card>
        </div>}
      </section>

      </div>}
      {!isError && !!tahunZakatId && view === 'list' && <ReportDataTable<Distribusi> initialState={tableState} onStateChange={setTableState} pageKey="laporan-distribusi" isLoading={isLoading} rows={filteredList} getId={(row) => row.id} resetKey={`${tahunZakatId}:${dateFrom?.toISOString()}:${dateTo?.toISOString()}:${kategoriFilter}`} onOpen={user?.role === 'admin' || user?.role === 'petugas' ? (row) => navigate(`/distribusi/${row.id}`, { state: { origin: { label: 'Laporan Distribusi', to: '/laporan/distribusi', state: { laporanDistribusiContext: { tahunZakatId, dateFrom: dateFrom?.toISOString(), dateTo: dateTo?.toISOString(), kategoriFilter, view, tableState } } } } }) : undefined} columns={[
        { key: 'tanggal', label: 'Tanggal', value: row => row.tanggal_distribusi, render: row => row.tanggal_distribusi ? format(new Date(`${row.tanggal_distribusi}T00:00:00`), 'dd MMM yyyy', { locale: localeId }) : '-' },
        { key: 'nama', label: 'Nama Mustahik', value: row => row.mustahik?.nama ?? '' },
        { key: 'kategori', label: 'Kategori', value: row => row.mustahik?.kategori_mustahik?.nama ?? '' },
        { key: 'jenis', label: 'Jenis', value: row => row.jenis_distribusi, render: row => <Badge variant={row.jenis_distribusi === 'beras' ? 'default' : 'secondary'}>{row.jenis_distribusi === 'beras' ? 'Beras' : 'Uang'}</Badge> },
        { key: 'jumlah', label: 'Jumlah', value: row => row.jumlah, render: row => row.jenis_distribusi === 'beras' ? `${formatNumber(row.jumlah)} kg` : formatCurrency(row.jumlah) },
        { key: 'status', label: 'Status', value: row => row.status, render: row => row.status === 'selesai' ? 'Selesai' : 'Menunggu' },
      ]} />}
      </section>
    </div>
  );
}
