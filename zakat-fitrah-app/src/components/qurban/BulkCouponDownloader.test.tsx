import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { QurbanCoupon } from '@/types/qurban'
import { BulkCouponDownloader } from './BulkCouponDownloader'

const { verify, imageExport, addFile } = vi.hoisted(() => ({ verify:vi.fn(), imageExport:vi.fn(), addFile:vi.fn() }))
vi.mock('@/hooks/useQurbanCoupons', () => ({ assertCouponDocumentCurrent:verify }))
vi.mock('@/lib/couponExport', () => ({ exportCouponImage:imageExport }))
vi.mock('jszip', () => ({ default:class { file=addFile; generateAsync=async()=>new Blob(['zip']) } }))
vi.mock('@/components/qurban/CouponShareImage', () => ({ CouponShareImage:({recipientName}:{recipientName:string})=><div>{recipientName}</div> }))
let root:Root, container:HTMLDivElement
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});vi.clearAllMocks();imageExport.mockResolvedValue(new Blob(['img']));vi.stubGlobal('URL',{...URL,createObjectURL:vi.fn(()=> 'blob:test'),revokeObjectURL:vi.fn()});vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});container=document.createElement('div');document.body.append(container);root=createRoot(container)})
afterEach(async()=>{await act(async()=>root.unmount());container.remove();vi.restoreAllMocks();vi.unstubAllGlobals()})
it('memakai identitas terverifikasi dan melaporkan kupon yang berubah atau gagal',async()=>{
 const identity=(id:string,name:string)=>({id,identity_name:name,identity_version:1,identity_action:'corrected',verified:true,fingerprint:'v1'})
 const coupons=[{id:'c1',coupon_number:'001',document_identity:identity('c1','Nama Koreksi')},{id:'c2',coupon_number:'002',document_identity:identity('c2','Nama Kedua')}] as QurbanCoupon[]
 verify.mockImplementation(async(c:QurbanCoupon)=>{if(c.id==='c2')throw new Error('Data berubah')})
 const done=vi.fn()
 await act(async()=>{root.render(<BulkCouponDownloader items={coupons.map(coupon=>({coupon,recipientName:'Nama Lama',eventName:'Event'}))} onProgress={()=>{}} onDone={done} />)})
 await act(async()=>{await vi.waitFor(()=>expect(done).toHaveBeenCalledWith({saved:1,failed:1}))})
 expect(container.textContent).toContain('Nama Koreksi');expect(container.textContent).not.toContain('Nama Lama')
 expect(addFile).toHaveBeenCalledTimes(1);expect(addFile.mock.calls[0][0]).toContain('c1')
})
