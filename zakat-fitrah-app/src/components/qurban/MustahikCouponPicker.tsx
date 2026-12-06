import { useState, useMemo } from 'react'
import { format, addDays } from 'date-fns'
import { id } from 'date-fns/locale'
import { CalendarIcon, Search } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import { useMustahikList, useKategoriMustahik } from '@/hooks/useMustahik'
import { useGenerateMustahikCoupons } from '@/hooks/useQurbanCoupons'
import { supabase } from '@/lib/supabase'

interface MustahikCouponPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  eventId: string
  eventName: string
  /** ISO date string from the event — used to default expiry to event date + 1 day */
  eventTanggal?: string
}

export function MustahikCouponPicker({
  open,
  onOpenChange,
  eventId,
  eventName,
  eventTanggal,
}: MustahikCouponPickerProps) {
  const [search, setSearch] = useState('')
  const [kategoriFilter, setKategoriFilter] = useState<string>('all')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [expiryDate, setExpiryDate] = useState<Date | undefined>(() => {
    if (eventTanggal) return addDays(new Date(eventTanggal), 1)
    return undefined
  })
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [duplicateCount, setDuplicateCount] = useState(0)
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false)

  const { data: kategoriData } = useKategoriMustahik()
  // Mustahik are candidates; inclusion here does not by itself establish a Qurban entitlement.
  const { data: mustahikData, isLoading, isError } = useMustahikList({
    status: 'aktif',
    page,
    limit: 50,
    search: search || undefined,
    kategori_id: kategoriFilter !== 'all' ? kategoriFilter : undefined,
  })

  const generateMutation = useGenerateMustahikCoupons()

  const mustahikList = useMemo(() => mustahikData?.data ?? [], [mustahikData])

  const activeMustahik = useMemo(() => mustahikList.filter((m) => m.is_active), [mustahikList])

  const allSelected = activeMustahik.length > 0 && activeMustahik.every((m) => selectedIds.has(m.id))
  const someSelected = activeMustahik.some((m) => selectedIds.has(m.id))

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      for (const person of activeMustahik) {
        if (checked) next.add(person.id)
        else next.delete(person.id)
      }
      return next
    })
  }

  const handleToggle = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const doGenerate = async () => {
    if (!expiryDate) return
    try {
      await generateMutation.mutateAsync({
        eventId,
        mustahikIds: Array.from(selectedIds),
        expiresAt: expiryDate.toISOString(),
      })
      onOpenChange(false)
      setSelectedIds(new Set())
    } catch {
      // Error toast handled in hook
    }
  }

  const handleGenerate = async () => {
    if (!expiryDate) {
      toast.error('Pilih tanggal berlaku terlebih dahulu')
      return
    }
    if (selectedIds.size === 0) {
      toast.error('Pilih minimal satu penerima')
      return
    }

    // Check how many existing active/redeemed coupons the selected people already have
    const ids = Array.from(selectedIds)
    const { count, error } = await supabase
      .from('qurban_coupons')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .eq('recipient_type', 'mustahik')
      .in('recipient_id', ids)
      .in('status', ['active', 'redeemed'])

    if (error) {
      toast.error('Gagal memeriksa kupon yang sudah ada. Silakan coba lagi.')
      return
    }

    setDuplicateCount(count ?? 0)
    setDuplicateDialogOpen(true)
  }

  const handleClose = () => {
    onOpenChange(false)
    setSelectedIds(new Set())
    setSearch('')
    setKategoriFilter('all')
    setPage(1)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Tambah Peserta Distribusi — {eventName}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4 flex-1 overflow-hidden">
            {/* Filter row */}
            <div className="flex gap-3">
              <Select value={kategoriFilter} onValueChange={(value) => { setKategoriFilter(value); setPage(1) }}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Semua Kategori" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kategori</SelectItem>
                  {(kategoriData || []).map((k) => (
                    <SelectItem key={k.id} value={k.id}>
                      {k.nama}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cari nama..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Select all + count */}
            <div className="flex items-center gap-3">
              <Checkbox
                checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                onCheckedChange={(checked) => handleSelectAll(checked === true)}
                id="select-all"
              />
              <label htmlFor="select-all" className="text-sm cursor-pointer select-none">
                Pilih semua pada halaman ini
              </label>
              <span className="text-sm text-muted-foreground ml-auto">
                {selectedIds.size} dipilih · {mustahikData?.totalCount ?? 0} hasil
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page === 1 || isLoading} onClick={() => setPage((current) => current - 1)}>Sebelumnya</Button>
              <span className="text-sm">Halaman {page} dari {Math.max(1, Math.ceil((mustahikData?.totalCount ?? 0) / 50))}</span>
              <Button type="button" variant="outline" size="sm" disabled={isLoading || page * 50 >= (mustahikData?.totalCount ?? 0)} onClick={() => setPage((current) => current + 1)}>Berikutnya</Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Kegiatan: {eventName} · Kategori hak: mustahik · {selectedIds.size} orang, {selectedIds.size} kupon
            </p>

            {/* Recipient list */}
            <div className="overflow-y-auto border rounded-md" style={{ maxHeight: '40vh' }}>
              {isLoading ? (
                <div className="p-4 text-sm text-muted-foreground text-center">Memuat data...</div>
              ) : isError ? (
                <div role="alert" className="p-4 text-sm text-destructive text-center">Gagal memuat penerima. Periksa koneksi dan coba lagi.</div>
              ) : activeMustahik.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground text-center">Tidak ada data</div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 sticky top-0">
                    <tr>
                      <th className="w-10 p-3"></th>
                      <th className="p-3 text-left font-medium">Nama</th>
                      <th className="p-3 text-left font-medium">Kategori</th>
                      <th className="p-3 text-right font-medium">Anggota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeMustahik.map((m) => (
                      <tr key={m.id} className="border-t hover:bg-muted/30">
                        <td className="p-3">
                          <Checkbox
                            aria-label={`Pilih ${m.nama}`}
                            checked={selectedIds.has(m.id)}
                            onCheckedChange={(checked) => handleToggle(m.id, checked === true)}
                          />
                        </td>
                        <td className="p-3">{m.nama}</td>
                        <td className="p-3 text-muted-foreground">
                          {m.kategori_mustahik?.nama ?? '-'}
                        </td>
                        <td className="p-3 text-right">{m.jumlah_anggota}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Expiry date picker */}
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium min-w-[120px]">Berlaku Hingga *</span>
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-[220px] justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {expiryDate
                      ? format(expiryDate, 'dd MMMM yyyy', { locale: id })
                      : 'Pilih tanggal...'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={expiryDate}
                    onSelect={(date) => {
                      setExpiryDate(date)
                      setCalendarOpen(false)
                    }}
                    disabled={(date) => date < new Date()}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <DialogFooter className="gap-2 mt-4">
            <Button variant="outline" onClick={handleClose} disabled={generateMutation.isPending}>
              Batalkan
            </Button>
            <Button
              onClick={handleGenerate}
              disabled={selectedIds.size === 0 || !expiryDate || generateMutation.isPending}
            >
              {generateMutation.isPending
                ? 'Membuat...'
                : `Generate ${selectedIds.size > 0 ? selectedIds.size : ''} Kupon`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Duplicate coupon warning */}
      <AlertDialog open={duplicateDialogOpen} onOpenChange={setDuplicateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tinjau penerbitan — {eventName}</AlertDialogTitle>
            <AlertDialogDescription>
              Kategori: mustahik. {selectedIds.size} individu dipilih dan {selectedIds.size} kupon akan dibuat.
              {duplicateCount > 0 && ` Penerima terpilih sudah memiliki ${duplicateCount} kupon aktif atau ditebus.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDuplicateDialogOpen(false)}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setDuplicateDialogOpen(false)
                await doGenerate()
              }}
            >
              Lanjutkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default MustahikCouponPicker
