import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { AccountLedgerTable } from './AccountLedgerTable'

it('menampilkan tanggal, jenis dan nilai dari entri buku besar', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const container = document.createElement('div'); document.body.append(container); const root = createRoot(container)
  await act(async () => root.render(<AccountLedgerTable entries={[{ id: 'u1', entry_date: '2026-01-05', entry_type: 'REKONSILIASI', amount_rp: -1234, running_balance_after_rp: 0, saldo_hitung_rp: 8766, notes: 'Selisih kas' }]} />))
  expect(container.textContent).toContain('REKONSILIASI'); expect(container.textContent).toMatch(/1[.\s]234/); expect(container.textContent).toMatch(/8[.\s]766/); expect(container.textContent).toContain('Selisih kas')
  await act(async () => root.unmount()); container.remove()
})
