import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { SedekahReceiptForm } from '@/components/sedekah/SedekahReceiptForm'
import { ToolbarBreadcrumb } from '@/components/layouts/ToolbarBreadcrumb'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export default function SedekahReceiptNew() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const allowLeave = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowLeave.current && (dirty || busy) && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  useEffect(() => { setToolbar(document.getElementById('muzakki-toolbar-detail')) }, [])
  useEffect(() => {
    if (!dirty && !busy) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty, busy])
  const goBack = () => { if (!busy) navigate('/sedekah-receipt', { state: { sedekahContext: location.state?.sedekahContext } }) }
  return <div className="flex flex-1 flex-col">{toolbar && createPortal(<div className="flex min-w-0 items-center gap-3"><div className="flex items-center gap-2"><Button type="submit" form="sedekah-baru-form" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</Button><Button type="button" variant="outline" disabled={busy} onClick={goBack}>Buang</Button></div><div className="min-w-0"><ToolbarBreadcrumb previous="Bukti Sedekah" onPrevious={goBack} /><h1 className="truncate text-sm font-semibold">Bukti baru</h1></div></div>, toolbar)}<AlertDialog open={blocker.state === 'blocked'} onOpenChange={open => { if (!open && blocker.state === 'blocked') blocker.reset() }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{busy ? 'Tunggu proses selesai' : 'Buang perubahan?'}</AlertDialogTitle><AlertDialogDescription>{busy ? 'Tunggu proses yang sedang berlangsung sebelum meninggalkan halaman.' : 'Data bukti sedekah yang belum disimpan akan hilang jika Anda meninggalkan halaman.'}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan mengisi</AlertDialogCancel>{!busy && <AlertDialogAction onClick={() => { if (blocker.state === 'blocked') blocker.proceed() }}>Buang perubahan</AlertDialogAction>}</AlertDialogFooter></AlertDialogContent></AlertDialog><div className="w-full max-w-5xl p-4 lg:p-6"><SedekahReceiptForm formId="sedekah-baru-form" externalActions onDirtyChange={setDirty} onBusyChange={setBusy} onSuccess={receiptId => { allowLeave.current = true; setDirty(false); void queryClient.invalidateQueries({ queryKey: ['bukti-sedekah-list'] }); if (receiptId) navigate(`/sedekah-receipt/${receiptId}`, { replace: true, state: { sedekahContext: location.state?.sedekahContext } }); else navigate('/sedekah-receipt', { replace: true, state: { sedekahContext: location.state?.sedekahContext } }) }} /></div></div>
}
