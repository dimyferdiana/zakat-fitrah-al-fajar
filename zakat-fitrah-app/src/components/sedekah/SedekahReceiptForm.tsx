import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { ContactCombobox } from '@/components/data-master/ContactCombobox';
import { contactRpc, type ContactSummary } from '@/hooks/useContacts';
import { useAuth } from '@/lib/auth';
import { isDefinitiveFailure } from '@/lib/requestFailure';
import { useUpdateSedekahReceipt, type SedekahReceiptRow } from '@/hooks/useSedekahReceipts';
import { getTerbilangText, formatRupiah } from '@/lib/terbilang';
import { supabase } from '@/lib/supabase';
import { normalizeCategory } from '@/utils/sedekahReceipt';
import { toast } from 'sonner';
import type { PostgrestError } from '@supabase/supabase-js';

const SEDEKAH_CATEGORIES = [
  'Zakat',
  'Infak',
  'Sahabat Quran',
  'Bank Infak',
  'Santunan Yatim & Dhuafa',
  'Lainnya',
];

const sedekahReceiptFormSchema = z.object({
  receiptNumber: z.string().optional(),
  searchQuery: z.string().optional(),
  donorId: z.string().optional(),
  donorName: z.string().min(1, 'Nama donor diperlukan'),
  donorAddress: z.string().min(1, 'Alamat diperlukan'),
  donorPhone: z.string().optional(),
  category: z.string().min(1, 'Kategori pembayaran diperlukan'),
  categoryCustom: z.string().optional(),
  amount: z.number().positive('Jumlah harus lebih dari 0'),
  date: z.string(),
  notes: z.string().optional(),
});

type SedekahReceiptFormValues = z.infer<typeof sedekahReceiptFormSchema>;
type PendingReceipt = { p_request: string; p_contact: string; p_data: { category: string; category_key: string; donor_name: string; donor_address: string; donor_phone: string; amount: number; tanggal: string; notes: string } };

/** Returns the display category + custom value from a raw category string */
function parseCategoryForDisplay(category: string): {
  displayCategory: string;
  customValue: string;
} {
  if (SEDEKAH_CATEGORIES.includes(category)) {
    return { displayCategory: category, customValue: '' };
  }
  return { displayCategory: 'Lainnya', customValue: category };
}

interface SedekahReceiptFormProps {
  /** When provided the form runs in edit mode */
  editData?: SedekahReceiptRow;
  onSuccess?: (receiptId?: string) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
  formId?: string;
  externalActions?: boolean;
}

export function SedekahReceiptForm({ editData, onSuccess, onCancel, onDirtyChange, onBusyChange, formId, externalActions = false }: SedekahReceiptFormProps) {
  const isEditMode = Boolean(editData);
  const { user } = useAuth();
  const pendingKey = `sedekah:receipt:${user?.id ?? 'unknown'}`;
  const [pendingReceipt, setPendingReceipt] = useState<PendingReceipt | null>(() => { try { const raw = sessionStorage.getItem(pendingKey); return raw ? JSON.parse(raw) as PendingReceipt : null; } catch { return null; } });

  const [selectedContact, setSelectedContact] = useState<ContactSummary | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [contactEditorOpen, setContactEditorOpen] = useState(false);

  const updateReceipt = useUpdateSedekahReceipt();

  const form = useForm<SedekahReceiptFormValues>({
    resolver: zodResolver(sedekahReceiptFormSchema),
    defaultValues: editData ? {
      receiptNumber: editData.receipt_number,
      donorId: editData.donor_id ?? undefined,
      donorName: editData.donor_name,
      donorAddress: editData.donor_address,
      donorPhone: editData.donor_phone ?? '',
      category: parseCategoryForDisplay(editData.category).displayCategory,
      categoryCustom: parseCategoryForDisplay(editData.category).customValue,
      amount: editData.amount,
      date: editData.tanggal,
      notes: editData.notes ?? '',
    } : {
      receiptNumber: '',
      donorName: '',
      donorAddress: '',
      donorPhone: '',
      category: '',
      categoryCustom: '',
      amount: 0,
      date: format(new Date(), 'yyyy-MM-dd'),
      notes: '',
    },
  });

  // ── Populate form when editData changes ──────────────────────
  const isDirty = form.formState.isDirty || !!selectedContact;
  useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);
  useEffect(() => { onBusyChange?.(isGenerating || contactEditorOpen); }, [isGenerating, contactEditorOpen, onBusyChange]);

  useEffect(() => {
    if (!editData) return;

    const { displayCategory, customValue } = parseCategoryForDisplay(editData.category);

    form.reset({
      receiptNumber: editData.receipt_number,
      donorId: editData.donor_id ?? undefined,
      donorName: editData.donor_name,
      donorAddress: editData.donor_address,
      donorPhone: editData.donor_phone ?? '',
      category: displayCategory,
      categoryCustom: customValue,
      amount: editData.amount,
      date: editData.tanggal,
      notes: editData.notes ?? '',
    });
  }, [editData, form]);

  const amount = form.watch('amount') || 0;
  const category = form.watch('category');
  const categoryCustom = form.watch('categoryCustom');
  const terbilangText = amount > 0 ? getTerbilangText(amount) : '';
  const formattedAmount = amount > 0 ? formatRupiah(amount) : 'Rp 0';

  const getReceiptNumberWithRetry = async (
    categoryKey: string,
    mode: 'peek' | 'next',
    attempts = 2,
  ) => {
    const rpc = supabase.rpc as unknown as (
      fn: 'peek_bukti_sedekah_number' | 'next_bukti_sedekah_number',
      args: { p_category_key: string },
    ) => Promise<{ data: string | null; error: PostgrestError | null }>;

    let lastError: Error | null = null;
    for (let i = 0; i < attempts; i += 1) {
      const rpcFn = mode === 'peek'
        ? 'peek_bukti_sedekah_number'
        : 'next_bukti_sedekah_number';
      const { data, error } = await rpc.call(supabase, rpcFn, { p_category_key: categoryKey });
      if (!error && data) {
        return data;
      }
      lastError = error as Error | null;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    throw lastError || new Error('Gagal membuat nomor bukti otomatis');
  };

  useEffect(() => {
    // Skip auto-preview in edit mode — number is already assigned
    if (isEditMode) return;

    let isActive = true;

    const loadReceiptNumber = async () => {
      const finalCategory =
        category === 'Lainnya' ? categoryCustom || '' : category;

      if (!finalCategory) {
        form.setValue('receiptNumber', '');
        return;
      }

      const categoryKey = normalizeCategory(finalCategory);
      try {
        const previewNumber = await getReceiptNumberWithRetry(categoryKey, 'peek');
        if (!isActive) return;
        form.setValue('receiptNumber', previewNumber, { shouldValidate: true });
      } catch (error) {
        console.warn('Failed to preview receipt number:', error);
      }
    };

    loadReceiptNumber();

    return () => {
      isActive = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, categoryCustom, isEditMode]);

  const handleDonorSelect = (contact: ContactSummary) => {
    setSelectedContact(contact);
    form.setValue('donorId', undefined);
    form.setValue('donorName', contact.full_name, { shouldDirty: true });
    form.setValue('donorAddress', contact.address || '', { shouldDirty: true });
    form.setValue('donorPhone', contact.phone || '', { shouldDirty: true });
  };

  const sendReceipt = async (pending: PendingReceipt) => {
    setIsGenerating(true);
    try {
      const result = await contactRpc<{ id: string; receipt_number: string }>('sedekah_receipt_create_v1', pending);
      sessionStorage.removeItem(pendingKey);
      setPendingReceipt(null);
      toast.success('Bukti sedekah berhasil disimpan');
      form.reset(); setSelectedContact(null); onSuccess?.(result.id);
    } catch (error) {
      if (isDefinitiveFailure(error)) { sessionStorage.removeItem(pendingKey); setPendingReceipt(null); toast.error(`Bukti belum tersimpan: ${error instanceof Error ? error.message : 'Periksa data.'}`); }
      else toast.error('Hasil penyimpanan belum pasti. Gunakan Coba lagi untuk permintaan yang sama.');
    } finally { setIsGenerating(false); }
  };

  const onSubmit = async (values: SedekahReceiptFormValues) => {
    try {
      setIsGenerating(true);

      const finalCategory =
        category === 'Lainnya' ? values.categoryCustom || 'Lainnya' : category;

      if (!finalCategory) {
        toast.error('Kategori pembayaran diperlukan');
        return;
      }

      if (!isEditMode && !selectedContact) throw new Error('Pilih atau tambahkan Kontak donor terlebih dahulu.');
      const donorId = isEditMode && selectedContact
        ? await contactRpc<string>('sedekah_donor_person_v1', { p_contact: selectedContact.id })
        : (isEditMode ? editData?.donor_id : null);

      const categoryKey = normalizeCategory(finalCategory);

      if (isEditMode && editData) {
        // ── UPDATE path ─────────────────────────────────────
        await updateReceipt.mutateAsync({
          id: editData.id,
          payload: {
            category: finalCategory,
            category_key: categoryKey,
            donor_id: donorId ?? null,
            donor_name: values.donorName,
            donor_address: values.donorAddress,
            donor_phone: values.donorPhone || null,
            amount: values.amount,
            tanggal: values.date,
            notes: values.notes || null,
          },
        });

        setSelectedContact(null);
        toast.success('Bukti sedekah berhasil diperbarui');
        onSuccess?.();
      } else {
        // ── CREATE path ─────────────────────────────────────
        if (pendingReceipt) throw new Error('Selesaikan permintaan sebelumnya sebelum membuat bukti baru.');
        const pending: PendingReceipt = { p_request: crypto.randomUUID(), p_contact: selectedContact!.id, p_data: {
          category: finalCategory,
          category_key: categoryKey,
          donor_name: values.donorName,
          donor_address: values.donorAddress,
          donor_phone: values.donorPhone || '',
          amount: values.amount,
          tanggal: values.date,
          notes: values.notes || '',
        } };
        try { sessionStorage.setItem(pendingKey, JSON.stringify(pending)); } catch { throw new Error('Penyimpanan pemulihan tidak tersedia; bukti belum dikirim.'); }
        setPendingReceipt(pending);
        await sendReceipt(pending);
      }
    } catch (error: Error | unknown) {
      console.error('Error generating receipt:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error(
        isEditMode
          ? 'Gagal memperbarui bukti sedekah: ' + errorMessage
          : 'Gagal membuat bukti sedekah: ' + errorMessage,
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Form {...form}>
      <form id={formId} onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {pendingReceipt && !isEditMode && <div role="alert" className="rounded border p-3 text-sm">Hasil penyimpanan sebelumnya belum pasti untuk {pendingReceipt.p_data.donor_name}. <Button type="button" disabled={isGenerating} onClick={() => void sendReceipt(pendingReceipt)}>Coba lagi dengan permintaan yang sama</Button></div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="receiptNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nomor Bukti {isEditMode ? '' : '(Otomatis)'}</FormLabel>
                <FormControl>
                <Input placeholder="Otomatis" {...field} readOnly />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tanggal</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="space-y-2"><label className="text-sm font-medium">Kontak donor</label><ContactCombobox label="Kontak donor" selectedLabel={selectedContact?.full_name ?? (isEditMode ? editData?.donor_name : undefined)} selectedId={selectedContact?.id} disabled={isGenerating} onEditorOpenChange={setContactEditorOpen} onSelect={handleDonorSelect} />{!selectedContact && isEditMode && !editData?.donor_id && <p className="text-sm text-muted-foreground">Donor lama belum terhubung ke kontak.</p>}</div>

        <div className="space-y-4">
          <h3 className="font-semibold">Data Donor</h3>

          <FormField
            control={form.control}
            name="donorName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nama Donor *</FormLabel>
                <FormControl>
                  <Input placeholder="Nama lengkap" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="donorAddress"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Alamat *</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Alamat lengkap"
                    className="w-full px-3 py-2 border rounded-md text-sm"
                    rows={3}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="donorPhone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nomor Handphone</FormLabel>
                <FormControl>
                  <Input placeholder="08xxxxxxxxxx" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="space-y-4">
          <h3 className="font-semibold">Detail Pembayaran</h3>

          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kategori Pembayaran *</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih kategori" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {SEDEKAH_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {category === 'Lainnya' && (
            <FormField
              control={form.control}
              name="categoryCustom"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Spesifikasi Kategori</FormLabel>
                  <FormControl>
                    <Input placeholder="Ketik kategori kustom" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Jumlah (Rp) *</FormLabel>
                <FormControl>
                  <Input 
                    selectZeroOnFocus type="number" 
                    placeholder="0" 
                    {...field}
                    onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {amount > 0 && (
            <div className="bg-blue-50 p-3 rounded-lg">
              <div className="text-sm text-slate-600">Jumlah:</div>
              <div className="font-bold text-lg">{formattedAmount}</div>
              <div className="text-sm text-slate-600 mt-2">Terbilang:</div>
              <div className="font-semibold text-slate-800">{terbilangText}</div>
            </div>
          )}

          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Catatan (Opsional)</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Catatan tambahan jika ada"
                    className="w-full px-3 py-2 border rounded-md text-sm"
                    rows={2}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {!externalActions && <div className="flex gap-3">
          <Button type="submit" disabled={isGenerating || contactEditorOpen} className="flex-1">
            {isGenerating
              ? isEditMode ? 'Menyimpan...' : 'Membuat Bukti...'
              : isEditMode ? 'Simpan Perubahan' : 'Buat dan Unduh Bukti'}
          </Button>

          {isEditMode && onCancel ? (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isGenerating}
            >
              Batal
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => { form.reset(); setSelectedContact(null); }}
              disabled={isGenerating}
            >
              Reset
            </Button>
          )}
        </div>}
      </form>
    </Form>
  );
}
