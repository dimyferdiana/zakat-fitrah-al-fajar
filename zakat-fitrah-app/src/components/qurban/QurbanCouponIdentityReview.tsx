import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ContactPicker } from '@/components/data-master/ContactPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { contactRpc } from '@/hooks/useContacts'
import type { ContactSummary } from '@/hooks/useContacts'
import type { RecipientChoice } from '@/components/qurban/QurbanRecipientSelector'
import { useAuth } from '@/lib/auth'
import { isDefinitiveFailure } from '@/lib/requestFailure'

type Coupon = { id: string; coupon_number: string; token: string; recipient_type: 'muzakki' | 'mustahik'; recipient_id: string; qurban_share_id: string | null; entitlement_id: string | null; contact_id: string | null; current_contact_name: string | null; source_name: string; status: string; redeemed_at: string | null; redeemed_by: string | null; identity_versions: number }
type Preview = { version: string; number: string; status: string; old_contact_id: string | null; old_name: string | null; old_entitlement_id: string | null; target_name: string; target_contact_id: string; target_quota: number | null; target_used: number; known_source: boolean; already_counted: boolean; share_id: string | null; redeemed_at: string | null; redeemed_by: string | null }
type History = { id: number; action: string; reason: string; actor_id: string; recorded_at: string; contact_id: string | null; contact_name: string | null; entitlement_id: string | null; recipient_id: string }
type Target = { contactId: string; contactName: string; entitlementId: string | null }
type SavedRequest = { p_request: string; p_coupon: string; p_target_contact: string; p_target_entitlement: string | null; p_expected: string; p_reason: string }

function ReviewCoupon({ coupon, eventId, onDone }: { coupon: Coupon; eventId: string; onDone: () => void }) {
  const { user } = useAuth()
  const storageKey = `qurban:coupon-review:${user?.id}:${coupon.id}`
  const [savedRequest, setSavedRequest] = useState<SavedRequest | null>(() => { try { const raw = sessionStorage.getItem(storageKey); return raw ? JSON.parse(raw) as SavedRequest : null } catch { return null } })
  const [target, setTarget] = useState<Target | null>(null)
  const [search, setSearch] = useState('')
  const [targetPage, setTargetPage] = useState(1)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const request = useRef(crypto.randomUUID())
  const category = coupon.recipient_type === 'mustahik' ? 'mustahik' : 'pengurban'
  const targets = useQuery({ queryKey: ['qurban-review-targets', eventId, category, search, targetPage], enabled: !coupon.qurban_share_id,
    queryFn: ({ signal }) => contactRpc<{ total: number; data: RecipientChoice[] }>('qurban_recipient_selection_v1', { p_event: eventId, p_search: search || null, p_category: category, p_page: targetPage, p_page_size: 10 }, signal) })
  const preview = useQuery({ queryKey: ['qurban-coupon-identity-preview', coupon.id, target?.contactId, target?.entitlementId], enabled: !!target,
    queryFn: ({ signal }) => contactRpc<Preview>('qurban_coupon_identity_preview_v1', { p_coupon: coupon.id, p_target_contact: target!.contactId, p_target_entitlement: target!.entitlementId }, signal) })
  const history = useQuery({ queryKey: ['qurban-coupon-identity-history', coupon.id], queryFn: ({ signal }) => contactRpc<History[]>('qurban_coupon_identity_history_v1', { p_coupon: coupon.id }, signal) })
  const documentIdentity = useQuery({ queryKey: ['qurban-review-document', coupon.id], queryFn: ({ signal }) => contactRpc<{ identity_name: string | null; verified: boolean }[]>('qurban_coupon_documents_v1', { p_ids: [coupon.id] }, signal) })
  const changeTarget = (value: Target) => { setTarget(value); request.current = crypto.randomUUID(); setMessage('') }
  const apply = async () => {
    const entry: SavedRequest | null = savedRequest ?? (target && preview.data ? { p_request: request.current, p_coupon: coupon.id, p_target_contact: target.contactId, p_target_entitlement: target.entitlementId, p_expected: preview.data.version, p_reason: reason.trim() } : null)
    if (!entry || entry.p_reason.length < 3) { setMessage('Pilih tujuan dan isi alasan minimal tiga karakter.'); return }
    try { sessionStorage.setItem(storageKey, JSON.stringify(entry)); setSavedRequest(entry) } catch { setMessage('Penyimpanan pemulihan browser tidak tersedia; permintaan belum dikirim.'); return }
    setPending(true); setMessage('')
    try {
      await contactRpc('qurban_coupon_identity_apply_v1', entry)
      sessionStorage.removeItem(storageKey); setSavedRequest(null)
      setMessage('Pemetaan atau koreksi tersimpan. Nomor, token, status dan riwayat penebusan tetap dipertahankan.')
      setTarget(null); setReason(''); request.current = crypto.randomUUID(); onDone()
      await history.refetch()
    } catch (error) {
      const detail = error instanceof Error ? error.message : ''
      if (!isDefinitiveFailure(error)) setMessage('Hasil belum pasti. Coba lagi dengan permintaan yang sama.')
      else { sessionStorage.removeItem(storageKey); setSavedRequest(null); setMessage(detail.includes('SOURCE_CHANGED') ? 'Data berubah setelah pratinjau. Muat ulang dan tinjau lagi.' : detail.includes('QURBAN_SOURCE_REVIEW_REQUIRED') ? 'Sumber kupon belum terbukti terhubung ke Kontak ini. Tinjau hubungan sumber dahulu.' : detail.includes('QURBAN_SHARE_OWNER_REVIEW_REQUIRED') ? 'Kontak harus sesuai dengan pemilik share yang sudah diverifikasi.' : detail.includes('QURBAN_QUOTA_EXCEEDED') ? 'Kuota tujuan tidak cukup untuk kupon ini.' : `Pemetaan belum tersimpan: ${detail}`) }
    } finally { setPending(false) }
  }
  return <div className="space-y-3 rounded-md border p-3 text-sm">
    <p><strong>{coupon.coupon_number}</strong> · {coupon.source_name} · {coupon.status} · {coupon.qurban_share_id ? 'Bukti share' : category === 'mustahik' ? 'Distribusi mustahik' : 'Distribusi pengurban'}</p>
    {savedRequest && <p role="alert">Hasil permintaan sebelumnya belum pasti. <Button type="button" disabled={pending} onClick={() => void apply()}>Coba lagi dengan permintaan yang sama</Button></p>}
    <p className="break-all">ID kupon: {coupon.id} · Token: {coupon.token} · Sumber: {coupon.recipient_id}</p>
    <p className="break-all">Kontak saat ini: {coupon.current_contact_name ?? coupon.contact_id ?? 'Belum dipetakan'} · Hak saat ini: {coupon.entitlement_id ?? 'Belum dipetakan'}{coupon.redeemed_at && ` · Ditebus ${new Date(coupon.redeemed_at).toLocaleString('id-ID')} oleh ${coupon.redeemed_by ?? 'tidak diketahui'}`}</p>
    {coupon.qurban_share_id ? <><p>Kupon ini terkait share dan tetap sebagai bukti kepesertaan. Pilih Kontak yang sudah terhubung ke share tersebut.</p><ContactPicker label="Pilih Kontak pemilik share" disabled={pending || !!savedRequest} onSelect={(contact: ContactSummary) => changeTarget({ contactId: contact.id, contactName: contact.full_name, entitlementId: null })} /></> : <>
      <p>Pilih hak tujuan pada kegiatan dan kategori yang sama. Bila belum ada, tetapkan hak terlebih dahulu pada tab Hak penerima.</p>
      <label className="block">Cari hak tujuan<Input value={search} disabled={pending || !!savedRequest} onChange={e => { setSearch(e.target.value); setTargetPage(1) }} /></label>
      {targets.isLoading ? <p>Memuat hak...</p> : targets.isError ? <p role="alert">Hak tujuan gagal dimuat.</p> : <div className="space-y-1">{targets.data?.data.map(row => <Button key={row.id} type="button" variant="outline" className="h-auto w-full justify-start whitespace-normal text-left" disabled={pending || !!savedRequest} onClick={() => changeTarget({ contactId: row.contact_id, contactName: row.full_name, entitlementId: row.id })}>{row.full_name} · {row.address || 'Alamat belum diisi'} · kuota {row.approved_quota}</Button>)}</div>}
      <div className="flex items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={targetPage<=1 || pending} onClick={() => setTargetPage(p=>p-1)}>Sebelumnya</Button><span>Hal. {targetPage}</span><Button type="button" size="sm" variant="outline" disabled={targetPage*10 >= (targets.data?.total ?? 0) || pending} onClick={() => setTargetPage(p=>p+1)}>Berikutnya</Button></div>
    </>}
    {target && <p>Tujuan: {target.contactName} · {target.contactId}</p>}
    {preview.isFetching && <p>Memeriksa dampak...</p>}
    {preview.isError && <p role="alert">Pratinjau belum tersedia. <Button type="button" variant="link" onClick={() => void preview.refetch()}>Muat ulang</Button></p>}
    {preview.data && !preview.isFetching && <div className="space-y-2 rounded border p-3"><strong>Pratinjau dampak</strong>
      <Button type="button" variant="outline" size="sm" disabled={pending || !!savedRequest} onClick={() => { request.current = crypto.randomUUID(); void preview.refetch() }}>Perbarui pratinjau</Button>
      <p>Kupon {preview.data.number} · status {preview.data.status} · identitas dokumen saat ini {documentIdentity.data?.[0]?.identity_name ?? 'belum ditinjau'} → {preview.data.target_name}.</p>
      <p>{preview.data.share_id ? 'Bukti share tetap terkait share yang sama dan tidak menjadi kupon distribusi.' : `Kuota tujuan ${preview.data.target_quota}; ${preview.data.target_used} kupon aktif/tertebus sudah dihitung.`}</p>
      <p>Nomor, token, status, waktu dan petugas penebusan dipertahankan; tautan identitas sebelumnya dicatat. Layar scan dan dokumen akan menggunakan versi identitas hasil peninjauan.</p>
      {!coupon.contact_id && !coupon.entitlement_id && !preview.data.known_source && <p role="alert">Sumber belum terbukti cocok. Pemetaan ditolak sampai hubungan sumber ditinjau.</p>}
      <label className="block">Alasan peninjauan atau koreksi<Input value={reason} disabled={pending || !!savedRequest} onChange={e => { setReason(e.target.value); request.current = crypto.randomUUID() }} /></label>
      <Button type="button" disabled={pending || !!savedRequest || reason.trim().length<3 || (!coupon.contact_id && !coupon.entitlement_id && !preview.data.known_source)} onClick={() => void apply()}>{pending ? 'Menyimpan...' : 'Simpan koreksi'}</Button>
    </div>}
    {message && <p role="status">{message}</p>}
    <details><summary className="cursor-pointer">Riwayat identitas ({coupon.identity_versions})</summary>{history.isLoading ? <p>Memuat riwayat...</p> : history.isError ? <p role="alert">Riwayat gagal dimuat.</p> : history.data?.length ? history.data.map(item => <p key={item.id} className="break-all">{item.action} · {new Date(item.recorded_at).toLocaleString('id-ID')} · {item.contact_name ?? item.contact_id ?? 'belum dipetakan'} · {item.reason} · petugas {item.actor_id}</p>) : <p>Belum ada versi identitas.</p>}</details>
  </div>
}

export function QurbanCouponIdentityReview({ eventId }: { eventId: string }) {
  const [page, setPage] = useState(1)
  const cache = useQueryClient()
  const query = useQuery({ queryKey: ['qurban-coupon-review', eventId, page], queryFn: ({ signal }) => contactRpc<{ total: number; data: Coupon[] }>('qurban_coupon_review_queue_v1', { p_event: eventId, p_page: page, p_page_size: 10 }, signal) })
  const refresh = () => { void Promise.all(['qurban-coupon-review','qurban-coupon-identity-history','qurban-review-document','qurban-coupons','qurban-recipient-selection','qurban-entitlements','qurban-dashboard','contacts'].map(key => cache.invalidateQueries({ queryKey: [key] }))) }
  return <section className="space-y-3"><h3 className="font-semibold">Pemetaan dan koreksi kupon</h3><p className="text-sm text-muted-foreground">Tinjau sumber kupon dan dampaknya sebelum menghubungkan atau mengoreksi penerima. Pemetaan tidak mengubah token atau status kupon.</p>
    {query.isLoading ? <p>Memuat kupon...</p> : query.isError ? <p role="alert">Daftar kupon gagal dimuat. <Button variant="link" onClick={() => void query.refetch()}>Coba lagi</Button></p> : query.data?.data.length ? query.data.data.map(coupon => <details key={coupon.id} className="rounded border p-3"><summary className="cursor-pointer">{coupon.coupon_number} · {coupon.source_name} · {coupon.status} · {coupon.qurban_share_id && coupon.status==='redeemed' ? 'perlu rekonsiliasi share' : !coupon.contact_id || (!coupon.qurban_share_id && !coupon.entitlement_id) ? 'perlu pemetaan' : 'terhubung'}</summary><ReviewCoupon coupon={coupon} eventId={eventId} onDone={refresh} /></details>) : <p>Tidak ada kupon pada kegiatan ini.</p>}
    <div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={page<=1} onClick={() => setPage(p=>p-1)}>Sebelumnya</Button><span>Hal. {page} · {query.data?.total ?? 0} kupon</span><Button type="button" variant="outline" size="sm" disabled={page*10 >= (query.data?.total ?? 0)} onClick={() => setPage(p=>p+1)}>Berikutnya</Button></div>
  </section>
}
