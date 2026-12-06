import { ColumnPicker, useTableColumns } from '@/components/common/TableColumnPicker';
import { useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';

const columnOptions = [{key:'nama',label:'Nama'},{key:'alamat',label:'Alamat'},{key:'telepon',label:'No. Telepon'},{key:'transaksi',label:'Transaksi tahun dipilih'}];
const defaultColumns = columnOptions.map(item => item.key);

interface MuzakkiMaster {
  id: string;
  nama_kk: string;
  alamat: string;
  no_telp: string | null;
  contact_id?: string | null;
  mapping_status?: string;
  program_status?: string;
}

interface MuzakkiTableProps {
  data: MuzakkiMaster[];
  paidIds?: Set<string>;
  totalCount: number;
  isLoading: boolean;
  onOpen: (muzakki: MuzakkiMaster) => void;
  view: 'list' | 'card';
  onSortChange: (sortBy: string, sortOrder: 'asc' | 'desc') => void;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function MuzakkiTable({
  data,
  paidIds,
  totalCount,
  isLoading,
  onOpen,
  view,
  onSortChange,
  currentPage,
  pageSize,
  onPageChange,
}: MuzakkiTableProps) {
  const { columns, toggle } = useTableColumns('muzakki', defaultColumns);
  const [sortBy, setSortBy] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const handleSort = (column: 'nama_kk' | 'alamat' | 'no_telp') => {
    if (sortBy === column && sortOrder === 'desc') { setSortBy(null); setSortOrder('asc'); onSortChange('nama_kk', 'asc'); return; }
    const newSortOrder = sortBy === column && sortOrder === 'asc' ? 'desc' : 'asc';
    setSortBy(column); setSortOrder(newSortOrder); onSortChange(column, newSortOrder);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-4">
      {/* Table */}
      {view === 'card' ? <div className="grid gap-3 pt-4 sm:grid-cols-2 xl:grid-cols-4">{isLoading ? <p>Memuat data...</p> : data.length === 0 ? <p>Tidak ada data muzakki.</p> : data.map(person => <button key={person.id} onClick={() => onOpen(person)} className="space-y-2 rounded-md border bg-card p-4 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="block font-semibold">{person.nama_kk}</span><span className="block text-sm text-muted-foreground">{person.alamat || 'Alamat belum diisi'}</span><span className="block text-sm">{person.no_telp || 'Telepon belum diisi'}</span><span className="block text-sm text-muted-foreground">{paidIds ? (paidIds.has(person.id) ? 'Ada transaksi' : 'Belum tercatat') : 'Tidak diketahui'}</span></button>)}</div> : <div className="-mx-4 border-b lg:-mx-6">
        <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4 sm:[&_tr>*:first-child]:pl-6 sm:[&_tr>*:last-child]:pr-6">
          <TableHeader>
            <TableRow>
              {columns.includes('nama') && <TableHead
                className="group cursor-pointer hover:bg-muted" aria-sort={sortBy === 'nama_kk' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('nama_kk')}
              >
                <span className="inline-flex items-center gap-1">Nama {sortBy === 'nama_kk' ? (sortOrder === 'asc' ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span>
              </TableHead>}
              {columns.includes('alamat') && <TableHead
                className="group cursor-pointer hover:bg-muted" aria-sort={sortBy === 'alamat' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('alamat')}
              >
                <span className="inline-flex items-center gap-1">Alamat {sortBy === 'alamat' ? (sortOrder === 'asc' ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span>
              </TableHead>}
              {columns.includes('telepon') && <TableHead
                className="group cursor-pointer hover:bg-muted" aria-sort={sortBy === 'no_telp' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('no_telp')}
              >
                <span className="inline-flex items-center gap-1">No. Telepon {sortBy === 'no_telp' ? (sortOrder === 'asc' ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />) : <ChevronsUpDown className="h-4 w-4 opacity-0 group-hover:opacity-100" />}</span>
              </TableHead>}
              {columns.includes('transaksi') && <TableHead className="text-center">Transaksi tahun dipilih</TableHead>}<TableHead className="w-10"><ColumnPicker options={columnOptions} columns={columns} toggle={toggle} /></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={columns.length + 1} className="h-24 text-center">
                  Memuat data...
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length + 1} className="h-24 text-center">
                  Tidak ada data muzakki.
                </TableCell>
              </TableRow>
            ) : (
              data.map((muzakki) => {
                return (
                  <TableRow key={muzakki.id} className="cursor-pointer" onClick={() => onOpen(muzakki)}>
                    {columns.includes('nama') && <TableCell className="font-medium"><button onClick={(event) => { event.stopPropagation(); onOpen(muzakki); }} className="text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{muzakki.nama_kk}</button><div className="text-xs font-normal text-muted-foreground">{muzakki.contact_id ? `Kontak ${muzakki.contact_id}` : 'Data lama belum terhubung'} · {muzakki.program_status === 'inactive' ? 'Program nonaktif' : muzakki.program_status === 'active' ? 'Program aktif' : 'Riwayat/data lama'}</div></TableCell>}
                    {columns.includes('alamat') && <TableCell className="max-w-[200px] truncate">
                      {muzakki.alamat}
                    </TableCell>}
                    {columns.includes('telepon') && <TableCell>{muzakki.no_telp || '-'}</TableCell>}
                    {columns.includes('transaksi') && <TableCell className="text-center">
                      {paidIds ? (paidIds.has(muzakki.id) ? 'Ada transaksi' : 'Belum tercatat') : 'Tidak diketahui'}
                    </TableCell>}<TableCell />
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>}

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Menampilkan {data.length} dari {totalCount} data
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-sm">
            Halaman {currentPage} dari {totalPages}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

    </div>
  );
}
