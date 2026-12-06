import { describe, expect, it } from 'vitest'
import { defaultQurbanShareQuota } from './qurbanQuota'

describe('kuota awal bagian Qurban', () => {
  it('menjumlahkan setiap bagian yang lunas menurut jenis hewan', () => {
    const shares = [['sapi', 'lunas'], ['sapi', 'lunas'], ['kambing', 'lunas'], ['sapi', 'belum_bayar']]
    expect(shares.reduce((total, [animal, status]) => total + defaultQurbanShareQuota(animal, status), 0)).toBe(13)
  })

  it('tidak memberikan kuota untuk bagian belum lunas atau jenis yang tidak dikenal', () => {
    expect(defaultQurbanShareQuota('kambing', 'belum_bayar')).toBe(0)
    expect(defaultQurbanShareQuota('lain', 'lunas')).toBe(0)
  })
})
