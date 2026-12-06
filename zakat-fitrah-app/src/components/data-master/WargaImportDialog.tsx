import { useEffect, useRef, useState } from 'react'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { useQueryClient } from '@tanstack/react-query'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { contactError, contactRpc } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'
import { useAuth } from '@/lib/auth'
import { isDefinitiveFailure } from '@/lib/requestFailure'
const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true'

type Decision = 'defer' | 'create' | string
type ImportArgs = { p_batch: string; p_row: string; p_decision: 'create' | 'use'; p_contact: string | null; p_data: Record<string, string | null> | null; p_reason: string | null }
type Row = { id: string; name: string; address: string; phone: string; nik: string; rt: string; rw: string; gender: string; birthDate: string; notes: string; error?: string; candidates?: ContactSummary[]; candidateError?: string; decision: Decision; reason: string; createdId?: string; result?: string; done?: boolean; pending?: ImportArgs }
const field = (raw: Record<string, unknown>, ...keys: string[]) => { for (const key of keys) if (raw[key] !== undefined && raw[key] !== null && String(raw[key]).trim()) return String(raw[key]).trim(); return '' }
function parseRow(raw: Record<string, unknown>): Row {
  const name = field(raw, 'nama_kk', 'Nama KK', 'nama'), address = field(raw, 'alamat', 'Alamat'), nik = field(raw, 'nik', 'NIK'), gender = field(raw, 'jenis_kelamin', 'Jenis Kelamin').toLowerCase(), birthDate = field(raw, 'tanggal_lahir', 'Tanggal Lahir')
  const validDate = !birthDate || (/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(birthDate) && !Number.isNaN(Date.parse(birthDate)) && new Date(birthDate).toISOString().slice(0, 10) === birthDate)
  const error = !name ? 'Nama wajib diisi.' : name.length > 200 ? 'Nama maksimal 200 karakter.' : nik && !/^\d{16}$/.test(nik) ? 'NIK harus 16 digit; pastikan disimpan sebagai teks.' : gender && !['laki-laki', 'perempuan', 'l', 'p'].includes(gender) ? 'Jenis kelamin tidak valid.' : !validDate ? 'Tanggal lahir harus valid dengan format YYYY-MM-DD.' : undefined
  return { id: crypto.randomUUID(), name, address, nik, gender, phone: field(raw, 'no_telp', 'No Telp', 'no_hp'), rt: field(raw, 'rt', 'RT'), rw: field(raw, 'rw', 'RW'), birthDate, notes: field(raw, 'keterangan', 'Keterangan'), error, decision: 'defer', reason: '' }
}
export function WargaImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user } = useAuth(); const key = `contact-import-pending:${user?.id ?? 'unknown'}`
  const [saved] = useState(() => { if (!user?.id || OFFLINE_MODE) return null; try { const data = JSON.parse(sessionStorage.getItem(key) ?? 'null'); return Array.isArray(data?.rows) && data?.requests ? data as { rows: Row[]; batch?: string; requests: Record<string, { create: string; bridge: string; contact?: string }> } : null } catch { return null } })
  const [rows, setRows] = useState<Row[]>(saved?.rows ?? []); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [confirmReset, setConfirmReset] = useState(false)
  const requests = useRef<Record<string, { create: string; bridge: string; contact?: string }>>(saved?.requests ?? {}); const batch = useRef<string | null>(saved ? saved.batch ?? null : null); const cache = useQueryClient()
  useEffect(() => { if (!user?.id || OFFLINE_MODE) return; try { if (rows.length) sessionStorage.setItem(key, JSON.stringify({ rows, batch: batch.current, requests: requests.current })); else sessionStorage.removeItem(key) } catch { /* Saving a row checks storage before sending. */ } }, [key, rows, user?.id])
  const update = (id: string, changes: Partial<Row>) => setRows(current => current.map(row => row.id === id ? { ...row, ...changes } : row))
  const loadCandidates = async (row: Row) => {
    try { const candidates = await contactRpc<ContactSummary[]>('contact_candidates_v1', { p_name: row.name }); setRows(current => current.map(item => { if (item.id !== row.id) return item; const selected = item.candidates?.find(candidate => candidate.id === item.decision); return { ...item, candidates: selected && !candidates.some(candidate => candidate.id === selected.id) ? [...candidates, selected] : candidates, candidateError: '' } })) }
    catch (error) { update(row.id, { candidateError: contactError(error) }) }
  }
  const load = async (file: File) => {
    setBusy(true); setMessage('')
    try {
      const extension = file.name.split('.').pop()?.toLowerCase(); let input: Record<string, unknown>[]
      if (extension === 'csv') { const result = Papa.parse<Record<string, unknown>>(await file.text(), { header: true, skipEmptyLines: true }); if (result.errors.length) throw new Error('CSV tidak dapat dibaca. Periksa format file.'); input = result.data }
      else if (extension === 'xlsx' || extension === 'xls') { const book = XLSX.read(await file.arrayBuffer(), { type: 'array' }); const sheet = book.Sheets[book.SheetNames[0]]; if (!sheet) throw new Error('Lembar kerja kosong.'); input = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false }) }
      else throw new Error('Gunakan file CSV atau Excel.')
      if (input.length > 100) throw new Error('Maksimal 100 baris per berkas; bagi berkas menjadi beberapa bagian.')
      const parsed = input.map(parseRow); batch.current = crypto.randomUUID(); requests.current = {}; parsed.forEach(row => { requests.current[row.id] = { create: crypto.randomUUID(), bridge: crypto.randomUUID() } }); setRows(parsed)
      for (const row of parsed) if (!row.error) await loadCandidates(row)
    } catch (error) { setMessage(contactError(error)) } finally { setBusy(false) }
  }
  const save = async (row: Row) => {
    if (row.error || row.done || row.decision === 'defer' || row.candidateError || !row.candidates) return
    if (row.decision === 'create' && row.candidates.length && !row.reason.trim()) { update(row.id, { result: 'Jelaskan mengapa ini individu yang berbeda.' }); return }
    if (!user?.id) { update(row.id, { result: 'Sesi petugas tidak tersedia.' }); return }
    if (!requests.current[row.id]?.create || !requests.current[row.id]?.bridge) { update(row.id, { result: 'Referensi impor tidak tersedia. Periksa hasil sebelumnya sebelum memulai berkas baru.' }); return }
    if (batch.current) {
      const gender = row.gender === 'l' ? 'laki-laki' : row.gender === 'p' ? 'perempuan' : row.gender
      const args: ImportArgs = row.pending ?? { p_batch: batch.current, p_row: row.id, p_decision: row.decision === 'create' ? 'create' : 'use', p_contact: row.decision === 'create' ? null : row.decision, p_data: row.decision === 'create' ? { full_name: row.name, address: row.address || null, phone: row.phone || null, nik: row.nik || null, rt: row.rt || null, rw: row.rw || null, gender: gender || null, birth_date: row.birthDate || null, notes: row.notes || null } : null, p_reason: row.decision === 'create' ? row.reason.trim() || null : null }
      try { if (!OFFLINE_MODE) sessionStorage.setItem(key, JSON.stringify({ rows: rows.map(item => item.id === row.id ? { ...item, pending: args } : item), batch: batch.current, requests: requests.current })) } catch { update(row.id, { result: 'Penyimpanan sesi tidak tersedia; baris belum dikirim.' }); return }
      setBusy(true); update(row.id, { result: '', pending: args })
      try { const result = await contactRpc<{ contact_id: string }>('zakat_import_contact_row_v1', args); update(row.id, { done: true, pending: undefined, createdId: result.contact_id, result: `Berhasil memakai Kontak ${result.contact_id}.` }); await Promise.all(['contacts', 'muzakki-list', 'muzakki-search'].map(key => cache.invalidateQueries({ queryKey: [key] }))) }
      catch (error) { update(row.id, { result: contactError(error), ...(isDefinitiveFailure(error) ? { pending: undefined } : {}) }) } finally { setBusy(false) }
      return
    }
    try { sessionStorage.setItem(key, JSON.stringify({ rows, requests: requests.current })) } catch { update(row.id, { result: 'Penyimpanan sesi tidak tersedia; baris belum dikirim.' }); return }
    setBusy(true); update(row.id, { result: '' })
    try {
      const request = requests.current[row.id]; let id = request.contact
      if (!id && row.decision === 'create') {
        const gender = row.gender === 'l' ? 'laki-laki' : row.gender === 'p' ? 'perempuan' : row.gender
        const result = await contactRpc<{ id: string }>('contact_create_v1', { p_request: request.create, p_data: { full_name: row.name, address: row.address, phone: row.phone || null, nik: row.nik || null, rt: row.rt || null, rw: row.rw || null, gender: gender || null, birth_date: row.birthDate || null, notes: row.notes || null }, p_distinct_reason: row.reason.trim() || null })
        id = result.id; request.contact = id; update(row.id, { createdId: id })
      } else if (!id) id = row.decision
      await contactRpc('zakat_contact_person_v1', { p_request: request.bridge, p_contact: id })
      update(row.id, { done: true, result: `Berhasil memakai Kontak ${id}.` }); await Promise.all(['contacts', 'muzakki-list', 'muzakki-search'].map(key => cache.invalidateQueries({ queryKey: [key] })))
    } catch (error) { update(row.id, { result: contactError(error) }) } finally { setBusy(false) }
  }
  const close = () => { if (busy) return; onOpenChange(false) }
  return <Dialog open={open} onOpenChange={value => { if (!value) close() }}><DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto"><DialogHeader><DialogTitle>Impor Warga dari CSV/Excel</DialogTitle><DialogDescription>Setiap baris harus mewakili satu individu. Tinjau kandidat, pilih Kontak, buat individu baru, atau tunda. Riwayat dan data lama tidak digabung otomatis.</DialogDescription></DialogHeader>
    <label className="block text-sm">Berkas CSV atau Excel<Input type="file" accept=".csv,.xlsx,.xls" disabled={busy || rows.length > 0} onChange={event => { const file = event.target.files?.[0]; if (file) void load(file); event.target.value = '' }} /></label>
    <p className="text-sm text-muted-foreground">Kolom wajib: nama_kk. Alamat, NIK, nomor telepon, RT/RW, jenis kelamin, tanggal lahir (YYYY-MM-DD) dan keterangan bersifat opsional.</p>
    {message && <p role="alert">{message}</p>}{busy && <p>Memproses...</p>}
    {!!rows.length && <div className="flex flex-wrap items-center gap-2 text-sm"><p>{rows.filter(row => row.done).length} selesai · {rows.filter(row => row.error).length} tidak valid · {rows.filter(row => !row.done && !row.error).length} belum selesai</p><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setConfirmReset(true)}>Hapus daftar dan mulai berkas baru</Button></div>}
    <div className="space-y-3">{rows.map((row, index) => <div key={row.id} className="space-y-2 rounded-md border p-3 text-sm"><p><strong>{index + 1}. {row.name || 'Nama kosong'}</strong> · {row.address || 'Alamat kosong'} · {row.phone || 'Tanpa telepon'}</p>{row.error ? <p role="alert">{row.error}</p> : row.candidateError ? <p role="alert">{row.candidateError} <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void loadCandidates(row)}>Coba cari lagi</Button></p> : !row.candidates ? <p>Memeriksa kandidat...</p> : <>
      {row.createdId ? <p>Kontak tersimpan: {row.createdId}.</p> : <div className="space-y-1"><label htmlFor={`import-decision-${row.id}`}>Keputusan untuk {row.name}</label><Select value={row.decision} disabled={busy || row.done || !!row.pending} onValueChange={value => { requests.current[row.id].bridge = crypto.randomUUID(); update(row.id, { decision: value, result: '' }) }}><SelectTrigger id={`import-decision-${row.id}`} aria-label={`Keputusan ${index + 1}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="defer">Tunda baris ini</SelectItem><SelectItem value="create">Buat Kontak individu baru</SelectItem>{row.candidates.map(candidate => <SelectItem key={candidate.id} value={candidate.id} disabled={!candidate.active}>Pakai {candidate.full_name} · {candidate.address || 'tanpa alamat'} · {candidate.phone || 'tanpa telepon'} · {candidate.id}{candidate.active ? '' : ' (nonaktif)'}</SelectItem>)}</SelectContent></Select></div>}
      {!row.createdId && !row.done && <ContactPicker label="Cari Kontak lain" disabled={busy || !!row.pending} onSelect={contact => { requests.current[row.id].bridge = crypto.randomUUID(); update(row.id, { decision: contact.id, candidates: row.candidates?.some(candidate => candidate.id === contact.id) ? row.candidates : [...(row.candidates ?? []), contact], result: '' }) }} />}
      {row.decision === 'create' && row.candidates.length > 0 && !row.createdId && <label className="block">Alasan individu berbeda<Input value={row.reason} disabled={busy || row.done || !!row.pending} onChange={event => update(row.id, { reason: event.target.value })} /></label>}
      {row.pending && <p>Hasil baris belum diketahui. Coba lagi dengan keputusan yang sama.</p>}
      {row.result && <p role={row.done ? 'status' : 'alert'}>{row.result}</p>}{!row.done && row.decision !== 'defer' && <Button type="button" size="sm" disabled={busy} onClick={() => void save(row)}>{row.result || row.pending ? 'Coba lagi baris ini' : 'Simpan baris ini'}</Button>}{!row.done && !row.createdId && <Button type="button" size="sm" variant="outline" disabled={busy || !!row.pending} onClick={() => void loadCandidates(row)}>Perbarui kandidat</Button>}
    </>}</div>)}</div><DialogFooter><Button variant="outline" disabled={busy} onClick={close}>Tutup</Button></DialogFooter></DialogContent><AlertDialog open={confirmReset} onOpenChange={setConfirmReset}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus daftar impor?</AlertDialogTitle><AlertDialogDescription>Hasil yang sudah disimpan tetap ada. Baris yang belum selesai dan referensi percobaan ulang akan dihapus dari tab ini; periksa hasilnya sebelum mengimpor ulang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={() => { setRows([]); requests.current = {}; setMessage('') }}>Hapus daftar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></Dialog>
}
