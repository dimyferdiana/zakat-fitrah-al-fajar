import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offlineStore } from '@/lib/offlineStore'
import { offlineContactRpc } from '@/lib/offlineContacts'

vi.mock('@/lib/mockAuth', () => ({ mockAuthService: { getSession: vi.fn(async () => ({ user: { id: 'demo-admin', role: 'admin', is_active: true } })) } }))
describe('kontrak Kontak pada data demo', () => {
  let contacts: typeof offlineStore.contacts; let persons: typeof offlineStore.muzakki; let beneficiaries: typeof offlineStore.mustahik; let income: typeof offlineStore.pemasukanUang; let distributions: typeof offlineStore.distribusi
  beforeEach(() => { contacts = offlineStore.contacts; persons = offlineStore.muzakki; beneficiaries = offlineStore.mustahik; income = offlineStore.pemasukanUang; distributions = offlineStore.distribusi })
  afterEach(() => { offlineStore.contacts = contacts; offlineStore.muzakki = persons; offlineStore.mustahik = beneficiaries; offlineStore.pemasukanUang = income; offlineStore.distribusi = distributions })
  it('memakai satu Kontak untuk pembayar dan mustahik, serta menolak Kontak nonaktif', async () => {
    const request = crypto.randomUUID(); const args = { p_request: request, p_data: { full_name: `Individu Demo ${request}` }, p_distinct_reason: null }
    const contact = await offlineContactRpc('contact_create_v1', args) as { id: string; version: number }
    expect((await offlineContactRpc('contact_create_v1', args) as { id: string }).id).toBe(contact.id)
    const payer = await offlineContactRpc('zakat_contact_person_v1', { p_request: crypto.randomUUID(), p_contact: contact.id }) as { muzakki_id: string }
    const recipient = await offlineContactRpc('zakat_register_mustahik_v1', { p_request: crypto.randomUUID(), p_contact: contact.id, p_existing: null, p_data: { kategori_id: 'km-01', jumlah_anggota: 2 } }) as { id: string; contact_id: string }
    expect(recipient.contact_id).toBe(contact.id)
    const base = { tahun_zakat_id: 'tz-2026', muzakki_id: payer.muzakki_id, kategori: 'zakat_fitrah_uang' as const, akun: 'kas' as const, jumlah_uang_rp: 45000, tanggal: '2026-03-01' }
    const receipt = offlineStore.addPemasukanUang({ ...base, konteks_zakat: { jumlah_jiwa: 2, cakupan: 'keluarga', penanggung_jawab_contact_id: null, anggota: [] } })
    expect(receipt.konteks_zakat).toMatchObject({ pembayar_contact_id: contact.id, penanggung_jawab_contact_id: contact.id, jumlah_jiwa: 2 })
    await offlineContactRpc('contact_update_v1', { p_request: crypto.randomUUID(), p_id: contact.id, p_expected_version: contact.version, p_data: { full_name: 'Nama baru' }, p_reason: 'uji' })
    expect(receipt.identitas_snapshot?.nama).toBe(args.p_data.full_name)
    expect(offlineStore.getMuzakkiById(payer.muzakki_id)?.nama_kk).toBe('Nama baru')
    await offlineContactRpc('contact_set_active_v1', { p_request: crypto.randomUUID(), p_id: contact.id, p_expected_version: contact.version + 1, p_active: false, p_reason: 'uji' })
    expect(() => offlineStore.addPemasukanUang(base)).toThrow('Kontak demo')
    expect(() => offlineStore.addDistribusi({ mustahik_id: recipient.id, tahun_zakat_id: 'tz-2026', jenis_distribusi: 'beras', jumlah: 1, tanggal_distribusi: '2026-03-01', status: 'pending', catatan: null })).toThrow('Kontak demo')
    expect(offlineStore.updatePemasukanUang(receipt.id, { catatan: 'koreksi lama' }).catatan).toBe('koreksi lama')
  })
  it('menolak penerima lama yang belum dipetakan dan pembayar yang hilang', () => {
    const legacy = offlineStore.mustahik.find(m => !m.contact_id && m.is_active)!
    expect(legacy).toBeDefined()
    expect(() => offlineStore.addDistribusi({ mustahik_id: legacy.id, tahun_zakat_id: 'tz-2026', jenis_distribusi: 'beras', jumlah: 1, tanggal_distribusi: '2026-03-01', status: 'pending', catatan: null })).toThrow('Kontak demo')
    expect(() => offlineStore.addPemasukanUang({ tahun_zakat_id: 'tz-2026', muzakki_id: 'missing', kategori: 'infak_sedekah_uang', akun: 'kas', jumlah_uang_rp: 1, tanggal: '2026-03-01' })).toThrow('pembayar')
  })
  it('menolak penyelesaian distribusi yang melebihi stok demo', () => {
    const sample = offlineStore.distribusi[0]
    const remaining = offlineStore.getStokSummary(sample.tahun_zakat_id).sisa_beras
    const pending = { ...sample, id: 'pending-stock-test', jenis_distribusi: 'beras' as const, status: 'pending' as const, jumlah: Math.max(0, remaining) + 1 }
    offlineStore.distribusi = [...offlineStore.distribusi, pending]
    expect(() => offlineStore.updateDistribusiStatus(pending.id, 'selesai')).toThrow('Stok zakat tidak mencukupi')
    expect(offlineStore.distribusi.find(item => item.id === pending.id)?.status).toBe('pending')
  })
})
