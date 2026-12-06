import type { BulkRow } from './bulk'

/** Additional identity and coverage required when a bulk row includes zakat fitrah. */
export type BulkZakatRow = BulkRow & {
  jumlahJiwa: number
  cakupan: 'diri_sendiri' | 'keluarga'
  penanggungJawabId: string | null
  penanggungJawabNama: string | null
  namaCakupan: string
}
