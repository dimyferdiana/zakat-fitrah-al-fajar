import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Package, DollarSign } from 'lucide-react';
import { useStokCheck } from '@/hooks/useDistribusi';

export function RingkasanStokDistribusi({ tahunZakatId }: { tahunZakatId: string }) {
  const { data, isLoading: loadingStok, isError: stokError, refetch } = useStokCheck(tahunZakatId);
  const stok = data ?? { total_pemasukan_beras: 0, total_pemasukan_uang: 0, total_distribusi_beras: 0, total_distribusi_uang: 0, sisa_beras: 0, sisa_uang: 0 };
  const formatCurrency = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
  const formatNumber = (value: number) => value.toFixed(2);
  return <section aria-label="Ringkasan stok zakat" className="space-y-2">{loadingStok && <p className="text-sm">Memuat stok...</p>}{stokError && <p role="alert">Stok belum dapat dimuat. <Button variant="link" onClick={() => void refetch()}>Coba lagi</Button></p>}
      {tahunZakatId && !loadingStok && !stokError && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Stok Beras</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Pemasukan:</span>
                  <span>{formatNumber(stok.total_pemasukan_beras)} kg</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Distribusi:</span>
                  <span>{formatNumber(stok.total_distribusi_beras)} kg</span>
                </div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Penyesuaian:</span><span>{formatNumber(stok.penyesuaian_beras ?? 0)} kg</span></div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="font-semibold">Sisa Stok:</span>
                  <span
                    className={`text-2xl font-bold ${
                      stok.sisa_beras < 0 ? 'text-destructive' : 'text-foreground'
                    }`}
                  >
                    {formatNumber(stok.sisa_beras)} kg
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Stok Uang</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Pemasukan:</span>
                  <span>{formatCurrency(stok.total_pemasukan_uang)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Distribusi:</span>
                  <span>{formatCurrency(stok.total_distribusi_uang)}</span>
                </div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Penyesuaian:</span><span>{formatCurrency(stok.penyesuaian_uang ?? 0)}</span></div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="font-semibold">Sisa Stok:</span>
                  <span
                    className={`text-2xl font-bold ${
                      stok.sisa_uang < 0 ? 'text-destructive' : 'text-foreground'
                    }`}
                  >
                    {formatCurrency(stok.sisa_uang)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
  </section>;
}

