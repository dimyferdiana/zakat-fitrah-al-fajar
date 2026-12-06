import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type { PemasukanBerasKategori } from '@/hooks/usePemasukanBeras';
import { MuzakkiCreatableCombobox } from '@/components/pemasukan/MuzakkiCreatableCombobox';
import { useTransactionTags } from '@/hooks/useTransactionTags';
import { ZakatIntakeContext } from './ZakatIntakeContext';
import { newZakatContext, type ZakatIntakeContextValue } from '@/lib/zakatIntakeContext';

const formSchema = z.object({
  tahun_zakat_id: z.string().min(1, { message: 'Tahun zakat wajib dipilih' }),
  kategori: z.enum(['fidyah_beras', 'infak_sedekah_beras', 'zakat_fitrah_beras', 'maal_beras'], {
    message: 'Pilih kategori',
  }),
  jumlah_beras_kg: z.number().positive({ message: 'Jumlah harus lebih dari 0' }),
  tanggal: z.date({ message: 'Tanggal wajib diisi' }),
  catatan: z.string().max(255, { message: 'Maksimal 255 karakter' }).optional().or(z.literal('')),
  muzakki_id: z.string().optional(),
  tag_id: z.string().optional(),
});

export type PemasukanBerasFormValues = z.infer<typeof formSchema>;

interface TahunOption {
  id: string;
  tahun_hijriah: string;
  tahun_masehi: number;
  is_active: boolean | null;
}

interface PemasukanBerasFormProps {
  inline?: boolean; formId?: string; onDirtyChange?: (dirty: boolean) => void; onBusyChange?: (busy: boolean) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: {
    tahun_zakat_id: string;
    kategori: PemasukanBerasKategori;
    jumlah_beras_kg: number;
    tanggal: string;
    catatan?: string;
    muzakki_id?: string;
    tag_id?: string | null;
    konteks_zakat?: ZakatIntakeContextValue | null;
  }) => void;
  tahunOptions: TahunOption[];
  defaultTahunId?: string;
  defaultValues?: {
    tahun_zakat_id: string;
    kategori: PemasukanBerasKategori;
    jumlah_beras_kg: number;
    tanggal: string;
    catatan?: string;
    muzakki_id?: string;
    tag_id?: string | null;
    konteks_zakat?: ZakatIntakeContextValue | null;
  };
  isSubmitting: boolean;
  retryPending?: boolean;
}

export function PemasukanBerasForm({
  inline = false, formId, onDirtyChange, onBusyChange,
  open,
  onOpenChange,
  onSubmit,
  tahunOptions,
  defaultTahunId,
  defaultValues,
  isSubmitting,
  retryPending = false,
}: PemasukanBerasFormProps) {
  const [contactBusy, setContactBusy] = useState(false);
  const [context, setContext] = useState<ZakatIntakeContextValue | null>(defaultValues?.kategori === 'zakat_fitrah_beras' ? defaultValues.konteks_zakat ?? null : newZakatContext());
  const [contextError, setContextError] = useState('');
  const { data: tags = [] } = useTransactionTags();

  const form = useForm<PemasukanBerasFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: defaultValues ? {
      tahun_zakat_id: defaultValues.tahun_zakat_id,
      kategori: defaultValues.kategori,
      jumlah_beras_kg: defaultValues.jumlah_beras_kg,
      tanggal: new Date(`${defaultValues.tanggal}T00:00:00`),
      catatan: defaultValues.catatan || '',
      muzakki_id: defaultValues.muzakki_id,
      tag_id: defaultValues.tag_id ?? undefined,
    } : {
      tahun_zakat_id: defaultTahunId || '',
      kategori: 'fidyah_beras',
      jumlah_beras_kg: 0,
      tanggal: new Date(),
      catatan: '',
      muzakki_id: undefined,
      tag_id: undefined,
    },
  });

  const kategori = useWatch({ control: form.control, name: 'kategori' });
  useEffect(() => {
    if (defaultTahunId) {
      form.setValue('tahun_zakat_id', defaultTahunId);
    }
  }, [defaultTahunId, form]);

  const contextDirty = kategori === 'zakat_fitrah_beras' && JSON.stringify(context) !== JSON.stringify(defaultValues?.kategori === 'zakat_fitrah_beras' ? defaultValues.konteks_zakat ?? null : newZakatContext());
  const dirty = form.formState.isDirty || contextDirty;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange?.(contactBusy); }, [contactBusy, onBusyChange]);

  const handleSubmit = (values: PemasukanBerasFormValues) => {
    if (contactBusy) return;
    if (values.kategori === 'zakat_fitrah_beras' && context && (!Number.isInteger(context.jumlah_jiwa) || context.jumlah_jiwa < 1 || context.jumlah_jiwa > 10000 || context.anggota.length > context.jumlah_jiwa || context.anggota.some(name => name.length > 200))) { setContextError('Periksa jumlah jiwa dan nama yang dicakup.'); return; }
    setContextError('');
    if ((!defaultValues || defaultValues.kategori !== values.kategori) && ['zakat_fitrah_beras', 'maal_beras'].includes(values.kategori) && !values.muzakki_id) { form.setError('muzakki_id', { message: 'Pilih Kontak untuk penerimaan zakat.' }); return; }
    onSubmit({
      ...values,
      konteks_zakat: values.kategori === 'zakat_fitrah_beras' ? context : null,
      catatan: values.catatan || undefined,
      tanggal: format(values.tanggal, 'yyyy-MM-dd'),
      tag_id: values.tag_id === 'none' ? null : values.tag_id ?? null,
    });
  };

  const content = (
        <Form {...form}>
          <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <fieldset disabled={retryPending || isSubmitting} className="min-w-0 space-y-8">
            <section className="space-y-4"><h3 className="text-sm font-semibold">Informasi transaksi</h3><div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2"><div className="min-w-0"><FormField
              control={form.control}
              name="tahun_zakat_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tahun Zakat *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih tahun" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {tahunOptions.map((tahun) => (
                        <SelectItem key={tahun.id} value={tahun.id}>
                          {tahun.tahun_hijriah} ({tahun.tahun_masehi})
                          {tahun.is_active ? ' - Aktif' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            /></div><div className="min-w-0"><FormField
              control={form.control}
              name="tanggal"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tanggal *</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            'w-full pl-3 text-left font-normal',
                            !field.value && 'text-muted-foreground'
                          )}
                        >
                          {field.value ? (
                            format(field.value, 'dd MMMM yyyy', { locale: idLocale })
                          ) : (
                            <span>Pilih tanggal</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) => date > new Date() || date < new Date('1900-01-01')}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            /></div></div><div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2"><div className="min-w-0"><FormField
              control={form.control}
              name="kategori"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kategori *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih kategori" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="fidyah_beras">Fidyah Beras</SelectItem>
                      <SelectItem value="infak_sedekah_beras">Infak/Sedekah</SelectItem>
                      <SelectItem value="zakat_fitrah_beras">Zakat Fitrah (Beras)</SelectItem>
                      <SelectItem value="maal_beras">Zakat Maal (Beras)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            /></div><div className="min-w-0"><FormField
              control={form.control}
              name="jumlah_beras_kg"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Jumlah Beras (Kg) *</FormLabel>
                  <FormControl>
                    <Input
                      selectZeroOnFocus type="number"
                      min={0}
                      step="0.1"
                      placeholder="0"
                      {...field}
                      onChange={(e) => field.onChange(Number(e.target.value) || 0)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            /></div></div></section>
            <section className="space-y-4"><h3 className="text-sm font-semibold">Kontak</h3><FormField
              control={form.control}
              name="muzakki_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kontak (wajib untuk zakat)</FormLabel>
                  <FormControl>
                    <MuzakkiCreatableCombobox
                      value={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                      onBusyChange={setContactBusy}
                      allowClear={!['zakat_fitrah_beras', 'maal_beras'].includes(kategori)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            /></section>
            {kategori === 'zakat_fitrah_beras' && <><ZakatIntakeContext value={context} onChange={setContext} compact={inline} />{contextError && <p role="alert" className="text-sm text-destructive">{contextError}</p>}</>}
            <section className="space-y-4"><h3 className="text-sm font-semibold">Informasi tambahan</h3><div className="max-w-sm"><FormField
              control={form.control}
              name="tag_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tag</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih tag (opsional)" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">Tanpa tag</SelectItem>
                      {tags.map((tag) => (
                        <SelectItem key={tag.id} value={tag.id}>
                          {tag.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            /></div><FormField
              control={form.control}
              name="catatan"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Catatan</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Opsional" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            /></section>
            </fieldset>
            {retryPending && <p role="alert">Hasil penyimpanan belum diketahui. Coba lagi untuk memeriksa transaksi yang sama.</p>}
            {!inline && <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting || contactBusy || retryPending}>
                Batal
              </Button>
              <Button type="submit" disabled={isSubmitting || contactBusy}>
                {isSubmitting ? 'Menyimpan...' : retryPending ? 'Coba lagi' : 'Simpan'}
              </Button>
            </DialogFooter>}
          </form>
        </Form>
  );
  if (inline) return content;
  return <Dialog open={open} onOpenChange={next => { if (!next && (contactBusy || isSubmitting || retryPending)) return; if (!next) setContactBusy(false); onOpenChange(next); }}><DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Tambah Pemasukan Beras</DialogTitle><DialogDescription>Catat penerimaan beras.</DialogDescription></DialogHeader>{content}</DialogContent></Dialog>;
}
