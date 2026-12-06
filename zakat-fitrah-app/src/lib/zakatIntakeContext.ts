export type ZakatIntakeContextValue = {
  jumlah_jiwa: number
  cakupan: 'diri_sendiri' | 'keluarga'
  penanggung_jawab_contact_id: string | null
  pembayar_contact_id?: string
  anggota: string[]
}
export const newZakatContext = (): ZakatIntakeContextValue => ({ jumlah_jiwa: 1, cakupan: 'diri_sendiri', penanggung_jawab_contact_id: null, anggota: [] })
