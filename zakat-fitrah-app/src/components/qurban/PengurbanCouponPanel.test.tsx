import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PengurbanCouponPanel } from './PengurbanCouponPanel'

const { cancel } = vi.hoisted(() => ({ cancel: vi.fn() }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ hasRole: () => true }) }))
vi.mock('@/hooks/useQurbanCoupons', () => ({
  useQurbanMuzakkiDistributionStatus: () => ({ data: [{ muzakki_id: 'm-1', nama_kk: 'Budi', no_telp: null, hasSapi: true, hasKambing: false, targetCount: 5, currentCount: 1, deficit: 4 }] }),
  useMuzakkiDistributionCoupons: () => ({ data: [{ id: 'coupon-1', coupon_number: 'C001', status: 'active' }] }),
  useQurbanCouponCounts: () => ({ data: { redeemed: 0, total: 1 } }),
  useCancelCoupon: () => ({ mutateAsync: cancel, isPending: false }),
  fetchMuzakkiDistributionCouponsForIds: vi.fn(),
}))
vi.mock('@/components/qurban/CouponDetailDialog', () => ({ CouponDetailDialog: () => null }))
vi.mock('@/components/qurban/BulkCouponDownloader', () => ({ BulkCouponDownloader: () => null }))
vi.mock('@/components/ui/dialog', () => ({ Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <div>{children}</div> : null, DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2> }))
vi.mock('@/components/ui/alert-dialog', () => ({ AlertDialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <div>{children}</div> : null, AlertDialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, AlertDialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, AlertDialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>, AlertDialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>, AlertDialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, AlertDialogCancel: ({ children }: { children: React.ReactNode }) => <button>{children}</button>, AlertDialogAction: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props}>{children}</button> }))

let root: Root, container: HTMLDivElement
beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); cancel.mockReset(); cancel.mockResolvedValue({}); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(async () => { await act(async () => root.unmount()); container.remove() })
it('membatalkan kupon pengurban melalui server dengan alasan', async () => {
  await act(async () => { root.render(<PengurbanCouponPanel eventId="event-1" eventName="Qurban" />) })
  const click = async (label: string) => { const button = [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label); expect(button).toBeDefined(); await act(async () => { button!.click() }) }
  await click('Lihat Kupon')
  await click('Batalkan')
  const reason = [...container.querySelectorAll('input')].find(input => input.parentElement?.textContent?.includes('Alasan pembatalan'))!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => { setter.call(reason, 'Salah penerima'); reason.dispatchEvent(new Event('input', { bubbles: true })) })
  await click('Batalkan kupon')
  expect(cancel).toHaveBeenCalledWith(expect.objectContaining({ couponId: 'coupon-1', eventId: 'event-1', reason: 'Salah penerima', requestId: expect.any(String) }))
})
