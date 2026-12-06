import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { QurbanAssignForm } from '@/components/qurban/QurbanAssignForm'
import type { QurbanAnimal } from '@/types/qurban'

export interface SlotAssignDialogProps { open: boolean; onOpenChange: (open: boolean) => void; animal: QurbanAnimal; urutan: number; suggestedNominal: number }
export function SlotAssignDialog({ open, onOpenChange, animal, urutan, suggestedNominal }: SlotAssignDialogProps) {
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Tambah Peserta - Slot {urutan} ({animal.nomor})</DialogTitle></DialogHeader>{open && <QurbanAssignForm animal={animal} slot={urutan} suggestedNominal={suggestedNominal} onDone={() => onOpenChange(false)} />}</DialogContent></Dialog>
}
