import { useState, useMemo, useRef } from 'react'
import { Search, CheckCircle2, AlertCircle, Eye, Download, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useAuth } from '@/lib/auth'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useQurbanMuzakkiDistributionStatus,
  useMuzakkiDistributionCoupons,
  fetchMuzakkiDistributionCouponsForIds,
  useQurbanCouponCounts,
  useCancelCoupon,
  type MuzakkiDistributionStatus,
} from '@/hooks/useQurbanCoupons'
import { CouponDetailDialog } from '@/components/qurban/CouponDetailDialog'
import { BulkCouponDownloader, type BulkDownloadItem } from '@/components/qurban/BulkCouponDownloader'
import { PaginationBar } from '@/components/ui/pagination-bar'
import type { QurbanCoupon } from '@/types/qurban'

interface PengurbanCouponPanelProps {
  eventId: string
  eventName: string
}

type StatusFilter = 'all' | 'complete' | 'missing'

export function PengurbanCouponPanel({ eventId, eventName }: PengurbanCouponPanelProps) {
  const { hasRole } = useAuth()
  const canCancel = hasRole(['admin', 'petugas'])
  const cancelMutation = useCancelCoupon()
  const cancelRequest = useRef(crypto.randomUUID())
  const [cancelTarget, setCancelTarget] = useState<QurbanCoupon | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [viewCouponsFor, setViewCouponsFor] = useState<MuzakkiDistributionStatus | null>(null)
  const [viewCoupon, setViewCoupon] = useState<QurbanCoupon | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // Checkbox selection
  const [selectedMuzakkiIds, setSelectedMuzakkiIds] = useState<Set<string>>(new Set())

  // Bulk download
  const [bulkItems, setBulkItems] = useState<BulkDownloadItem[]>([])
  const [bulkDownloading, setBulkDownloading] = useState(false)
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 })

  const { data: muzakkiList = [], isLoading } = useQurbanMuzakkiDistributionStatus(eventId)
  const { data: selectedMuzakkiCoupons = [], isLoading: couponsLoading } = useMuzakkiDistributionCoupons(
    eventId,
    viewCouponsFor?.muzakki_id ?? null
  )
  const { data: pengurbanCounts } = useQurbanCouponCounts(eventId, 'muzakki')

  const filteredList = useMemo(() => {
    return muzakkiList.filter((m) => {
      if (search && !m.nama_kk.toLowerCase().includes(search.toLowerCase())) return false
      if (statusFilter === 'complete' && m.deficit > 0) return false
      if (statusFilter === 'missing' && m.deficit === 0) return false
      return true
    })
  }, [muzakkiList, search, statusFilter])

  const totalFiltered = filteredList.length
  const totalFilteredCoupons = filteredList.reduce((sum, m) => sum + m.currentCount, 0)
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const pagedList = filteredList.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalPengurban = muzakkiList.length
  const completePengurban = muzakkiList.filter((m) => m.deficit === 0).length
  const totalDeficit = muzakkiList.reduce((sum, m) => sum + m.deficit, 0)
  const totalCouponsGenerated = muzakkiList.reduce((sum, m) => sum + m.currentCount, 0)
  const distribusiProgressPercent = totalPengurban > 0 ? Math.round((completePengurban / totalPengurban) * 100) : 0
  const missingList = muzakkiList.filter((m) => m.deficit > 0)

  const totalCouponsRedeemed = pengurbanCounts?.redeemed ?? 0
  const totalCouponsAll = pengurbanCounts?.total ?? 0
  const kuponProgressPercent = totalCouponsAll > 0 ? Math.round((totalCouponsRedeemed / totalCouponsAll) * 100) : 0

  const selectedCouponCount = useMemo(
    () => muzakkiList
      .filter((m) => selectedMuzakkiIds.has(m.muzakki_id))
      .reduce((sum, m) => sum + m.currentCount, 0),
    [muzakkiList, selectedMuzakkiIds]
  )

  const pagedIds = pagedList.map((m) => m.muzakki_id)
  const allOnPageSelected = pagedIds.length > 0 && pagedIds.every((i) => selectedMuzakkiIds.has(i))
  const someOnPageSelected = pagedIds.some((i) => selectedMuzakkiIds.has(i)) && !allOnPageSelected

  const toggleSelectAll = () => {
    setSelectedMuzakkiIds((prev) => {
      const next = new Set(prev)
      if (allOnPageSelected) pagedIds.forEach((i) => next.delete(i))
      else pagedIds.forEach((i) => next.add(i))
      return next
    })
  }
  const toggleSelectOne = (id: string) => {
    setSelectedMuzakkiIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleBulkDownload = async () => {
    const ids = Array.from(selectedMuzakkiIds)
    setBulkDownloading(true)
    try {
      const coupons = await fetchMuzakkiDistributionCouponsForIds(eventId, ids)
      const items: BulkDownloadItem[] = coupons.map((c) => {
        const muzakki = muzakkiList.find((m) => m.muzakki_id === c.recipient_id)
        return { coupon: c, recipientName: c.document_identity?.identity_name ?? muzakki?.nama_kk ?? 'Identitas belum ditinjau', eventName }
      })
      if (items.length === 0) {
        toast.info('Tidak ada kupon aktif untuk pengurban yang dipilih')
        setBulkDownloading(false)
        return
      }
      setBulkItems(items)
      setBulkProgress({ done: 0, total: items.length })
    } catch {
      toast.error('Gagal memuat kupon untuk diunduh')
      setBulkDownloading(false)
    }
  }

  const animalBadge = (m: MuzakkiDistributionStatus) => {
    if (m.hasSapi && m.hasKambing) return <Badge variant="outline">Sapi + Kambing</Badge>
    if (m.hasSapi) return <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50">Sapi</Badge>
    return <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50">Kambing</Badge>
  }

  const confirmCancel = async () => {
    if (!cancelTarget || !cancelReason.trim()) return
    try {
      await cancelMutation.mutateAsync({ couponId: cancelTarget.id, eventId, reason: cancelReason.trim(), requestId: cancelRequest.current })
      setCancelTarget(null); setCancelReason(''); cancelRequest.current = crypto.randomUUID()
    } catch { /* Retain the request ID for a safe retry. */ }
  }

  return (
    <div className="space-y-5">
      {/* Progress: distribusi + kupon side by side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Distribusi progress */}
        <div className="rounded-lg border p-4 space-y-3">
          <div className="flex items-center justify-between text-sm">
          <span className="font-medium">Perkiraan kuota awal pengurban</span>
            <span className="text-muted-foreground text-right">
              {completePengurban} dari {totalPengurban} ({totalCouponsGenerated} kupon) pengurban sudah lengkap
            </span>
          </div>
          <Progress value={distribusiProgressPercent} className="h-2" />
          {totalDeficit > 0 && (
            <p className="text-xs text-muted-foreground">
              Masih kurang{' '}
              <span className="font-semibold text-foreground">{totalDeficit} kupon</span>{' '}
              untuk {missingList.length} pengurban
            </p>
          )}
        </div>

        {/* Kupon progress */}
        <div className="rounded-lg border p-4 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Progress Kupon Ditebus</span>
            <span className="text-muted-foreground text-right">
              {totalCouponsRedeemed} dari {totalCouponsAll} kupon sudah ditebus ({kuponProgressPercent}%)
            </span>
          </div>
          <Progress value={kuponProgressPercent} className="h-2" />
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari nama..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setCurrentPage(1) }}
            className="pl-9 w-[220px]"
          />
        </div>

        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as StatusFilter); setCurrentPage(1) }}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Pengurban</SelectItem>
            <SelectItem value="missing">Kupon Kurang</SelectItem>
            <SelectItem value="complete">Sudah Lengkap</SelectItem>
          </SelectContent>
        </Select>

        <p className="text-sm text-muted-foreground">Terbitkan kupon melalui tab Hak penerima. Angka di sini adalah perkiraan awal dan tidak mencakup penyesuaian pengurus.</p>
      </div>


      {/* Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[48px]">
                <Checkbox
                  checked={allOnPageSelected ? true : someOnPageSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleSelectAll}
                  aria-label="Pilih semua di halaman ini"
                />
              </TableHead>
              <TableHead>Nama Pengurban</TableHead>
              <TableHead>Jenis Hewan</TableHead>
              <TableHead className="text-center">Target</TableHead>
              <TableHead className="text-center">Sudah Ada</TableHead>
              <TableHead className="text-center">Kurang</TableHead>
              <TableHead className="w-[200px]">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  Memuat data...
                </TableCell>
              </TableRow>
            ) : filteredList.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  {muzakkiList.length === 0 ? 'Belum ada peserta qurban' : 'Tidak ada data sesuai filter'}
                </TableCell>
              </TableRow>
            ) : (
              pagedList.map((m) => (
                <TableRow key={m.muzakki_id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedMuzakkiIds.has(m.muzakki_id)}
                      onCheckedChange={() => toggleSelectOne(m.muzakki_id)}
                      aria-label={`Pilih ${m.nama_kk}`}
                    />
                  </TableCell>
                  <TableCell className="font-medium">{m.nama_kk}</TableCell>
                  <TableCell>{animalBadge(m)}</TableCell>
                  <TableCell className="text-center">{m.targetCount}</TableCell>
                  <TableCell className="text-center">{m.currentCount}</TableCell>
                  <TableCell className="text-center">
                    {m.deficit === 0 ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600 mx-auto" />
                    ) : (
                      <span className="flex items-center justify-center gap-1 text-red-600 font-semibold">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {m.deficit}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {(
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setViewCouponsFor(m)}
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          Lihat Kupon
                        </Button>
                      )}
                      {m.deficit === 0 && (
                        <span className="text-xs text-muted-foreground">Lengkap</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <PaginationBar
        currentPage={safePage}
        totalPages={totalPages}
        totalCount={totalFiltered}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1) }}
        suffix={`${totalFilteredCoupons} kupon`}
      />

      <p className="text-xs text-muted-foreground">
        Target: Pengurban sapi = 5 kupon &middot; Pengurban kambing = 3 kupon
      </p>

      {/* Coupon list dialog for a muzakki */}
      <Dialog open={!!viewCouponsFor} onOpenChange={(open) => !open && setViewCouponsFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Kupon — {viewCouponsFor?.nama_kk}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {couponsLoading ? (
              <p className="text-center text-muted-foreground py-6">Memuat kupon...</p>
            ) : selectedMuzakkiCoupons.length === 0 ? (
              <p className="text-center text-muted-foreground py-6">Belum ada kupon</p>
            ) : (
              selectedMuzakkiCoupons.map((c, i) => (
                <div key={c.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Kupon {i + 1}</p>
                    <p className="font-mono text-sm font-medium">{c.coupon_number}</p>
                    <p className="text-xs text-muted-foreground capitalize">{c.status}</p>
                  </div>
                  <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setViewCoupon(c)}>
                    Lihat Kupon
                  </Button>{canCancel && c.status === 'active' && <Button size="sm" variant="outline" onClick={() => { cancelRequest.current = crypto.randomUUID(); setCancelReason(''); setCancelTarget(c) }}>Batalkan</Button>}</div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!cancelTarget} onOpenChange={open => { if (!open) setCancelTarget(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Batalkan kupon pengurban?</AlertDialogTitle><AlertDialogDescription>Kupon {cancelTarget?.coupon_number} akan dibatalkan. Kupon yang sudah ditebus tidak dapat dibatalkan.</AlertDialogDescription></AlertDialogHeader>
        <label className="block text-sm">Alasan pembatalan<Input value={cancelReason} onChange={event => { setCancelReason(event.target.value); cancelRequest.current = crypto.randomUUID() }} /></label>
        <AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction disabled={!cancelReason.trim() || cancelMutation.isPending} onClick={event => { event.preventDefault(); void confirmCancel() }}>Batalkan kupon</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent></AlertDialog>

      <CouponDetailDialog
        open={!!viewCoupon}
        onOpenChange={(open) => !open && setViewCoupon(null)}
        coupon={viewCoupon}
        recipientName={viewCoupon?.document_identity?.identity_name ?? 'Identitas belum ditinjau'}
        eventName={eventName}
      />

      {/* Floating selection action bar */}
      {selectedMuzakkiIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-full border bg-background px-5 py-3 shadow-lg text-sm">
          <span className="font-medium">
            {selectedMuzakkiIds.size} pengurban · {selectedCouponCount} kupon
          </span>
          <Button size="sm" onClick={handleBulkDownload} disabled={bulkDownloading}>
            <Download className="h-3.5 w-3.5 mr-1.5" />
            {bulkDownloading
              ? bulkItems.length > 0
                ? `${bulkProgress.done}/${bulkProgress.total}`
                : 'Memuat...'
              : 'Download Kupon'}
          </Button>
          <Button type="button" variant="ghost" size="icon"
            onClick={() => setSelectedMuzakkiIds(new Set())}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Batal pilih"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {bulkDownloading && bulkItems.length > 0 && (
        <BulkCouponDownloader
          items={bulkItems}
          onProgress={(done, total) => setBulkProgress({ done, total })}
          onDone={({ saved, failed }) => {
            setBulkDownloading(false)
            setBulkItems([])
            setSelectedMuzakkiIds(new Set())
            if (failed) toast.warning(`${saved} kupon diunduh; ${failed} gagal atau perlu ditinjau.`)
            else toast.success(`${saved} kupon berhasil diunduh`)
          }}
        />
      )}
    </div>
  )
}
