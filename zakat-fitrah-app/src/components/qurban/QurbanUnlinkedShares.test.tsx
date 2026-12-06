import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { QurbanUnlinkedShares } from './QurbanUnlinkedShares'

const { rpc }=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock('@/lib/auth',()=>({useAuth:()=>({user:{id:'petugas-uji'}})}))
vi.mock('@/hooks/useContacts',()=>({contactRpc:rpc}))
vi.mock('@/components/data-master/ContactPicker',()=>({ContactPicker:({onSelect}:{onSelect:(v:unknown)=>void})=><button type="button" onClick={()=>onSelect({id:'kontak-1',full_name:'Sumber Uji'})}>Pilih Kontak terverifikasi</button>}))
let root:Root, container:HTMLDivElement
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});sessionStorage.clear();rpc.mockReset();container=document.createElement('div');document.body.append(container);root=createRoot(container)})
afterEach(async()=>{await act(async()=>root.unmount());container.remove()})
it('menampilkan share tanpa registrasi dan mengulang permintaan peninjauan yang sama',async()=>{
 const share={id:'share-1',version:'v1',muzakki_id:'sumber-1',source_name:'Sumber Uji',source_kind:'individu',source_verified:true,source_active:true,mapping_status:'linked',mapped_contact_id:'kontak-1',animal_number:'SAPI-1',animal_kind:'sapi',event_name:'Qurban Uji',slot:2,nominal:1000000,payment_status:'lunas',registration_id:null,participant_id:null}
 let attempts=0
 rpc.mockImplementation(async (name:string)=>{if(name==='qurban_unlinked_shares_v1')return {total:1,data:[share]};if(name==='qurban_link_unlinked_share_v1'){attempts++;if(attempts===1)throw new Error('Jaringan terputus');return {share_id:'share-1'}};throw new Error('RPC tidak dikenal')})
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
 await act(async()=>{root.render(<QueryClientProvider client={client}><QurbanUnlinkedShares /></QueryClientProvider>)})
 await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30))})
 expect(container.textContent).toContain('belum ada referensi peserta registrasi lama')
 const click=async(label:string)=>{const button=[...container.querySelectorAll('button')].find(b=>b.textContent===label);expect(button).toBeDefined();await act(async()=>button!.click())}
 await click('Pilih Kontak terverifikasi')
 const input=container.querySelector('input')!;const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!
 await act(async()=>{setter.call(input,'Sumber sudah diverifikasi');input.dispatchEvent(new Event('input',{bubbles:true}))})
 await click('Hubungkan share');expect(container.textContent).toContain('Hasil belum pasti')
 await click('Coba lagi')
 const calls=rpc.mock.calls.filter(call=>call[0]==='qurban_link_unlinked_share_v1');expect(calls).toHaveLength(2);expect(calls[0][1]).toEqual(calls[1][1]);expect(calls[0][1]).toMatchObject({p_share:'share-1',p_expected:'v1',p_contact:'kontak-1'})
})
