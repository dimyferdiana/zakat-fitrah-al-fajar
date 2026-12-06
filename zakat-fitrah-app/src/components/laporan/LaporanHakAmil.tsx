import { CategoryBreakdown } from '@/components/laporan/CategoryBreakdown';
import { ReportDataTable, ReportViewButtons, type ReportView } from '@/components/laporan/ReportViews';
import { ReportToolbar, ReportExport } from '@/components/laporan/ReportToolbar';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Filter } from 'lucide-react';
import {
  useHakAmilMonthlySummary,
  useHakAmilYearlySummary,
  useHakAmilConfig,
} from '@/hooks/useHakAmil';
import type { HakAmilKategori } from '@/types/database.types';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

interface LaporanHakAmilProps {
  tahunZakatId: string;
  tahunSelector: React.ReactNode;
  tahunLabel: string;
  onFilterOpen: () => void;
  onApplyTahun: () => void;
}

/**
 * LaporanHakAmil displays filterable hak amil reports with export capabilities.
 * Supports monthly and yearly views with optional category filtering.
 */
export function LaporanHakAmil({ tahunZakatId, tahunSelector, tahunLabel, onFilterOpen, onApplyTahun }: LaporanHakAmilProps) {
  const [view, setView] = useState<ReportView>('summary');
  const [viewMode, setViewMode] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    (new Date().getMonth() + 1).toString()
  );
  const [selectedYear, setSelectedYear] = useState<string>(
    new Date().getFullYear().toString()
  );
  const [categoryFilter, setCategoryFilter] = useState<HakAmilKategori | 'all'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftMode, setDraftMode] = useState(viewMode);
  const [draftMonth, setDraftMonth] = useState(selectedMonth);
  const [draftYear, setDraftYear] = useState(selectedYear);
  const [draftCategory, setDraftCategory] = useState(categoryFilter);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Fetch tahun zakat name for export metadata
  const { data: tahunZakat } = useQuery({
    queryKey: ['tahun-zakat', tahunZakatId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tahun_zakat')
        .select('tahun_hijriah, tahun_masehi')
        .eq('id', tahunZakatId)
        .single();
      if (error) throw error;
      return data as { tahun_hijriah: string; tahun_masehi: number };
    },
  });

  // Fetch hak amil config for basis mode
  const { data: hakAmilConfig } = useHakAmilConfig(tahunZakatId);

  // Fetch data based on view mode
  const { data: monthlySummary, isLoading: loadingMonthly, isError: monthlyError, refetch: retryMonthly } = useHakAmilMonthlySummary(
    tahunZakatId,
    viewMode === 'monthly' ? parseInt(selectedMonth) : undefined,
    viewMode === 'monthly' ? parseInt(selectedYear) : undefined
  );

  const { data: yearlySummary, isLoading: loadingYearly, isError: yearlyError, refetch: retryYearly } = useHakAmilYearlySummary(
    viewMode === 'yearly' ? tahunZakatId : undefined
  );

  const summary = viewMode === 'monthly' ? monthlySummary : yearlySummary;
  const isLoading = viewMode === 'monthly' ? loadingMonthly : loadingYearly;
  const isError = viewMode === 'monthly' ? monthlyError : yearlyError;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  };

  const getCategoryLabel = (kategori: HakAmilKategori): string => {
    const labels: Record<HakAmilKategori, string> = {
      zakat_fitrah: 'Zakat Fitrah',
      zakat_maal: 'Zakat Maal',
      infak: 'Infak/Sedekah',
      fidyah: 'Fidyah',
      beras: 'Beras',
    };
    return labels[kategori];
  };

  const getCategoryBadgeVariant = (kategori: HakAmilKategori) => {
    if (kategori === 'fidyah' || kategori === 'beras') {
      return 'secondary';
    }
    return 'default';
  };

  // Filter categories based on selected filter
  const filteredCategories =
    categoryFilter === 'all'
      ? summary?.categories || []
      : (summary?.categories || []).filter((cat) => cat.kategori === categoryFilter);

  const exportSummary = summary && categoryFilter !== 'all' ? {
    ...summary,
    categories: filteredCategories,
    grand_total_bruto: filteredCategories.filter(c => c.kategori !== 'beras').reduce((n, c) => n + c.total_bruto, 0),
    grand_total_rekonsiliasi: filteredCategories.filter(c => c.kategori !== 'beras').reduce((n, c) => n + c.total_rekonsiliasi, 0),
    grand_total_neto: filteredCategories.filter(c => c.kategori !== 'beras').reduce((n, c) => n + c.total_neto, 0),
    grand_total_hak_amil: filteredCategories.filter(c => c.kategori !== 'beras').reduce((n, c) => n + c.nominal_hak_amil, 0),
    beras_metrics: categoryFilter === 'beras' ? summary.beras_metrics : undefined,
  } : summary;

  const handleExportPDF = async () => {
    if (!exportSummary || !tahunZakat || !hakAmilConfig) {
      toast.error('Data belum siap untuk export');
      return;
    }

    setExportingPDF(true);
    try {
      // Import export function (added by Agent C)
      const { exportHakAmilPDF } = await import('@/utils/export');
      
      // Build periode string
      const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      const periode = viewMode === 'monthly' 
        ? `${monthNames[parseInt(selectedMonth) - 1]} ${selectedYear}`
        : `Tahun zakat ${tahunZakat.tahun_hijriah}H / ${tahunZakat.tahun_masehi}M`;
      
      // Build basis mode label
      const basisModeLabel = hakAmilConfig.basis_mode === 'net_after_reconciliation'
        ? 'Neto (Setelah Rekonsiliasi)'
        : 'Bruto (Sebelum Rekonsiliasi)';

      await exportHakAmilPDF(exportSummary, {
        periode,
        tahunZakatNama: `${tahunZakat.tahun_hijriah}H / ${tahunZakat.tahun_masehi}M`,
        basisMode: basisModeLabel,
      });

      toast.success('Laporan PDF berhasil diunduh');
    } catch (error) {
      console.error('Export PDF error:', error);
      toast.error('Gagal mengunduh laporan PDF. Fitur ini mungkin belum tersedia.');
    } finally {
      setExportingPDF(false);
    }
  };

  const handleExportExcel = async () => {
    if (!exportSummary || !tahunZakat || !hakAmilConfig) {
      toast.error('Data belum siap untuk export');
      return;
    }

    setExportingExcel(true);
    try {
      // Import export function (added by Agent C)
      const { exportHakAmilExcel } = await import('@/utils/export');
      
      // Build periode string
      const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      const periode = viewMode === 'monthly' 
        ? `${monthNames[parseInt(selectedMonth) - 1]} ${selectedYear}`
        : `Tahun zakat ${tahunZakat.tahun_hijriah}H / ${tahunZakat.tahun_masehi}M`;
      
      // Build basis mode label
      const basisModeLabel = hakAmilConfig.basis_mode === 'net_after_reconciliation'
        ? 'Neto (Setelah Rekonsiliasi)'
        : 'Bruto (Sebelum Rekonsiliasi)';

      await exportHakAmilExcel(exportSummary, {
        periode,
        tahunZakatNama: `${tahunZakat.tahun_hijriah}H / ${tahunZakat.tahun_masehi}M`,
        basisMode: basisModeLabel,
      });

      toast.success('Laporan Excel berhasil diunduh');
    } catch (error) {
      console.error('Export Excel error:', error);
      toast.error('Gagal mengunduh laporan Excel. Fitur ini mungkin belum tersedia.');
    } finally {
      setExportingExcel(false);
    }
  };

  // Generate months for dropdown
  const months = Array.from({ length: 12 }, (_, i) => ({
    value: (i + 1).toString(),
    label: new Date(2000, i, 1).toLocaleDateString('id-ID', { month: 'long' }),
  }));

  // Generate recent years for dropdown
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => ({
    value: (currentYear - i).toString(),
    label: (currentYear - i).toString(),
  }));

  return (
    <div className="space-y-6">
      {/* Data Table */}
      <section className="space-y-4">
            <ReportToolbar><Popover open={filterOpen} onOpenChange={(open) => { setFilterOpen(open); if (open) { onFilterOpen(); setDraftMode(viewMode); setDraftMonth(selectedMonth); setDraftYear(selectedYear); setDraftCategory(categoryFilter); } }}>
              <PopoverTrigger asChild><Button variant="outline" className="h-9 w-full justify-between font-normal" aria-label="Filter hak amil"><span className="truncate">{tahunLabel}</span><Filter className="h-4 w-4" /></Button></PopoverTrigger>
              <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
                <p className="font-medium">Filter hak amil</p><div className="space-y-2"><p className="text-sm font-medium">Tahun zakat</p>{tahunSelector}</div>
          {/* View Mode Tabs */}
          <Tabs value={draftMode} onValueChange={(v) => setDraftMode(v as 'monthly' | 'yearly')}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="monthly">Per Bulan</TabsTrigger>
              <TabsTrigger value="yearly">Per Tahun</TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Filter Controls */}
          <div className="grid gap-4">
            {/* Month Picker (only for monthly view) */}
            {draftMode === 'monthly' && (
              <div>
                <label className="text-sm font-medium mb-2 block">Bulan</label>
                <Select value={draftMonth} onValueChange={setDraftMonth}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih bulan" />
                  </SelectTrigger>
                  <SelectContent>
                    {months.map((month) => (
                      <SelectItem key={month.value} value={month.value}>
                        {month.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Year Picker (for monthly view) */}
            {draftMode === 'monthly' && (
              <div>
                <label className="text-sm font-medium mb-2 block">Tahun</label>
                <Select value={draftYear} onValueChange={setDraftYear}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih tahun" />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((year) => (
                      <SelectItem key={year.value} value={year.value}>
                        {year.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Category Filter */}
            <div>
              <label className="text-sm font-medium mb-2 block">Kategori</label>
              <Select
                value={draftCategory}
                onValueChange={(v) => setDraftCategory(v as HakAmilKategori | 'all')}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Semua kategori" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kategori</SelectItem>
                  <SelectItem value="zakat_fitrah">Zakat Fitrah</SelectItem>
                  <SelectItem value="zakat_maal">Zakat Maal</SelectItem>
                  <SelectItem value="infak">Infak/Sedekah</SelectItem>
                  <SelectItem value="fidyah">Fidyah</SelectItem>
                  <SelectItem value="beras">Beras</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

                {draftMode === 'yearly' && <p className="text-sm text-muted-foreground">Menggunakan tahun zakat yang dipilih di atas.</p>}
                <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button onClick={() => { onApplyTahun(); setViewMode(draftMode); setSelectedMonth(draftMonth); setSelectedYear(draftYear); setCategoryFilter(draftCategory); setFilterOpen(false); }}>Terapkan</Button></div>
              </PopoverContent>
            </Popover></ReportToolbar>
            <ReportExport info={summary?.beras_metrics && !isLoading ? `Beras: bruto ${formatNumber(summary.beras_metrics.total_bruto_kg)} kg; hak amil ${formatNumber(summary.beras_metrics.nominal_hak_amil_kg)} kg. Jumlah beras tidak termasuk total rupiah.` : "Jumlah beras tidak termasuk total rupiah. Rincian beras tersedia setelah laporan dimuat."} onPDF={handleExportPDF} onExcel={handleExportExcel} disabled={exportingPDF || exportingExcel || !summary || isLoading || isError}><ReportViewButtons view={view} onChange={setView} /></ReportExport>
      {/* Summary Stats */}
      {view === 'summary' && !isLoading && exportSummary && (
        <div className="grid gap-4 pt-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total Bruto Uang</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(exportSummary.grand_total_bruto)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total Rekonsiliasi</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(exportSummary.grand_total_rekonsiliasi)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total Neto</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(exportSummary.grand_total_neto)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total Hak Amil Uang</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">
                {formatCurrency(exportSummary.grand_total_hak_amil)}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
      {view === 'summary' && !isLoading && !isError && exportSummary && <>
        <p className="text-xs text-muted-foreground">{hakAmilConfig?.basis_mode === 'gross_before_reconciliation' ? 'Hak amil dihitung dari bruto sebelum rekonsiliasi.' : hakAmilConfig?.basis_mode === 'net_after_reconciliation' ? 'Hak amil dihitung dari neto setelah rekonsiliasi.' : 'Dasar perhitungan mengikuti konfigurasi tahun zakat.'} Angka beras tidak termasuk total uang.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {categoryFilter !== 'beras' && <CategoryBreakdown title="Hak amil uang per kategori" records={filteredCategories.filter(item => item.kategori !== 'beras').map(item => ({ kategori: getCategoryLabel(item.kategori), jumlah: item.nominal_hak_amil }))} formatAmount={formatCurrency} />}
          {(categoryFilter === 'all' || categoryFilter === 'beras') && summary?.beras_metrics && <Card><CardHeader className="pb-3"><CardTitle className="text-sm font-medium">Hak amil beras</CardTitle></CardHeader><CardContent><dl className="space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Bruto</dt><dd>{formatNumber(summary.beras_metrics.total_bruto_kg)} kg</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Penyesuaian</dt><dd>{formatNumber(summary.beras_metrics.total_rekonsiliasi_kg)} kg</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Neto</dt><dd>{formatNumber(summary.beras_metrics.total_neto_kg)} kg</dd></div><div className="flex justify-between gap-3 border-t pt-2 font-medium"><dt>Hak amil</dt><dd>{formatNumber(summary.beras_metrics.nominal_hak_amil_kg)} kg</dd></div></dl></CardContent></Card>}
        </div>
      </>}
      {!isLoading && !!summary?.rekonsiliasi_belum_ditinjau?.count && <p role="alert" className="rounded-md border p-3 text-sm">{summary.rekonsiliasi_belum_ditinjau.count} rekonsiliasi belum memiliki kategori dan belum diperhitungkan dalam laporan: {formatCurrency(summary.rekonsiliasi_belum_ditinjau.uang)} dan {formatNumber(summary.rekonsiliasi_belum_ditinjau.beras)} kg. Admin dapat meninjau kategorinya pada Pengaturan.</p>}

          {isError ? <div role="alert">Laporan belum dapat dimuat. <Button variant="outline" onClick={() => void (viewMode === 'monthly' ? retryMonthly() : retryYearly())}>Coba lagi</Button></div> : view === 'summary' ? isLoading ? <p className="pt-4 text-sm text-muted-foreground">Memuat data...</p> : !summary && <p className="pt-4 text-sm text-muted-foreground">Belum ada data hak amil untuk periode ini.</p> : <ReportDataTable<(typeof filteredCategories)[number]> pageKey="laporan-hak-amil" rows={filteredCategories} isLoading={isLoading} getId={row => row.kategori} resetKey={`${tahunZakatId}:${viewMode}:${selectedMonth}:${selectedYear}:${categoryFilter}`} columns={[
            { key: 'kategori', label: 'Kategori', value: row => getCategoryLabel(row.kategori), render: row => <Badge variant={getCategoryBadgeVariant(row.kategori)}>{getCategoryLabel(row.kategori)}{row.persen_hak_amil === 0 ? ' (Tidak diambil)' : ''}</Badge> },
            { key: 'bruto', label: 'Bruto', value: row => row.kategori === 'beras' ? summary?.beras_metrics?.total_bruto_kg ?? 0 : row.total_bruto, render: row => row.kategori === 'beras' ? `${formatNumber(summary?.beras_metrics?.total_bruto_kg ?? 0)} kg` : formatCurrency(row.total_bruto) },
            { key: 'rekonsiliasi', label: 'Rekonsiliasi', value: row => row.kategori === 'beras' ? summary?.beras_metrics?.total_rekonsiliasi_kg ?? 0 : row.total_rekonsiliasi, render: row => row.kategori === 'beras' ? `${formatNumber(summary?.beras_metrics?.total_rekonsiliasi_kg ?? 0)} kg` : formatCurrency(row.total_rekonsiliasi) },
            { key: 'neto', label: 'Neto', value: row => row.kategori === 'beras' ? summary?.beras_metrics?.total_neto_kg ?? 0 : row.total_neto, render: row => row.kategori === 'beras' ? `${formatNumber(summary?.beras_metrics?.total_neto_kg ?? 0)} kg` : formatCurrency(row.total_neto) },
            { key: 'persen', label: '% Hak Amil', value: row => row.persen_hak_amil, render: row => `${formatNumber(row.persen_hak_amil)}%` },
            { key: 'nominal', label: 'Nominal Hak Amil', value: row => row.kategori === 'beras' ? summary?.beras_metrics?.nominal_hak_amil_kg ?? 0 : row.nominal_hak_amil, render: row => row.kategori === 'beras' ? `${formatNumber(summary?.beras_metrics?.nominal_hak_amil_kg ?? 0)} kg` : formatCurrency(row.nominal_hak_amil) },
          ]} />}
      </section>
    </div>
  );
}
