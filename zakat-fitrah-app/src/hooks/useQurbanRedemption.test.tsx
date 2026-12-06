import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { assertCouponDocumentCurrent, attachCouponDocumentIdentities, redeemErrorMessage, useRedeemCouponByToken, useRedeemCouponManually } from './useQurbanCoupons'
import type { QurbanCoupon } from '@/types/qurban'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/hooks/useContacts', () => ({ contactRpc: rpc }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
function TestControls() {
  const scan = useRedeemCouponByToken()
  const manual = useRedeemCouponManually()
  return <><button onClick={() => scan.mutate({ token: 'token-1', expectedEventId: 'event-1' })}>Scan</button><button onClick={() => manual.mutate({ couponId: 'coupon-1', eventId: 'event-2' })}>Manual</button></>
}
let root: Root, container: HTMLDivElement
beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); rpc.mockReset(); rpc.mockResolvedValue({ status: 'redeemed' }); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(async () => { await act(async () => root.unmount()); container.remove() })
it('mengirim token atau ID manual dengan event yang dipilih ke RPC yang sama', async () => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={client}><TestControls /></QueryClientProvider>) })
  const buttons = container.querySelectorAll('button')
  await act(async () => { buttons[0].click(); await Promise.resolve() })
  await act(async () => { buttons[1].click(); await Promise.resolve() })
  expect(rpc).toHaveBeenCalledWith('qurban_redeem_coupon_v1', { p_event: 'event-1', p_token: 'token-1', p_coupon: null })
  expect(rpc).toHaveBeenCalledWith('qurban_redeem_coupon_v1', { p_event: 'event-2', p_token: null, p_coupon: 'coupon-1' })
})
it('menjelaskan penolakan penebusan dari server', () => {
  expect(redeemErrorMessage(new Error('ALREADY_REDEEMED'))).toContain('sudah pernah ditebus')
  expect(redeemErrorMessage(new Error('WRONG_EVENT'))).toContain('kegiatan')
  expect(redeemErrorMessage(new Error('SHARE_COUPON_REVIEW_REQUIRED'))).toContain('ditinjau')
})
it('menolak ekspor jika identitas belum ditinjau atau sudah berubah', async () => {
  const identity = { id: 'coupon-1', identity_name: 'Nama Koreksi', identity_version: 3, identity_action: 'corrected', verified: true, fingerprint: 'v1' }
  const coupon = { id: 'coupon-1', document_identity: identity } as QurbanCoupon
  rpc.mockResolvedValueOnce([identity])
  await expect(assertCouponDocumentCurrent(coupon)).resolves.toBeUndefined()
  rpc.mockResolvedValueOnce([{ ...identity, fingerprint: 'v2' }])
  await expect(assertCouponDocumentCurrent(coupon)).rejects.toThrow('telah berubah')
  rpc.mockResolvedValueOnce([{ ...identity, verified: false, identity_name: null }])
  await expect(assertCouponDocumentCurrent(coupon)).rejects.toThrow('belum ditinjau')
})
it('memuat identitas dokumen untuk lebih dari seratus kupon', async () => {
  const coupons = Array.from({ length: 105 }, (_, i) => ({ id: `coupon-${i}` }) as QurbanCoupon)
  rpc.mockImplementation(async (_name: string, args: { p_ids: string[] }) => args.p_ids.map(id => ({ id, verified: true, identity_name: id, identity_version: null, identity_action: 'issued', fingerprint: id })))
  const result = await attachCouponDocumentIdentities(coupons)
  expect(result).toHaveLength(105)
  expect(result[104].document_identity?.identity_name).toBe('coupon-104')
  expect(rpc).toHaveBeenCalledTimes(2)
})
