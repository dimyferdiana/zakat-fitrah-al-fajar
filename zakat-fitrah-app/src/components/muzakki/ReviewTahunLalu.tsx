import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { offlineStore } from '@/lib/offlineStore'
import { useMuzakkiYear } from '@/hooks/useMuzakkiYear'
import { contactError, contactRpc, useContactMutation } from '@/hooks/useContacts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Person = { id: string; nama_kk: string; alamat: string; no_telp: string | null }
export function ReviewTahunLalu({ open, onOpenChange, previousId, previousLabel, onOpenContact }: { open: boolean; onOpenChange: (open: boolean) => void; previousId?: string; previousLabel?: string; onOpenContact: (person: Person) => void }) {
  const mutation = useContactMutation()
  const requests = useRef<Record<string, string>>({})
  const [results, setResults] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const year = useMuzakkiYear(open && previousId ? [previousId] : [])
  const people = useQuery({ queryKey: ['muzakki-previous-people', previousId, year.data], enabled: open && !!previousId && !!year.data,
    queryFn: async (): Promise<Person[]> => {
      const ids = year.data ?? []
      if (!ids.length) return []
      if (import.meta.env.VITE_OFFLINE_MODE === 'true') return offlineStore.getMuzakkiAll().filter(person => ids.includes(person.id))
      const client = supabase as unknown as SupabaseClient
      const result: Person[] = []
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await client.from('muzakki').select('id,nama_kk,alamat,no_telp').in('id', ids.slice(i, i + 100)).order('nama_kk')
        if (error) throw error
        result.push(...(data as Person[]))
      }
      return result.sort((a, b) => a.nama_kk.localeCompare(b.nama_kk))
    },
  })
  const reuse = async (person: Person) => {
    setBusy(person.id)
    try {
      const mapping = await contactRpc<{ contact_id: string | null }>('zakat_contact_for_person_v1', { p_person: person.id })
      if (!mapping.contact_id) { setResults(old => ({ ...old, [person.id]: 'Data lama belum terhubung. Buka Kontak untuk meninjau identitas terlebih dahulu.' })); return }
      requests.current[person.id] ??= crypto.randomUUID()
      await mutation.mutateAsync({ name: 'zakat_register_muzakki_v1', args: { p_request: requests.current[person.id], p_contact: mapping.contact_id } })
      setResults(old => ({ ...old, [person.id]: 'Kontak siap digunakan kembali sebagai Muzakki.' }))
    } catch (error) { setResults(old => ({ ...old, [person.id]: contactError(error) })) }
    finally { setBusy(null) }
  }
  return <Dialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value) }}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Tinjau Muzakki Tahun Lalu</DialogTitle><DialogDescription>{previousLabel ? `Muzakki dengan transaksi zakat fitrah pada ${previousLabel}.` : 'Tahun zakat sebelumnya tidak tersedia.'} Gunakan kembali Kontak tanpa membuat pembayaran baru.</DialogDescription></DialogHeader>
    {previousId && (year.isLoading || people.isLoading) ? <p>Memuat data...</p> : year.isError || people.isError ? <div role="alert"><p>Data tahun lalu belum dapat dimuat.</p><Button variant="outline" onClick={() => { void year.refetch(); void people.refetch() }}>Coba lagi</Button></div> : previousId && !people.data?.length ? <p>{year.data?.length ? 'Data identitas belum dapat ditampilkan. Tinjau data lama terlebih dahulu.' : 'Tidak ada transaksi zakat fitrah pada tahun sebelumnya.'}</p> : <div className="space-y-2">{people.data?.map(person => <div key={person.id} className="space-y-2 rounded-md border p-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{person.nama_kk}</p><p className="text-sm text-muted-foreground">{person.alamat || 'Alamat belum diisi'}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={!!busy} onClick={() => { onOpenChange(false); onOpenContact(person) }}>Buka Kontak</Button><Button size="sm" disabled={!!busy} onClick={() => void reuse(person)}>{busy === person.id ? 'Memproses...' : 'Gunakan kembali'}</Button></div></div>{results[person.id] && <p className="text-sm" role="status">{results[person.id]}</p>}</div>)}</div>}
  </DialogContent></Dialog>
}
