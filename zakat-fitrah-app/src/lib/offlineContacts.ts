import { offlineStore } from '@/lib/offlineStore'
import { mockAuthService } from '@/lib/mockAuth'
import type { Contact } from '@/hooks/useContacts'

const operations = new Map<string, { signature: string; result: unknown }>()
const fail = (message: string): never => { throw Object.assign(new Error(message), { code: 'P0001' }) }
const stringValue = (value: unknown) => typeof value === 'string' ? value : ''
const opt = (value: unknown) => stringValue(value).trim() || null

/** Local demo data is isolated in memory; it never synchronizes to the server. */
export async function offlineContactRpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const session = await mockAuthService.getSession()
  if (!session?.user?.is_active || !['admin', 'petugas'].includes(session.user.role)) throw Object.assign(new Error('FORBIDDEN'), { code: '42501' })
  const request = name === 'zakat_import_contact_row_v1' ? `${stringValue(args.p_batch)}:${stringValue(args.p_row)}` : stringValue(args.p_request)
  if (name === 'zakat_import_contact_row_v1' && (!stringValue(args.p_batch) || !stringValue(args.p_row))) fail('VALIDATION_ERROR: batch')
  if (['contact_create_v1', 'contact_update_v1', 'contact_set_active_v1', 'zakat_contact_person_v1', 'zakat_register_muzakki_v1', 'zakat_register_mustahik_v1'].includes(name) && !request) fail('VALIDATION_ERROR: request_id')
  const opKey = request ? `${session.user.id}:${name}:${request}` : ''
  const signature = JSON.stringify(args)
  const prior = opKey ? operations.get(opKey) : undefined
  if (prior) { if (prior.signature !== signature) fail('REQUEST_MISMATCH'); return structuredClone(prior.result) }
  let result: unknown
  switch (name) {
    case 'contact_list_v1': {
      const search = stringValue(args.p_search).toLowerCase(); const active = args.p_active
      const list = offlineStore.contacts.filter(c => (active == null || c.active === active) && (!search || [c.id, c.full_name, c.phone ?? ''].some(v => v.toLowerCase().includes(search)))).sort((a, b) => a.full_name.localeCompare(b.full_name))
      const page = Number(args.p_page) || 1, size = Number(args.p_page_size) || 20
      result = { total: list.length, data: list.slice((page - 1) * size, page * size) }; break
    }
    case 'contact_get_v1': result = offlineStore.contacts.find(c => c.id === args.p_id) ?? fail('NOT_FOUND'); break
    case 'contact_candidates_v1': result = offlineStore.contacts.filter(c => c.full_name.toLowerCase() === stringValue(args.p_name).trim().toLowerCase()); break
    case 'contact_create_v1': {
      const data = args.p_data as Record<string, unknown>; const fullName = stringValue(data?.full_name).trim(); const nik = opt(data?.nik)
      if (!fullName || fullName.length > 200 || (nik && !/^\d{16}$/.test(nik))) fail('VALIDATION_ERROR: identity')
      if (offlineStore.contacts.some(c => c.full_name.toLowerCase() === fullName.toLowerCase()) && !opt(args.p_distinct_reason)) fail('DUPLICATE_CANDIDATE')
      if (nik && offlineStore.contacts.some(c => c.nik === nik)) fail('DUPLICATE_NIK')
      const contact: Contact = { id: `demo-contact-${crypto.randomUUID()}`, full_name: fullName, address: opt(data.address), phone: opt(data.phone), rt: opt(data.rt), rw: opt(data.rw), nik, gender: opt(data.gender), birth_date: opt(data.birth_date), notes: opt(data.notes), active: true, version: 1 }
      offlineStore.contacts = [...offlineStore.contacts, contact]; result = contact; break
    }
    case 'contact_update_v1': {
      const old = offlineStore.contacts.find(c => c.id === args.p_id) ?? fail('NOT_FOUND')
      if (old.version !== args.p_expected_version) fail('VERSION_CONFLICT')
      if (!opt(args.p_reason)) fail('VALIDATION_ERROR: reason')
      const data = args.p_data as Partial<Contact>
      if (!data || Object.keys(data).some(key => !['full_name', 'address', 'phone', 'rt', 'rw', 'nik', 'gender', 'birth_date', 'notes'].includes(key))) fail('VALIDATION_ERROR: field')
      const updated = { ...old, ...data, version: old.version + 1 }
      if (!updated.full_name?.trim()) fail('VALIDATION_ERROR: identity')
      if (updated.nik && !/^\d{16}$/.test(updated.nik)) fail('VALIDATION_ERROR: identity')
      if (updated.nik && offlineStore.contacts.some(c => c.id !== old.id && c.nik === updated.nik)) fail('DUPLICATE_NIK')
      offlineStore.contacts = offlineStore.contacts.map(c => c.id === old.id ? updated : c)
      offlineStore.muzakki = offlineStore.muzakki.map(m => m.contact_id === old.id ? { ...m, nama_kk: updated.full_name, alamat: updated.address ?? '', no_telp: updated.phone } : m)
      offlineStore.mustahik = offlineStore.mustahik.map(m => m.contact_id === old.id ? { ...m, nama: updated.full_name, alamat: updated.address ?? '', no_telp: updated.phone } : m)
      result = updated; break
    }
    case 'contact_set_active_v1': {
      const old = offlineStore.contacts.find(c => c.id === args.p_id) ?? fail('NOT_FOUND')
      if (old.version !== args.p_expected_version) fail('VERSION_CONFLICT')
      if (!opt(args.p_reason) || typeof args.p_active !== 'boolean') fail('VALIDATION_ERROR: status')
      const updated = { ...old, active: args.p_active as boolean, version: old.version + 1 }; offlineStore.contacts = offlineStore.contacts.map(c => c.id === old.id ? updated : c); result = updated; break
    }
    case 'zakat_contact_person_v1':
    case 'zakat_register_muzakki_v1': {
      const c = offlineStore.requireContact(stringValue(args.p_contact))
      const person = offlineStore.addMuzakki({ nama_kk: c.full_name, alamat: c.address ?? '', no_telp: c.phone, contact_id: c.id })
      result = { contact_id: c.id, muzakki_id: person.id, is_active: true }; break
    }
    case 'zakat_contact_for_person_v1': {
      const person = offlineStore.getMuzakkiById(stringValue(args.p_person)) ?? fail('NOT_FOUND')
      result = { person_id: person.id, contact_id: person.contact_id ?? null, status: person.contact_id ? 'linked' : 'unreviewed' }; break
    }
    case 'zakat_mustahik_candidates_v1': {
      offlineStore.requireContact(stringValue(args.p_contact)); result = offlineStore.mustahik.filter(m => m.contact_id === args.p_contact); break
    }
    case 'zakat_import_contact_row_v1': {
      const batch = stringValue(args.p_batch), row = stringValue(args.p_row)
      let contactId = stringValue(args.p_contact)
      if (args.p_decision === 'create' && !contactId) {
        const created = await offlineContactRpc('contact_create_v1', { p_request: `import-create:${batch}:${row}`, p_data: args.p_data, p_distinct_reason: args.p_reason }) as Contact
        contactId = created.id
      } else if (args.p_decision !== 'use' || !contactId || args.p_data != null || args.p_reason != null) fail('VALIDATION_ERROR: decision')
      const person = await offlineContactRpc('zakat_contact_person_v1', { p_request: `import-person:${batch}:${row}`, p_contact: contactId }) as { muzakki_id: string }
      result = { batch, row, contact_id: contactId, muzakki_id: person.muzakki_id }; break
    }
    case 'zakat_register_mustahik_v1': {
      const contact = offlineStore.requireContact(stringValue(args.p_contact)); const data = args.p_data as Record<string, unknown>
      const category = stringValue(data?.kategori_id); const members = Number(data?.jumlah_anggota); const existingId = opt(args.p_existing)
      if (!offlineStore.kategoriMustahik.some(c => c.id === category) || !Number.isInteger(members) || members < 1) fail('VALIDATION_ERROR: program')
      let item = offlineStore.mustahik.find(m => m.contact_id === contact.id)
      if (item && existingId && item.id !== existingId) fail('PROGRAM_ALREADY_LINKED')
      if (!item && existingId) {
        item = offlineStore.mustahik.find(m => m.id === existingId) ?? fail('NOT_FOUND')
        if (item.contact_id && item.contact_id !== contact.id) fail('PROGRAM_ALREADY_LINKED')
      }
      const fields = { nama: contact.full_name, alamat: contact.address ?? '', no_telp: contact.phone, contact_id: contact.id, kategori_id: category, jumlah_anggota: members, catatan: opt(data.catatan), kategori_mustahik: offlineStore.kategoriMustahik.find(c => c.id === category) }
      if (item) { if (existingId) { item = { ...item, ...fields }; offlineStore.mustahik = offlineStore.mustahik.map(m => m.id === item!.id ? item! : m) } }
      else item = offlineStore.addMustahik({ ...fields, is_active: true, is_data_lama: false })
      result = item; break
    }
    case 'contact_family_list_v1': case 'contact_audit_list_v1': result = []; break
    case 'contact_status_impact_v1': result = { family: 0, legacy_sources: 0, mustahik: 0, zakat: 0, qurban_shares: 0, loan_customers: 0, linked_accounts: 0, note: 'Data demo hanya tersimpan dalam memori.' }; break
    case 'contact_source_queue_v1': result = { total: 0, data: [] }; break
    default: fail('Fitur ini belum tersedia dalam mode demo.')
  }
  if (opKey) operations.set(opKey, { signature, result: structuredClone(result) })
  return result
}
