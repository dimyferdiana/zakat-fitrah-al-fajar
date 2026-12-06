import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ContactQurbanHistory } from './ContactQurbanHistory'

vi.mock('@tanstack/react-query',()=>({useQuery:()=>({data:{total:1,shares:[{id:'share',event_name:'Event Uji',event_date:'2026-06-01',animal_kind:'sapi',animal_number:'S-1',slot:1,nominal:1000000,payment_status:'lunas',identity_snapshot:null,source_name:'Nama sumber',registration_id:'reg',participant_id:'part',source_person_id:'lama',coupons:[{id:'kupon',number:'NO-1',status:'active',expires_at:'2000-01-01',redeemed_at:null}]}]},isLoading:false,isError:false})}))
vi.mock('@/hooks/useContacts',()=>({contactRpc:vi.fn(),contactError:(e:Error)=>e.message}))
it('menampilkan sumber dan menandai kupon yang telah kedaluwarsa',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});const element=document.createElement('div');document.body.append(element);const root=createRoot(element)
 try {await act(async()=>root.render(<ContactQurbanHistory id="contact"/>));expect(element.textContent).toContain('Kedaluwarsa');expect(element.textContent).toContain('Nama sumber');expect(element.textContent).toContain('Registrasi: reg');expect(element.textContent).toContain('Identitas saat pencatatan tidak tersedia')} finally {await act(async()=>root.unmount());element.remove()}
})
