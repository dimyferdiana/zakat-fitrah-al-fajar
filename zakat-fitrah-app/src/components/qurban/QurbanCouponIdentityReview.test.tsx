import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QurbanCouponIdentityReview } from './QurbanCouponIdentityReview'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/hooks/useContacts', () => ({ contactRpc: rpc }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'actor-1' } }) }))
vi.mock('@/components/data-master/ContactPicker', () => ({ ContactPicker: () => null }))
let root: Root, container: HTMLDivElement
beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); sessionStorage.clear(); rpc.mockReset(); container=document.createElement('div'); document.body.append(container); root=createRoot(container) })
afterEach(async () => { await act(async () => root.unmount()); container.remove() })
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) }) }
const click = async (label: string) => {
  let button: HTMLButtonElement | undefined
  for (let i = 0; i < 50 && !button; i++) {
    button = [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label)
    if (!button) await settle()
  }
  expect(button).toBeDefined()
  await act(async () => { button!.click() })
}
it('memperlihatkan pratinjau lalu mengulangi koreksi yang belum pasti dengan permintaan yang sama', async () => {
  let attempts=0
  rpc.mockImplementation(async (name:string) => {
    if (name==='qurban_coupon_review_queue_v1') return { total:1, data:[{ id:'coupon-1',coupon_number:'K001',token:'token-1',recipient_type:'mustahik',recipient_id:'m-1',qurban_share_id:null,entitlement_id:null,contact_id:null,current_contact_name:null,source_name:'Aminah',status:'redeemed',redeemed_at:null,redeemed_by:null,identity_versions:0 }] }
    if (name==='qurban_recipient_selection_v1') return { total:1, data:[{ id:'hak-1',contact_id:'contact-1',full_name:'Aminah',address:'Jalan Satu',approved_quota:2 }] }
    if (name==='qurban_coupon_identity_preview_v1') return { version:'v1',number:'K001',status:'redeemed',old_contact_id:null,old_name:null,target_name:'Aminah',target_contact_id:'contact-1',target_quota:2,target_used:1,known_source:true,share_id:null }
    if (name==='qurban_coupon_identity_history_v1') return []
    if (name==='qurban_coupon_documents_v1') return [{ identity_name:null, verified:false }]
    if (name==='qurban_coupon_identity_apply_v1') { attempts++; if(attempts===1) throw new Error('Jaringan terputus'); return { id:'coupon-1' } }
    throw new Error('RPC tidak dikenal')
  })
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  await act(async()=>{root.render(<QueryClientProvider client={client}><QurbanCouponIdentityReview eventId="event-1" /></QueryClientProvider>)})
  await settle(); await click('Aminah · Jalan Satu · kuota 2'); await settle()
  expect(container.textContent).toContain('Pratinjau dampak')
  const reason=[...container.querySelectorAll('input')].find(input=>input.parentElement?.textContent?.includes('Alasan peninjauan'))!
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!
  await act(async()=>{setter.call(reason,'Sumber diverifikasi');reason.dispatchEvent(new Event('input',{bubbles:true}))})
  await click('Simpan koreksi')
  expect(container.textContent).toContain('Hasil belum pasti')
  expect(sessionStorage.length).toBe(1)
  await click('Coba lagi dengan permintaan yang sama')
  const calls=rpc.mock.calls.filter(call=>call[0]==='qurban_coupon_identity_apply_v1')
  expect(calls).toHaveLength(2); expect(calls[0][1]).toEqual(calls[1][1])
  expect(calls[0][1]).toMatchObject({p_coupon:'coupon-1',p_target_contact:'contact-1',p_target_entitlement:'hak-1',p_expected:'v1',p_reason:'Sumber diverifikasi'})
  expect(sessionStorage.length).toBe(0)
})
