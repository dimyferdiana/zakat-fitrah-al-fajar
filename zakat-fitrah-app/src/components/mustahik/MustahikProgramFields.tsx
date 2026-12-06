import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloudUpload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { UnsavedNavigationGuard } from '@/components/data-master/UnsavedNavigationGuard';
import { useUpdateMustahik, type Mustahik, type KategoriMustahik } from '@/hooks/useMustahik';

export function MustahikProgramFields({ mustahik, kategoriList, onReveal }: { mustahik: Mustahik; kategoriList: KategoriMustahik[]; onReveal?: () => void }) {
  const [kategori, setKategori] = useState(mustahik.kategori_id);
  const [jumlah, setJumlah] = useState(String(mustahik.jumlah_anggota));
  const [catatan, setCatatan] = useState(mustahik.catatan ?? '');
  const [error, setError] = useState('');
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  useEffect(() => { setToolbar(document.getElementById('mustahik-program-actions')); }, []);
  const mutation = useUpdateMustahik();
  const dirty = kategori !== mustahik.kategori_id || jumlah !== String(mustahik.jumlah_anggota) || catatan !== (mustahik.catatan ?? '');
  useEffect(() => { if (!dirty && !mutation.isPending) return; const onUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; }; window.addEventListener('beforeunload', onUnload); return () => window.removeEventListener('beforeunload', onUnload); }, [dirty, mutation.isPending]);
  const reset = () => { setKategori(mustahik.kategori_id); setJumlah(String(mustahik.jumlah_anggota)); setCatatan(mustahik.catatan ?? ''); setError(''); };
  const save = async () => {
    const count = Number(jumlah);
    if (!kategori || !Number.isSafeInteger(count) || count < 1) { setError('Pilih kategori dan isi jumlah anggota dengan bilangan bulat minimal 1.'); return; }
    setError('');
    try { await mutation.mutateAsync({ id: mustahik.id, nama: mustahik.nama, alamat: mustahik.alamat, kategori_id: kategori, jumlah_anggota: count, catatan }); }
    catch { /* Error is reported by the mutation; keep the entered values. */ }
  };
  return <section className="space-y-4">{toolbar && createPortal(<span className={`inline-flex shrink-0 items-center ${dirty ? '' : 'invisible'}`} aria-hidden={!dirty}><Button type="submit" form="mustahik-program-form" variant="ghost" size="icon" className="h-5 w-7" tabIndex={dirty ? 0 : -1} aria-label="Simpan perubahan" title="Simpan perubahan" onClick={onReveal} disabled={mutation.isPending}><CloudUpload className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" className="h-5 w-7" tabIndex={dirty ? 0 : -1} aria-label="Batalkan perubahan" title="Batalkan perubahan" disabled={mutation.isPending} onClick={reset}><X className="h-4 w-4" /></Button></span>, toolbar)}<h3 className="font-semibold">Data program mustahik</h3>{dirty && !mutation.isPending && <UnsavedNavigationGuard title="Buang perubahan mustahik?" description="Data program yang belum disimpan akan hilang." />}
    <form noValidate id="mustahik-program-form" className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}><fieldset disabled={mutation.isPending} className="space-y-4"><div className="grid grid-cols-1 gap-4"><div className="space-y-2"><label htmlFor="mustahik-kategori" className="text-sm font-medium">Kategori mustahik</label><Select value={kategori} onValueChange={setKategori}><SelectTrigger id="mustahik-kategori"><SelectValue placeholder="Pilih kategori" /></SelectTrigger><SelectContent>{kategoriList.map(item => <SelectItem key={item.id} value={item.id}>{item.nama}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><label htmlFor="mustahik-jumlah" className="text-sm font-medium">Jumlah anggota yang dicatat</label><Input id="mustahik-jumlah" selectZeroOnFocus type="number" min="1" step="1" value={jumlah} onChange={event => setJumlah(event.target.value)} /><p className="text-xs text-muted-foreground">Termasuk penerima. Angka ini tidak otomatis dihitung dari hubungan keluarga di Kontak.</p></div></div><div className="space-y-2"><label htmlFor="mustahik-catatan" className="text-sm font-medium">Catatan program</label><Textarea id="mustahik-catatan" value={catatan} onChange={event => setCatatan(event.target.value)} placeholder="Catatan khusus untuk penyaluran zakat (opsional)" /><p className="text-xs text-muted-foreground">Catatan ini khusus program mustahik dan terpisah dari keterangan Kontak.</p></div></fieldset>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</form>
  </section>;
}
