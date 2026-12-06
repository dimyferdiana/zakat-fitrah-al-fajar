import { forwardRef, useEffect, useId, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export type SearchableOption = { id: string; label: string; description?: string }
type Props = Omit<ComponentPropsWithoutRef<'button'>, 'onSelect' | 'value'> & {
  label: string; searchLabel: string; listLabel: string; placeholder: string; selectedLabel: string; selectedId?: string | null
  open: boolean; onOpenChange: (open: boolean) => void; search: string; onSearchChange: (value: string) => void
  options: SearchableOption[]; onSelect: (id: string) => void; status?: ReactNode; loading?: boolean; footer?: ReactNode
}

export const SearchableCombobox = forwardRef<HTMLButtonElement, Props>(function SearchableCombobox({ label, searchLabel, listLabel, placeholder, selectedLabel, selectedId, open, onOpenChange, search, onSearchChange, options, onSelect, status, loading = false, footer, disabled, ...triggerProps }, ref) {
  const [highlight, setHighlight] = useState(0)
  const listId = useId()
  useEffect(() => { setHighlight(0) }, [search, open])
  const choose = (id: string) => { if (loading) return; onOpenChange(false); onSelect(id) }
  return <Popover open={open} onOpenChange={onOpenChange}><PopoverTrigger asChild><Button {...triggerProps} ref={ref} type="button" variant="outline" role="combobox" aria-label={label} aria-expanded={open} aria-controls={listId} disabled={disabled} className="h-10 w-full justify-between font-normal"><span className="truncate">{selectedLabel}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 p-2"><Input autoFocus aria-label={searchLabel} role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls={listId} aria-activedescendant={!loading && !status && options[highlight] ? `${listId}-${highlight}` : undefined} placeholder={placeholder} value={search} onChange={event => onSearchChange(event.target.value)} onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); setHighlight(index => Math.min(index + 1, Math.max(0, options.length - 1))) } else if (event.key === 'ArrowUp') { event.preventDefault(); setHighlight(index => Math.max(index - 1, 0)) } else if (event.key === 'Enter') { event.preventDefault(); if (!loading && !status && options[highlight]) choose(options[highlight].id) } }} /><div id={listId} role="listbox" aria-label={listLabel} className="max-h-64 overflow-y-auto py-1">{status ?? options.map((option, index) => <button key={option.id} id={`${listId}-${index}`} type="button" role="option" aria-selected={selectedId === option.id} onMouseEnter={() => setHighlight(index)} onClick={() => choose(option.id)} className={`flex w-full items-start gap-2 rounded-sm px-2 py-2 text-left text-sm ${index === highlight ? 'bg-accent text-accent-foreground' : ''}`}><span className="min-w-0 flex-1"><span className="block truncate font-medium">{option.label}</span>{option.description && <span className="block truncate text-xs text-muted-foreground">{option.description}</span>}</span></button>)}</div>{footer}</PopoverContent></Popover>
})
