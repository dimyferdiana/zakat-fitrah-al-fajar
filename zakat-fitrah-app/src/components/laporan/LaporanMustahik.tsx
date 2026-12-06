import { ReportToolbar, ReportExport } from '@/components/laporan/ReportToolbar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { Filter } from 'lucide-react';
import { useState } from 'react';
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
import { Badge } from '@/components/ui/badge';
import { Users } from 'lucide-react';
import { useMustahikList, useKategoriMustahik } from '@/hooks/useMustahik';
import { exportMustahikPDF, exportMustahikExcel } from '@/utils/export';

type StatusFilter = 'aktif' | 'non-aktif';

export function LaporanMustahik() {
  const [pages, setPages] = useState<Record<string, number>>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<StatusFilter[]>([]);
  const [draftCategories, setDraftCategories] = useState<string[]>([]);
  const [draftStatuses, setDraftStatuses] = useState<StatusFilter[]>([]);
  const { data: mustahikData, isLoading, isError, refetch } = useMustahikList({
    page: 1,
    kategori_ids: categories,
    statuses,
    limit: 1000, // Get all for report
  });

  const { data: kategoriData } = useKategoriMustahik();
  const kategoriList = kategoriData || [];

  const mustahikList = mustahikData?.data || [];

  // Group by kategori
  const groupedByKategori = kategoriList.filter((kategori) => categories.length === 0 || categories.includes(kategori.id)).map((kategori) => {
    const mustahikKategori = mustahikList.filter(
      (m) => m.kategori_id === kategori.id
    );

    const aktifCount = mustahikKategori.filter((m) => m.is_active).length;
    const nonAktifCount = mustahikKategori.filter((m) => !m.is_active).length;
    const totalAnggota = mustahikKategori.reduce(
      (sum, m) => sum + (m.jumlah_anggota || 0),
      0
    );

    return {
      kategori: kategori.nama,
      deskripsi: kategori.deskripsi,
      mustahikList: mustahikKategori,
      aktifCount,
      nonAktifCount,
      totalCount: mustahikKategori.length,
      totalAnggota,
    };
  });

  const totalAktif = groupedByKategori.reduce((sum, g) => sum + g.aktifCount, 0);
  const totalNonAktif = groupedByKategori.reduce((sum, g) => sum + g.nonAktifCount, 0);
  const totalMustahik = totalAktif + totalNonAktif;
  const totalAnggota = groupedByKategori.reduce((sum, g) => sum + g.totalAnggota, 0);

  const handleExportPDF = () => {
    exportMustahikPDF(groupedByKategori, {
      totalAktif,
      totalNonAktif,
      totalMustahik,
      totalAnggota,
    });
  };

  const handleExportExcel = () => {
    exportMustahikExcel(groupedByKategori, {
      totalAktif,
      totalNonAktif,
      totalMustahik,
      totalAnggota,
    });
  };

  return (
    <div className="space-y-6">
      <ReportToolbar>
        <Popover open={filterOpen} onOpenChange={(open) => { setFilterOpen(open); if (open) { setDraftCategories(categories); setDraftStatuses(statuses); } }}>
          <PopoverTrigger asChild><Button variant="outline" className="h-9 w-full justify-between font-normal" aria-label="Filter mustahik"><span>Filter mustahik{categories.length + statuses.length > 0 ? ` (${categories.length + statuses.length})` : ''}</span><Filter className="h-4 w-4" /></Button></PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
            <p className="font-medium">Filter mustahik</p>
            <div className="space-y-2"><p className="text-sm font-medium">Kategori</p>
              {kategoriList.map((kategori) => <label key={kategori.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draftCategories.includes(kategori.id)} onCheckedChange={(checked) => setDraftCategories((previous) => checked ? [...previous, kategori.id] : previous.filter((id) => id !== kategori.id))} />{kategori.nama}</label>)}
            </div>
            <div className="space-y-2"><p className="text-sm font-medium">Status</p>
              {([['aktif', 'Aktif'], ['non-aktif', 'Nonaktif']] as const).map(([value, label]) => <label key={value} className="flex items-center gap-2 text-sm"><Checkbox checked={draftStatuses.includes(value)} onCheckedChange={(checked) => setDraftStatuses((previous) => checked ? [...previous, value] : previous.filter((item) => item !== value))} />{label}</label>)}
            </div>
            <p className="text-xs text-muted-foreground">Laporan menampilkan data Mustahik saat ini, tanpa batasan tahun.</p>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFilterOpen(false)}>Batal</Button><Button onClick={() => { setCategories(draftCategories); setStatuses(draftStatuses); setPages({}); setFilterOpen(false); }}>Terapkan</Button></div>
          </PopoverContent>
        </Popover>
      </ReportToolbar>
      <ReportExport info="Laporan menampilkan data Mustahik saat ini sesuai filter kategori dan status, tanpa batasan tahun. Hasil dan ekspor memuat hingga 1.000 data." onPDF={handleExportPDF} onExcel={handleExportExcel} disabled={isLoading || isError} />

      {isError && <p role="alert" className="text-sm text-destructive">Data Mustahik belum dapat dimuat. <Button variant="link" onClick={() => void refetch()}>Coba lagi</Button></p>}
      {(mustahikData?.totalCount ?? 0) > mustahikList.length && <p role="status" className="text-sm text-muted-foreground">Laporan dan ekspor menampilkan {mustahikList.length} dari {mustahikData?.totalCount} data. Persempit filter untuk melihat hasil lainnya.</p>}
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Mustahik</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalMustahik}</div>
            <p className="text-xs text-muted-foreground">Kepala keluarga</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Aktif</CardTitle>
            <Users className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{totalAktif}</div>
            <p className="text-xs text-muted-foreground">Penerima aktif</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Non-Aktif</CardTitle>
            <Users className="h-4 w-4 text-gray-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-gray-600">{totalNonAktif}</div>
            <p className="text-xs text-muted-foreground">Penerima non-aktif</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Anggota</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalAnggota}</div>
            <p className="text-xs text-muted-foreground">Jiwa total</p>
          </CardContent>
        </Card>
      </div>

      {/* Grouped by Kategori */}
      {isLoading ? (
        <Card>
          <CardContent className="text-center py-8">Loading...</CardContent>
        </Card>
      ) : groupedByKategori.length === 0 ? (
        <div className="rounded-md border">
          <Table>
            <TableHeader><TableRow><TableHead>Nama</TableHead><TableHead>Alamat</TableHead><TableHead className="text-center">Anggota</TableHead><TableHead>No. Telp</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody><TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">Belum ada data mustahik.</TableCell></TableRow></TableBody>
          </Table>
        </div>
      ) : (
        groupedByKategori.map((group, index) => (
          <section key={index} className="space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold">{group.kategori}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{group.deskripsi}</p>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold">{group.totalCount}</div>
                  <p className="text-xs text-muted-foreground">
                    {group.aktifCount} aktif, {group.nonAktifCount} non-aktif
                  </p>
                </div>
              </div>
            </div>
            <div>
                <div className="rounded-md border"><Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama</TableHead>
                      <TableHead>Alamat</TableHead>
                      <TableHead className="text-center">Anggota</TableHead>
                      <TableHead>No. Telp</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.mustahikList.length === 0 && <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">Tidak ada mustahik dalam kategori ini</TableCell></TableRow>}
                    {group.mustahikList.slice(((pages[group.kategori] || 1) - 1) * 20, (pages[group.kategori] || 1) * 20).map((mustahik) => (
                      <TableRow key={mustahik.id}>
                        <TableCell className="font-medium">{mustahik.nama}</TableCell>
                        <TableCell>{mustahik.alamat}</TableCell>
                        <TableCell className="text-center">{mustahik.jumlah_anggota}</TableCell>
                        <TableCell>{mustahik.no_telp || '-'}</TableCell>
                        <TableCell>
                          <Badge
                            className={mustahik.is_active ? 'bg-green-600' : 'bg-gray-500'}
                          >
                            {mustahik.is_active ? 'Aktif' : 'Non-Aktif'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table></div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>{group.totalCount} mustahik</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={(pages[group.kategori] || 1) <= 1} onClick={() => setPages(prev => ({ ...prev, [group.kategori]: (prev[group.kategori] || 1) - 1 }))}>Sebelumnya</Button>
                  <span>Halaman {pages[group.kategori] || 1} dari {Math.max(1, Math.ceil(group.totalCount / 20))}</span>
                  <Button variant="outline" size="sm" disabled={(pages[group.kategori] || 1) >= Math.ceil(group.totalCount / 20)} onClick={() => setPages(prev => ({ ...prev, [group.kategori]: (prev[group.kategori] || 1) + 1 }))}>Selanjutnya</Button>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t">
                <div className="flex justify-between text-sm font-medium">
                  <span>Subtotal {group.kategori}:</span>
                  <span>{group.totalCount} mustahik ({group.totalAnggota} jiwa)</span>
                </div>
              </div>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
