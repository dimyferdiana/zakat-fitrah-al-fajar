import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import type { QurbanShareWithMuzakki, QurbanShareFlat, QurbanShareListParams } from '@/types/qurban'
import { getMaxSlots } from '@/types/qurban'
import { contactRpc } from '@/hooks/useContacts'
import type { QurbanShare } from '@/types/qurban'

function paymentError(error: Error) {
  const message = error.message
  if (message.includes('QURBAN_AUTO_COUPON_REVIEW_REQUIRED')) return 'Kupon dari bagian ini masih aktif atau sudah ditebus. Tinjau kupon sebelum mengubah pembayaran.'
  if (message.includes('QURBAN_CATEGORY_DECISION_REQUIRED')) return 'Kontak juga memiliki hak mustahik. Isi catatan pembayaran dengan keputusan pengurus sebelum melunasi.'
  if (message.includes('QURBAN_AUTO_EVENT_EXPIRED')) return 'Tanggal event sudah lewat. Periksa tanggal event sebelum menerbitkan kupon otomatis.'
  if (message.includes('QURBAN_LEGACY_SHARE_REVIEW_REQUIRED') || message.includes('QURBAN_QUOTA_EXCEEDED')) return 'Kupon lama atau kuota perlu ditinjau sebelum penerbitan otomatis.'
  return message
}

export interface MuzakkiMaster {
  id: string
  nama_kk: string
  alamat: string
  no_telp: string | null
}

export function useQurbanShareList(animalId: string | null) {
  return useQuery({
    queryKey: ['qurban-shares', animalId],
    queryFn: async (): Promise<QurbanShareWithMuzakki[]> => {
      if (!animalId) return []

      const { data, error } = await supabase
        .from('qurban_shares')
        .select('*, muzakki(id, nama_kk, no_telp)')
        .eq('animal_id', animalId)
        .order('urutan', { ascending: true })

      if (error) throw error
      return (data || []) as unknown as QurbanShareWithMuzakki[]
    },
    enabled: !!animalId,
  })
}

interface AssignQurbanShareInput {
  request_id: string
  event_id: string
  animal_id: string
  contact_id: string
  urutan: number
  nominal: number
  status_pembayaran?: 'belum_bayar' | 'lunas'
  payment_note?: string
  registrant_contact_id?: string
  payer_contact_id?: string
  representative_contact_id?: string
  catatan?: string
}

export function useAssignQurbanShare() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: AssignQurbanShareInput) => {
      return contactRpc<QurbanShare>('qurban_assign_payment_v1', {
        p_request: input.request_id, p_event: input.event_id, p_animal: input.animal_id,
        p_contact: input.contact_id, p_slot: input.urutan, p_nominal: input.nominal,
        p_status: input.status_pembayaran ?? 'belum_bayar', p_payment_note: input.payment_note ?? null,
        p_registrant: input.registrant_contact_id ?? null, p_payer: input.payer_contact_id ?? null,
        p_note: input.catatan ?? null, p_representative: input.representative_contact_id ?? null,
      })
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['qurban-shares', variables.animal_id] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-share-versions'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      queryClient.invalidateQueries({ queryKey: ['qurban_available_slots'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-shares-flat'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-coupons'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-entitlements'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-recipient-selection'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-muzakki-distribution-status'] })
      toast.success(variables.status_pembayaran === 'lunas' ? 'Peserta disimpan dan kupon pengurban diterbitkan' : 'Peserta qurban berhasil ditambahkan')
    },
    onError: (error: Error, variables) => {
      queryClient.invalidateQueries({ queryKey: ['qurban-shares', variables.animal_id] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-share-versions'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      queryClient.invalidateQueries({ queryKey: ['qurban_available_slots'] })
      toast.error(`Gagal menambahkan peserta qurban: ${paymentError(error)}`)
    },
  })
}

interface UpdateSharePaymentInput {
  id: string
  animal_id: string
  status_pembayaran: 'belum_bayar' | 'lunas'
  expected_status: 'belum_bayar' | 'lunas'
  payment_note: string | null
  request_id: string
}

export function useUpdateSharePayment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: UpdateSharePaymentInput) => {
      return contactRpc<QurbanShare>('qurban_update_payment_v1', { p_request: input.request_id, p_share: input.id, p_expected_status: input.expected_status, p_status: input.status_pembayaran, p_payment_note: input.payment_note })
    },
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: ['qurban-shares', variables.animal_id] })
      const previousData = queryClient.getQueryData<QurbanShareWithMuzakki[]>(['qurban-shares', variables.animal_id])
      if (previousData) {
        queryClient.setQueryData(
          ['qurban-shares', variables.animal_id],
          previousData.map((share) =>
            share.id === variables.id
              ? { ...share, status_pembayaran: variables.status_pembayaran }
              : share
          )
        )
      }
      return { previousData }
    },
    onSuccess: (_data, variables) => {
      const label = variables.status_pembayaran === 'lunas' ? 'Lunas' : 'Belum Bayar'
      toast.success(variables.status_pembayaran === 'lunas' ? 'Pembayaran lunas dan kupon pengurban diterbitkan' : `Status pembayaran diperbarui menjadi ${label}`)
    },
    onError: (error: Error, variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(['qurban-shares', variables.animal_id], context.previousData)
      }
      toast.error(`Gagal memperbarui status pembayaran: ${paymentError(error)}`)
    },
    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({ queryKey: ['qurban-shares', variables.animal_id] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-share-versions'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-shares-flat'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-coupons'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-entitlements'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-recipient-selection'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-muzakki-distribution-status'] })
    },
  })
}

interface RemoveQurbanShareInput {
  id: string
  animal_id: string
}

export function useRemoveQurbanShare() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: RemoveQurbanShareInput) => {
      const { error } = await supabase
        .from('qurban_shares')
        .delete()
        .eq('id', input.id)

      if (error) throw error
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['qurban-shares', variables.animal_id] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-share-versions'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      toast.success('Peserta qurban berhasil dihapus')
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus peserta qurban: ${error.message}`)
    },
  })
}

export function useMuzakkiSearch(query: string) {
  return useQuery({
    queryKey: ['muzakki-search', query],
    queryFn: async (): Promise<MuzakkiMaster[]> => {
      if (query.length < 2) return []

      const { data, error } = await supabase
        .from('muzakki')
        .select('id, nama_kk, alamat, no_telp')
        .ilike('nama_kk', `%${query}%`)
        .limit(20)

      if (error) throw error
      return (data || []) as MuzakkiMaster[]
    },
    enabled: query.length >= 2,
  })
}

// ---- Available animal slots (for AddPesertaDialog) ----

export interface AvailableAnimalSlot {
  id: string
  nomor: string
  jenis: 'sapi' | 'kambing'
  event_id: string
  sisa_slot: number
  harga_per_peserta: number
  next_slot: number
}

export function useAvailableAnimalSlots(eventId?: string) {
  return useQuery({
    queryKey: ['qurban_available_slots', eventId],
    queryFn: async (): Promise<AvailableAnimalSlot[]> => {
      let query = supabase
        .from('qurban_animals')
        .select('id, nomor, jenis, event_id, harga, qurban_shares(urutan)')

      if (eventId) {
        query = query.eq('event_id', eventId)
      }

      const { data, error } = await query

      if (error) throw error

      const slots: AvailableAnimalSlot[] = (data || [])
        .map((animal) => {
          const maxSlots = getMaxSlots(animal.jenis as 'sapi' | 'kambing')
          const used = new Set((animal.qurban_shares ?? []).map((share) => share.urutan))
          const assignedCount = used.size
          const harga = animal.harga ?? 0
          const divisor = animal.jenis === 'sapi' ? 7 : 1
          return {
            id: animal.id,
            nomor: animal.nomor,
            jenis: animal.jenis as 'sapi' | 'kambing',
            event_id: animal.event_id,
            sisa_slot: maxSlots - assignedCount,
            harga_per_peserta: divisor > 0 ? Math.round(harga / divisor) : 0,
            next_slot: Array.from({ length: maxSlots }, (_, index) => index + 1).find((number) => !used.has(number)) ?? 0,
          }
        })
        .filter((slot) => slot.sisa_slot > 0)

      return slots
    },
  })
}

// ---- Flat list for Daftar Peserta page ----
export function useQurbanShareListFlat(params: QurbanShareListParams) {
  const { eventId, status, search, page = 1, pageSize = 20 } = params

  return useQuery({
    queryKey: ['qurban-shares-flat', eventId, status, search, page, pageSize],
    queryFn: async (): Promise<{ data: QurbanShareFlat[]; count: number }> => {
      let query = supabase
        .from('qurban_shares')
        .select(`
          id, animal_id, urutan, nominal, status_pembayaran, catatan, payment_note, contact_id, identitas_snapshot, context_snapshot, legacy_source_context, created_at, muzakki_id,
          muzakki!inner(id, nama_kk, no_telp),
          qurban_animals!inner(id, nomor, jenis, event_id,
            qurban_events!inner(id, nama, tanggal)
          ),
          qurban_coupons(id, status, coupon_number, token, expires_at, redeemed_at)
        `, { count: 'exact' })

      if (eventId) {
        query = query.eq('qurban_animals.event_id', eventId)
      }
      if (status && status !== 'all') {
        query = query.eq('status_pembayaran', status)
      }
      if (search) {
        query = query.ilike('muzakki.nama_kk', `%${search}%`)
      }

      query = query
        .order('created_at', { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1)

      const { data, error, count } = await query
      if (error) throw error

      const flat: QurbanShareFlat[] = (data || []).map((row) => ({
        id: row.id,
        animal_id: row.animal_id,
        urutan: row.urutan,
        nominal: row.nominal,
        status_pembayaran: row.status_pembayaran as QurbanShareFlat['status_pembayaran'],
        catatan: row.catatan,
        payment_note: (row as unknown as QurbanShare).payment_note,
        contact_id: (row as unknown as QurbanShare).contact_id,
        identitas_snapshot: (row as unknown as QurbanShare).identitas_snapshot,
        context_snapshot: (row as unknown as QurbanShare).context_snapshot,
        legacy_source_context: (row as unknown as QurbanShare).legacy_source_context,
        created_at: row.created_at,
        muzakki_id: row.muzakki_id,
        muzakki_nama: row.muzakki?.nama_kk ?? '',
        muzakki_no_telp: row.muzakki?.no_telp ?? null,
        animal_nomor: row.qurban_animals?.nomor ?? '',
        animal_jenis: (row.qurban_animals?.jenis ?? 'sapi') as QurbanShareFlat['animal_jenis'],
        event_id: row.qurban_animals?.event_id ?? '',
        event_nama: row.qurban_animals?.qurban_events?.nama ?? '',
        event_tanggal: row.qurban_animals?.qurban_events?.tanggal ?? '',
        coupon: row.qurban_coupons?.[0] ?? null,
      }))

      return { data: flat, count: count ?? 0 }
    },
  })
}
