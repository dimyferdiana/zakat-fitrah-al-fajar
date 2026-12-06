import { useQuery } from '@tanstack/react-query'
import { contactRpc } from '@/hooks/useContacts'
import type { QurbanDashboardStats } from '@/types/qurban'

export function useQurbanDashboardStats(eventId?: string | null) {
  return useQuery({
    queryKey: ['qurban-dashboard', eventId],
    queryFn: () => contactRpc<QurbanDashboardStats>('qurban_dashboard_contact_v1', { p_event: eventId ?? null }),
  })
}
