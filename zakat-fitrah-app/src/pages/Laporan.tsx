import { useAuth } from '@/lib/auth';
import { LaporanMustahik } from '@/components/laporan/LaporanMustahik';
import { useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTahunZakatList } from '@/hooks/useDashboard';
import { LaporanPemasukan } from '@/components/laporan/LaporanPemasukan';
import { LaporanDistribusi } from '@/components/laporan/LaporanDistribusi';
import { LaporanHakAmil } from '@/components/laporan/LaporanHakAmil';
import { PerbandinganTahun } from '@/components/laporan/PerbandinganTahun';

export default function Laporan() {
  const { user } = useAuth();
  const location = useLocation();
  const [selectedTahun, setSelectedTahun] = useState<string | null>(location.state?.laporanPemasukanContext?.tahunZakatId ?? location.state?.laporanDistribusiContext?.tahunZakatId ?? null);
  const [draftTahun, setDraftTahun] = useState<string | null>(null);
  const { jenis = 'pemasukan' } = useParams();

  const { data: tahunZakatData, isLoading: loadingTahunZakat } = useTahunZakatList();
  const tahunZakatList = tahunZakatData || [];
  const activeTahun = tahunZakatList.find((t) => t.is_active);

  const effectiveTahun = selectedTahun ?? activeTahun?.id ?? '';

  const selectedTahunLabel = tahunZakatList.find((tahun) => tahun.id === effectiveTahun);
  const tahunLabel = selectedTahunLabel ? `${selectedTahunLabel.tahun_hijriah} H (${selectedTahunLabel.tahun_masehi})` : 'Pilih tahun';

  const tahunSelector = (
<Select
            value={draftTahun ?? effectiveTahun}
            onValueChange={setDraftTahun}
            disabled={loadingTahunZakat}
          >
            <SelectTrigger aria-label="Tahun zakat" className="w-full">
              <SelectValue placeholder="Pilih tahun zakat" />
            </SelectTrigger>
            <SelectContent>
              {tahunZakatList.map((tahun) => (
                <SelectItem key={tahun.id} value={tahun.id}>
                  {tahun.tahun_hijriah} ({tahun.tahun_masehi})
                  {tahun.is_active && ' - Aktif'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
  );

  return (
    <div className="space-y-6">
      {jenis === 'pemasukan' && <LaporanPemasukan tahunZakatId={effectiveTahun} tahunSelector={tahunSelector} tahunLabel={tahunLabel} onFilterOpen={() => setDraftTahun(effectiveTahun)} onApplyTahun={() => setSelectedTahun(draftTahun ?? effectiveTahun)} />}
      {jenis === 'distribusi' && <LaporanDistribusi tahunZakatId={effectiveTahun} tahunSelector={tahunSelector} tahunLabel={tahunLabel} onFilterOpen={() => setDraftTahun(effectiveTahun)} onApplyTahun={() => setSelectedTahun(draftTahun ?? effectiveTahun)} />}
      {jenis === 'mustahik' && (user?.role === 'viewer' ? <LaporanMustahik /> : <Navigate to="/mustahik" replace />)}
      {jenis === 'hak-amil' && <LaporanHakAmil tahunZakatId={effectiveTahun} tahunSelector={tahunSelector} tahunLabel={tahunLabel} onFilterOpen={() => setDraftTahun(effectiveTahun)} onApplyTahun={() => setSelectedTahun(draftTahun ?? effectiveTahun)} />}
      {jenis === 'perbandingan' && <PerbandinganTahun />}
      {!['pemasukan', 'distribusi', 'mustahik', 'hak-amil', 'perbandingan'].includes(jenis) && <Navigate to="/laporan/pemasukan" replace />}
    </div>
  );
}
