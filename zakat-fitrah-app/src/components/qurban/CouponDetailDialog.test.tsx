import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { QurbanCoupon } from '@/types/qurban'
import { CouponDetailDialog } from './CouponDetailDialog'

const { verify, thermal, share, imageExport, addImage, save } = vi.hoisted(() => ({ verify:vi.fn(), thermal:vi.fn(), share:vi.fn(), imageExport:vi.fn(), addImage:vi.fn(), save:vi.fn() }))
vi.mock('@/hooks/useQurbanCoupons', () => ({ assertCouponDocumentCurrent: verify }))
vi.mock('@/lib/thermalCouponPrint', () => ({ printThermalCoupon: thermal }))
vi.mock('@/lib/couponExport', () => ({ shareCouponImage: share, exportCouponImage: imageExport }))
vi.mock('jspdf', () => ({ jsPDF: class { addImage=addImage; save=save } }))
vi.mock('react-qr-code', () => ({ default: () => <svg /> }))
vi.mock('@/components/ui/dialog', () => ({ Dialog: ({children}:{children:React.ReactNode}) => <div>{children}</div>, DialogContent: ({children}:{children:React.ReactNode}) => <div>{children}</div>, DialogFooter: ({children}:{children:React.ReactNode}) => <div>{children}</div>, DialogHeader: ({children}:{children:React.ReactNode}) => <div>{children}</div>, DialogTitle: ({children}:{children:React.ReactNode}) => <h2>{children}</h2> }))
let root:Root, container:HTMLDivElement
const coupon = { id:'coupon-1',coupon_number:'K001',token:'token',status:'active',expires_at:'2099-01-01T00:00:00Z',recipient_type:'mustahik',qurban_share_id:null,document_identity:{id:'coupon-1',identity_name:'Nama Koreksi',identity_version:12,identity_action:'corrected',verified:true,fingerprint:'v1'} } as QurbanCoupon
beforeEach(() => { Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true}); vi.clearAllMocks(); verify.mockResolvedValue(undefined); share.mockResolvedValue(undefined); imageExport.mockResolvedValue({arrayBuffer:async()=>new Uint8Array([1,2]).buffer}); container=document.createElement('div'); document.body.append(container); root=createRoot(container) })
afterEach(async()=>{await act(async()=>root.unmount());container.remove()})
const click=async(label:string)=>{const button=[...container.querySelectorAll('button')].find(item=>item.textContent?.includes(label));expect(button).toBeDefined();await act(async()=>{button!.click();await Promise.resolve()})}
it('memakai nama dan versi koreksi yang sama untuk detail, thermal, gambar dan PDF',async()=>{
 await act(async()=>{root.render(<CouponDetailDialog open onOpenChange={()=>{}} coupon={coupon} recipientName="Nama Lama" eventName="Event Uji" />)})
 expect(container.textContent).toContain('Nama Koreksi');expect(container.textContent).toContain('Koreksi #12')
 await click('Cetak Termal');expect(thermal).toHaveBeenCalledWith(expect.objectContaining({rows:expect.arrayContaining([{label:'Nama',value:'Nama Koreksi'},{label:'Identitas',value:'Koreksi #12'}])}))
 await click('Bagikan Kupon');expect(share).toHaveBeenCalledTimes(1)
 await click('PDF');await act(async()=>{await vi.waitFor(()=>expect(addImage).toHaveBeenCalledTimes(1))});expect(save).toHaveBeenCalledWith('kupon-K001.pdf')
 expect(verify).toHaveBeenCalledTimes(3)
})
it('menonaktifkan cetak dan unduhan untuk identitas yang belum ditinjau',async()=>{
 const unresolved={...coupon,document_identity:{...coupon.document_identity!,verified:false,identity_name:null}}
 await act(async()=>{root.render(<CouponDetailDialog open onOpenChange={()=>{}} coupon={unresolved} recipientName="Nama Lama" eventName="Event Uji" />)})
 expect(container.textContent).toContain('Identitas belum ditinjau')
 for(const label of ['Cetak Termal','Bagikan Kupon','PDF']) expect([...container.querySelectorAll('button')].find(item=>item.textContent?.includes(label))?.disabled).toBe(true)
})
