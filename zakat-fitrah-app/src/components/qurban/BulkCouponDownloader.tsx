import { useEffect, useRef } from 'react'
import JSZip from 'jszip'
import { exportCouponImage } from '@/lib/couponExport'
import { CouponShareImage } from '@/components/qurban/CouponShareImage'
import type { QurbanCoupon } from '@/types/qurban'
import { assertCouponDocumentCurrent } from '@/hooks/useQurbanCoupons'

export interface BulkDownloadItem {
  coupon: QurbanCoupon
  recipientName: string
  eventName: string
}

interface BulkCouponDownloaderProps {
  items: BulkDownloadItem[]
  onProgress: (done: number, total: number) => void
  onDone: (result: { saved: number; failed: number }) => void
}

export function BulkCouponDownloader({ items, onProgress, onDone }: BulkCouponDownloaderProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current || !containerRef.current || items.length === 0) return
    started.current = true

    const container = containerRef.current

    async function run() {
      const zip = new JSZip()
      const cards = container.querySelectorAll<HTMLDivElement>('[data-coupon-card]')
      const arr = Array.from(cards)
      let saved = 0

      for (let i = 0; i < arr.length; i++) {
        try {
          await assertCouponDocumentCurrent(items[i].coupon)
          const blob = await exportCouponImage(arr[i])
          const safeNumber = items[i].coupon.coupon_number.replace(/[^a-zA-Z0-9_-]/g, '_')
          zip.file(`kupon-${safeNumber}-${items[i].coupon.id}.png`, blob)
          saved++
        } catch {
          // skip failed coupon, continue
        }
        onProgress(i + 1, arr.length)
      }

      if (saved === 0) { onDone({ saved, failed: arr.length }); return }
      try {
        const zipBlob = await zip.generateAsync({ type: 'blob' })
        const eventName = items[0]?.eventName ?? 'kupon'
        const safeName = eventName.replace(/[^a-zA-Z0-9-_]/g, '_')
        const url = URL.createObjectURL(zipBlob)
        const a = document.createElement('a')
        a.href = url
        a.download = `kupon-${safeName}.zip`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        onDone({ saved, failed: arr.length-saved })
      } catch {
        onDone({ saved: 0, failed: arr.length })
      }
    }

    run()
  }, [items, onDone, onProgress])

  return (
    <div
      ref={containerRef}
      aria-hidden
      style={{
        position: 'fixed',
        left: '-9999px',
        top: 0,
        zIndex: -1,
        pointerEvents: 'none',
      }}
    >
      {items.map((item) => (
        <div key={item.coupon.id} data-coupon-card>
          <CouponShareImage
            coupon={item.coupon}
            recipientName={item.coupon.document_identity?.identity_name ?? 'Identitas belum ditinjau'}
            eventName={item.eventName}
          />
        </div>
      ))}
    </div>
  )
}
