import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { QurbanCoupon } from '@/types/qurban'
import { CouponShareImage } from './CouponShareImage'
vi.mock('react-qr-code', () => ({ default: () => <svg aria-label="kode kupon" /> }))
it('menyajikan versi koreksi dan membedakan kupon distribusi dari bukti share', () => {
 const base={id:'c1',token:'token',coupon_number:'K001',recipient_type:'muzakki',qurban_share_id:null,status:'active',expires_at:'2099-01-01T00:00:00Z',document_identity:{id:'c1',identity_name:'Nama Koreksi',identity_version:7,identity_action:'corrected',verified:true,fingerprint:'v1'}} as QurbanCoupon
 const render=(coupon:QurbanCoupon)=>renderToStaticMarkup(<CouponShareImage coupon={coupon} recipientName="Nama Koreksi" eventName="Event Uji" />)
 const distribution=render(base)
 expect(distribution).toContain('Kupon Distribusi Daging Qurban');expect(distribution).toContain('Nama Koreksi');expect(distribution).toContain('Koreksi #7')
 expect(render({...base,qurban_share_id:'share-1'})).toContain('Bukti Kepesertaan Qurban')
})
