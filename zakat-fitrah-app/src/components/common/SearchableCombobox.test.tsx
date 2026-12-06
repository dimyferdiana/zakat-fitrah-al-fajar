import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { SearchableCombobox } from './SearchableCombobox'

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children: ReactNode }) => children,
  PopoverContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

it('memilih hasil dengan keyboard dan tidak memilih hasil saat data sedang dimuat', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const element = document.createElement('div')
  document.body.append(element)
  const root = createRoot(element)
  const select = vi.fn()
  const changeOpen = vi.fn()
  const render = (loading: boolean) => <SearchableCombobox label="Penerima" searchLabel="Cari penerima" listLabel="Hasil" placeholder="Cari" selectedLabel="Pilih" open onOpenChange={changeOpen} search="" onSearchChange={() => {}} options={[{ id: 'a', label: 'Ahmad' }, { id: 'b', label: 'Budi' }]} onSelect={select} loading={loading} status={loading ? <p>Memuat...</p> : undefined} />
  try {
    await act(async () => root.render(render(false)))
    const input = element.querySelector('input')!
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); })
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })
    expect(select).toHaveBeenCalledWith('b')
    expect(changeOpen).toHaveBeenCalledWith(false)
    select.mockClear()
    await act(async () => root.render(render(true)))
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })
    expect(select).not.toHaveBeenCalled()
    expect(element.textContent).toContain('Memuat...')
  } finally { await act(async () => root.unmount()); element.remove() }
})
