import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Printer, CheckCircle2, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Distribusi } from '@/hooks/useDistribusi';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

interface DistribusiTableProps {
  data: Distribusi[];
  totalCount: number;
  isLoading: boolean;
  onOpen: (distribusi: Distribusi) => void;
  canDelete: boolean;
  onPrint: (distribusi: Distribusi) => void;
  onMarkSelesai: (id: string) => void;
  onDelete: (id: string) => void;
  onPageChange: (page: number) => void;
  currentPage: number;
}

export function DistribusiTable({
  data,
  totalCount,
  isLoading,
  onOpen,
  canDelete,
  onPrint,
  onMarkSelesai,
  onDelete,
  onPageChange,
  currentPage,
}: DistribusiTableProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return value.toFixed(2);
  };

  const limit = 20;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  return (
    <div className="space-y-4">
      {/* Table */}
      <div className="-mx-4 border-b lg:-mx-6">
        <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4 sm:[&_tr>*:first-child]:pl-6 sm:[&_tr>*:last-child]:pr-6">
          <TableHeader>
            <TableRow>
              <TableHead>Nama Mustahik</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead className="text-right">Jumlah</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Tag</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-24 text-center">
                  Memuat data...
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-24 text-center">
                  Belum ada data distribusi.
                </TableCell>
              </TableRow>
            ) : (
              data.map((distribusi) => (
                <TableRow key={distribusi.id} className="cursor-pointer" tabIndex={0} aria-label={`Buka detail distribusi ${distribusi.mustahik?.nama ?? 'mustahik'}`} onClick={() => onOpen(distribusi)} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onOpen(distribusi) } }}>
                  <TableCell className="font-medium">
                    {distribusi.mustahik?.nama || 'N/A'}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {distribusi.mustahik?.kategori_mustahik?.nama || 'N/A'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={distribusi.jenis_distribusi === 'beras' ? 'default' : 'secondary'}>
                      {distribusi.jenis_distribusi === 'beras' ? 'Beras' : 'Uang'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {distribusi.jenis_distribusi === 'beras'
                      ? `${formatNumber(distribusi.jumlah)} kg`
                      : formatCurrency(distribusi.jumlah)}
                  </TableCell>
                  <TableCell>
                    {format(new Date(distribusi.tanggal_distribusi), 'dd MMM yyyy', {
                      locale: localeId,
                    })}
                  </TableCell>
                  <TableCell>
                    {distribusi.tag?.name ? (
                      <Badge variant="outline" className="text-xs">{distribusi.tag.name}</Badge>
                    ) : (
                      <span className="text-muted-foreground text-xs">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {distribusi.status === 'selesai' ? (
                      <Badge className="bg-green-600">Selesai</Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-yellow-600 text-white">
                        Pending
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onPrint(distribusi)}
                        title="Print Bukti"
                      >
                        <Printer className="h-4 w-4" />
                      </Button>
                      {distribusi.status === 'pending' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onMarkSelesai(distribusi.id)}
                          title="Tandai Selesai"
                          className="text-green-600 hover:text-green-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && distribusi.status === 'pending' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onDelete(distribusi.id)}
                          title="Hapus"
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm text-muted-foreground">
            Menampilkan {data.length} dari {totalCount} data
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="h-4 w-4" />
              Sebelumnya
            </Button>
            <span className="whitespace-nowrap text-sm">Halaman {currentPage} dari {totalPages}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
            >
              Berikutnya
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

      {/* Mark Selesai Confirmation */}
    </div>
  );
}
