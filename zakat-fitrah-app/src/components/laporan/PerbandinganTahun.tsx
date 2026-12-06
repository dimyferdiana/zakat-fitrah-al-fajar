import { changeSince } from '@/components/laporan/summaryMetrics';
import { offlineStore } from '@/lib/offlineStore';
import type { StokSummary } from '@/hooks/useDistribusi';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ReportDataTable, ReportViewButtons, type ReportView } from '@/components/laporan/ReportViews';
import { ReportToolbar, ReportExport } from '@/components/laporan/ReportToolbar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Filter } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useTahunZakatList } from '@/hooks/useDashboard';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

interface YearData {
  tahun_hijriah: string;
  tahun_masehi: number;
  pemasukan_beras: number;
  pemasukan_uang: number;
  distribusi_beras: number;
  distribusi_uang: number;
  sisa_beras: number;
  sisa_uang: number;
  total_muzakki: number;
  total_mustahik: number;
}

export function PerbandinganTahun() {
  const [view, setView] = useState<ReportView>('summary');
  const [selectedYears, setSelectedYears] = useState<string[]>([]);
  const [draftYears, setDraftYears] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);

  const { data: tahunZakatData } = useTahunZakatList();
  const tahunZakatList = tahunZakatData || [];
  const initialized = useRef(false);
  useEffect(() => {
    if (!tahunZakatData || initialized.current) return;
    initialized.current = true;
    const ordered = [...tahunZakatData].sort((a, b) => a.tahun_masehi - b.tahun_masehi);
    const activeIndex = ordered.findIndex((year) => year.is_active);
    const index = activeIndex >= 0 ? activeIndex : ordered.length - 1;
    setSelectedYears(ordered.slice(Math.max(0, index - 1), index + 1).map((year) => year.id));
  }, [tahunZakatData]);

  // Fetch data for selected years
  const { data: comparisonData, isLoading, isError, refetch } = useQuery({
    queryKey: ['perbandingan-tahun', selectedYears],
    queryFn: async () => {
      if (selectedYears.length === 0) return [];

      const promises = selectedYears.map(async (tahunId) => {
        const tahun = tahunZakatList.find((t) => t.id === tahunId);
        if (!tahun) return null;

        let stok: StokSummary;
        let muzakkiCount: number;
        let mustahikCount: number;
        if (import.meta.env.VITE_OFFLINE_MODE === 'true') {
          stok = offlineStore.getStokSummary(tahunId);
          muzakkiCount = offlineStore.pembayaran.filter((item) => item.tahun_zakat_id === tahunId).length;
          mustahikCount = offlineStore.distribusi.filter((item) => item.tahun_zakat_id === tahunId && item.status === 'selesai').length;
        } else {
          const client = supabase as unknown as SupabaseClient;
          const [stockResult, pembayaranResult, distribusiResult] = await Promise.all([
            client.rpc('zakat_stok_summary_v1', { p_year: tahunId }),
            supabase.from('pembayaran_zakat').select('id', { count: 'exact', head: true }).eq('tahun_zakat_id', tahunId),
            supabase.from('distribusi_zakat').select('id', { count: 'exact', head: true }).eq('tahun_zakat_id', tahunId).eq('status', 'selesai'),
          ]);
          if (stockResult.error) throw stockResult.error;
          if (pembayaranResult.error) throw pembayaranResult.error;
          if (distribusiResult.error) throw distribusiResult.error;
          if (!stockResult.data) throw new Error('Ringkasan stok tidak tersedia');
          stok = stockResult.data as StokSummary;
          muzakkiCount = pembayaranResult.count ?? 0;
          mustahikCount = distribusiResult.count ?? 0;
        }

        return {
          tahun_hijriah: tahun.tahun_hijriah,
          tahun_masehi: tahun.tahun_masehi,
          pemasukan_beras: Number(stok.total_pemasukan_beras),
          pemasukan_uang: Number(stok.total_pemasukan_uang),
          distribusi_beras: Number(stok.total_distribusi_beras),
          distribusi_uang: Number(stok.total_distribusi_uang),
          sisa_beras: Number(stok.sisa_beras),
          sisa_uang: Number(stok.sisa_uang),
          total_muzakki: muzakkiCount || 0,
          total_mustahik: mustahikCount || 0,
        } as YearData;
      });

      const results = await Promise.all(promises);
      return results.filter((r) => r !== null) as YearData[];
    },
    enabled: selectedYears.length > 0,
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

  const calculateGrowth = (current: number, previous: number) => changeSince(previous, current);

  const getExportTable = () => {
    const data = comparisonData || [];
    const metrics: { label: string; key: keyof YearData; unit: 'kg' | 'uang' | 'transaksi'; growth: boolean }[] = [
      { label: 'Penerimaan zakat fitrah beras', key: 'pemasukan_beras', unit: 'kg', growth: true },
      { label: 'Penerimaan zakat fitrah uang', key: 'pemasukan_uang', unit: 'uang', growth: true },
      { label: 'Distribusi Beras', key: 'distribusi_beras', unit: 'kg', growth: true },
      { label: 'Distribusi Uang', key: 'distribusi_uang', unit: 'uang', growth: true },
      { label: 'Sisa stok beras', key: 'sisa_beras', unit: 'kg', growth: false },
      { label: 'Sisa stok uang', key: 'sisa_uang', unit: 'uang', growth: false },
      { label: 'Transaksi pembayaran lama', key: 'total_muzakki', unit: 'transaksi', growth: true },
      { label: 'Distribusi selesai', key: 'total_mustahik', unit: 'transaksi', growth: true },
    ];
    const headers = ['Metrik', ...data.map((year) => `${year.tahun_hijriah} (${year.tahun_masehi})`), ...(data.length > 1 ? ['Pertumbuhan'] : [])];
    const rows = metrics.map((metric) => {
      const values = data.map((year) => {
        const value = Number(year[metric.key]);
        return metric.unit === 'uang' ? formatCurrency(value) : metric.unit === 'kg' ? `${formatNumber(value)} kg` : `${value} transaksi`;
      });
      const growth = data.length > 1 && metric.growth ? calculateGrowth(Number(data[data.length - 1][metric.key]), Number(data[0][metric.key])) : null;
      const growthText = growth === null ? '-' : `${growth > 0 ? '+' : ''}${growth.toFixed(1)}%`;
      return [metric.label, ...values, ...(data.length > 1 ? [growthText] : [])];
    });
    return { headers, rows };
  };

  const exportPDF = async () => {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const { headers, rows } = getExportTable();
    const pdf = new jsPDF();
    pdf.text('Perbandingan Zakat Fitrah', 14, 18);
    pdf.setFontSize(9);
    pdf.text('Penerimaan fitrah termasuk pembayaran lama dan baru; stok termasuk penyesuaian.', 14, 24);
    autoTable(pdf, { startY: 30, head: [headers], body: rows });
    pdf.save('Laporan-Perbandingan-Tahun.pdf');
  };

  const exportExcel = async () => {
    const XLSX = await import('xlsx');
    const { headers, rows } = getExportTable();
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Zakat fitrah: penerimaan lama dan baru; stok termasuk penyesuaian'], [], headers, ...rows]), 'Perbandingan Tahun');
    XLSX.writeFile(workbook, 'Laporan-Perbandingan-Tahun.xlsx');
  };

  return (
    <div className="space-y-6">
      <ReportToolbar>
        <Popover open={filterOpen} onOpenChange={(open) => { setFilterOpen(open); if (open) setDraftYears(selectedYears); }}>
          <PopoverTrigger asChild><Button variant="outline" className="h-9 w-full justify-between font-normal" aria-label="Filter tahun perbandingan"><span className="truncate">{selectedYears.length ? `${selectedYears.length} tahun dipilih` : 'Pilih tahun perbandingan'}</span><Filter className="h-4 w-4" /></Button></PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
            <p className="font-medium">Tahun zakat</p>
            <p className="text-xs text-muted-foreground">Pilih maksimal 3 tahun untuk dibandingkan.</p>
            <div className="max-h-64 space-y-3 overflow-y-auto">
              {tahunZakatList.map((tahun) => <label key={tahun.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draftYears.includes(tahun.id)} disabled={!draftYears.includes(tahun.id) && draftYears.length >= 3} onCheckedChange={(checked) => setDraftYears((previous) => checked ? [...previous, tahun.id] : previous.filter((id) => id !== tahun.id))} /><span>{tahun.tahun_hijriah} ({tahun.tahun_masehi})</span>{tahun.is_active && <Badge variant="outline">Aktif</Badge>}</label>)}
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button onClick={() => { setSelectedYears([...draftYears].sort((a, b) => (tahunZakatList.find((tahun) => tahun.id === a)?.tahun_masehi ?? 0) - (tahunZakatList.find((tahun) => tahun.id === b)?.tahun_masehi ?? 0))); setFilterOpen(false); }}>Terapkan</Button></div>
          </PopoverContent>
        </Popover>
      </ReportToolbar>
      <ReportExport info="Perbandingan menggunakan stok zakat fitrah, termasuk pembayaran lama dan penerimaan baru. Stok memperhitungkan penyesuaian; distribusi hanya yang selesai. Tahun berjalan mungkin belum lengkap. Jumlah pembayaran lama dan distribusi dihitung sebagai transaksi." onPDF={exportPDF} onExcel={exportExcel} disabled={isLoading || isError || !comparisonData?.length}><ReportViewButtons view={view} onChange={setView} /></ReportExport>

      {selectedYears.length === 0 ? <p className="pt-4 text-sm text-muted-foreground">Pilih minimal satu tahun untuk melihat perbandingan.</p> : isError ? <p role="alert" className="pt-4 text-sm text-destructive">Data perbandingan belum dapat dimuat. <Button variant="link" onClick={() => void refetch()}>Coba lagi</Button></p> : isLoading ? <p className="pt-4 text-sm text-muted-foreground">Memuat data...</p> : view === 'summary' ? <><div className="space-y-1 pt-4"><h2 className="text-sm font-semibold">Perbandingan zakat fitrah</h2><p className="text-xs text-muted-foreground">Penerimaan mencakup pembayaran lama dan penerimaan baru. Stok memperhitungkan penyesuaian; tahun berjalan mungkin belum lengkap.</p></div>{comparisonData && comparisonData.length > 1 && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{([
        ['Penerimaan uang', 'pemasukan_uang', 'uang'], ['Penerimaan beras', 'pemasukan_beras', 'beras'], ['Distribusi uang selesai', 'distribusi_uang', 'uang'], ['Distribusi beras selesai', 'distribusi_beras', 'beras'],
      ] as const).map(([label, key, unit]) => { const first = comparisonData[0]; const last = comparisonData[comparisonData.length - 1]; const delta = changeSince(first[key], last[key]); return <Card key={key}><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">{label}</CardTitle></CardHeader><CardContent><p className="text-xl font-semibold">{unit === 'uang' ? formatCurrency(last[key]) : `${formatNumber(last[key])} kg`}</p><p className="mt-1 text-xs text-muted-foreground">{last.tahun_hijriah} H dibanding {first.tahun_hijriah} H: {delta === null ? 'tidak dapat dihitung dari nilai awal nol' : `${delta > 0 ? '+' : ''}${delta.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`}</p></CardContent></Card>; })}</div>}<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{comparisonData?.map(year => <Card key={`${year.tahun_hijriah}-${year.tahun_masehi}`}><CardHeader><CardTitle className="text-sm font-medium">{year.tahun_hijriah} H ({year.tahun_masehi})</CardTitle></CardHeader><CardContent><dl className="space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Penerimaan fitrah beras</dt><dd>{formatNumber(year.pemasukan_beras)} kg</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Penerimaan fitrah uang</dt><dd>{formatCurrency(year.pemasukan_uang)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Distribusi beras</dt><dd>{formatNumber(year.distribusi_beras)} kg</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Distribusi uang</dt><dd>{formatCurrency(year.distribusi_uang)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Sisa beras</dt><dd>{formatNumber(year.sisa_beras)} kg</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Sisa uang</dt><dd>{formatCurrency(year.sisa_uang)}</dd></div></dl></CardContent></Card>)}</div></> : (() => {
        const { headers, rows } = getExportTable();
        const keys: (keyof YearData)[] = ['pemasukan_beras', 'pemasukan_uang', 'distribusi_beras', 'distribusi_uang', 'sisa_beras', 'sisa_uang', 'total_muzakki', 'total_mustahik'];
        const metricRows = rows.map((cells, index) => ({ id: keys[index], cells }));
        type MetricRow = (typeof metricRows)[number];
        const yearColumns = (comparisonData ?? []).map((year, index) => ({ key: `tahun-${index}`, label: headers[index + 1], value: (row: MetricRow) => Number(year[row.id]), render: (row: MetricRow) => row.cells[index + 1] }));
        const growthColumns = (comparisonData?.length ?? 0) > 1 ? [{ key: 'pertumbuhan', label: 'Pertumbuhan', value: (row: MetricRow) => row.id === 'sisa_beras' || row.id === 'sisa_uang' ? 0 : (calculateGrowth(Number(comparisonData![comparisonData!.length - 1][row.id]), Number(comparisonData![0][row.id])) ?? Number.NEGATIVE_INFINITY), render: (row: MetricRow) => row.cells[row.cells.length - 1] || '-' }] : [];
        return <ReportDataTable<MetricRow> pageKey="laporan-perbandingan" defaultKeys={['metrik', 'tahun-0', 'tahun-1', 'tahun-2', 'pertumbuhan']} rows={metricRows} getId={row => row.id} resetKey={selectedYears.join(',')} columns={[{ key: 'metrik', label: 'Metrik', value: row => row.cells[0] }, ...yearColumns, ...growthColumns]} />;
      })()}
    </div>
  );
}
