import { useState, useRef } from 'react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import QRCode from 'react-qr-code'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Download, Printer, Share2 } from 'lucide-react'
import type { QurbanCoupon } from '@/types/qurban'
import { CouponShareImage } from '@/components/qurban/CouponShareImage'
import { exportCouponImage, shareCouponImage } from '@/lib/couponExport'
import { printThermalCoupon } from '@/lib/thermalCouponPrint'
import { assertCouponDocumentCurrent } from '@/hooks/useQurbanCoupons'

interface CouponDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  coupon: QurbanCoupon | null
  recipientName: string
  eventName: string
  // For muzakki coupons:
  animalInfo?: string
  nominal?: number
  // For mustahik coupons:
  distribusiDate?: string
}

function StatusBadge({ status, expiresAt }: { status: QurbanCoupon['status']; expiresAt: string }) {
  const isExpired = status === 'active' && new Date(expiresAt) < new Date()

  if (isExpired) {
    return <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100">Kedaluwarsa</Badge>
  }

  switch (status) {
    case 'active':
      return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Aktif</Badge>
    case 'redeemed':
      return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">Sudah Ditebus</Badge>
    case 'cancelled':
      return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Dibatalkan</Badge>
    default:
      return <Badge variant="secondary">{status}</Badge>
  }
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between items-start py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm text-muted-foreground min-w-[160px]">{label}</span>
      <span className="text-sm font-medium text-right flex-1">{children}</span>
    </div>
  )
}

export function CouponDetailDialog({
  open,
  onOpenChange,
  coupon,
  eventName,
  animalInfo,
  nominal,
  distribusiDate,
}: CouponDetailDialogProps) {
  const shareImageRef = useRef<HTMLDivElement>(null)
  const qrWrapperRef = useRef<HTMLDivElement>(null)
  const [isSharing, setIsSharing] = useState(false)

  if (!coupon) return null

  const recipientName = coupon.document_identity?.identity_name ?? 'Identitas belum ditinjau'
  const canExport = !!coupon.document_identity?.verified
  const safeCouponNumber = coupon.coupon_number.replace(/[^a-zA-Z0-9_-]/g, '_')
  const identityLabel = coupon.document_identity?.identity_version ? `${coupon.document_identity.identity_action === 'mapped' ? 'Pemetaan' : 'Koreksi'} #${coupon.document_identity.identity_version}` : 'Identitas penerbitan'

  const isExpired = coupon.status === 'active' && new Date(coupon.expires_at) < new Date()

  const formatDate = (dateStr: string) =>
    format(new Date(dateStr), 'dd MMMM yyyy, HH:mm', { locale: id })

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount)

  const handleShare = async () => {
    if (!shareImageRef.current || !coupon) return
    setIsSharing(true)
    try {
      await assertCouponDocumentCurrent(coupon)
      await shareCouponImage(
        shareImageRef.current.firstElementChild as HTMLElement,
        `kupon-${safeCouponNumber}.png`
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal membagikan kupon')
    } finally {
      setIsSharing(false)
    }
  }

  const handlePrintThermal = async () => {
    if (!coupon || !qrWrapperRef.current) return
    try { await assertCouponDocumentCurrent(coupon) } catch (error) { toast.error(error instanceof Error ? error.message : 'Gagal memeriksa kupon'); return }
    const svgEl = qrWrapperRef.current.querySelector('svg')
    if (!svgEl) return

    const rows = [
      { label: 'Nama', value: recipientName },
      { label: 'Event', value: eventName },
      { label: 'Identitas', value: identityLabel },
      { label: 'Status', value: coupon.status },
    ]
    if (animalInfo) rows.push({ label: 'Hewan', value: animalInfo })
    if (nominal) rows.push({ label: 'Nominal', value: `Rp ${nominal.toLocaleString('id-ID')}` })
    if (distribusiDate)
      rows.push({ label: 'Distribusi', value: format(new Date(distribusiDate), 'dd/MM/yyyy', { locale: id }) })
    rows.push({ label: 'Berlaku', value: format(new Date(coupon.expires_at), 'dd/MM/yyyy', { locale: id }) })

    printThermalCoupon({
      qrSvgElement: svgEl as SVGElement,
      couponNumber: coupon.coupon_number,
      couponType: coupon.recipient_type as 'muzakki' | 'mustahik',
      isShareProof: !!coupon.qurban_share_id,
      mosqueName: 'Masjid Al-Fajar',
      rows,
    })
  }

  const handlePdf = async () => {
    if (!shareImageRef.current) return
    setIsSharing(true)
    try {
      await assertCouponDocumentCurrent(coupon)
      const blob = await exportCouponImage(shareImageRef.current.firstElementChild as HTMLElement)
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF({ unit: 'mm', format: [100, 140] })
      pdf.addImage(new Uint8Array(await blob.arrayBuffer()), 'PNG', 0, 0, 100, 140)
      pdf.save(`kupon-${safeCouponNumber}.pdf`)
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Gagal mengunduh PDF') }
    finally { setIsSharing(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Detail Kupon</DialogTitle>
        </DialogHeader>

        <div className="space-y-1">
          {/* Status */}
          <div className="flex items-center gap-2 mb-4">
            <span className="text-sm text-muted-foreground">Status:</span>
            <StatusBadge status={coupon.status} expiresAt={coupon.expires_at} />
          </div>

          {/* Info rows */}
          <InfoRow label="No. Kupon">
            <span className="font-mono">{coupon.coupon_number}</span>
          </InfoRow>

          <InfoRow label="Nama Penerima">{recipientName}</InfoRow>
          <InfoRow label="Versi Identitas">{identityLabel}</InfoRow>
          {!canExport && <p role="alert" className="text-sm text-destructive">Identitas belum ditinjau. Tinjau pemetaan kupon sebelum mencetak atau mengunduh.</p>}

          <InfoRow label="Event">{eventName}</InfoRow>

          {/* Muzakki-specific */}
          {animalInfo && (
            <InfoRow label="Hewan & Slot">{animalInfo}</InfoRow>
          )}
          {nominal !== undefined && (
            <InfoRow label="Nominal">{formatCurrency(nominal)}</InfoRow>
          )}

          {/* Mustahik-specific */}
          {distribusiDate && (
            <InfoRow label="Tanggal Distribusi">
              {format(new Date(distribusiDate), 'dd MMMM yyyy', { locale: id })}
            </InfoRow>
          )}

          {/* Expiry */}
          <InfoRow label="Berlaku Hingga">
            <span className={isExpired ? 'text-red-600' : ''}>
              {formatDate(coupon.expires_at)}
            </span>
          </InfoRow>

          {/* Redemption time */}
          {coupon.redeemed_at && (
            <InfoRow label="Waktu Redemption">{formatDate(coupon.redeemed_at)}</InfoRow>
          )}
        </div>

        {/* QR Code */}
        <div className="flex justify-center py-4">
          <div ref={qrWrapperRef} className="p-3 bg-white border rounded-lg shadow-sm">
            <QRCode value={coupon.token} size={200} />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => void handlePrintThermal()} disabled={!canExport || isSharing}>
            <Printer className="h-4 w-4 mr-2" />
            Cetak Termal
          </Button>
          <Button variant="outline" onClick={() => void handlePdf()} disabled={!canExport || isSharing}><Download className="h-4 w-4 mr-2" />PDF</Button>
          <Button variant="outline" onClick={handleShare} disabled={!canExport || isSharing}>
            <Share2 className="h-4 w-4 mr-2" />
            {isSharing ? 'Memproses...' : 'Bagikan Kupon'}
          </Button>
          <Button onClick={() => onOpenChange(false)}>Tutup</Button>
        </DialogFooter>
      </DialogContent>

      {/* Off-screen coupon image for html2canvas capture */}
      <div
        ref={shareImageRef}
        style={{ position: 'absolute', left: '-9999px', top: '-9999px', zIndex: -1 }}
        aria-hidden="true"
      >
        <CouponShareImage
          coupon={coupon}
          recipientName={recipientName}
          eventName={eventName}
          animalInfo={animalInfo}
          nominal={nominal}
          distribusiDate={distribusiDate}
        />
      </div>
    </Dialog>
  )
}

export default CouponDetailDialog
