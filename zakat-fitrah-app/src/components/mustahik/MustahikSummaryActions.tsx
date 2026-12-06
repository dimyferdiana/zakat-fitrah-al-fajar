import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { type KategoriMustahik, type Mustahik } from '@/hooks/useMustahik';
import { offlineStore } from '@/lib/offlineStore';
import { supabase } from '@/lib/supabase';
import { exportMustahikExcel, exportMustahikPDF } from '@/utils/export';

const BATCH_SIZE = 1000;
type Status = 'aktif' | 'non-aktif';

type SummaryProps = { search: string; categories: string[]; statuses: Status[]; kategoriList: KategoriMustahik[] };

function useMustahikSummary({ search, categories, statuses, kategoriList }: SummaryProps) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['mustahik-list', 'summary', { search, categories, statuses }],
    queryFn: async () => {
      const result: Mustahik[] = [];
      for (let page = 1; ; page++) {
        if (import.meta.env.VITE_OFFLINE_MODE === 'true') {
          const batch = offlineStore.getMustahikList({ search, kategori_ids: categories, statuses, page, limit: BATCH_SIZE }).data;
          result.push(...batch as unknown as Mustahik[]);
          if (batch.length < BATCH_SIZE) break;
        } else {
          const from = (page - 1) * BATCH_SIZE;
          let query = supabase.from('mustahik').select('*, kategori_mustahik(id, nama, deskripsi)').order('id').range(from, from + BATCH_SIZE - 1);
          if (search) query = query.or(`nama.ilike.%${search}%,alamat.ilike.%${search}%`);
          if (categories.length) query = query.in('kategori_id', categories);
          if (statuses.length === 1) query = query.eq('is_active', statuses[0] === 'aktif');
          const { data: batch, error } = await query;
          if (error) throw error;
          result.push(...batch as unknown as Mustahik[]);
          if (batch.length < BATCH_SIZE) break;
        }
      }
      return result;
    },
  });

  const groups = useMemo(() => {
    const grouped = new Map<string, { kategori: string; mustahikList: Mustahik[] }>();
    for (const item of data ?? []) {
      const key = item.kategori_id ?? '';
      if (!grouped.has(key)) grouped.set(key, { kategori: kategoriList.find((category) => category.id === key)?.nama ?? item.kategori_mustahik?.nama ?? 'Tanpa kategori', mustahikList: [] });
      grouped.get(key)!.mustahikList.push(item);
    }
    return [...grouped.values()].sort((a, b) => a.kategori.localeCompare(b.kategori, 'id')).map((group) => ({ ...group, totalCount: group.mustahikList.length }));
  }, [data, kategoriList]);
  const totalAktif = (data ?? []).filter((item) => item.is_active).length;
  const summary = { totalMustahik: data?.length ?? 0, totalAktif, totalNonAktif: (data?.length ?? 0) - totalAktif, totalAnggota: (data ?? []).reduce((total, item) => total + (item.jumlah_anggota || 0), 0) };

  return { groups, summary, isLoading, isError, refetch };
}

export function MustahikSummaryActions({ info, active, onSelect, ...filters }: SummaryProps & { info: ReactNode; active: boolean; onSelect: () => void }) {
  const { groups, summary, isLoading, isError } = useMustahikSummary(filters);
  return <>
    <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="h-9 w-9" aria-label="Ekspor mustahik" title="Ekspor mustahik" disabled={isLoading || isError}><Download className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={() => exportMustahikPDF(groups, summary)}>PDF</DropdownMenuItem><DropdownMenuItem onClick={() => exportMustahikExcel(groups, summary)}>Excel</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    {info}
    <span aria-hidden="true" className="mx-1 h-6 w-px self-center bg-border" />
    <Button variant={active ? 'secondary' : 'outline'} size="icon" className="h-9 w-9" aria-label="Tampilan ringkasan" aria-pressed={active} title="Tampilan ringkasan" onClick={onSelect}><BarChart3 className="h-4 w-4" /></Button>
  </>;
}

export function MustahikSummaryView(filters: SummaryProps) {
  const { groups, summary, isLoading, isError, refetch } = useMustahikSummary(filters);
  return <section className="space-y-5 py-4 sm:py-6" aria-label="Ringkasan Mustahik">
    <div><h2 className="text-lg font-semibold">Ringkasan Mustahik</h2><p className="mt-1 text-sm text-muted-foreground">Ringkasan mengikuti pencarian, kategori, dan status program. Pilihan tahun hanya memengaruhi penanda distribusi, bukan daftar Mustahik.</p></div>
        {isLoading ? <p className="text-sm text-muted-foreground">Memuat ringkasan...</p> : isError ? <div role="alert" className="text-sm">Ringkasan belum dapat dimuat. <Button variant="link" onClick={() => void refetch()}>Coba lagi</Button></div> : <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Total Mustahik', summary.totalMustahik], ['Aktif', summary.totalAktif], ['Nonaktif', summary.totalNonAktif], ['Anggota', summary.totalAnggota]].map(([label, value]) => <div key={label} className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-lg font-semibold">{value}</p></div>)}</div>
          <div className="rounded-md border"><Table><TableHeader><TableRow><TableHead>Kategori</TableHead><TableHead className="text-right">Aktif</TableHead><TableHead className="text-right">Nonaktif</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader><TableBody>{groups.length ? groups.map((group) => <TableRow key={group.kategori}><TableCell>{group.kategori}</TableCell><TableCell className="text-right">{group.mustahikList.filter((item) => item.is_active).length}</TableCell><TableCell className="text-right">{group.mustahikList.filter((item) => !item.is_active).length}</TableCell><TableCell className="text-right">{group.totalCount}</TableCell></TableRow>) : <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Tidak ada data sesuai filter.</TableCell></TableRow>}</TableBody></Table></div>
        </>}
  </section>;
}
