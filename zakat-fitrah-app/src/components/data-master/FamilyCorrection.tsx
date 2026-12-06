import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { contactError, contactRpc } from '@/hooks/useContacts'
import type { ContactImpact, ContactSummary } from '@/hooks/useContacts'

type Impact={id:string;name:string;impact:ContactImpact;documents:number;source_ids:string[];transaction_refs:{total:number;examples:{id:string;kind:string}[]}}
type Preview={version:string;old_contact:Impact;new_contact:Impact;already_exists:boolean;note:string}
export function FamilyCorrection({relationId,replaceId,onDone}:{relationId:string;replaceId:string;onDone:()=>void}) {
 const cache=useQueryClient();const [target,setTarget]=useState<ContactSummary|null>(null);const [reason,setReason]=useState('');const [error,setError]=useState('');const request=useRef(crypto.randomUUID())
 const query=useQuery({queryKey:['family-correction',relationId,replaceId,target?.id],enabled:!!target,queryFn:()=>contactRpc<Preview>('contact_family_correction_preview_v1',{p_relation:relationId,p_replace:replaceId,p_target:target!.id})})
 const mutation=useMutation({mutationFn:()=>contactRpc('contact_family_correct_v1',{p_request:request.current,p_relation:relationId,p_replace:replaceId,p_target:target!.id,p_expected:query.data!.version,p_reason:reason.trim()}),onSuccess:async()=>{await cache.invalidateQueries({queryKey:['contacts']});onDone()},onError:e=>{setError(contactError(e));void query.refetch()}})
 const show=(item:Impact)=><div className="rounded border p-2"><strong>{item.name}</strong><p className="break-all">ID: {item.id} · Sumber: {item.source_ids.join(', ') || 'Tidak ada'}</p><p>Keluarga: {item.impact.family} · Akun: {item.impact.linked_accounts} · Mustahik: {item.impact.mustahik} · Transaksi: {item.transaction_refs.total} · Qurban: {item.impact.qurban_shares} · Nasabah: {item.impact.loan_customers} · Versi dokumen: {item.documents}</p>{item.transaction_refs.examples.length>0&&<details><summary>Referensi transaksi (maksimal 30)</summary><ul>{item.transaction_refs.examples.map(ref=><li key={`${ref.kind}:${ref.id}`} className="break-all">{ref.kind} · {ref.id}</li>)}</ul></details>}</div>
 return <div className="space-y-3 text-sm"><p>Pilih orang yang seharusnya terhubung sebagai anggota keluarga.</p><ContactPicker disabled={mutation.isPending} onSelect={item=>{setTarget(item);setError('');request.current=crypto.randomUUID()}} />{target&&<p className="break-all">Dipilih: {target.full_name} · {target.id}</p>}
 {query.isFetching&&<p>Memeriksa dampak...</p>}{query.isError&&<p role="alert">{contactError(query.error)} <Button variant="link" onClick={()=>void query.refetch()}>Coba lagi</Button></p>}
 {query.data&&!query.isFetching&&<><p className="font-semibold">Dampak sebelum koreksi</p>{show(query.data.old_contact)}{show(query.data.new_contact)}<p>{query.data.note}</p>{query.data.already_exists&&<p role="alert">Hubungan yang sama sudah tercatat.</p>}<label htmlFor="family-correction-reason">Alasan koreksi *</label><Input id="family-correction-reason" value={reason} onChange={event=>{setReason(event.target.value);request.current=crypto.randomUUID()}} disabled={mutation.isPending}/><Button disabled={!reason.trim()||mutation.isPending||query.data.already_exists} onClick={()=>mutation.mutate()}>Konfirmasi koreksi</Button></>}{error&&<p role="alert">{error}</p>}</div>
}
