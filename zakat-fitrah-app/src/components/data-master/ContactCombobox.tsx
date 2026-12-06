import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SearchableCombobox } from '@/components/common/SearchableCombobox'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { contactError, useContacts } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'

type Props = { label?: string; selectedLabel?: string; selectedId?: string | null; disabled?: boolean; onSelect: (contact: ContactSummary) => void; onClear?: () => void; onOpenChange?: (open: boolean) => void; onEditorOpenChange?: (open: boolean) => void }

export function ContactCombobox({ label = 'Kontak', selectedLabel, selectedId, disabled, onSelect, onClear, onOpenChange, onEditorOpenChange }: Props) {
  const [open, setOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => { const timer = window.setTimeout(() => setDebounced(search.trim()), 250); return () => window.clearTimeout(timer) }, [search])
  const contacts = useContacts(debounced, true, 1, open)
  const options = contacts.data?.data.slice(0, 5) ?? []
  const changeOpen = (next: boolean) => { setOpen(next); onOpenChange?.(next); if (next) setSearch('') }
  const loading = contacts.isLoading || contacts.isFetching || search.trim() !== debounced
  const status = loading ? <p className="px-2 py-3 text-sm text-muted-foreground">Memuat kontak...</p> : contacts.isError ? <div role="alert" className="px-2 py-2 text-sm">{contactError(contacts.error)} <Button type="button" variant="link" onClick={() => void contacts.refetch()}>Coba lagi</Button></div> : !options.length ? <p className="px-2 py-3 text-sm text-muted-foreground">Tidak ada kontak yang cocok.</p> : undefined
  return <div className="min-w-0 space-y-2"><SearchableCombobox label={label} selectedLabel={selectedLabel || 'Pilih kontak'} selectedId={selectedId} disabled={disabled} open={open} onOpenChange={changeOpen} search={search} onSearchChange={setSearch} searchLabel="Cari kontak" listLabel="Hasil pencarian kontak" placeholder="Ketik nama atau telepon..." loading={loading} status={status} options={options.map(item => ({ id: item.id, label: item.full_name, description: `${item.address || 'Alamat belum diisi'} · ${item.phone || 'Telepon belum diisi'}` }))} onSelect={id => { const item = options.find(option => option.id === id); if (item) onSelect(item) }} footer={<>{onClear && <Button type="button" variant="ghost" className="w-full justify-start" onClick={() => { onClear(); changeOpen(false) }}>Tanpa kontak</Button>}<Button type="button" variant="link" className="h-9 w-full justify-start px-2" onClick={() => { changeOpen(false); setMoreOpen(true) }}>Cari lebih banyak...</Button></>} />{moreOpen && <ContactPicker hideTrigger open initialSearch={search} onOpenChange={setMoreOpen} onEditorOpenChange={onEditorOpenChange} onSelect={onSelect} />}</div>
}
