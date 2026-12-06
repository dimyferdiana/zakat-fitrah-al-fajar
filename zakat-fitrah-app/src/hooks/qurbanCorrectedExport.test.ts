import { expect, it, vi } from 'vitest'
import { fetchMuzakkiDistributionCouponsForIds } from './useQurbanCoupons'

const { data } = vi.hoisted(() => ({ data: {
  shares:[{id:'s1',event_id:'event',muzakki_id:'m-old',contact_id:'contact-old'},{id:'s2',event_id:'event',muzakki_id:'m-new',contact_id:'contact-new'}],
  coupons:[{id:'c1',event_id:'event',recipient_type:'muzakki',recipient_id:'m-old',contact_id:'contact-new',qurban_share_id:null,status:'active'}],
} }))
vi.mock('@/hooks/useContacts',()=>({contactRpc:async(_name:string,args:{p_ids:string[]})=>args.p_ids.map(id=>({id,identity_name:'Nama Koreksi',identity_version:7,identity_action:'corrected',verified:true,fingerprint:'v1'}))}))
vi.mock('@/lib/supabase',()=>({supabase:{from:(table:string)=>{
 let rows=[...(table==='qurban_shares'?data.shares:data.coupons)] as Record<string,unknown>[]
 const query={select:()=>query,eq:(key:string,value:unknown)=>{rows=rows.filter(row=>row[key]===value);return query},in:(key:string,values:unknown[])=>{rows=rows.filter(row=>values.includes(row[key]));return query},is:(key:string,value:unknown)=>{rows=rows.filter(row=>row[key]===value);return query},order:()=>query,range:async(start:number,end:number)=>({data:rows.slice(start,end+1),error:null})}
 return query
}}}))
it('menemukan kupon hasil koreksi melalui Kontak baru, bukan ID sumber lama',async()=>{
 const corrected=await fetchMuzakkiDistributionCouponsForIds('event',['m-new'])
 const previous=await fetchMuzakkiDistributionCouponsForIds('event',['m-old'])
 expect(corrected).toHaveLength(1)
 expect(corrected[0].document_identity?.identity_name).toBe('Nama Koreksi')
 expect(previous).toHaveLength(0)
})
