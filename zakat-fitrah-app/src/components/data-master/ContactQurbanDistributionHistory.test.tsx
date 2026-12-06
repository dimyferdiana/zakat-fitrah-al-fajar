import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ContactQurbanDistributionHistory } from './ContactQurbanDistributionHistory'
vi.mock('@tanstack/react-query',()=>({useQuery:()=>({data:{rights_total:1,coupons_total:1,rights:[{id:'hak-1',event_name:'Qurban Uji',event_date:'2027-06-01',category:'mustahik',mustahik_id:'m1',default_quota:1,approved_quota:2,paid_share_ids:[],decision_note:'Diputuskan pengurus'}],coupons:[{id:'c1',event_name:'Qurban Uji',event_date:'2027-06-01',coupon_number:'K1',status:'redeemed',expires_at:'2099-01-01',redeemed_at:'2027-06-01',redeemed_by:'petugas',recipient_type:'mustahik',recipient_id:'m1',qurban_share_id:null,entitlement_id:'hak-1',mapping_status:'historical'}]},isLoading:false,isError:false})}))
vi.mock('@/hooks/useContacts',()=>({contactRpc:vi.fn(),contactError:(error:Error)=>error.message}))
it('menampilkan sumber hak, penebusan, dan membedakan riwayat sebelum koreksi',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});const element=document.createElement('div');document.body.append(element);const root=createRoot(element)
 try{await act(async()=>root.render(<ContactQurbanDistributionHistory id="contact"/>));expect(element.textContent).toContain('Kuota disetujui 2');expect(element.textContent).toContain('Ditebus');expect(element.textContent).toContain('Riwayat penerima sebelum koreksi');expect(element.textContent).toContain('Sumber mustahik: m1')}
 finally{await act(async()=>root.unmount());element.remove()}
})
