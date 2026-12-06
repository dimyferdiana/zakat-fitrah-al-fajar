import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Button } from '@/components/ui/button'
import { ContactCombobox } from '@/components/data-master/ContactCombobox'
import { contactError, contactRpc, useContactMutation } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'
import { supabase } from '@/lib/supabase'
import { isDefinitiveFailure } from '@/lib/requestFailure'
import { offlineStore } from '@/lib/offlineStore'

type Props = { value: string | undefined; onChange: (id: string | undefined) => void; disabled?: boolean; onBusyChange?: (busy: boolean) => void; allowClear?: boolean }
type Person = { id: string; nama_kk: string; alamat: string; no_telp: string | null; contact_id?: string | null }
type Bridge = { contact_id: string; muzakki_id: string }

export function MuzakkiCreatableCombobox({ value, onChange, disabled, onBusyChange, allowClear = true }: Props) {
  const [candidate, setCandidate] = useState<ContactSummary | null>(null)
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [open, setOpen] = useState(false)
  const request = useRef(crypto.randomUUID())
  const mutation = useContactMutation()
  const selected = useQuery({ queryKey: ['zakat-person-display', value], enabled: !!value, queryFn: async ({ signal }) => {
    if (import.meta.env.VITE_OFFLINE_MODE === 'true') return offlineStore.getMuzakkiById(value!) ?? null
    const { data, error } = await (supabase as unknown as SupabaseClient).from('muzakki').select('id,nama_kk,alamat,no_telp').eq('id', value).abortSignal(signal).maybeSingle()
    if (error) throw error
    return data as Person | null
  } })
  const selectedContact = useQuery({ queryKey: ['zakat-contact-for-person', value], enabled: !!value && open, queryFn: () => contactRpc<{ contact_id: string | null }>('zakat_contact_for_person_v1', { p_person: value }) })
  const connect = async (contact: ContactSummary, newRequest: boolean) => {
    if (newRequest) { request.current = crypto.randomUUID(); setCandidate(contact) }
    setError(''); onBusyChange?.(true)
    try {
      const result = await mutation.mutateAsync({ name: 'zakat_contact_person_v1', args: { p_request: request.current, p_contact: contact.id } }) as Bridge
      onChange(result.muzakki_id); setCandidate(null); setUncertain(false); onBusyChange?.(false); setOpen(false)
    } catch (cause) { setError(contactError(cause)); setUncertain(!isDefinitiveFailure(cause)); setOpen(false) }
  }
  const cancel = () => { setCandidate(null); setError(''); onBusyChange?.(false) }
  const current = selected.isLoading ? 'Memuat kontak...' : selected.isError ? 'Kontak tidak dapat dimuat' : selected.data?.nama_kk ?? (value ? 'Kontak tidak ditemukan' : 'Pilih kontak')
  return <div className="min-w-0 space-y-2">
    <ContactCombobox selectedLabel={current} selectedId={selectedContact.data?.contact_id} disabled={disabled || mutation.isPending || uncertain} onOpenChange={setOpen} onSelect={contact => { void connect(contact, true) }} onClear={allowClear && value ? () => onChange(undefined) : undefined} />
    {candidate && error && <div role="alert" className="rounded-md border p-2 text-sm"><p>{error}</p>{uncertain && <p>Hasil penghubungan belum diketahui. Coba lagi dengan kontak yang sama.</p>}<div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={() => void connect(candidate, false)}>Coba lagi</Button><Button type="button" variant="ghost" size="sm" disabled={uncertain} onClick={cancel}>Batal</Button></div></div>}
  </div>
}
