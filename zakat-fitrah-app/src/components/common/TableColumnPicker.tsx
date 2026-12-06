import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import type { SupabaseClient } from '@supabase/supabase-js'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SlidersHorizontal } from 'lucide-react'

export function useTableColumns(page: string, defaults: string[]) {
  const { user } = useAuth()
  const [columns, setColumns] = useState(defaults)
  useEffect(() => { let active = true; setColumns(defaults); if (user?.id && import.meta.env.VITE_OFFLINE_MODE !== 'true') void (supabase as unknown as SupabaseClient).from('table_column_preferences').select('columns').eq('user_id', user.id).eq('page', page).maybeSingle().then(({ data, error }) => { if (!active) return; if (error) { toast.error('Pengaturan kolom belum dapat dimuat.'); return } if (data && Array.isArray(data.columns)) setColumns(data.columns.filter((key: string) => defaults.includes(key))) }); return () => { active = false } }, [user?.id, page])
  const toggle = async (key: string, checked: boolean) => { const next = checked ? defaults.filter(item => columns.includes(item) || item === key) : columns.filter(item => item !== key); if (!next.length) return; const previous = columns; setColumns(next); if (user?.id && import.meta.env.VITE_OFFLINE_MODE !== 'true') { const { error } = await (supabase as unknown as SupabaseClient).from('table_column_preferences').upsert({ user_id: user.id, page, columns: next }); if (error) { setColumns(previous); toast.error('Pengaturan kolom belum dapat disimpan.') } } }
  return { columns, toggle }
}
export function ColumnPicker({ options, columns, toggle }: { options: { key: string; label: string }[]; columns: string[]; toggle: (key: string, checked: boolean) => void }) {
  return <Popover><PopoverTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Atur kolom"><SlidersHorizontal className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent align="end" className="w-56 space-y-3"><p className="text-sm font-semibold">Kolom ditampilkan</p>{options.map(option => <label key={option.key} className="flex items-center gap-2 text-sm"><Checkbox checked={columns.includes(option.key)} disabled={columns.length === 1 && columns.includes(option.key)} onCheckedChange={value => toggle(option.key, value === true)} />{option.label}</label>)}</PopoverContent></Popover>
}
