import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ToolbarBreadcrumb, type ToolbarBreadcrumbItem } from '@/components/layouts/ToolbarBreadcrumb';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CloudUpload, Receipt, Settings, UserRound, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { BuktiPemasukanUang } from '@/components/pemasukan/BuktiPemasukanUang';
import { ZakatDocumentVersions } from '@/components/common/ZakatDocumentVersions';
import { PemasukanForm } from '@/components/pemasukan/PemasukanForm';
import { useAccountsList } from '@/hooks/useAccountsLedger';
import { contactRpc } from '@/hooks/useContacts';
import { useTahunZakatList } from '@/hooks/useDashboard';
import { usePemasukanUangList, useUpdatePemasukanUang, useDeletePemasukanUang } from '@/hooks/usePemasukanUang';
import type { AkunUang, PemasukanUang, PemasukanUangKategori } from '@/hooks/usePemasukanUang';
import { offlineStore } from '@/lib/offlineStore';
import { supabase } from '@/lib/supabase';

export type PenerimaanUangContext = { years: string[]; categories: PemasukanUangKategori[]; accounts: AkunUang[]; tags: string[]; search: string; view: 'list' | 'card'; page: number; personId?: string };
type NavigationState = { penerimaanContext?: PenerimaanUangContext; listSearch?: string; edit?: boolean; breadcrumbTrail?: ToolbarBreadcrumbItem[]; directFromTrail?: boolean };
const labels: Record<PemasukanUangKategori, string> = { fidyah_uang: 'Fidyah Uang', maal_penghasilan_uang: 'Maal/Penghasilan', infak_sedekah_uang: 'Infak/Sedekah', zakat_fitrah_uang: 'Zakat Fitrah (Uang)' };

export default function PenerimaanUangDetail() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const state = (location.state ?? {}) as NavigationState;
  const context = state.penerimaanContext;
  const [dirty, setDirty] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const [formBusy, setFormBusy] = useState(false);
  const [buktiOpen, setBuktiOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  useEffect(() => { setToolbar(document.getElementById('muzakki-toolbar-detail')); }, []);
  useEffect(() => { setDirty(false); setFormBusy(false); }, [id]);
  const detail = useQuery({ queryKey: ['pemasukan-uang-detail', id], enabled: !!id, refetchOnWindowFocus: false, queryFn: async (): Promise<PemasukanUang | null> => {
    if (import.meta.env.VITE_OFFLINE_MODE === 'true') return offlineStore.pemasukanUang.find(item => item.id === id) ?? null;
    const { data, error } = await supabase.from('pemasukan_uang').select('*, muzakki:muzakki_id(id,nama_kk), transaction_tags(id,name,color)').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? { ...data, tag: data.transaction_tags } as unknown as PemasukanUang : null;
  } });
  const { data: tahun = [] } = useTahunZakatList();
  const { data: accounts = [] } = useAccountsList();
  const mutation = useUpdatePemasukanUang();
  const deleteMutation = useDeletePemasukanUang();
  useEffect(() => {
    if (!dirty && !mutation.isPending) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const guardLinks = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest('a[href]');
      if (!link || event.defaultPrevented) return;
      if (mutation.isPending || !window.confirm('Ada perubahan yang belum disimpan. Tinggalkan halaman?')) { event.preventDefault(); event.stopPropagation(); }
    };
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const guardHistory = (event: Event) => {
      if ((event as Event & { navigationType?: string }).navigationType !== 'traverse' || !event.cancelable) return;
      if (mutation.isPending || !window.confirm('Ada perubahan yang belum disimpan. Tinggalkan halaman?')) event.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', guardLinks, true);
    navigation?.addEventListener('navigate', guardHistory);
    return () => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('click', guardLinks, true); navigation?.removeEventListener('navigate', guardHistory); };
  }, [dirty, mutation.isPending]);
  const page = context?.page ?? 1;
  const listParams = { allYears: true, years: context?.years, categories: context?.categories, accounts: context?.accounts, tags: context?.tags, search: context?.search, muzakkiId: context?.personId, pageSize: 20 };
  const current = usePemasukanUangList({ ...listParams, page });
  const previousPage = usePemasukanUangList({ ...listParams, page: Math.max(1, page - 1) });
  const nextPage = usePemasukanUangList({ ...listParams, page: page + 1 });
  const index = current.data?.data.findIndex(item => item.id === id) ?? -1;
  const previous = index < 0 ? undefined : index > 0 ? current.data?.data[index - 1] : page > 1 ? previousPage.data?.data.at(-1) : undefined;
  const next = index < 0 ? undefined : current.data?.data[index + 1] ?? nextPage.data?.data[0];
  const item = detail.data;
  const contact = useQuery({ queryKey: ['penerimaan-uang-contact', item?.muzakki_id], enabled: !!item?.muzakki_id, queryFn: () => contactRpc<{ contact_id: string | null }>('zakat_contact_for_person_v1', { p_person: item!.muzakki_id }) });
  const defaults = useMemo(() => item ? { tahun_zakat_id: item.tahun_zakat_id, kategori: item.kategori, akun: item.akun, account_id: item.account_id ?? undefined, jumlah_uang_rp: item.jumlah_uang_rp, tanggal: item.tanggal, catatan: item.catatan ?? undefined, muzakki_id: item.muzakki_id ?? undefined, tag_id: item.tag_id, konteks_zakat: item.konteks_zakat } : undefined, [item]);
  const listUrl = `/penerimaan-uang${state.listSearch ?? ''}`;
  const mayLeave = () => !mutation.isPending && (!dirty || window.confirm('Ada perubahan yang belum disimpan. Tinggalkan halaman?'));
  const returnToList = (open = false) => { if (mayLeave()) navigate(listUrl, { state: { penerimaanContext: context, openPenerimaanForm: open, breadcrumbTrail: state.breadcrumbTrail } }); };
  const goTo = (target: PemasukanUang, targetPage: number) => mayLeave() && navigate(`/penerimaan-uang/${target.id}`, { state: { ...state, edit: false, penerimaanContext: { years: [], categories: [], accounts: [], tags: [], search: '', view: 'list', ...context, page: targetPage } } });
  const openContact = async () => {
    if (!item?.muzakki_id || !mayLeave()) return;
    try {
      const result = contact.data ?? await contact.refetch().then(response => response.data);
      if (!result?.contact_id) { toast.info('Kontak terkait belum terhubung.'); return; }
      const params = new URLSearchParams({ contact: result.contact_id, returnTo: `/penerimaan-uang/${id}` });
      navigate(`/data-master/kontak?${params}`, { state: { ...state, edit: false } });
    } catch { toast.error('Kontak terkait belum dapat dibuka. Coba lagi.'); }
  };
  const title = item ? `${labels[item.kategori]} · ${item.muzakki?.nama_kk || 'Tanpa kontak'}` : 'Rincian penerimaan';
  return <div className="flex flex-1 flex-col">
    {toolbar && createPortal(<div className="flex flex-wrap items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr]"><div className="flex min-w-0 items-center gap-3"><Button variant="secondary" onClick={() => returnToList(true)}>Baru</Button><div className="min-w-0"><ToolbarBreadcrumb previous={state.directFromTrail && state.breadcrumbTrail?.length ? state.breadcrumbTrail[state.breadcrumbTrail.length - 1].label : "Penerimaan Uang"} earlier={Array.isArray(state.breadcrumbTrail) ? (state.directFromTrail ? state.breadcrumbTrail.slice(0, -1) : state.breadcrumbTrail) : []} onPrevious={() => { const origin = state.directFromTrail ? state.breadcrumbTrail?.[state.breadcrumbTrail.length - 1] : undefined; if (origin) { if (mayLeave()) navigate(origin.to, { state: origin.state }); } else returnToList(); }} /><div className="flex h-5 min-w-0 items-center gap-1"><h1 className="min-w-0 truncate text-sm font-semibold">{title}</h1><DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="h-5 w-7 shrink-0" aria-label="Aksi transaksi" disabled={!item || mutation.isPending || deleteMutation.isPending || formBusy}><Settings className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem className="text-destructive" onSelect={() => setDeleteOpen(true)}>Hapus</DropdownMenuItem></DropdownMenuContent></DropdownMenu><span className={`inline-flex shrink-0 items-center ${dirty ? '' : 'invisible'}`} aria-hidden={!dirty}><Button type="submit" form="penerimaan-detail-form" variant="ghost" size="icon" className="h-5 w-7" tabIndex={dirty ? 0 : -1} aria-label="Simpan perubahan" title="Simpan perubahan" disabled={mutation.isPending || formBusy}><CloudUpload className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" className="h-5 w-7" tabIndex={dirty ? 0 : -1} aria-label="Batalkan perubahan" title="Batalkan perubahan" disabled={mutation.isPending || formBusy} onClick={() => { setDirty(false); setFormVersion(value => value + 1); }}><X className="h-4 w-4" /></Button></span></div></div></div><ButtonGroup aria-label="Aksi penerimaan">{contact.data?.contact_id && <Button variant="outline" size="sm" onClick={() => void openContact()}><UserRound className="h-4 w-4" />Kontak <span className="ml-1 text-primary">{contact.data?.contact_id ? 1 : 0}</span></Button>}<Button variant="outline" size="sm" disabled={!item} onClick={() => setBuktiOpen(true)}><Receipt className="h-4 w-4" />Bukti</Button>{item?.account_id && <Button variant="outline" size="sm" disabled={mutation.isPending} onClick={() => { if (item?.account_id && mayLeave()) { const query = new URLSearchParams({ tab: 'accounts', account: item.account_id, from: 'zakat' }); navigate(`/settings?${query}#zakat`, { state: { returnToPenerimaan: `/penerimaan-uang/${id}`, penerimaanState: { ...state, edit: false } } }); } }}><Wallet className="h-4 w-4" />Rekening</Button>}</ButtonGroup><div className="flex items-center justify-end gap-2"><span className="text-xs text-muted-foreground">{index >= 0 ? `${(page - 1) * 20 + index + 1} / ${current.data?.count ?? 0}` : '–'}</span><Button variant="outline" size="icon" aria-label="Penerimaan sebelumnya" disabled={!previous || mutation.isPending} onClick={() => previous && goTo(previous, index === 0 ? page - 1 : page)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Penerimaan berikutnya" disabled={!next || mutation.isPending} onClick={() => next && goTo(next, index === (current.data?.data.length ?? 0) - 1 ? page + 1 : page)}><ChevronRight className="h-4 w-4" /></Button></div></div>, toolbar)}
    <AlertDialog open={deleteOpen} onOpenChange={open => { if (!deleteMutation.isPending) setDeleteOpen(open); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus penerimaan?</AlertDialogTitle><AlertDialogDescription>Transaksi ini akan dihapus dan tidak dapat dikembalikan. Perubahan yang belum disimpan juga akan hilang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleteMutation.isPending}>Batal</AlertDialogCancel><AlertDialogAction disabled={deleteMutation.isPending} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={event => { event.preventDefault(); if (!item) return; void deleteMutation.mutateAsync(item.id).then(() => { setDeleteOpen(false); setDirty(false); navigate(listUrl, { state: { penerimaanContext: context } }); }).catch(() => {}); }}>{deleteMutation.isPending ? 'Menghapus...' : 'Hapus'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    {item && <BuktiPemasukanUang open={buktiOpen} onOpenChange={setBuktiOpen} data={item} />}
    {contact.isError && <div role="alert" className="p-4 text-sm lg:px-6">Kontak terkait belum dapat dimuat. <Button variant="link" onClick={() => void contact.refetch()}>Coba lagi</Button></div>}
    {detail.isLoading ? <p className="p-4 lg:p-6">Memuat penerimaan...</p> : detail.isError ? <div role="alert" className="p-4 lg:p-6"><p>Gagal memuat penerimaan.</p><Button variant="outline" onClick={() => void detail.refetch()}>Coba lagi</Button></div> : !item ? <p role="alert" className="p-4 lg:p-6">Penerimaan tidak ditemukan.</p> : <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]"><section className="min-w-0 p-4 lg:p-6"><div className="w-full space-y-8">
      {defaults && <><div><h2 className="text-lg font-semibold">Rincian penerimaan</h2><p className="mt-1 break-all text-xs text-muted-foreground">Referensi: {item.id}</p></div><PemasukanForm key={`${item.id}-${formVersion}`} inline formId="penerimaan-detail-form" onDirtyChange={setDirty} onBusyChange={setFormBusy} open onOpenChange={() => {}} tahunOptions={tahun} defaultValues={defaults} accountOptions={accounts.map(value => ({ id: value.id, account_name: value.account_name, account_channel: value.account_channel }))} isSubmitting={mutation.isPending} onSubmit={async values => { try { await mutation.mutateAsync({ ...values, id: item.id }); await Promise.all([queryClient.invalidateQueries({ queryKey: ['pemasukan-uang-detail', item.id] }), queryClient.invalidateQueries({ queryKey: ['zakat-document-versions'] })]); setDirty(false); setFormVersion(value => value + 1); } catch { /* The mutation reports the error and keeps the form open. */ } }} /></>}
    </div></section><aside className="min-w-0 border-t p-4 lg:border-l lg:border-t-0 lg:p-6"><ZakatDocumentVersions source={{ table: 'pemasukan_uang', id: item.id }} /></aside></div>}
  </div>;
}
