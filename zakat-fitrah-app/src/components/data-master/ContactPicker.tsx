import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ContactEditor } from '@/components/data-master/ContactEditor'
import { contactError, useContacts } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'

export function ContactPicker({ onSelect, label = 'Pilih Kontak', disabled = false, onOpenChange, onEditorOpenChange, open: controlledOpen, hideTrigger = false, initialSearch = '' }: { onSelect: (contact: ContactSummary) => void; label?: string; disabled?: boolean; onOpenChange?: (open: boolean) => void; onEditorOpenChange?: (open: boolean) => void; open?: boolean; hideTrigger?: boolean; initialSearch?: string }) {
  const [internalOpen, setOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState(initialSearch)
  const [page, setPage] = useState(1)
  const query = useContacts(search.trim(), true, page, open)
  const changeOpen = (value: boolean) => { setOpen(value); onOpenChange?.(value) }
  const changeAdding = (value: boolean) => { setAdding(value); onEditorOpenChange?.(value) }
  const select = (item: ContactSummary) => { onSelect(item); changeOpen(false); changeAdding(false) }
  return <>
    {!hideTrigger && <Button type="button" variant="outline" disabled={disabled} onClick={() => changeOpen(true)}>{label}</Button>}
    <Dialog open={open && !adding} onOpenChange={changeOpen}><DialogContent><DialogHeader><DialogTitle>Pilih Kontak</DialogTitle><DialogDescription>Cari individu aktif berdasarkan nama, telepon, atau ID. Alamat dan telepon membantu membedakan nama yang sama.{import.meta.env.VITE_OFFLINE_MODE === 'true' && ' Data demo hanya tersimpan selama halaman terbuka.'}</DialogDescription></DialogHeader>
      <label htmlFor="contact-picker-search" className="text-sm font-medium">Cari Kontak<Input id="contact-picker-search" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
      {query.isLoading ? <p>Memuat kontak...</p> : query.isError ? <p role="alert">{contactError(query.error)} <Button variant="link" onClick={() => void query.refetch()}>Coba lagi</Button></p> : <div className="space-y-2" aria-live="polite">{query.data?.data.length ? query.data.data.map(item => <Button key={item.id} type="button" variant="outline" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => select(item)}><span>{item.full_name}<br /><span className="text-xs font-normal">{item.address || 'Alamat belum diisi'} · {item.phone || 'Telepon belum diisi'} · {item.id}{!!item.family?.length && <> · Keluarga: {item.family.map(member => member.name).join(', ')}</>}</span></span></Button>) : <p>Tidak ada kontak yang cocok.</p>}</div>}
      <div className="flex flex-wrap items-center justify-between gap-2"><Button type="button" variant="outline" onClick={() => changeAdding(true)}>Tambah Kontak</Button><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button><span className="text-sm">Hal. {page}</span><Button type="button" variant="outline" size="sm" disabled={page * 20 >= (query.data?.total ?? 0)} onClick={() => setPage(page + 1)}>Berikutnya</Button></div></div>
    </DialogContent></Dialog>
    {adding && <ContactEditor onClose={() => changeAdding(false)} onChoose={select} onSaved={(_id, contact) => select(contact)} />}
  </>
}
