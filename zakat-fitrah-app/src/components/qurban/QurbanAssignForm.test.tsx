import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { QurbanAssignForm } from './QurbanAssignForm'
import type { QurbanAnimal } from '@/types/qurban'

const { assign } = vi.hoisted(() => ({ assign: vi.fn() }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'petugas-uji' } }) }))
vi.mock('@/components/data-master/ContactPicker', () => ({ ContactPicker: ({ label, onSelect }: { label:string; onSelect:(value:unknown)=>void }) => <button type="button" onClick={()=>onSelect({id:'kontak-uji',full_name:'Nama Sama',address:'Alamat Uji',phone:null})}>{label}</button> }))
vi.mock('@/hooks/useQurbanShares', () => ({ useAssignQurbanShare: () => ({ mutateAsync:assign, isPending:false }), useAvailableAnimalSlots: () => ({ data:[], isLoading:false, refetch:vi.fn() }) }))
const animal:QurbanAnimal={id:'animal',event_id:'event',jenis:'sapi',sumber_hewan:'beli',nomor:'SAP-1',berat_kg:null,harga:7000000,biaya_perawatan:null,foto_url:null,catatan:null,created_by:null,created_at:'',updated_at:''}
let root:Root,container:HTMLDivElement
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});sessionStorage.clear();assign.mockReset();container=document.createElement('div');document.body.append(container);root=createRoot(container)})
afterEach(async()=>{await act(async()=>root.unmount());container.remove()})
it('memulihkan permintaan yang hasilnya belum pasti tanpa membuat share baru',async()=>{
 const done=vi.fn(); assign.mockRejectedValueOnce(new Error('koneksi terputus')).mockResolvedValueOnce({id:'share'})
 await act(async()=>root.render(<QurbanAssignForm animal={animal} slot={3} suggestedNominal={1000000} onDone={done} />))
 const click=async(label:string)=>{const button=[...container.querySelectorAll('button')].find(b=>b.textContent===label);expect(button).toBeDefined();await act(async()=>button!.click())}
 await click('Pilih Peserta Qurban'); await click('Simpan peserta')
 expect(container.textContent).toContain('Hasil penyimpanan belum pasti');expect(sessionStorage.getItem('qurban:assign:petugas-uji')).not.toBeNull()
 await click('Coba lagi');expect(assign).toHaveBeenCalledTimes(2);expect(assign.mock.calls[0][0]).toEqual(assign.mock.calls[1][0]);expect(assign.mock.calls[0][0]).toMatchObject({contact_id:'kontak-uji',animal_id:'animal',event_id:'event',urutan:3,nominal:1000000})
 expect(done).toHaveBeenCalledTimes(1);expect(sessionStorage.length).toBe(0)
})
it('memulihkan peserta saat slot gagal lalu memilih slot lain',async()=>{
 assign.mockRejectedValueOnce(Object.assign(new Error('QURBAN_SLOT_CONFLICT'),{code:'23505'}))
 await act(async()=>root.render(<QurbanAssignForm animal={animal} slot={3} suggestedNominal={1000000} onDone={()=>{}} />))
 const click=async(label:string)=>{const button=[...container.querySelectorAll('button')].find(b=>b.textContent===label);expect(button).toBeDefined();await act(async()=>button!.click())}
 await click('Pilih Peserta Qurban');await click('Simpan peserta');expect(container.textContent).toContain('Slot sudah terisi')
 await act(async()=>root.unmount());root=createRoot(container)
 await act(async()=>root.render(<QurbanAssignForm animal={animal} slot={4} suggestedNominal={1000000} onDone={()=>{}} />))
 expect(container.textContent).toContain('Nama Sama');expect(container.textContent).toContain('Alamat Uji')
})
