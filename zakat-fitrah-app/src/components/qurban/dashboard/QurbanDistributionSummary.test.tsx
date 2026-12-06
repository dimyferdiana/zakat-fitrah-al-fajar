import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { QurbanDistributionSummary } from './QurbanDistributionSummary'
vi.mock('@tanstack/react-query',()=>({useQuery:()=>({data:{authorized_individuals:2,rights_count:3,approved_quota:8,issued_individuals:1,distribution_issued:5,distribution_active:3,distribution_expired:0,distribution_redeemed:1,distribution_cancelled:1,unmapped_distribution:1,share_proofs:1,share_redeemed_review:0},isLoading:false,isError:false})}))
vi.mock('@/hooks/useContacts',()=>({contactRpc:vi.fn()}))
it('menampilkan individu unik, kuota, status kupon, dan share secara terpisah',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});const element=document.createElement('div');document.body.append(element);const root=createRoot(element)
 try{await act(async()=>root.render(<QurbanDistributionSummary eventId="event"/>));expect(element.textContent).toContain('2 individu memiliki hak');expect(element.textContent).toContain('8 kupon disetujui');expect(element.textContent).toContain('1 ditebus');expect(element.textContent).toContain('1 bukti share dicatat terpisah')}
 finally{await act(async()=>root.unmount());element.remove()}
})
