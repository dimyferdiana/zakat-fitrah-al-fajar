import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { newZakatContext, type ZakatIntakeContextValue } from '@/lib/zakatIntakeContext'

export function ZakatIntakeContext({ value, onChange, compact = false }: { value: ZakatIntakeContextValue | null; onChange: (value: ZakatIntakeContextValue) => void; compact?: boolean }) {
  const [responsibleName, setResponsibleName] = useState('')
  const [names, setNames] = useState(value?.anggota.join('\n') ?? '')
  if (!value) return <div className="rounded-md border p-3 text-sm"><p>Data lama tidak memiliki konteks keluarga.</p><Button type="button" variant="outline" onClick={() => onChange(newZakatContext())}>Isi konteks zakat</Button></div>
  return <fieldset className="space-y-3 rounded-md border p-3"><legend className="px-1 text-sm font-semibold">Cakupan zakat fitrah</legend>
    <div className={compact ? "grid grid-cols-1 gap-3 sm:grid-cols-2" : "space-y-3"}><label className="block text-sm">Cakupan<Select value={value.cakupan} onValueChange={(cakupan: 'diri_sendiri' | 'keluarga') => { if (cakupan === 'diri_sendiri') setNames(''); onChange({ ...value, cakupan, jumlah_jiwa: cakupan === 'diri_sendiri' ? 1 : value.jumlah_jiwa, anggota: cakupan === 'diri_sendiri' ? [] : value.anggota }) }}><SelectTrigger aria-label="Cakupan zakat"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="diri_sendiri">Diri sendiri</SelectItem><SelectItem value="keluarga">Keluarga</SelectItem></SelectContent></Select></label>
    <label className="block text-sm">Jumlah jiwa<Input aria-label="Jumlah jiwa" selectZeroOnFocus type="number" min={1} max={10000} step={1} value={value.jumlah_jiwa || ''} disabled={value.cakupan === 'diri_sendiri'} onChange={event => onChange({ ...value, jumlah_jiwa: Number(event.target.value) })} /></label></div>
    <div className="space-y-1 text-sm"><p>Penanggung jawab: {value.penanggung_jawab_contact_id ? (responsibleName || `Kontak ${value.penanggung_jawab_contact_id}`) : 'sama dengan pembayar'}</p><div className="flex flex-wrap gap-2"><ContactPicker label="Pilih penanggung jawab" onSelect={contact => { setResponsibleName(contact.full_name); onChange({ ...value, penanggung_jawab_contact_id: contact.id }) }} />{value.penanggung_jawab_contact_id && <Button type="button" variant="ghost" onClick={() => { setResponsibleName(''); onChange({ ...value, penanggung_jawab_contact_id: null }) }}>Sama dengan pembayar</Button>}</div></div>
    {value.cakupan === 'keluarga' && <label className="block text-sm">Nama yang dicakup (opsional, satu nama per baris)<Textarea aria-label="Nama yang dicakup" value={names} onChange={event => { const text = event.target.value; setNames(text); onChange({ ...value, anggota: text.split('\n').map(name => name.trim()).filter(Boolean) }) }} /><span className="text-muted-foreground">Nama boleh belum lengkap; jumlah jiwa tetap menunjukkan seluruh cakupan.</span></label>}
  </fieldset>
}
