import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CloudUpload, X } from 'lucide-react'
import { useBlocker } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TabsContent } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { contactError, contactRpc, useContactCandidates, useContactMutation } from '@/hooks/useContacts'
import type { Contact, ContactSummary } from '@/hooks/useContacts'
import { isDefinitiveFailure } from '@/lib/requestFailure'

type FormState = { full_name: string; address: string; phone: string; rt: string; rw: string; nik: string; gender: string; birth_date: string; notes: string }
const initialForm = (contact?: Contact | null): FormState => ({ full_name: contact?.full_name ?? '', address: contact?.address ?? '', phone: contact?.phone ?? '', rt: contact?.rt ?? '', rw: contact?.rw ?? '', nik: contact?.nik ?? '', gender: contact?.gender ?? '', birth_date: contact?.birth_date ?? '', notes: contact?.notes ?? '' })
const fields: { key: keyof FormState; label: string; type?: string }[] = [
  { key: 'full_name', label: 'Nama lengkap' }, { key: 'address', label: 'Alamat' }, { key: 'phone', label: 'Telepon' },
  { key: 'rt', label: 'RT' }, { key: 'rw', label: 'RW' }, { key: 'nik', label: 'NIK' },
  { key: 'gender', label: 'Jenis kelamin' }, { key: 'birth_date', label: 'Tanggal lahir', type: 'date' }, { key: 'notes', label: 'Keterangan' },
]

export function ContactEditor({ contact, onClose, onSaved, onChoose, inline = false, externalDirty = false, onDirtyChange, onBusyChange, sectionTabs = false, activeSection, onReveal }: { contact?: Contact | null; onClose: () => void; onSaved: (id: string, contact: Contact) => void; onChoose?: (contact: ContactSummary) => void; inline?: boolean; externalDirty?: boolean; onDirtyChange?: (dirty: boolean) => void; onBusyChange?: (busy: boolean) => void; sectionTabs?: boolean; activeSection?: string; onReveal?: (section: string) => void }) {
  const [form, setForm] = useState(() => initialForm(contact))
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
  useEffect(() => { if (inline) setToolbar(document.getElementById('contact-editor-actions')) }, [inline])
  const original = useRef(initialForm(contact))
  const [reason, setReason] = useState('')
  const [version, setVersion] = useState(contact?.version ?? 0)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [latest, setLatest] = useState<Contact | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [loadingLatest, setLoadingLatest] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const firstInput = useRef<HTMLInputElement>(null)
  const nikInput = useRef<HTMLInputElement>(null)
  const reasonInput = useRef<HTMLInputElement>(null)
  const allowLeave = useRef(false)
  const request = useRef<{ signature: string; id: string } | null>(null)
  const mutation = useContactMutation()
  const candidates = useContactCandidates(form.full_name, !contact)
  const dirty = JSON.stringify(form) !== JSON.stringify(original.current) || !!reason
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange?.(mutation.isPending || uncertain) }, [mutation.isPending, uncertain, onBusyChange])
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (dirty || externalDirty) && !allowLeave.current && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))

  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty])

  const close = () => { if (mutation.isPending || uncertain) return; if (dirty) setConfirmClose(true); else onClose() }
  const save = async () => {
    setError(''); setFieldError('')
    if (!form.full_name.trim()) { setFieldError('Nama lengkap wajib diisi.'); onReveal?.('identitas'); requestAnimationFrame(() => firstInput.current?.focus()); return }
    if (form.nik && !/^\d{16}$/.test(form.nik)) { setFieldError('NIK harus terdiri dari 16 angka.'); onReveal?.('identitas'); requestAnimationFrame(() => nikInput.current?.focus()); return }
    if ((contact || (candidates.data?.length ?? 0) > 0) && !reason.trim()) { setFieldError(contact ? 'Alasan perubahan wajib diisi.' : 'Isi alasan membuat individu berbeda.'); if (sectionTabs && activeSection === 'keluarga') onReveal?.('identitas'); requestAnimationFrame(() => reasonInput.current?.focus()); return }
    if (!contact && (candidates.isLoading || candidates.isFetching)) { setError('Tunggu pemeriksaan nama selesai.'); return }
    if (!contact && candidates.isError) { setError('Pemeriksaan nama gagal. Coba lagi sebelum menyimpan.'); return }
    const data = Object.fromEntries(Object.entries(form).filter(([key, value]) => !contact || value !== original.current[key as keyof FormState]).map(([key, value]) => [key, value.trim() || null]))
    const payload = contact ? { p_id: contact.id, p_expected_version: version, p_data: data, p_reason: reason.trim() } : { p_data: data, p_distinct_reason: reason.trim() || null }
    const signature = JSON.stringify(payload)
    if (!request.current || request.current.signature !== signature) request.current = { signature, id: crypto.randomUUID() }
    try {
      const result = await mutation.mutateAsync({ name: contact ? 'contact_update_v1' : 'contact_create_v1', args: { p_request: request.current.id, ...payload } }) as Contact
      allowLeave.current = true
      onSaved(result.id, result)
    } catch (cause) {
      setUncertain(!isDefinitiveFailure(cause))
      setError(contactError(cause))
      if (cause instanceof Error && cause.message.includes('DUPLICATE_CANDIDATE')) void candidates.refetch()
      if (cause instanceof Error && (cause.message.includes('DUPLICATE_NIK') || cause.message.includes('contacts_nik_unique'))) nikInput.current?.focus()
      if (cause instanceof Error && cause.message.includes('VERSION_CONFLICT')) {
        setLoadingLatest(true)
        try { setLatest(await contactRpc<Contact>('contact_get_v1', { p_id: contact!.id })) } catch { /* Input remains available for retry. */ } finally { setLoadingLatest(false) }
      }
    }
  }

  const renderField = (field: typeof fields[number]) => <label key={field.key} className={`block min-w-0 space-y-1 text-sm font-medium ${inline && ['full_name', 'address', 'notes'].includes(field.key) ? 'sm:col-span-2' : ''}`} htmlFor={`contact-${field.key}`}>{field.label}{field.key === 'full_name' ? ' *' : ''}
            {field.key === 'gender' ? <Select value={form.gender || 'none'} onValueChange={value => { setForm({ ...form, gender: value === 'none' ? '' : value }); setFieldError('') }}><SelectTrigger id="contact-gender"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Belum diisi</SelectItem>{form.gender && !['laki-laki', 'perempuan'].includes(form.gender) && <SelectItem value={form.gender} disabled>{form.gender} (data lama)</SelectItem>}<SelectItem value="laki-laki">Pria</SelectItem><SelectItem value="perempuan">Wanita</SelectItem></SelectContent></Select> : <Input id={`contact-${field.key}`} type={field.type ?? 'text'} ref={field.key === 'full_name' ? firstInput : field.key === 'nik' ? nikInput : undefined} maxLength={field.key === 'full_name' ? 200 : field.key === 'nik' ? 16 : undefined} value={form[field.key]} onChange={event => { setForm({ ...form, [field.key]: event.target.value }); setFieldError('') }} aria-invalid={!!fieldError && (field.key === 'full_name' && !form.full_name.trim() || field.key === 'nik' && !!form.nik && !/^\d{16}$/.test(form.nik))} />}
          </label>

  const content = <form hidden={sectionTabs && activeSection === 'keluarga'} id={inline ? 'contact-editor-form' : undefined} className="space-y-3" onSubmit={event => { event.preventDefault(); void save() }}>
          <fieldset disabled={uncertain || mutation.isPending} className="space-y-3">
          {inline ? <div className="space-y-7">{[
            { id: 'identitas', title: 'Identitas', keys: ['full_name', 'nik', 'gender', 'birth_date'] },
            { id: 'alamat', title: 'Kontak dan alamat', keys: ['phone', 'address', 'rt', 'rw'] },
            { id: 'tambahan', title: 'Informasi tambahan', keys: ['notes'] },
          ].map(group => { const content = <section className="space-y-3">{!sectionTabs && <h3 className="text-sm font-semibold">{group.title}</h3>}<div className="grid min-w-0 gap-4 sm:grid-cols-2">{group.keys.map(key => fields.find(field => field.key === key)!).map(renderField)}</div></section>; return sectionTabs ? <TabsContent key={group.id} value={group.id} forceMount hidden={activeSection !== group.id} className="mt-0">{content}</TabsContent> : <div key={group.id}>{content}</div> })}</div> : fields.map(renderField)}
          {!contact && form.full_name.trim() && <div className="space-y-2 rounded-md border p-3 text-sm" aria-live="polite">
            <strong>Pemeriksaan nama sama</strong>
            {candidates.isFetching ? <p>Memeriksa nama...</p> : candidates.isError ? <p>Gagal memeriksa nama. <Button type="button" variant="link" onClick={() => void candidates.refetch()}>Coba lagi</Button></p> : candidates.data?.length ? <><p>Pilih kontak yang sudah ada, atau buat individu berbeda dengan alasan.</p>{candidates.data.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"><span>{item.full_name} · {item.address || 'Alamat belum diisi'} · {item.phone || 'Telepon belum diisi'} · {item.id} · {item.active ? 'Aktif' : 'Nonaktif'}</span>{onChoose && item.active && <Button type="button" variant="outline" size="sm" onClick={() => { allowLeave.current = true; onChoose(item) }}>Gunakan</Button>}</div>)}</> : <p>Tidak ditemukan nama yang sama.</p>}
          </div>}
          {((!!contact && (!inline || dirty)) || !!candidates.data?.length) && <label className="block text-sm font-medium" htmlFor="contact-reason">{contact ? 'Alasan perubahan *' : 'Alasan individu berbeda *'}<Input id="contact-reason" ref={reasonInput} value={reason} onChange={event => setReason(event.target.value)} /></label>}
          </fieldset>
          {uncertain && <p role="alert">Hasil penyimpanan Kontak belum diketahui. Coba lagi untuk menggunakan permintaan yang sama.</p>}
          {fieldError && <p role="alert" className="text-sm text-destructive">{fieldError}</p>}
          {error && <div role="alert" className="space-y-2 text-sm text-destructive"><p>{error}</p>{loadingLatest && <p>Memuat data terbaru...</p>}{latest && <div className="rounded-md border p-2 text-foreground"><p>Data terbaru (versi {latest.version}):</p><dl className="grid gap-1">{fields.map(field => <div key={field.key}><dt className="inline font-medium">{field.label}: </dt><dd className="inline break-all">{latest[field.key] || "Belum diisi"}</dd></div>)}</dl><p>Input Anda tetap tersimpan di formulir.</p><p>Hanya kolom yang Anda ubah akan disimpan.</p><Button type="button" variant="outline" size="sm" onClick={() => { setVersion(latest.version); setLatest(null); setError('Tinjau input Anda lalu simpan kembali.') }}>Gunakan versi terbaru untuk meninjau</Button></div>}</div>}
          {!inline && <DialogFooter><Button type="button" variant="outline" onClick={close} disabled={mutation.isPending || uncertain}>Batal</Button><Button type="submit" disabled={mutation.isPending || (!contact && candidates.isFetching)}>{mutation.isPending ? 'Menyimpan...' : uncertain ? 'Coba lagi' : 'Simpan'}</Button></DialogFooter>}
        </form>
  return <>
    {inline ? <>{toolbar && createPortal(<span className={`inline-flex ${dirty ? '' : 'invisible'}`} aria-hidden={!dirty}><Button type="submit" form="contact-editor-form" variant="ghost" size="icon" className="h-5 w-7" tabIndex={dirty ? 0 : -1} aria-label="Simpan perubahan" title="Simpan perubahan" onClick={() => { if (sectionTabs && activeSection === 'keluarga') onReveal?.('identitas') }} disabled={mutation.isPending}><CloudUpload className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" className="h-5 w-7" tabIndex={dirty ? 0 : -1} aria-label="Batalkan perubahan" title="Batalkan perubahan" disabled={mutation.isPending || uncertain} onClick={() => { setForm(original.current); setReason(''); setError(''); setFieldError(''); setLatest(null); }}><X className="h-4 w-4" /></Button></span>, toolbar)}{content}</> : <Dialog open onOpenChange={open => { if (!open) close() }}><DialogContent><DialogHeader><DialogTitle>{contact ? 'Ubah Kontak' : 'Tambah Kontak'}</DialogTitle><DialogDescription>Kontak mewakili satu individu. Nama lengkap wajib diisi; data lain dapat dilengkapi nanti.</DialogDescription></DialogHeader>{content}</DialogContent></Dialog>}
    <AlertDialog open={confirmClose || blocker.state === 'blocked'} onOpenChange={open => { setConfirmClose(open); if (!open && !allowLeave.current && blocker.state === 'blocked') blocker.reset() }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Buang perubahan?</AlertDialogTitle><AlertDialogDescription>Perubahan yang belum disimpan akan hilang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan mengedit</AlertDialogCancel><AlertDialogAction onClick={() => { allowLeave.current = true; if (blocker.state === 'blocked') blocker.proceed(); else onClose() }}>Buang perubahan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>
}
