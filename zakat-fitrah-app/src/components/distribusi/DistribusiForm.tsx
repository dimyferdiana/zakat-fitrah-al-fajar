import { SearchableCombobox } from '@/components/common/SearchableCombobox';
import { useState, useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Calendar as CalendarIcon, AlertTriangle, Info } from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

import { cn } from '@/lib/utils';
import { useMustahikList } from '@/hooks/useMustahik';
import { useStokCheck, type StokSummary } from '@/hooks/useDistribusi';
import { offlineStore } from '@/lib/offlineStore';
import { supabase } from '@/lib/supabase';
import { isUuid } from '@/lib/utils';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useTransactionTags } from '@/hooks/useTransactionTags';

const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';

const formSchema = z.object({
  mustahik_id: z.string().min(1, { message: 'Pilih mustahik penerima' }),
  jenis_distribusi: z.enum(['beras', 'uang'], {
    message: 'Pilih jenis distribusi',
  }),
  jumlah: z.number().min(0.01, { message: 'Jumlah minimal 0.01' }),
  tanggal_distribusi: z.date({ message: 'Pilih tanggal distribusi' }),
  tag_id: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;
type MustahikOption = { id: string; nama: string; alamat: string; jumlah_anggota: number | null; kategori_mustahik?: { nama: string } | null };

interface DistribusiSubmitData {
  mustahik_id: string;
  jenis_distribusi: 'beras' | 'uang';
  jumlah: number;
  tanggal_distribusi: Date;
  tag_id?: string | null;
}

interface DistribusiFormProps {
  formId: string;
  onDirtyChange?: (dirty: boolean) => void;
  onSubmit: (data: DistribusiSubmitData) => void;
  isSubmitting: boolean;
  tahunZakatId: string;
}

export function DistribusiForm({
  formId,
  onDirtyChange,
  onSubmit,
  isSubmitting,
  tahunZakatId,
}: DistribusiFormProps) {
  const [eligibleMustahik, setEligibleMustahik] = useState<MustahikOption[]>([]);
  const [eligibilityError, setEligibilityError] = useState(false);
  const [eligibilityAttempt, setEligibilityAttempt] = useState(0);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [debouncedRecipientSearch, setDebouncedRecipientSearch] = useState('');
  const [recipientOpen, setRecipientOpen] = useState(false);
  const [selectedRecipient, setSelectedRecipient] = useState<MustahikOption | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => setDebouncedRecipientSearch(recipientSearch), 250); return () => window.clearTimeout(timer); }, [recipientSearch]);
  const [recipientPage, setRecipientPage] = useState(1);
  const { data: tags = [] } = useTransactionTags();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      mustahik_id: '',
      jenis_distribusi: 'beras',
      jumlah: 0,
      tanggal_distribusi: new Date(),
      tag_id: undefined,
    },
  });

  // Queries
  const { data: mustahikData, isLoading: loadingMustahik, isFetching: fetchingMustahik, isError: mustahikError, refetch: retryMustahik } = useMustahikList({
    status: 'aktif',
    search: debouncedRecipientSearch.replace(/[,%()]/g, ' ').trim(),
    page: recipientPage,
    limit: 100,
  });
  const { data: stokData, isLoading: loadingStok, isError: stokError, refetch: retryStok } = useStokCheck(tahunZakatId);

  const mustahikList = useMemo(() => mustahikData?.data || [], [mustahikData]);
  const [jenisDistribusi, jumlah, mustahikId] = useWatch({ control: form.control, name: ['jenis_distribusi', 'jumlah', 'mustahik_id'] });
  const selectedMustahik = selectedRecipient?.id === mustahikId ? selectedRecipient : mustahikList.find(mustahik => mustahik.id === mustahikId) || null;

    // Filter out mustahik who already received distribusi in this tahun
    useEffect(() => {
      let cancelled = false;
      const fetchEligible = async () => {
        if (!tahunZakatId) {
          setEligibleMustahik([]);
          setCheckingEligibility(false);
          return;
        }

        if (OFFLINE_MODE) {
          const offlineTakenIds = new Set(
            offlineStore.distribusi
              .filter((d) => d.tahun_zakat_id === tahunZakatId)
              .filter((d) => d.status === 'pending' || d.status === 'selesai')
              .map((d) => d.mustahik_id)
          );

          const fallbackEligible = mustahikList.filter(
            (m) => 'contact_id' in m && !!m.contact_id && !!offlineStore.contacts.find(c => c.id === m.contact_id && c.active) && !offlineTakenIds.has(m.id)
          );
          setEligibleMustahik(fallbackEligible);
          setCheckingEligibility(false);
          setEligibilityError(false);

          if (mustahikId && offlineTakenIds.has(mustahikId)) {
            setSelectedRecipient(null);
            form.setValue('mustahik_id', '');
          }
          return;
        }
        if (!isUuid(tahunZakatId)) { setEligibleMustahik([]); setCheckingEligibility(false); setEligibilityError(true); return; }

        if (!mustahikList.length) { setEligibleMustahik([]); setCheckingEligibility(false); setEligibilityError(false); return; }
        setCheckingEligibility(true);
        const { data: eligible, error } = await (supabase as unknown as SupabaseClient).rpc('zakat_eligible_mustahik_v1', { p_year: tahunZakatId, p_ids: mustahikList.map(m => m.id) });
        if (cancelled) return;
        setCheckingEligibility(false);

        if (error) {
          console.error('Gagal memuat data distribusi:', error.message);
          setEligibleMustahik([]);
          setEligibilityError(true);
          return;
        }

        setEligibilityError(false);
        const eligibleIds = new Set((eligible || []) as string[]);
        const filtered = mustahikList.filter((m) => eligibleIds.has(m.id));
        setEligibleMustahik(filtered);

        // If the currently selected mustahik is no longer eligible, clear selection
        if (mustahikId && mustahikList.some(m => m.id === mustahikId) && !eligibleIds.has(mustahikId)) {
          setSelectedRecipient(null);
          form.setValue('mustahik_id', '');
        }
      };

      fetchEligible();
      return () => { cancelled = true; };
    }, [tahunZakatId, mustahikList, mustahikId, form, eligibilityAttempt]);

  const stok: StokSummary = stokData || {
    total_pemasukan_beras: 0,
    total_pemasukan_uang: 0,
    total_distribusi_beras: 0,
    total_distribusi_uang: 0,
    sisa_beras: 0,
    sisa_uang: 0,
  };

  const dirty = form.formState.isDirty;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  const sisaStok = jenisDistribusi === 'beras' ? stok.sisa_beras : stok.sisa_uang;
  const sisaSetelahDistribusi = sisaStok - jumlah;
  const stokTidakCukup = sisaSetelahDistribusi < 0;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return value.toFixed(2);
  };

  const handleSubmit = (values: FormValues) => {
    if (stokTidakCukup || loadingStok || stokError || mustahikError || eligibilityError || checkingEligibility) {
      return;
    }
    onSubmit({
      mustahik_id: values.mustahik_id,
      jenis_distribusi: values.jenis_distribusi,
      jumlah: values.jumlah,
      tanggal_distribusi: values.tanggal_distribusi,
      tag_id: values.tag_id === 'none' ? null : values.tag_id ?? null,
    });
  };

  return (
    <div className="w-full">
        <Form {...form}>
          <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4"><fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
            <FormField
              control={form.control}
              name="mustahik_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mustahik Penerima *</FormLabel>
                  <FormControl><SearchableCombobox
                    label="Mustahik penerima" searchLabel="Cari mustahik penerima" listLabel="Hasil pencarian mustahik" placeholder="Ketik nama atau alamat..."
                    selectedLabel={selectedMustahik?.nama ?? 'Pilih mustahik'} selectedId={field.value} disabled={isSubmitting}
                    open={recipientOpen} onOpenChange={setRecipientOpen} search={recipientSearch} onSearchChange={value => { setRecipientSearch(value); setRecipientPage(1); }}
                    loading={loadingMustahik || fetchingMustahik || checkingEligibility || recipientSearch !== debouncedRecipientSearch}
                    status={loadingMustahik || fetchingMustahik || checkingEligibility || recipientSearch !== debouncedRecipientSearch ? <p className="px-2 py-3 text-sm text-muted-foreground">Memeriksa penerima...</p> : mustahikError ? <div role="alert" className="px-2 py-2 text-sm">Daftar mustahik belum dapat dimuat. <Button type="button" variant="link" onClick={() => void retryMustahik()}>Coba lagi</Button></div> : eligibilityError ? <div role="alert" className="px-2 py-2 text-sm">Kelayakan penerima belum dapat diperiksa. <Button type="button" variant="link" onClick={() => setEligibilityAttempt(value => value + 1)}>Coba lagi</Button></div> : !eligibleMustahik.length ? <p role="status" className="px-2 py-3 text-sm text-muted-foreground">{mustahikList.length === 0 ? 'Tidak ada Mustahik aktif yang cocok dengan pencarian ini.' : 'Tidak ada penerima yang memenuhi syarat pada halaman ini. Mustahik harus terhubung ke kontak aktif dan belum memiliki distribusi menunggu atau selesai pada tahun ini.'}</p> : undefined}
                    options={eligibleMustahik.map(item => ({ id: item.id, label: item.nama, description: `${item.kategori_mustahik?.nama ?? 'Kategori belum diisi'} ? ${item.alamat || 'Alamat belum diisi'}` }))}
                    onSelect={id => { const item = eligibleMustahik.find(value => value.id === id); if (item) { setSelectedRecipient(item); field.onChange(item.id); } }}
                    footer={(mustahikData?.totalCount ?? 0) > 100 && <div className="flex items-center justify-between gap-2 border-t pt-2"><Button type="button" variant="outline" size="sm" disabled={recipientPage <= 1 || fetchingMustahik} onClick={() => setRecipientPage(value => value - 1)}>Sebelumnya</Button><span className="text-xs">Hal. {recipientPage}</span><Button type="button" variant="outline" size="sm" disabled={recipientPage * 100 >= (mustahikData?.totalCount ?? 0) || fetchingMustahik} onClick={() => setRecipientPage(value => value + 1)}>Berikutnya</Button></div>}
                  /></FormControl>
                  <FormDescription>Pilih Mustahik yang terhubung ke kontak aktif dan belum memiliki distribusi pada tahun ini.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Mustahik Details */}
            {selectedMustahik && (
              <Card>
                <CardContent className="pt-6">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Info className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Detail Mustahik</span>
                    </div>
                    <div className="text-sm space-y-1">
                      <p>
                        <span className="text-muted-foreground">Kategori:</span>{' '}
                        {selectedMustahik.kategori_mustahik?.nama}
                      </p>
                      <p>
                        <span className="text-muted-foreground">Alamat:</span>{' '}
                        {selectedMustahik.alamat}
                      </p>
                      <p>
                        <span className="text-muted-foreground">Jumlah Anggota:</span>{' '}
                        {selectedMustahik.jumlah_anggota} orang
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Jenis Distribusi */}
            <FormField
              control={form.control}
              name="jenis_distribusi"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Jenis Distribusi *</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      value={field.value}
                      className="flex gap-4"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="beras" id="beras" />
                        <label
                          htmlFor="beras"
                          className="text-sm font-medium cursor-pointer"
                        >
                          Beras (kg)
                        </label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="uang" id="uang" />
                        <label
                          htmlFor="uang"
                          className="text-sm font-medium cursor-pointer"
                        >
                          Uang (Rp)
                        </label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Stock Info */}
            {stokError && <p role="alert" className="text-sm text-destructive">Stok belum dapat dimuat. <Button type="button" variant="link" onClick={() => void retryStok()}>Coba lagi</Button></p>}
            {!loadingStok && !stokError && (
              <Card>
                <CardContent className="pt-6">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Pemasukan:</span>
                      <span className="font-medium">
                        {jenisDistribusi === 'beras'
                          ? `${formatNumber(stok.total_pemasukan_beras)} kg`
                          : formatCurrency(stok.total_pemasukan_uang)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Distribusi:</span>
                      <span className="font-medium">
                        {jenisDistribusi === 'beras'
                          ? `${formatNumber(stok.total_distribusi_beras)} kg`
                          : formatCurrency(stok.total_distribusi_uang)}
                      </span>
                    </div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Penyesuaian:</span><span>{jenisDistribusi === 'beras' ? `${formatNumber(stok.penyesuaian_beras ?? 0)} kg` : formatCurrency(stok.penyesuaian_uang ?? 0)}</span></div>
                    <div className="flex justify-between pt-2 border-t">
                      <span className="font-semibold">Sisa Stok:</span>
                      <span className="font-semibold text-lg">
                        {jenisDistribusi === 'beras'
                          ? `${formatNumber(stok.sisa_beras)} kg`
                          : formatCurrency(stok.sisa_uang)}
                      </span>
                    </div>
                  </div>
                  {!!stok.rekonsiliasi_belum_ditinjau && <p role="alert" className="mt-3 text-sm">Ada {stok.rekonsiliasi_belum_ditinjau} rekonsiliasi tanpa kategori yang belum dihitung.</p>}
                </CardContent>
              </Card>
            )}

            {/* Jumlah */}
            <FormField
              control={form.control}
              name="jumlah"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Jumlah ({jenisDistribusi === 'beras' ? 'kg' : 'Rp'}) *
                  </FormLabel>
                  <FormControl>
                    <Input
                      selectZeroOnFocus type="number"
                      step={jenisDistribusi === 'beras' ? '0.1' : '1000'}
                      placeholder="0"
                      {...field}
                      onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Stock Validation Alert */}
            {jumlah > 0 && !stokError && !loadingStok && (
              <div>
                {stokTidakCukup ? (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      Stok tidak mencukupi! Sisa stok hanya{' '}
                      {jenisDistribusi === 'beras'
                        ? `${formatNumber(sisaStok)} kg`
                        : formatCurrency(sisaStok)}
                    </AlertDescription>
                  </Alert>
                ) : (
                  <Card>
                    <CardContent className="pt-4">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Sisa setelah distribusi:</span>
                        <span className="font-semibold">
                          {jenisDistribusi === 'beras'
                            ? `${formatNumber(sisaSetelahDistribusi)} kg`
                            : formatCurrency(sisaSetelahDistribusi)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* Tanggal Distribusi */}
            <FormField
              control={form.control}
              name="tanggal_distribusi"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Tanggal Distribusi *</FormLabel>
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
                            format(field.value, 'PPP', { locale: localeId })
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
                        locale={localeId}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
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
            />

          </fieldset></form>
        </Form>
    </div>
  );
}
