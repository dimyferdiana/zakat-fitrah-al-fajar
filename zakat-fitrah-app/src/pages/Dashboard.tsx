import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/common/PageHeader';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import {
  useDashboardStats,
  useTahunZakatList,
  useMonthlyPemasukan,
} from '@/hooks/useDashboard';
import { useDashboardConfigs, useDashboardWidgets } from '@/hooks/useDashboardConfig';
import { DashboardRenderer } from '@/components/dashboard/DashboardRenderer';
import { DashboardTabSwitcher } from '@/components/dashboard/DashboardTabSwitcher';
import { DashboardSettings } from '@/pages/DashboardSettings';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { CalendarDays, RefreshCw, Settings2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getDateRangeForPeriod, useHakAmilDateRangeSummary, type HakAmilPeriod } from '@/hooks/useHakAmil';
import type { DashboardDateRange } from '@/hooks/useDashboard';

export function Dashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedTahun, setSelectedTahun] = useState<string | undefined>();
  const [showSettings, setShowSettings] = useState(false);
  const [period, setPeriod] = useState<HakAmilPeriod | 'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState<DashboardDateRange | undefined>();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [periodOpen, setPeriodOpen] = useState(false);
  const [customEditing, setCustomEditing] = useState(false);
  const range = period === 'all' ? undefined : period === 'custom' ? customRange : getDateRangeForPeriod(period);
  const periodLabel = range?.label ?? 'Semua tanggal';
  const [toolbar, setToolbar] = useState<{ search: HTMLElement; view: HTMLElement; tabs: HTMLElement } | null>(null);
  useEffect(() => {
    const search = document.getElementById('muzakki-toolbar-search');
    const view = document.getElementById('muzakki-toolbar-view');
    const tabs = document.getElementById('dashboard-tabs');
    if (search && view && tabs) setToolbar({ search, view, tabs });
  }, []);

  // Dashboard configs (tab list)
  const { data: dashboards = [], isLoading: dashboardsLoading, refetch: refetchDashboards } = useDashboardConfigs();

  // Active dashboard — from URL ?d= param, or first in list
  const urlDashboardId = searchParams.get('d') ?? undefined;
  const activeDashboard = dashboards.find((d) => d.id === urlDashboardId) ?? dashboards[0];
  const activeDashboardId = activeDashboard?.id;

  // Widgets for active dashboard
  const { data: widgets = [], refetch: refetchWidgets } = useDashboardWidgets(activeDashboardId);

  // Stats & chart data
  const { data: tahunList } = useTahunZakatList();
  const activeTahun = tahunList?.find(t => t.is_active);
  const resolvedTahunId = selectedTahun || activeTahun?.id;
  const selectedTahunData = tahunList?.find(t => t.id === resolvedTahunId);
  const selectedYear = selectedTahunData?.tahun_masehi;
  const { data: periodStats, isLoading: statsLoading, isError: statsError, refetch: refetchStats } = useDashboardStats(resolvedTahunId, range);
  const { data: balanceStats, isLoading: balanceLoading, isError: balanceError, refetch: refetchBalance } = useDashboardStats(resolvedTahunId);
  const { data: amilRange, isLoading: amilLoading, isError: amilError, refetch: refetchAmil } = useHakAmilDateRangeSummary(resolvedTahunId, range?.startDate, range?.endDate);
  const { data: monthlyData = [], isLoading: chartLoading, isError: chartError, refetch: refetchMonthly } = useMonthlyPemasukan(resolvedTahunId, range);
  const stats = periodStats && balanceStats ? { ...periodStats,
    sisaBerasKg: balanceStats.sisaBerasKg, sisaUangRp: balanceStats.sisaUangRp, sisaUangAfterAmilRp: balanceStats.sisaUangAfterAmilRp,
    ...(range && amilRange ? { hakAmilUangRp: amilRange.grand_total_hak_amil, hakAmilBerasKg: amilRange.beras_metrics?.nominal_hak_amil_kg ?? 0 } : {}),
  } : undefined;

  const handleSelectDashboard = (id: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('d', id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {toolbar && createPortal(<div className="flex flex-wrap items-center justify-center gap-2">
        <Popover open={periodOpen} onOpenChange={open => { setPeriodOpen(open); if (!open) setCustomEditing(false); }}><PopoverTrigger asChild><Button type="button" variant="outline" className="h-9 w-full max-w-full justify-start lg:w-auto" aria-label="Filter periode dashboard"><CalendarDays className="h-4 w-4" /><span className="truncate">{selectedTahunData ? `${selectedTahunData.tahun_hijriah.replace(/\s*H$/i, '')} H (${selectedTahunData.tahun_masehi}) / ` : ''}{periodLabel}</span></Button></PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-3"><div className="space-y-2"><p className="text-sm font-semibold">Tahun zakat</p>
            <Select value={resolvedTahunId} onValueChange={setSelectedTahun}>
              <SelectTrigger aria-label="Tahun zakat"><SelectValue placeholder="Pilih Tahun" /></SelectTrigger>
              <SelectContent>{tahunList?.map(tahun => <SelectItem key={tahun.id} value={tahun.id}>{tahun.tahun_hijriah} ({tahun.tahun_masehi}){tahun.is_active && ' - Aktif'}</SelectItem>)}</SelectContent>
            </Select></div><p className="border-t pt-3 text-sm font-semibold">Periode transaksi</p>
            <Select value={customEditing ? 'custom' : period} onValueChange={value => { if (value === 'custom') { setCustomEditing(true); setStart(customRange?.startDate ?? ''); setEnd(customRange?.endDate ?? ''); } else { setCustomEditing(false); setPeriod(value as HakAmilPeriod | 'all'); setPeriodOpen(false); } }}>
              <SelectTrigger aria-label="Pilih periode"><SelectValue placeholder="Pilih periode" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Semua tanggal</SelectItem><SelectItem value="custom">Rentang khusus</SelectItem><SelectItem value="this_month">Bulan Ini</SelectItem><SelectItem value="last_month">Bulan Lalu</SelectItem><SelectItem value="this_quarter">Kuartal Ini</SelectItem><SelectItem value="this_semester">Semester Ini</SelectItem><SelectItem value="this_year">Tahun Ini</SelectItem></SelectContent>
            </Select>
            {(customEditing || period === 'custom') && <div className="space-y-2 border-t pt-3"><p className="text-sm font-medium">Rentang tanggal khusus</p><label className="block text-xs" htmlFor="dashboard-start">Dari tanggal</label><Input id="dashboard-start" type="date" value={start} onChange={event => setStart(event.target.value)} /><label className="block text-xs" htmlFor="dashboard-end">Sampai tanggal</label><Input id="dashboard-end" type="date" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /><Button size="sm" disabled={!start || !end || start > end} onClick={() => { setCustomRange({ startDate: start, endDate: end, label: `${new Date(`${start}T12:00:00`).toLocaleDateString('id-ID')} - ${new Date(`${end}T12:00:00`).toLocaleDateString('id-ID')}` }); setPeriod('custom'); setCustomEditing(false); setPeriodOpen(false); }}>Terapkan</Button></div>}
          </PopoverContent></Popover>
      </div>, toolbar.search)}
      {toolbar && createPortal(<DashboardTabSwitcher dashboards={dashboards} activeDashboardId={activeDashboardId} onSelect={handleSelectDashboard} />, toolbar.tabs)}
      {toolbar && createPortal(<>
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Muat ulang dashboard" title="Muat ulang dashboard" onClick={() => { void refetchStats(); if (range) { void refetchBalance(); void refetchAmil(); } void refetchMonthly(); void refetchDashboards(); if (activeDashboardId) void refetchWidgets(); }}><RefreshCw className="h-4 w-4" /></Button>
        {user?.role === 'admin' && <Button variant={showSettings ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" onClick={() => setShowSettings(value => !value)} aria-label={showSettings ? 'Tutup pengaturan dashboard' : 'Kelola dashboard'} title={showSettings ? 'Tutup pengaturan dashboard' : 'Kelola dashboard'} aria-expanded={showSettings}><Settings2 className="h-4 w-4" /></Button>}
      </>, toolbar.view)}
      <PageHeader title={user?.nama_lengkap ? `Selamat datang, ${user.nama_lengkap}` : 'Selamat datang'} />
      {showSettings && user?.role === 'admin' && <section aria-label="Pengaturan dashboard" className="rounded-lg border bg-card p-4 sm:p-6"><DashboardSettings /></section>}
      {range && <p className="text-xs text-muted-foreground">Periode berlaku untuk transaksi pada tahun zakat terpilih. Saldo stok dan jumlah mustahik menunjukkan kondisi seluruh tahun zakat.</p>}
      {(statsLoading || balanceLoading || dashboardsLoading || (!!range && amilLoading)) ? <LoadingSpinner text="Memuat data dashboard..." /> : <>
      {/* Render active dashboard via configurable renderer */}
      {(statsError || balanceError || chartError || (!!range && amilError)) ? <p role="alert" className="text-sm text-destructive">Data dashboard untuk periode ini belum dapat dimuat. Coba muat ulang.</p> : activeDashboard && stats ? (
        <DashboardRenderer
          config={activeDashboard}
          widgets={widgets}
          stats={stats}
          monthlyData={chartLoading ? [] : monthlyData}
          tahunZakatId={resolvedTahunId}
          tahunMasehi={selectedYear}
          range={range}
          balanceStats={balanceStats}
        />
      ) : (
        !statsLoading && (
          <p className="text-muted-foreground text-sm">
            {user?.role === 'admin' ? 'Belum ada dashboard. Gunakan Kelola Dashboard untuk membuat dashboard baru.' : 'Belum ada dashboard yang tersedia.'}
          </p>
        )
      )}
      </>}
    </div>
  );
}
