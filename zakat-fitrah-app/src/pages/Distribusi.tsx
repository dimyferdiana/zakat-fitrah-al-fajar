import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useEffect, useState, type ComponentProps } from 'react';
import { createPortal } from 'react-dom';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useTransactionTags } from '@/hooks/useTransactionTags';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Filter, X, AlertCircle } from 'lucide-react';
import { DistribusiTable } from '@/components/distribusi/DistribusiTable';
import { BuktiTerima } from '@/components/distribusi/BuktiTerima';
import {
  type Distribusi as DistribusiRecord,
  useDistribusiList,
  useStokCheck,
  useUpdateDistribusiStatus,
  useDeleteDistribusi,
} from '@/hooks/useDistribusi';
import { useTahunZakatList } from '@/hooks/useDashboard';

export default function Distribusi() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasRole } = useAuth();
  const restored = location.state?.distribusiContext as { tahun: string; jenis: string[]; status: string[]; tags: string[]; page: number } | undefined;
  const [targets, setTargets] = useState<{action: HTMLElement; search: HTMLElement; filter: HTMLElement} | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<{ tahun: string; jenis: string[]; status: string[]; tag: string[] }>({ tahun: '', jenis: [], status: [], tag: [] });
  useEffect(() => { const action = document.getElementById('muzakki-toolbar-action'); const search = document.getElementById('muzakki-toolbar-search'); const filter = document.getElementById('muzakki-toolbar-filter'); if (action && search && filter) setTargets({ action, search, filter }); }, []);
  const { data: tags = [] } = useTransactionTags();
  const [selectedTahun, setSelectedTahun] = useState<string>(restored?.tahun ?? '');
  const [jenisFilter, setJenisFilter] = useState<string[]>(restored?.jenis ?? []);
  const [statusFilter, setStatusFilter] = useState<string[]>(restored?.status ?? []);
  const [selectedTags, setSelectedTags] = useState<string[]>(restored?.tags ?? []);
  const [currentPage, setCurrentPage] = useState(restored?.page ?? 1);
  const [printData, setPrintData] = useState<ComponentProps<typeof BuktiTerima>['distribusi']>(null);
  const [selesaiId, setSelesaiId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Queries
  const { data: tahunZakatData, isLoading: loadingTahunZakat } = useTahunZakatList();
  const tahunZakatList = tahunZakatData || [];
  const activeTahun = tahunZakatList.find((t) => t.is_active);

  // Set default selected tahun to active year
  if (selectedTahun === '' && activeTahun) {
    setSelectedTahun(activeTahun.id);
  }

  const { data: distribusiData, isLoading: loadingDistribusi } = useDistribusiList({
    tahun_zakat_id: selectedTahun,
    jenisFilters: jenisFilter, statusFilters: statusFilter, tagIds: selectedTags,
    page: currentPage,
    limit: 20,
  });

  const { data: stokData, isLoading: loadingStok, isError: stokError, refetch: retryStok } = useStokCheck(selectedTahun);

  // Mutations
  const updateStatusMutation = useUpdateDistribusiStatus();
  const deleteMutation = useDeleteDistribusi();

  // Handlers
  const handleOpenForm = () => {
    navigate('/distribusi/baru', { state: { tahunZakatId: selectedTahun, distribusiContext: { tahun: selectedTahun, jenis: jenisFilter, status: statusFilter, tags: selectedTags, page: currentPage } } });
  };

  const handlePrint = (distribusi: DistribusiRecord) => {
    setPrintData(distribusi as unknown as ComponentProps<typeof BuktiTerima>['distribusi']);
  };

  const handleMarkSelesai = async () => {
    if (!selesaiId) return;
    await updateStatusMutation.mutateAsync({ id: selesaiId, status: 'selesai' });
    setSelesaiId(null);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await deleteMutation.mutateAsync(deleteId);
    setDeleteId(null);
  };

  const stok = stokData || {
    total_pemasukan_beras: 0,
    total_pemasukan_uang: 0,
    total_distribusi_beras: 0,
    total_distribusi_uang: 0,
    sisa_beras: 0,
    sisa_uang: 0,
  };

  return (
    <div className="space-y-6">
      {targets && createPortal(<Button onClick={handleOpenForm} disabled={!selectedTahun}>Baru</Button>, targets.action)}
      {targets && createPortal(<div className="flex min-h-9 min-w-0 items-center gap-1 overflow-x-auto rounded-md border border-input bg-background pl-9 pr-10" aria-label="Filter distribusi yang diterapkan"><span className="shrink-0 rounded bg-secondary px-2 py-1 text-xs font-medium">{tahunZakatList.find(t => t.id === selectedTahun)?.tahun_hijriah ?? 'Pilih tahun'}</span>{jenisFilter.map(value => <span key={value} className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs">{value === 'beras' ? 'Beras' : 'Uang'}<button type="button" aria-label={`Hapus filter ${value}`} onClick={() => { setJenisFilter(items => items.filter(item => item !== value)); setCurrentPage(1) }}><X className="h-3 w-3" /></button></span>)}{statusFilter.map(value => <span key={value} className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs">{value === 'pending' ? 'Menunggu' : 'Selesai'}<button type="button" aria-label={`Hapus filter ${value}`} onClick={() => { setStatusFilter(items => items.filter(item => item !== value)); setCurrentPage(1) }}><X className="h-3 w-3" /></button></span>)}{selectedTags.map(value => <span key={value} className="flex shrink-0 items-center gap-1 rounded bg-secondary px-2 py-1 text-xs">{tags.find(t => t.id === value)?.name ?? 'Tag'}<button type="button" aria-label="Hapus filter tag" onClick={() => { setSelectedTags(items => items.filter(item => item !== value)); setCurrentPage(1) }}><X className="h-3 w-3" /></button></span>)}</div>, targets.search)}
      {targets && createPortal(<Popover open={filterOpen} onOpenChange={open => { if (open) setDraft({ tahun: selectedTahun, jenis: [...jenisFilter], status: [...statusFilter], tag: [...selectedTags] }); setFilterOpen(open) }}><PopoverTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Filter distribusi"><Filter className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent align="end" className="w-[720px] max-w-[calc(100vw-2rem)] space-y-4"><p className="font-semibold">Filter distribusi</p><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Tahun zakat</legend>{tahunZakatList.map(t => <label key={t.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.tahun === t.id} disabled={loadingTahunZakat} onCheckedChange={checked => { if (checked) setDraft(d => ({ ...d, tahun: t.id })) }} />{t.tahun_hijriah} ({t.tahun_masehi}){t.is_active ? ' - Aktif' : ''}</label>)}</fieldset>{([{ key: 'jenis', title: 'Jenis', options: [{ id: 'beras', name: 'Beras' }, { id: 'uang', name: 'Uang' }] }, { key: 'status', title: 'Status', options: [{ id: 'pending', name: 'Menunggu' }, { id: 'selesai', name: 'Selesai' }] }, { key: 'tag', title: 'Tag', options: tags }] as const).map(group => <fieldset key={group.key} className="space-y-2"><legend className="mb-2 text-sm font-medium">{group.title}</legend>{group.options.map(option => <label key={option.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draft[group.key].includes(option.id)} onCheckedChange={checked => setDraft(d => ({ ...d, [group.key]: checked === true ? [...d[group.key], option.id] : d[group.key].filter(value => value !== option.id) }))} />{option.name}</label>)}{group.key === 'tag' && !group.options.length && <p className="text-sm text-muted-foreground">Belum ada tag.</p>}</fieldset>)}</div><p className="text-xs text-muted-foreground">Pilih satu tahun untuk stok dan distribusi. Pilihan dalam kelompok yang sama mencakup salah satu nilai yang dipilih.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button disabled={!draft.tahun} onClick={() => { setSelectedTahun(draft.tahun); setJenisFilter(draft.jenis); setStatusFilter(draft.status); setSelectedTags(draft.tag); setCurrentPage(1); setFilterOpen(false) }}>Terapkan</Button></div></PopoverContent></Popover>, targets.filter)}

      {/* Stock Summary */}
      {selectedTahun && stokError && <div role="alert">Stok zakat belum dapat dimuat. <Button variant="link" onClick={() => void retryStok()}>Coba lagi</Button></div>}

      {selectedTahun && !loadingStok && !stokError && !!stok.rekonsiliasi_belum_ditinjau && <div role="alert" className="rounded-md border p-3 text-sm">{stok.rekonsiliasi_belum_ditinjau} rekonsiliasi belum memiliki kategori dan belum dihitung dalam stok. Tinjau kategorinya di Pengaturan.</div>}

      {/* Warning if stock is zero */}
      {selectedTahun && !loadingStok && !stokError && (stok.sisa_beras === 0 && stok.sisa_uang === 0) && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Stok zakat habis! Tidak dapat melakukan distribusi sampai ada pemasukan baru.
          </AlertDescription>
        </Alert>
      )}

      {/* Distribusi Table */}
      <section className="space-y-4">
          <DistribusiTable
            data={distribusiData?.data || []}
            totalCount={distribusiData?.totalCount || 0}
            isLoading={loadingDistribusi}
            currentPage={currentPage}
            onOpen={item => navigate(`/distribusi/${item.id}`, { state: { origin: { label: 'Distribusi Zakat', to: '/distribusi', state: { distribusiContext: { tahun: selectedTahun, jenis: jenisFilter, status: statusFilter, tags: selectedTags, page: currentPage } } } } })}
            canDelete={hasRole(['admin'])}
            onPrint={handlePrint}
            onMarkSelesai={(id) => setSelesaiId(id)}
            onDelete={(id) => setDeleteId(id)}
            onPageChange={setCurrentPage}
          />
      </section>

      {/* Print Dialog */}
      <BuktiTerima
        open={!!printData}
        onOpenChange={(open) => !open && setPrintData(null)}
        distribusi={printData}
      />

      {/* Mark Selesai Confirmation */}
      <AlertDialog open={!!selesaiId} onOpenChange={(open) => !open && setSelesaiId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tandai Selesai</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin distribusi ini sudah selesai diberikan kepada mustahik?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleMarkSelesai}>
              Ya, Tandai Selesai
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Distribusi</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus distribusi ini? Tindakan ini tidak
              dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
