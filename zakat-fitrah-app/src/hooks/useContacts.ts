import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { offlineContactRpc } from '@/lib/offlineContacts'

export interface Contact {
  id: string
  full_name: string
  address: string | null
  phone: string | null
  rt: string | null
  rw: string | null
  nik: string | null
  gender: string | null
  birth_date: string | null
  notes: string | null
  active: boolean
  version: number
}
export type ContactSummary = Pick<Contact, 'id' | 'full_name' | 'address' | 'phone' | 'active' | 'version'> & { family?: { id: string; name: string; relationship: string; active: boolean }[] }
export interface SourceRecord {
  id: string
  nama_kk: string
  nama_lengkap: string | null
  jenis_identitas: string
  identitas_terverifikasi: boolean
  aktif: boolean
  source_version: string
  status: 'unreviewed' | 'needs_decision' | 'linked'
  mapping_id: string | null
  contact_id: string | null
  decision?: string | null
  reason?: string | null
  actor_id?: string | null
  decided_at?: string | null
}
export interface ContactFamily { id: string; contact_id: string; related_contact_id: string; relationship: string; responsible_contact_id: string | null; active: boolean; version: number }
export interface ContactAudit { id: number; action: string; source: string; reason: string | null; created_at: string; actor_id: string; actor_name?: string | null; before_value: unknown; after_value: unknown }
export interface ContactImpact { family: number; legacy_sources: number; mustahik: number; zakat: number; qurban_shares: number; loan_customers: number; linked_accounts: number; note: string }
interface Page<T> { total: number; data: T[] }
const client = supabase as unknown as SupabaseClient

export async function contactRpc<T>(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  if (import.meta.env.VITE_OFFLINE_MODE === 'true') {
    try { return await offlineContactRpc(name, args) as T }
    catch (error) { if (error instanceof Error && !('code' in error)) Object.assign(error, { code: 'P0001' }); throw error }
  }
  let request = client.rpc(name, args)
  if (signal) request = request.abortSignal(signal)
  const { data, error } = await request
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return data as T
}

export function contactError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Terjadi kesalahan.'
  if (message.includes('VERSION_CONFLICT')) return 'Kontak telah diubah oleh petugas lain. Muat data terbaru dan tinjau kembali perubahan Anda.'
  if (message.includes('SOURCE_CHANGED')) return 'Data sumber telah berubah. Muat ulang antrean sebelum melanjutkan.'
  if (message.includes('CANDIDATE_CHANGED')) return 'Nama kandidat sudah berubah. Muat ulang antrean sebelum meninjau.'
  if (message.includes('ALREADY_REVIEWED')) return 'Pasangan Kontak ini sudah ditinjau. Muat ulang antrean untuk melihat keputusan.'
  if (message.includes('RELATION_ALREADY_EXISTS')) return 'Hubungan keluarga yang sama sudah tercatat.'
  if (message.includes('RELATION_NOT_ACTIVE')) return 'Hubungan keluarga sudah berubah atau tidak aktif. Muat ulang data.'
  if (message.includes('SOURCE_NOT_LINKED')) return 'Sumber sudah berubah atau tidak lagi terhubung. Muat ulang data.'
  if (message.includes('PROGRAM_NOT_LINKED')) return 'Hubungan mustahik sudah berubah atau belum terhubung. Muat ulang data.'
  if (message.includes('TARGET_SOURCE_REVIEW_REQUIRED')) return 'Kontak tujuan memerlukan sumber individu yang terverifikasi.'
  if (message.includes('CORRECTION_CONFLICT')) return 'Ada hubungan sumber atau program yang bertentangan. Tinjau konflik dahulu.'
  if (message.includes('CROSS_MODULE_REVIEW_REQUIRED')) return 'Kepemilikan akun belum dapat dipastikan. Tinjau hubungan akun dahulu.'
  if (message.includes('SOURCE_INACTIVE')) return 'Sumber nonaktif perlu ditinjau sebelum koreksi.'
  if (message.includes('DUPLICATE_NIK') || message.includes('contacts_nik_unique')) return 'NIK sudah digunakan. Periksa identitas atau antrean pemeriksaan.'
  if (message.includes('DUPLICATE_CANDIDATE')) return 'Ada nama yang sama. Pilih kontak yang tersedia atau beri alasan untuk membuat individu berbeda.'
  if (message.includes('REQUEST_MISMATCH')) return 'Permintaan sebelumnya berbeda. Periksa kembali data sebelum mengirim.'
  if (message.includes('contact_family_unique')) return 'Hubungan keluarga ini sudah tercatat.'
  if (message.includes('INACTIVE_CONTACT')) return 'Kontak tidak aktif atau tidak tersedia untuk hubungan baru.'
  if (message.includes('SOURCE_ALREADY_LINKED')) return 'Sumber ini sudah terhubung. Muat ulang antrean untuk melihat hasilnya.'
  if (message.includes('LEGACY_REVIEW_REQUIRED')) return 'Data mustahik lama perlu ditinjau dan dihubungkan secara eksplisit sebelum melanjutkan.'
  if (message.includes('PROGRAM_ALREADY_LINKED')) return 'Kontak sudah mempunyai hubungan mustahik lain. Tinjau data yang sudah ada.'
  if (message.includes('PROGRAM_INACTIVE')) return 'Hubungan program ini sedang nonaktif dan perlu ditinjau sebelum digunakan kembali.'
  if (message.includes('FORBIDDEN')) return 'Anda tidak memiliki izin untuk tindakan ini.'
  if (message.includes('CUSTOMER_IDENTITY_REVIEW_REQUIRED')) return 'Identitas nasabah belum dipetakan ke Kontak. Tinjau data nasabah terlebih dahulu.'
  if (message.includes('CUSTOMER_CONTACT_MISMATCH')) return 'Kontak yang dipilih berbeda dari Kontak nasabah yang sudah dipetakan.'
  if (message.includes('ACCOUNT_OR_CONTACT_ALREADY_LINKED') || message.includes('CONTACT_HAS_OTHER_ACCOUNT')) return 'Akun atau Kontak sudah terhubung ke akun lain. Tinjau konflik sebelum melanjutkan.'
  if (message.includes('ACCOUNT_OPERATION_PENDING')) return 'Ada operasi akun yang belum selesai. Tinjau dahulu pada tab Operasi Akun.'
  if (message.includes('PROFILE_ROLE_REQUIRED')) return 'Pilih role untuk profil baru.'
  if (message.includes('PROFILE_ALREADY_EXISTS')) return 'Akun sudah memiliki profil; role tidak diubah melalui pemetaan ini.'
  return message
}

export function useContacts(search: string, active: boolean | null, page: number, enabled = true) {
  return useQuery({ queryKey: ['contacts', 'list', search, active, page], enabled,
    queryFn: ({ signal }) => contactRpc<Page<ContactSummary>>('contact_list_v1', { p_search: search || null, p_active: active, p_page: page, p_page_size: 20 }, signal) })
}
export function useContact(id: string | null) {
  return useQuery({ queryKey: ['contacts', 'detail', id], enabled: !!id,
    queryFn: ({ signal }) => contactRpc<Contact>('contact_get_v1', { p_id: id }, signal) })
}
export function useContactCandidates(name: string, enabled = true) {
  return useQuery({ queryKey: ['contacts', 'candidates', name.trim()], enabled: enabled && !!name.trim(),
    queryFn: ({ signal }) => contactRpc<ContactSummary[]>('contact_candidates_v1', { p_name: name.trim() }, signal) })
}
export function useContactFamily(id: string | null) {
  return useQuery({ queryKey: ['contacts', 'family', id], enabled: !!id,
    queryFn: ({ signal }) => contactRpc<ContactFamily[]>('contact_family_list_v1', { p_id: id }, signal) })
}
export function useContactAudit(id: string | null) {
  return useQuery({ queryKey: ['contacts', 'audit', id], enabled: !!id,
    queryFn: ({ signal }) => contactRpc<ContactAudit[]>('contact_audit_list_v1', { p_id: id }, signal) })
}
export function useContactImpact(id: string | null) {
  return useQuery({ queryKey: ['contacts', 'impact', id], enabled: !!id,
    queryFn: ({ signal }) => contactRpc<ContactImpact>('contact_status_impact_v1', { p_id: id }, signal) })
}
export function useContactSources(status: string | null, page: number, enabled = true) {
  return useQuery({ queryKey: ['contacts', 'sources', status, page], enabled,
    queryFn: ({ signal }) => contactRpc<Page<SourceRecord>>('contact_source_queue_v1', { p_status: status, p_page: page, p_page_size: 20 }, signal) })
}
export function useContactMutation() {
  const cache = useQueryClient()
  return useMutation({ mutationFn: ({ name, args }: { name: string; args: Record<string, unknown> }) => contactRpc<unknown>(name, args),
    onSuccess: async () => { await Promise.all(['contacts', 'own-contact', 'users-list', 'muzakki-list', 'muzakki-search', 'muzakki-history', 'muzakki-transaction-history', 'muzakki-pemasukan-history', 'zakat-person-display', 'mustahik-list', 'mustahik-detail', 'previous-year-mustahik', 'zakat-mustahik-candidates', 'qurban-shares', 'qurban-shares-flat', 'qurban-dashboard', 'qurban-share-versions', 'loan-customers', 'loan-person-search'].map(key => cache.invalidateQueries({ queryKey: [key] }))) } })
}
