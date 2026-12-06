import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { defaultQurbanShareQuota } from '@/lib/qurbanQuota'
import { contactRpc } from '@/hooks/useContacts'
import type { QurbanCoupon, QurbanCouponWithRecipient, QurbanCouponListParams } from '@/types/qurban'

const COUPONS_QUERY_KEY = 'qurban-coupons'

type CouponDocumentIdentity = NonNullable<QurbanCoupon['document_identity']>
export async function attachCouponDocumentIdentities<T extends QurbanCoupon>(coupons: T[]): Promise<T[]> {
  if (!coupons.length) return coupons
  const identities: CouponDocumentIdentity[] = []
  const ids = [...new Set(coupons.map(coupon => coupon.id))]
  for (let start=0; start<ids.length; start+=100) identities.push(...await contactRpc<CouponDocumentIdentity[]>('qurban_coupon_documents_v1', { p_ids: ids.slice(start,start+100) }))
  const byId = new Map(identities.map(identity => [identity.id, identity]))
  return coupons.map(coupon => ({ ...coupon, document_identity: byId.get(coupon.id) }))
}

export async function assertCouponDocumentCurrent(coupon: QurbanCoupon): Promise<void> {
  const [current] = await contactRpc<CouponDocumentIdentity[]>('qurban_coupon_documents_v1', { p_ids: [coupon.id] })
  if (!current?.verified || !current.identity_name) throw new Error('Identitas kupon belum ditinjau. Tinjau pemetaan sebelum mencetak atau mengunduh.')
  if (!coupon.document_identity || current.fingerprint !== coupon.document_identity.fingerprint) throw new Error('Data kupon telah berubah. Tutup dan buka ulang sebelum mencetak atau mengunduh.')
}

// ---- List query ----
export function useQurbanCouponsByEvent(
  eventId: string | null,
  params: Omit<QurbanCouponListParams, 'eventId'> = {}
) {
  const { recipientType, status, page = 1, pageSize = 20 } = params

  return useQuery({
    queryKey: [COUPONS_QUERY_KEY, eventId, recipientType, status, page, pageSize],
    queryFn: async () => {
      if (!eventId) return { data: [], count: 0 }

      let query = supabase
        .from('qurban_coupons')
        .select(`
          *,
          qurban_event:qurban_events(id, nama, tanggal),
          qurban_share:qurban_shares(id, urutan, nominal,
            qurban_animal:qurban_animals(id, nomor, jenis)
          )
        `, { count: 'exact' })
        .eq('event_id', eventId)

      if (recipientType) query = query.eq('recipient_type', recipientType)
      if (status && status !== 'all') query = query.eq('status', status)
      // For search we do a separate lookup — handled in the component layer
      query = query
        .order('created_at', { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1)

      const { data, error, count } = await query
      if (error) throw error
      return { data: await attachCouponDocumentIdentities((data || []) as QurbanCouponWithRecipient[]), count: count ?? 0 }
    },
    enabled: !!eventId,
  })
}

// Look up a coupon by token (for scan validation — read only, no mutation yet)
export function useCouponByToken(token: string | null) {
  return useQuery({
    queryKey: [COUPONS_QUERY_KEY, 'token', token],
    queryFn: async () => {
      if (!token) return null
      const { data, error } = await supabase
        .from('qurban_coupons')
        .select(`
          *,
          qurban_event:qurban_events(id, nama, tanggal),
          qurban_share:qurban_shares(id, urutan, nominal,
            qurban_animal:qurban_animals(id, nomor, jenis)
          )
        `)
        .eq('token', token)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      return (await attachCouponDocumentIdentities([data as QurbanCouponWithRecipient]))[0]
    },
    enabled: !!token,
  })
}

// ---- Generate muzakki coupon ----
export function useGenerateMuzakkiCoupon() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      shareId,
      eventId,
      muzakkiId,
      expiresAt,
    }: {
      shareId: string
      eventId: string
      muzakkiId: string
      expiresAt: string
    }) => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      // Cancel existing coupon for this share if any
      await supabase
        .from('qurban_coupons')
        .update({ status: 'cancelled' })
        .eq('qurban_share_id', shareId)
        .eq('status', 'active')

      const { data, error } = await supabase
        .from('qurban_coupons')
        .insert({
          event_id: eventId,
          recipient_type: 'muzakki',
          recipient_id: muzakkiId,
          qurban_share_id: shareId,
          expires_at: expiresAt,
          created_by: user.id,
        })
        .select()
        .single()

      if (error) throw error
      return data as QurbanCoupon
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.eventId] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      toast.success('Kupon berhasil dibuat')
    },
    onError: (err: Error) => toast.error(`Gagal membuat kupon: ${err.message}`),
  })
}

// ---- Bulk generate mustahik coupons ----
export function useGenerateMustahikCoupons() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      eventId,
      mustahikIds,
      expiresAt,
    }: {
      eventId: string
      mustahikIds: string[]
      expiresAt: string
    }) => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      if (mustahikIds.length === 0) return []

      // All selected IDs receive a coupon — duplicates are allowed (unique index was dropped)
      const rows = mustahikIds.map((mustahikId) => ({
        event_id: eventId,
        recipient_type: 'mustahik' as const,
        recipient_id: mustahikId,
        expires_at: expiresAt,
        created_by: user.id,
      }))

      const { data, error } = await supabase
        .from('qurban_coupons')
        .insert(rows)
        .select()

      if (error) throw error
      return data
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.eventId] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      toast.success('Kupon berhasil dibuat untuk semua mustahik yang dipilih')
    },
    onError: (err: Error) => toast.error(`Gagal membuat kupon: ${err.message}`),
  })
}

export function redeemErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('ALREADY_REDEEMED')) return 'Kupon sudah pernah ditebus.'
  if (message.includes('WRONG_EVENT')) return 'Kupon tidak berlaku untuk kegiatan yang dipilih.'
  if (message.includes('CANCELLED')) return 'Kupon sudah dibatalkan.'
  if (message.includes('EXPIRED')) return 'Kupon sudah kedaluwarsa.'
  if (message.includes('SHARE_COUPON_REVIEW_REQUIRED')) return 'Kupon share lama perlu ditinjau sebelum digunakan untuk distribusi.'
  if (message.includes('NOT_FOUND')) return 'Kupon tidak ditemukan atau token tidak valid.'
  if (message.includes('FORBIDDEN')) return 'Akun ini tidak diizinkan menebus kupon.'
  return 'Penebusan belum berhasil. Periksa status kupon dan coba lagi.'
}

// ---- Redeem by token ----
export function useRedeemCouponByToken() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      token,
      expectedEventId,
    }: {
      token: string
      expectedEventId: string
    }) => {
      return contactRpc<QurbanCoupon>('qurban_redeem_coupon_v1', { p_event: expectedEventId, p_token: token, p_coupon: null })
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.expectedEventId] })
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, 'token', variables.token] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
    },
    onError: (_error, variables) => {
      // A competing redemption may have changed the coupon after it was displayed.
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, 'token', variables.token] })
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.expectedEventId] })
    },
  })
}

// ---- Redeem manually by coupon id ----
export function useRedeemCouponManually() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ couponId, eventId }: { couponId: string; eventId: string }) => {
      return contactRpc<QurbanCoupon>('qurban_redeem_coupon_v1', { p_event: eventId, p_token: null, p_coupon: couponId })
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.eventId] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      toast.success('Kupon berhasil ditebus')
    },
    onError: (err: Error, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.eventId] })
      toast.error(redeemErrorMessage(err))
    },
  })
}

// ---- Cancel coupon ----
export function useCancelCoupon() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ couponId, eventId, reason, requestId }: { couponId: string; eventId: string; reason: string; requestId: string }) => {
      const client = supabase as unknown as import('@supabase/supabase-js').SupabaseClient
      const { data, error } = await client.rpc('qurban_cancel_coupon_v1', { p_request: requestId, p_event: eventId, p_coupon: couponId, p_reason: reason })
      if (error) throw error
      return data
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.eventId] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      toast.success('Kupon berhasil dibatalkan')
    },
    onError: (err: Error) => toast.error(`Gagal membatalkan kupon: ${err.message}`),
  })
}

// ---- Count-only queries (for progress stats without pagination interference) ----
export function useQurbanCouponCounts(eventId: string | null, recipientType: 'mustahik' | 'muzakki') {
  return useQuery({
    queryKey: [COUPONS_QUERY_KEY, eventId, 'counts', recipientType],
    queryFn: async () => {
      if (!eventId) return { total: 0, redeemed: 0, active: 0 }

      const [totalRes, redeemedRes, activeRes] = await Promise.all([
        supabase
          .from('qurban_coupons')
          .select('*', { count: 'exact', head: true })
          .eq('event_id', eventId)
          .eq('recipient_type', recipientType),
        supabase
          .from('qurban_coupons')
          .select('*', { count: 'exact', head: true })
          .eq('event_id', eventId)
          .eq('recipient_type', recipientType)
          .eq('status', 'redeemed'),
        supabase
          .from('qurban_coupons')
          .select('*', { count: 'exact', head: true })
          .eq('event_id', eventId)
          .eq('recipient_type', recipientType)
          .eq('status', 'active'),
      ])

      return {
        total: totalRes.count ?? 0,
        redeemed: redeemedRes.count ?? 0,
        active: activeRes.count ?? 0,
      }
    },
    enabled: !!eventId,
  })
}

// ---- Fetch distribution coupons for a single muzakki ----
export function useMuzakkiDistributionCoupons(eventId: string | null, muzakkiId: string | null) {
  return useQuery({
    queryKey: [COUPONS_QUERY_KEY, eventId, 'muzakki-distribution', muzakkiId],
    queryFn: async () => {
      if (!eventId || !muzakkiId) return []
      return fetchMuzakkiDistributionCouponsForIds(eventId, [muzakkiId])
    },
    enabled: !!eventId && !!muzakkiId,
  })
}

// ---- Muzakki distribution status (for pengurban panel) ----
export interface MuzakkiDistributionStatus {
  muzakki_id: string
  nama_kk: string
  no_telp: string | null
  hasSapi: boolean
  hasKambing: boolean
  targetCount: number
  currentCount: number
  deficit: number
}

export function useQurbanMuzakkiDistributionStatus(eventId: string | null) {
  return useQuery({
    queryKey: ['qurban-muzakki-distribution-status', eventId],
    queryFn: async (): Promise<MuzakkiDistributionStatus[]> => {
      if (!eventId) return []

      // 1. Get all animals for this event with their shares and muzakki
      const { data: animals, error: animalsError } = await supabase
        .from('qurban_animals')
        .select(`
          id,
          jenis,
          qurban_shares(
            muzakki_id,
            contact_id,
            status_pembayaran,
            muzakki(id, nama_kk, no_telp)
          )
        `)
        .eq('event_id', eventId)

      if (animalsError) throw animalsError

      // 2. Get existing distribution coupons (share_id IS NULL = distribution, not ownership)
      const { data: coupons, error: couponsError } = await supabase
        .from('qurban_coupons')
        .select('recipient_id,contact_id')
        .eq('event_id', eventId)
        .eq('recipient_type', 'muzakki')
        .is('qurban_share_id', null)
        .in('status', ['active', 'redeemed'])

      if (couponsError) throw couponsError

      // 3. Build coupon count map
      const couponCountMap = new Map<string, number>()
      const couponCountByContact = new Map<string, number>()
      for (const c of (coupons ?? []) as unknown as { recipient_id: string; contact_id: string | null }[]) {
        if (c.contact_id) couponCountByContact.set(c.contact_id, (couponCountByContact.get(c.contact_id) ?? 0) + 1)
        else couponCountMap.set(c.recipient_id, (couponCountMap.get(c.recipient_id) ?? 0) + 1)
      }

      // 4. Aggregate per muzakki
      const muzakkiMap = new Map<string, MuzakkiDistributionStatus>()
      for (const animal of animals ?? []) {
        const jenis = animal.jenis as 'sapi' | 'kambing'
        for (const share of (animal.qurban_shares) ?? []) {
          const shareData = share as typeof share & { contact_id: string | null }
          const shareQuota = defaultQurbanShareQuota(jenis, share.status_pembayaran)
          if (shareQuota === 0) continue
          const muzakkiId = share.muzakki_id as string
          const m = share.muzakki as { id: string; nama_kk: string; no_telp: string | null } | null
          if (!muzakkiMap.has(muzakkiId)) {
            muzakkiMap.set(muzakkiId, {
              muzakki_id: muzakkiId,
              nama_kk: m?.nama_kk ?? '—',
              no_telp: m?.no_telp ?? null,
              hasSapi: false,
              hasKambing: false,
              targetCount: 0,
              currentCount: (couponCountMap.get(muzakkiId) ?? 0) + (shareData.contact_id ? couponCountByContact.get(shareData.contact_id) ?? 0 : 0),
              deficit: 0,
            })
          }
          const entry = muzakkiMap.get(muzakkiId)!
          if (jenis === 'sapi') entry.hasSapi = true
          if (jenis === 'kambing') entry.hasKambing = true
          entry.targetCount += shareQuota
        }
      }

      // 5. Calculate targets and deficits
      return Array.from(muzakkiMap.values()).map((entry) => {
        const target = entry.targetCount
        return {
          ...entry,
          targetCount: target,
          deficit: Math.max(0, target - entry.currentCount),
        }
      }).sort((a, b) => a.nama_kk.localeCompare(b.nama_kk))
    },
    enabled: !!eventId,
  })
}

// ---- Generate pengurban distribution coupons ----
export function useGeneratePengurbanDistributionCoupons() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      eventId,
      items,
      expiresAt,
    }: {
      eventId: string
      items: { muzakkiId: string; count: number }[]
      expiresAt: string
    }) => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const itemsWithCoupons = items.filter((i) => i.count > 0)
      if (itemsWithCoupons.length === 0) return []

      const rows = itemsWithCoupons.flatMap(({ muzakkiId, count }) =>
        Array.from({ length: count }).map(() => ({
          event_id: eventId,
          recipient_type: 'muzakki' as const,
          recipient_id: muzakkiId,
          qurban_share_id: null,
          expires_at: expiresAt,
          created_by: user.id,
        }))
      )

      const { data, error } = await supabase
        .from('qurban_coupons')
        .insert(rows)
        .select()

      if (error) throw error
      return data
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.eventId] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      queryClient.invalidateQueries({ queryKey: ['qurban-muzakki-distribution-status', variables.eventId] })
      toast.success('Kupon pengurban berhasil dibuat')
    },
    onError: (err: Error) => toast.error(`Gagal membuat kupon: ${err.message}`),
  })
}

// ---- Fetch all distribution coupons for given muzakki IDs (imperative, for bulk download) ----
export async function fetchMuzakkiDistributionCouponsForIds(
  eventId: string,
  muzakkiIds: string[]
): Promise<QurbanCoupon[]> {
  if (muzakkiIds.length === 0) return []
  const client = supabase as unknown as import('@supabase/supabase-js').SupabaseClient
  const contactIds = new Set<string>()
  for (let start=0; start<muzakkiIds.length; start+=100) for (let offset=0; ; offset+=500) {
    const { data, error } = await client.from('qurban_shares').select('id,contact_id').eq('event_id',eventId).in('muzakki_id',muzakkiIds.slice(start,start+100)).order('id',{ascending:true}).range(offset,offset+499)
    if (error) throw error
    for (const share of data ?? []) if (share.contact_id) contactIds.add(share.contact_id as string)
    if ((data?.length ?? 0)<500) break
  }
  const coupons = new Map<string,QurbanCoupon>()
  const collect = async (column: 'contact_id' | 'recipient_id', ids: string[], legacyOnly: boolean) => {
    for (let start=0; start<ids.length; start+=100) for (let offset=0; ; offset+=500) {
      let query = client.from('qurban_coupons').select('*').eq('event_id',eventId).eq('recipient_type','muzakki').is('qurban_share_id',null).in('status',['active','redeemed']).in(column,ids.slice(start,start+100))
      if (legacyOnly) query=query.is('contact_id',null)
      const {data,error}=await query.order('id',{ascending:true}).range(offset,offset+499)
      if (error) throw error
      for (const coupon of (data ?? []) as QurbanCoupon[]) coupons.set(coupon.id,coupon)
      if ((data?.length ?? 0)<500) break
    }
  }
  await collect('contact_id',[...contactIds],false)
  await collect('recipient_id',muzakkiIds,true)
  return attachCouponDocumentIdentities([...coupons.values()])
}

export async function fetchQurbanCouponsForIds(eventId: string, couponIds: string[]): Promise<QurbanCoupon[]> {
  const coupons: QurbanCoupon[] = []
  for (let start=0; start<couponIds.length; start+=100) {
    const { data, error } = await supabase.from('qurban_coupons').select('*').eq('event_id',eventId).in('id',couponIds.slice(start,start+100))
    if (error) throw error
    coupons.push(...(data || []) as QurbanCoupon[])
  }
  if (coupons.length !== new Set(couponIds).size) throw new Error('Sebagian kupon tidak tersedia atau tidak diizinkan.')
  return attachCouponDocumentIdentities(coupons)
}

// ---- Update expiry ----
export function useUpdateCouponExpiry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      couponIds,
      expiresAt,
    }: {
      couponIds: string[]
      eventId: string
      expiresAt: string
    }) => {
      const { error } = await supabase
        .from('qurban_coupons')
        .update({ expires_at: expiresAt })
        .in('id', couponIds)
      if (error) throw error
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [COUPONS_QUERY_KEY, variables.eventId] })
      queryClient.invalidateQueries({ queryKey: ['qurban-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['contacts', 'qurban-history'] })
      toast.success('Tanggal berlaku kupon berhasil diperbarui')
    },
    onError: (err: Error) => toast.error(`Gagal memperbarui expiry: ${err.message}`),
  })
}
