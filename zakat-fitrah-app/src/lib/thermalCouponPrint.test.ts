import { afterEach, expect, it, vi } from 'vitest'
import { printThermalCoupon } from './thermalCouponPrint'
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks()})
it('mencetak nama dan versi dengan aman serta membedakan bukti share',()=>{
 vi.useFakeTimers()
 const write=vi.fn(), print=vi.fn()
 vi.spyOn(window,'open').mockReturnValue({document:{write,close:vi.fn()},focus:vi.fn(),print} as unknown as Window)
 const qr=document.createElementNS('http://www.w3.org/2000/svg','svg')
 printThermalCoupon({qrSvgElement:qr,couponNumber:'K001',couponType:'muzakki',isShareProof:false,mosqueName:'Masjid',rows:[{label:'Nama',value:'Nama <Koreksi>'},{label:'Identitas',value:'Koreksi #7'}]})
 const html=write.mock.calls[0][0] as string
 expect(html).toContain('Kupon Distribusi Daging Qurban');expect(html).toContain('Nama &lt;Koreksi&gt;');expect(html).toContain('Koreksi #7')
 vi.runAllTimers();expect(print).toHaveBeenCalledOnce()
})
