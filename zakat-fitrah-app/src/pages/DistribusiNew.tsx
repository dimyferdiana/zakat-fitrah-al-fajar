import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { DistribusiForm } from '@/components/distribusi/DistribusiForm'
import { useCreateDistribusi } from '@/hooks/useDistribusi'
import { useTahunZakatList } from '@/hooks/useDashboard'
import { ToolbarBreadcrumb } from '@/components/layouts/ToolbarBreadcrumb'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export default function DistribusiNew() {
  const navigate = useNavigate()
  const location = useLocation()
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
  const [dirty, setDirty] = useState(false)
  const allowLeave = useRef(false)
  const mutation = useCreateDistribusi()
  const tahun = useTahunZakatList()
  const requestedYear = typeof location.state?.tahunZakatId === 'string' ? location.state.tahunZakatId : ''
  const selectedYear = requestedYear ? tahun.data?.find(item => item.id === requestedYear) : tahun.data?.find(item => item.is_active)
  const yearId = selectedYear?.id ?? ''
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowLeave.current && (dirty || mutation.isPending) && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  useEffect(() => { setToolbar(document.getElementById('muzakki-toolbar-detail')) }, [])
  useEffect(() => {
    if (!dirty && !mutation.isPending) return
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty, mutation.isPending])
  const back = () => { if (!mutation.isPending) navigate('/distribusi', { state: { distribusiContext: location.state?.distribusiContext } }) }
  const submit = async (values: Parameters<ComponentProps<typeof DistribusiForm>['onSubmit']>[0]) => {
    if (!yearId || mutation.isPending) return
    try {
      await mutation.mutateAsync({ mustahik_id: values.mustahik_id, tahun_zakat_id: yearId, jenis_distribusi: values.jenis_distribusi, jumlah: values.jumlah, tanggal_distribusi: format(values.tanggal_distribusi, 'yyyy-MM-dd'), tag_id: values.tag_id ?? null })
      allowLeave.current = true
      setDirty(false)
      navigate('/distribusi', { state: { distribusiContext: location.state?.distribusiContext } })
    } catch { /* Mutation reports the error; keep the form for review. */ }
  }
  return <div className="flex flex-1 flex-col">{toolbar && createPortal(<div className="flex min-w-0 items-center gap-3"><div className="flex items-center gap-2"><Button type="submit" form="distribusi-baru" disabled={!yearId || mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : 'Simpan'}</Button><Button type="button" variant="outline" disabled={mutation.isPending} onClick={back}>Buang</Button></div><div className="min-w-0"><ToolbarBreadcrumb previous="Distribusi Zakat" onPrevious={back} /><h1 className="truncate text-sm font-semibold">Distribusi baru</h1></div></div>, toolbar)}<AlertDialog open={blocker.state === 'blocked'} onOpenChange={open => { if (!open && blocker.state === 'blocked') blocker.reset() }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{mutation.isPending ? 'Tunggu proses selesai' : 'Buang perubahan?'}</AlertDialogTitle><AlertDialogDescription>{mutation.isPending ? 'Penyimpanan sedang berlangsung. Tunggu hingga selesai.' : 'Data distribusi yang belum disimpan akan hilang jika Anda meninggalkan halaman.'}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan mengisi</AlertDialogCancel>{!mutation.isPending && <AlertDialogAction onClick={() => { if (blocker.state === 'blocked') blocker.proceed() }}>Buang perubahan</AlertDialogAction>}</AlertDialogFooter></AlertDialogContent></AlertDialog><main className="w-full p-4 lg:p-6">{tahun.isLoading ? <p>Memuat tahun zakat...</p> : tahun.isError ? <div role="alert">Tahun zakat belum dapat dimuat. <Button variant="link" onClick={() => void tahun.refetch()}>Coba lagi</Button></div> : !selectedYear ? <p role="alert">Tahun zakat tidak tersedia. Pilih tahun di halaman Distribusi Zakat terlebih dahulu.</p> : <div className="w-full space-y-4"><p className="text-sm text-muted-foreground">Tahun zakat: {selectedYear.tahun_hijriah} ({selectedYear.tahun_masehi})</p><DistribusiForm formId="distribusi-baru" onDirtyChange={setDirty} onSubmit={submit} isSubmitting={mutation.isPending} tahunZakatId={yearId} /></div>}</main></div>
}
