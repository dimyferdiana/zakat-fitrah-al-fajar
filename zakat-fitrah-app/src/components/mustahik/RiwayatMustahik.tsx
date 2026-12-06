import { useState } from 'react'
import { ZakatDocumentVersions } from '@/components/common/ZakatDocumentVersions'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { Mustahik, DistribusiHistory } from '@/hooks/useMustahik'

export function RiwayatMustahik({ open, onOpenChange, mustahik, history, isLoading, isError, onRetry, initialYear, initialYearLabel }: {
  open: boolean; onOpenChange: (open: boolean) => void; mustahik: Mustahik | null
  history: DistribusiHistory[]; isLoading: boolean; isError: boolean; onRetry: () => void; initialYear?: string; initialYearLabel?: string
}) {
  const [year, setYear] = useState(initialYear ?? 'semua')
  const years = [...new Map(history.map(item => [item.tahun_zakat_id, item.tahun_zakat])).entries()]
  if (year !== 'semua' && !years.some(([id]) => id === year)) years.push([year, undefined])
  const filtered = year === 'semua' ? history : history.filter(item => item.tahun_zakat_id === year)
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Riwayat Distribusi</DialogTitle><DialogDescription>{mustahik ? `Riwayat penerimaan zakat untuk ${mustahik.nama}` : ''}</DialogDescription></DialogHeader>
    {mustahik && <div className="space-y-4"><div className="rounded-md border p-3 text-sm"><p className="font-semibold">{mustahik.nama}</p><p>{mustahik.alamat || 'Alamat belum diisi'} · {mustahik.jumlah_anggota} anggota</p><p className="text-muted-foreground">Nama dan alamat ditampilkan berdasarkan data saat ini. Sumber lama mungkin tidak menyimpan identitas saat distribusi.</p></div>
      <h4 className="font-semibold">Riwayat Penerimaan</h4><label className="text-sm">Tahun <select aria-label="Filter tahun distribusi" value={year} onChange={event => setYear(event.target.value)} className="rounded border p-1"><option value="semua">Semua tahun</option>{years.map(([id, value]) => <option key={id} value={id}>{value ? `${value.tahun_hijriah} (${value.tahun_masehi})` : id === initialYear ? initialYearLabel ?? id : id}</option>)}</select></label><ScrollArea className="h-[300px] rounded-md border p-4">
        {isLoading ? <p>Memuat riwayat...</p> : isError ? <div role="alert"><p>Riwayat belum dapat dimuat.</p><Button variant="outline" onClick={onRetry}>Coba lagi</Button></div> : filtered.length === 0 ? <p className="text-muted-foreground">Belum ada riwayat distribusi.</p> : <div className="space-y-3">{filtered.map(item => <div key={item.id} className="rounded-md border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{item.tahun_zakat?.tahun_hijriah || 'Tahun tidak tersedia'}{item.tahun_zakat?.tahun_masehi ? ` (${item.tahun_zakat.tahun_masehi})` : ''}</strong><Badge variant="outline">{item.status}</Badge></div><p>{item.jenis_distribusi === 'beras' ? `${Number(item.jumlah_beras_kg ?? item.jumlah ?? 0).toLocaleString('id-ID')} kg beras` : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(Number(item.jumlah_uang_rp ?? item.jumlah ?? 0))}</p><p className="text-sm text-muted-foreground">{new Date(item.tanggal_distribusi).toLocaleDateString('id-ID')} · ID {item.id}</p><p className="text-sm">{item.identitas_snapshot ? `Identitas tercatat: ${item.identitas_snapshot.nama}${item.identitas_snapshot.jumlah_anggota ? ` · ${item.identitas_snapshot.jumlah_anggota} anggota` : ''}` : 'Identitas saat pencatatan tidak tersedia.'}</p></div>)}</div>}
      </ScrollArea>
      <ZakatDocumentVersions personId={mustahik.id} recipient year={year === 'semua' ? undefined : year} />
    </div>}
  </DialogContent></Dialog>
}
