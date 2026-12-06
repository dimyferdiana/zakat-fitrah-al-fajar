import { useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export function UnsavedNavigationGuard({ title, description }: { title: string; description: string }) {
  const proceeding = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search)
  return <AlertDialog open={blocker.state === 'blocked'} onOpenChange={open => { if (!open && !proceeding.current && blocker.state === 'blocked') blocker.reset() }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Lanjutkan mengedit</AlertDialogCancel><AlertDialogAction onClick={() => { proceeding.current = true; if (blocker.state === 'blocked') blocker.proceed() }}>Buang perubahan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
}
