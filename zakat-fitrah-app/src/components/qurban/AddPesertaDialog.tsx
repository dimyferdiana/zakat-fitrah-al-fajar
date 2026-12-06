import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { QurbanAssignForm } from '@/components/qurban/QurbanAssignForm'

export interface AddPesertaDialogProps { open: boolean; onOpenChange: (open: boolean) => void; onSuccess: () => void; eventId?: string }
export function AddPesertaDialog({ open, onOpenChange, onSuccess, eventId }: AddPesertaDialogProps) {
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Tambah Peserta Qurban</DialogTitle></DialogHeader>{open && <QurbanAssignForm eventId={eventId} onDone={() => { onSuccess(); onOpenChange(false) }} />}</DialogContent></Dialog>
}
export default AddPesertaDialog
