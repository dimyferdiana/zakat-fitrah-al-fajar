import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import type { QurbanEvent } from '@/types/qurban'
import { useCreateQurbanEvent, useUpdateQurbanEvent } from '@/hooks/useQurbanEvents'

const eventSchema = z.object({
  nama: z.string().min(1, 'Nama event wajib diisi'),
  tanggal: z.string().min(1, 'Tanggal wajib diisi'),
  kupon_sapi_per_bagian: z.number().int().min(1, 'Minimal 1 kupon').max(1000, 'Maksimal 1000 kupon'),
  kupon_kambing: z.number().int().min(1, 'Minimal 1 kupon').max(1000, 'Maksimal 1000 kupon'),
  kupon_mustahik: z.number().int().min(1, 'Minimal 1 kupon').max(1000, 'Maksimal 1000 kupon'),
  catatan: z.string().optional(),
})

type EventFormValues = z.infer<typeof eventSchema>

interface QurbanEventDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialData?: QurbanEvent | null
}

export function QurbanEventDialog({ open, onOpenChange, initialData }: QurbanEventDialogProps) {
  const createMutation = useCreateQurbanEvent()
  const updateMutation = useUpdateQurbanEvent()

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      nama: '',
      tanggal: '',
      kupon_sapi_per_bagian: 5,
      kupon_kambing: 3,
      kupon_mustahik: 1,
      catatan: '',
    },
  })

  // Reset form when dialog opens or initialData changes
  useEffect(() => {
    if (open) {
      if (initialData) {
        form.reset({
          nama: initialData.nama,
          tanggal: initialData.tanggal,
          kupon_sapi_per_bagian: initialData.kupon_sapi_per_bagian,
          kupon_kambing: initialData.kupon_kambing,
          kupon_mustahik: initialData.kupon_mustahik,
          catatan: initialData.catatan ?? '',
        })
      } else {
        form.reset({
          nama: '',
          tanggal: '',
          kupon_sapi_per_bagian: 5,
          kupon_kambing: 3,
          kupon_mustahik: 1,
          catatan: '',
        })
      }
    }
  }, [open, initialData, form])

  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (values: EventFormValues) => {
    const payload = {
      nama: values.nama,
      tanggal: values.tanggal,
      kupon_sapi_per_bagian: values.kupon_sapi_per_bagian,
      kupon_kambing: values.kupon_kambing,
      kupon_mustahik: values.kupon_mustahik,
      catatan: values.catatan || undefined,
    }

    if (initialData) {
      await updateMutation.mutateAsync({ ...payload, id: initialData.id })
    } else {
      await createMutation.mutateAsync(payload)
    }

    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {initialData ? 'Edit' : 'Buat'} Event Qurban
          </DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            {/* Nama Event */}
            <FormField
              control={form.control}
              name="nama"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nama Event *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Contoh: Idul Adha 1446 H / 2025"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Tanggal */}
            <FormField
              control={form.control}
              name="tanggal"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tanggal *</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-2 rounded-md border p-3">
              <p className="font-medium">Jumlah kupon untuk penerima</p>
              <p className="text-sm text-muted-foreground">Tentukan jumlah awal kupon untuk event ini. Pengurban mendapat kupon berdasarkan bagian yang sudah lunas. Jumlah kupon setiap orang dapat disesuaikan.</p>
              <p className="text-sm text-muted-foreground">Contoh: jika diisi 5 kupon per bagian sapi, pengurban dengan 2 bagian lunas mendapat 10 kupon. Perubahan pengaturan berlaku untuk penetapan hak berikutnya dan tidak mengubah hak atau kupon yang sudah tercatat.</p>
              {([
                ['kupon_sapi_per_bagian', 'Kupon pengurban per bagian sapi'],
                ['kupon_kambing', 'Kupon pengurban per kambing'],
                ['kupon_mustahik', 'Kupon per orang mustahik'],
              ] as const).map(([name, label]) => <FormField key={name} control={form.control} name={name} render={({ field }) => <FormItem><FormLabel>{label}</FormLabel><FormControl><Input type="number" min="1" step="1" value={Number.isNaN(field.value) ? '' : field.value} onChange={event => field.onChange(event.target.value === '' ? NaN : Number(event.target.value))} onBlur={field.onBlur} name={field.name} ref={field.ref} /></FormControl><FormMessage /></FormItem>} />)}
            </div>

            {/* Catatan */}
            <FormField
              control={form.control}
              name="catatan"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Catatan{' '}
                    <span className="text-muted-foreground font-normal">(opsional)</span>
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Catatan tambahan untuk event ini"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? 'Menyimpan...'
                  : initialData
                    ? 'Perbarui'
                    : 'Buat Event'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
