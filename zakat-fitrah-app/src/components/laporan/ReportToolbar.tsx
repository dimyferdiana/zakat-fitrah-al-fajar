import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Download, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
export function ReportToolbar({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  useEffect(() => { setTarget(document.getElementById('muzakki-toolbar-search')) }, [])
  return target ? createPortal(children, target) : null
}

export function ReportExport({ onPDF, onExcel, disabled = false, info, children }: { onPDF: () => void; onExcel: () => void; disabled?: boolean; info: ReactNode; children?: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  useEffect(() => { setTarget(document.getElementById('muzakki-toolbar-view')) }, [])
  return target ? createPortal(
    <>
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Informasi laporan" title="Informasi laporan"><Info className="h-4 w-4" /></Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Informasi laporan</DialogTitle>
          <DialogDescription>{info}</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Ekspor laporan" title="Ekspor laporan" disabled={disabled}><Download className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onPDF}>PDF</DropdownMenuItem>
        <DropdownMenuItem onClick={onExcel}>Excel</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {children && <><span aria-hidden="true" className="mx-1 h-6 w-px self-center bg-border" />{children}</>}
    </>, target) : null
}
