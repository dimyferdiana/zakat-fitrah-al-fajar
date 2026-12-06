import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { offlineStore } from '@/lib/offlineStore';
import { offlineContactRpc } from '@/lib/offlineContacts';
import type { SupabaseClient } from '@supabase/supabase-js';

const muzakkiClient = supabase as unknown as SupabaseClient;
const OFFLINE_MODE = import.meta.env.VITE_OFFLINE_MODE === 'true';

interface TahunZakatRecord {
  id: string;
  nilai_beras_kg: number;
  nilai_uang_rp: number;
}

interface Muzakki {
  id: string;
  nama_kk: string;
  alamat: string;
  no_telp: string | null;
}

interface PembayaranZakat {
  id: string;
  muzakki_id: string;
  muzakki: Muzakki;
  tahun_zakat_id: string;
  tanggal_bayar: string;
  jumlah_jiwa: number;
  jenis_zakat: 'beras' | 'uang';
  jumlah_beras_kg: number | null;
  jumlah_uang_rp: number | null;
  akun_uang?: 'kas' | 'bank' | null;
  jumlah_uang_dibayar_rp?: number | null;
  created_at: string;
  updated_at: string;
  sedekah_uang?: number | null;
  sedekah_beras?: number | null;
}

interface PembayaranListParams {
  search?: string;
  jenisZakat?: string;
  tahunZakatId?: string;
  tagId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface MuzakkiMaster {
  id: string;
  nama_kk: string;
  alamat: string;
  no_telp: string | null;
  nik: string | null;
  rt: string | null;
  rw: string | null;
  jenis_kelamin: 'laki-laki' | 'perempuan' | null;
  tanggal_lahir: string | null;
  keterangan: string | null;
  user_id: string | null;
  nama_lengkap?: string | null;
  jenis_identitas?: 'individu' | 'rumah_tangga' | 'belum_diverifikasi';
  identitas_terverifikasi?: boolean;
  aktif?: boolean;
  rumah_tangga_id?: string | null;
  contact_id?: string | null;
  mapping_status?: string;
  program_status?: string;
}

interface MuzakkiListParams {
  search?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'nama_kk' | 'alamat' | 'no_telp' | 'nik' | 'created_at';
  sortOrder?: 'asc' | 'desc';
  programOnly?: boolean;
}

interface CreateMuzakkiInput {
  nama_kk: string;
  alamat: string;
  no_telp?: string;
  nik?: string;
  rt?: string;
  rw?: string;
  jenis_kelamin?: 'laki-laki' | 'perempuan';
  tanggal_lahir?: string;
  keterangan?: string;
}

interface UpdateMuzakkiInput extends CreateMuzakkiInput {
  id: string;
}

export async function createMuzakkiRecord(input: CreateMuzakkiInput): Promise<MuzakkiMaster> {
  const { data, error } = await muzakkiClient.from('muzakki').insert({
    nama_kk: input.nama_kk,
    alamat: input.alamat,
    no_telp: input.no_telp || null,
    nik: input.nik || null,
    rt: input.rt || null,
    rw: input.rw || null,
    jenis_kelamin: input.jenis_kelamin || null,
    tanggal_lahir: input.tanggal_lahir || null,
    keterangan: input.keterangan || null,
  }).select().single();

  if (error) throw error;
  return data as MuzakkiMaster;
}

export async function updateMuzakkiRecord(input: UpdateMuzakkiInput): Promise<MuzakkiMaster> {
  const { data, error } = await muzakkiClient.from('muzakki').update({
    nama_kk: input.nama_kk,
    alamat: input.alamat,
    no_telp: input.no_telp || null,
    nik: input.nik || null,
    rt: input.rt || null,
    rw: input.rw || null,
    jenis_kelamin: input.jenis_kelamin || null,
    tanggal_lahir: input.tanggal_lahir || null,
    keterangan: input.keterangan || null,
    updated_at: new Date().toISOString(),
  }).eq('id', input.id).select().single();

  if (error) throw error;
  return data as MuzakkiMaster;
}

interface CreatePembayaranInput {
  muzakki_id?: string;
  nama_kk: string;
  alamat: string;
  no_telp?: string;
  jumlah_jiwa: number;
  jenis_zakat: 'beras' | 'uang';
  tanggal_bayar: string;
  tahun_zakat_id: string;
  akun_uang?: 'kas' | 'bank';
  jumlah_uang_dibayar_rp?: number;
  jumlah_beras_dibayar_kg?: number;
  has_overpayment?: boolean;
  zakat_amount?: number;
  sedekah_amount?: number;
  tag_id?: string | null;
}

interface UpdatePembayaranInput extends CreatePembayaranInput {
  id: string;
  muzakki_id: string;
}

export function useMuzakkiList(params: MuzakkiListParams) {
  return useQuery({
    queryKey: ['muzakki-list', params],
    queryFn: async (): Promise<{ data: MuzakkiMaster[]; count: number }> => {
      if (OFFLINE_MODE) {
        let items = offlineStore.getMuzakkiAll();

        if (params.search) {
          const query = params.search.toLowerCase();
          items = items.filter(
            (item) =>
              item.nama_kk.toLowerCase().includes(query) ||
              item.alamat.toLowerCase().includes(query) ||
              (item.no_telp ?? '').toLowerCase().includes(query)
          );
        }

        const sortBy = params.sortBy || 'nama_kk';
        const sortOrder = params.sortOrder || 'asc';
        items = [...items].sort((a, b) => {
          const left = String((a as unknown as Record<string, unknown>)[sortBy] ?? '');
          const right = String((b as unknown as Record<string, unknown>)[sortBy] ?? '');
          return sortOrder === 'asc' ? left.localeCompare(right) : right.localeCompare(left);
        });

        const count = items.length;
        const page = params.page || 1;
        const pageSize = params.pageSize || 20;
        const from = (page - 1) * pageSize;
        const to = from + pageSize;

        return {
          data: items.slice(from, to).map(item => ({ ...item, mapping_status: item.contact_id ? 'linked' : 'unreviewed', program_status: 'active' })) as unknown as MuzakkiMaster[],
          count,
        };
      }

      if (params.programOnly) {
        const { data, error } = await muzakkiClient.rpc('zakat_muzakki_list_v1', {
          p_search: params.search || null, p_page: params.page || 1, p_page_size: params.pageSize || 20,
          p_sort: params.sortBy || 'nama_kk', p_order: params.sortOrder || 'asc',
        });
        if (error) throw error;
        return data as { data: MuzakkiMaster[]; count: number };
      }

      let query = (supabase as unknown as SupabaseClient).from('muzakki').select('id, nama_kk, nama_lengkap, jenis_identitas, identitas_terverifikasi, aktif, rumah_tangga_id, alamat, no_telp, nik, rt, rw, jenis_kelamin, tanggal_lahir, keterangan, user_id', { count: 'exact' });

      if (params.search) {
        const safeSearch = params.search.replace(/[,()%_]/g, ' ').trim();
        if (safeSearch) {
          query = query.or(
            `nama_kk.ilike.%${safeSearch}%,nama_lengkap.ilike.%${safeSearch}%,alamat.ilike.%${safeSearch}%,no_telp.ilike.%${safeSearch}%`
          );
        }
      }

      const sortBy = params.sortBy || 'nama_kk';
      const sortOrder = params.sortOrder || 'asc';
      query = query.order(sortBy, { ascending: sortOrder === 'asc' });

      const page = params.page || 1;
      const pageSize = params.pageSize || 20;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;
      if (error) throw error;

      return {
        data: (data || []) as unknown as MuzakkiMaster[],
        count: count || 0,
      };
    },
  });
}

export function useSetPersonActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      if (OFFLINE_MODE) throw new Error('Perubahan status data orang memerlukan koneksi server.');
      const { error } = await (supabase as unknown as SupabaseClient).rpc('person_set_active', { p_person_id: id, p_active: active });
      if (error) throw error;
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['muzakki-list'] }); void queryClient.invalidateQueries({ queryKey: ['loan-customers'] }); toast.success('Status data orang diperbarui.'); },
    onError: () => toast.error('Status data orang tidak dapat diperbarui.'),
  });
}

export function useCreateMuzakki() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateMuzakkiInput) => {
      if (OFFLINE_MODE) {
        return offlineStore.addMuzakki({
          nama_kk: input.nama_kk,
          alamat: input.alamat,
          no_telp: input.no_telp || null,
        });
      }

      return createMuzakkiRecord(input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      toast.success('Data muzakki berhasil ditambahkan');
    },
    onError: (error: Error) => {
      toast.error(`Gagal menambahkan muzakki: ${error.message}`);
    },
  });
}

export function useUpdateMuzakki() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateMuzakkiInput) => {
      if (OFFLINE_MODE) {
        const person = offlineStore.getMuzakkiById(input.id);
        const contact = offlineStore.requireContact(person?.contact_id);
        await offlineContactRpc('contact_update_v1', { p_request: crypto.randomUUID(), p_id: contact.id, p_expected_version: contact.version, p_reason: 'Pembaruan data demo', p_data: { full_name: input.nama_kk, address: input.alamat || null, phone: input.no_telp || null } });
        return offlineStore.getMuzakkiById(input.id);
      }

      return updateMuzakkiRecord(input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['muzakki-list'] });
      queryClient.invalidateQueries({ queryKey: ['pembayaran-list'] });
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['mustahik-list'] });
      toast.success('Data muzakki berhasil diperbarui');
    },
    onError: (error: Error) => {
      toast.error(`Gagal memperbarui muzakki: ${error.message}`);
    },
  });
}

export function useDeleteMuzakki() {
  return useMutation<void, Error, string>({
    mutationFn: async () => { throw new Error('Data orang tidak dapat dihapus permanen; gunakan penonaktifan.'); },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus muzakki: ${error.message}`);
    },
  });
}

interface MuzakkiTransactionHistoryParams {
  muzakkiId: string | null;
  tahunZakatId?: string;
}

export function useMuzakkiTransactionHistory(params: MuzakkiTransactionHistoryParams) {
  return useQuery({
    queryKey: ['muzakki-transaction-history', params],
    queryFn: async (): Promise<PembayaranZakat[]> => {
      if (!params.muzakkiId) return [];

      if (OFFLINE_MODE) {
        let items = offlineStore.pembayaran.filter((item) => item.muzakki_id === params.muzakkiId);
        if (params.tahunZakatId) {
          items = items.filter((item) => item.tahun_zakat_id === params.tahunZakatId);
        }
        return items.sort((a, b) => b.tanggal_bayar.localeCompare(a.tanggal_bayar));
      }

      let query = supabase
        .from('pembayaran_zakat')
        .select(
          `
          *,
          muzakki:muzakki_id (
            id,
            nama_kk,
            alamat,
            no_telp
          )
        `
        )
        .eq('muzakki_id', params.muzakkiId)
        .order('tanggal_bayar', { ascending: false }).order('id', { ascending: false });

      if (params.tahunZakatId) {
        query = query.eq('tahun_zakat_id', params.tahunZakatId);
      }

      const rows: PembayaranZakat[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await query.range(from, from + 999);
        if (error) throw error;
        rows.push(...(data as unknown as PembayaranZakat[]));
        if (data.length < 1000) return rows;
      }
    },
    enabled: !!params.muzakkiId,
  });
}

// Helper function to check if payment should be split
function shouldSplitPayment(input: CreatePembayaranInput): boolean {
  return input.has_overpayment === true && 
         (input.zakat_amount !== undefined) && 
         (input.sedekah_amount !== undefined) &&
         input.sedekah_amount > 0;
}

// Helper function to calculate payment split
function calculatePaymentSplit(
  input: CreatePembayaranInput,
  nilaiPerJiwa: number
): { zakatAmount: number; sedekahAmount: number } {
  const requiredAmount = input.jumlah_jiwa * nilaiPerJiwa;
  const paidAmount = input.jenis_zakat === 'beras'
    ? (input.jumlah_beras_dibayar_kg || 0)
    : (input.jumlah_uang_dibayar_rp || 0);

  if (paidAmount > requiredAmount) {
    return {
      zakatAmount: requiredAmount,
      sedekahAmount: paidAmount - requiredAmount,
    };
  }

  return {
    zakatAmount: paidAmount,
    sedekahAmount: 0,
  };
}

// Fetch list pembayaran with filters, search, and pagination
export function usePembayaranList(params: PembayaranListParams) {
  return useQuery({
    queryKey: ['pembayaran-list', params],
    queryFn: async (): Promise<{ data: PembayaranZakat[]; count: number }> => {
      if (OFFLINE_MODE) {
        return offlineStore.getPembayaranList({
          tahunZakatId: params.tahunZakatId,
          search: params.search,
          jenisZakat: params.jenisZakat,
          page: params.page,
          pageSize: params.pageSize,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        });
      }
      let query = supabase
        .from('pembayaran_zakat')
        .select(
          `
          *,
          muzakki:muzakki_id (
            id,
            nama_kk,
            alamat,
            no_telp
          ),
          transaction_tags(id, name, color)
        `,
          { count: 'exact' }
        );

      // Filter by tahun_zakat_id
      if (params.tahunZakatId) {
        query = query.eq('tahun_zakat_id', params.tahunZakatId);
      }

      // Filter by jenis_zakat
      if (params.jenisZakat && params.jenisZakat !== 'semua') {
        query = query.eq('jenis_zakat', params.jenisZakat);
      }

      // Filter by tag
      if (params.tagId) {
        query = query.eq('tag_id', params.tagId);
      }

      // Filter by date range
      if (params.dateFrom) {
        const dateFromString = params.dateFrom.toISOString().split('T')[0];
        query = query.gte('tanggal_bayar', dateFromString);
      }
      if (params.dateTo) {
        const dateToString = params.dateTo.toISOString().split('T')[0];
        query = query.lte('tanggal_bayar', dateToString);
      }

      // Search by nama or alamat
      if (params.search) {
        // First, get matching muzakki IDs
        const { data: matchingMuzakki } = await supabase
          .from('muzakki')
          .select('id')
          .or(`nama_kk.ilike.%${params.search}%,alamat.ilike.%${params.search}%`);

        if (matchingMuzakki && matchingMuzakki.length > 0) {
          const muzakkiIds = matchingMuzakki.map((m) => m.id);
          query = query.in('muzakki_id', muzakkiIds);
        } else {
          // No matching muzakki found, return empty result
          query = query.eq('id', '00000000-0000-0000-0000-000000000000'); // Non-existent ID
        }
      }

      // Sorting
      const sortBy = params.sortBy || 'tanggal_bayar';
      const sortOrder = params.sortOrder || 'desc';
      query = query.order(sortBy, { ascending: sortOrder === 'asc' });

      // Pagination
      const page = params.page || 1;
      const pageSize = params.pageSize || 20;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) throw error;

      // Fetch related sedekah records
      const pembayaranWithSedekah = await Promise.all(
        (data || []).map(async (pembayaran) => {
          const tanggalBayar = new Date(pembayaran.tanggal_bayar ?? 0).toISOString().split('T')[0];
          const namaKk = pembayaran.muzakki?.nama_kk || '';

          // Query pemasukan_uang for sedekah (jenis_zakat = 'uang')
          let sedekahUang = null;
          if (namaKk) {
            const { data: pemasukanUang } = await supabase
              .from('pemasukan_uang')
              .select('jumlah_uang_rp')
              .eq('muzakki_id', pembayaran.muzakki_id)
              .eq('kategori', 'infak_sedekah_uang')
              .gte('tanggal', tanggalBayar)
              .lte('tanggal', tanggalBayar)
              .ilike('catatan', `%Kelebihan pembayaran dari ${namaKk}%`)
              .maybeSingle();
            
            sedekahUang = pemasukanUang?.jumlah_uang_rp || null;
          }

          // Query pemasukan_beras for sedekah (jenis_zakat = 'beras')
          let sedekahBeras = null;
          if (namaKk) {
            const { data: pemasukanBeras } = await supabase
              .from('pemasukan_beras')
              .select('jumlah_beras_kg')
              .eq('muzakki_id', pembayaran.muzakki_id)
              .eq('kategori', 'infak_sedekah_beras')
              .gte('tanggal', tanggalBayar)
              .lte('tanggal', tanggalBayar)
              .ilike('catatan', `%Kelebihan pembayaran dari ${namaKk}%`)
              .maybeSingle();
            
            sedekahBeras = pemasukanBeras?.jumlah_beras_kg || null;
          }

          return {
            ...pembayaran,
            sedekah_uang: sedekahUang,
            sedekah_beras: sedekahBeras,
          };
        })
      );

      return {
        data: pembayaranWithSedekah as unknown as PembayaranZakat[],
        count: count || 0,
      };
    },
  });
}

// Create new pembayaran (with muzakki)
export function useCreatePembayaran() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreatePembayaranInput) => {
      if (OFFLINE_MODE) {
        const tahunZakat = offlineStore.getTahunZakatList().find((t) => t.id === input.tahun_zakat_id);
        if (!input.muzakki_id) throw new Error('Pilih Kontak aktif sebelum mencatat pembayaran zakat.');
        const nilaiPerJiwa = input.jenis_zakat === 'beras' ? (tahunZakat?.nilai_beras_kg ?? 2.5) : (tahunZakat?.nilai_uang_rp ?? 45000);
        const mzk = offlineStore.getMuzakkiById(input.muzakki_id);
        if (!mzk) throw new Error('Data orang yang dipilih tidak ditemukan.');
        return offlineStore.addPembayaran({
          muzakki_id: mzk.id,
          tahun_zakat_id: input.tahun_zakat_id,
          tanggal_bayar: input.tanggal_bayar,
          jumlah_jiwa: input.jumlah_jiwa,
          jenis_zakat: input.jenis_zakat,
          jumlah_beras_kg: input.jenis_zakat === 'beras' ? (input.jumlah_beras_dibayar_kg ?? input.jumlah_jiwa * nilaiPerJiwa) : null,
          jumlah_uang_rp: input.jenis_zakat === 'uang' ? (input.jumlah_uang_dibayar_rp ?? input.jumlah_jiwa * nilaiPerJiwa) : null,
          akun_uang: input.jenis_zakat === 'uang' ? (input.akun_uang ?? null) : null,
          jumlah_uang_dibayar_rp: input.jenis_zakat === 'uang' ? (input.jumlah_uang_dibayar_rp ?? null) : null,
          sedekah_uang: null,
          sedekah_beras: null,
          tag_id: input.tag_id ?? null,
        });
      }
      let muzakkiId: string;

      if (input.muzakki_id) {
        const { data: selected, error: selectError } = await supabase.from('muzakki').select('id').eq('id', input.muzakki_id).maybeSingle();
        if (selectError) throw selectError;
        if (!selected) throw new Error('Data orang yang dipilih tidak ditemukan.');
        muzakkiId = (selected as { id: string }).id;
      } else {
        throw new Error('Pilih Kontak aktif sebelum mencatat pembayaran zakat.');
      }

      // Get nilai per orang from active tahun_zakat
      const { data: tahunZakat, error: tahunError } = await supabase
        .from('tahun_zakat')
        .select('nilai_beras_kg, nilai_uang_rp')
        .eq('id', input.tahun_zakat_id)
        .single();

      if (tahunError) throw tahunError;

      const typedTahunZakat = tahunZakat as TahunZakatRecord;

      // Calculate total (for beras) or use actual amount received (for uang)
      const totalBerasKg =
        input.jenis_zakat === 'beras'
          ? input.jumlah_beras_dibayar_kg ?? (input.jumlah_jiwa * typedTahunZakat.nilai_beras_kg)
          : null;
      
      // For uang: store actual amount received, not calculated kewajiban
      // nilai_uang_rp is only used as reference/suggestion
      const totalUangRp =
        input.jenis_zakat === 'uang'
          ? input.jumlah_uang_dibayar_rp ?? (input.jumlah_jiwa * typedTahunZakat.nilai_uang_rp)
          : null;

      const akunUang = input.jenis_zakat === 'uang' ? input.akun_uang || null : null;
      const jumlahUangDibayar =
        input.jenis_zakat === 'uang'
          ? input.jumlah_uang_dibayar_rp ?? totalUangRp ?? 0
          : null;

      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      // Check if payment should be split
      const needsSplit = shouldSplitPayment(input);

      if (needsSplit) {
        // Handle split payment with transaction
        const split = calculatePaymentSplit(
          input,
          input.jenis_zakat === 'beras' ? typedTahunZakat.nilai_beras_kg : typedTahunZakat.nilai_uang_rp
        );

        try {
          if (input.jenis_zakat === 'uang') {
            // Create zakat payment record
            const { data: zakatData, error: zakatError } = await muzakkiClient.from('pembayaran_zakat').insert({
              muzakki_id: muzakkiId,
              tahun_zakat_id: input.tahun_zakat_id,
              tanggal_bayar: input.tanggal_bayar,
              jumlah_jiwa: input.jumlah_jiwa,
              jenis_zakat: 'uang',
              nilai_per_orang: typedTahunZakat.nilai_uang_rp,
              total_zakat: split.zakatAmount,
              jumlah_beras_kg: null,
              jumlah_uang_rp: split.zakatAmount,
              akun_uang: akunUang,
              jumlah_uang_dibayar_rp: split.zakatAmount,
              petugas_penerima: user.id,
              created_by: user.id,
            }).select().single();

            if (zakatError) throw zakatError;

            // Create sedekah/infak record in pemasukan_uang
            const { error: sedekahError } = await muzakkiClient.from('pemasukan_uang').insert({
              tahun_zakat_id: input.tahun_zakat_id,
              muzakki_id: muzakkiId,
              kategori: 'infak_sedekah_uang',
              akun: akunUang,
              jumlah_uang_rp: split.sedekahAmount,
              tanggal: input.tanggal_bayar,
              catatan: `Kelebihan pembayaran dari ${input.nama_kk}`,
              created_by: user.id,
            });

            if (sedekahError) throw sedekahError;

            return zakatData;
          } else {
            // Beras payment split
            // Create zakat payment record
            const { data: zakatData, error: zakatError } = await muzakkiClient.from('pembayaran_zakat').insert({
              muzakki_id: muzakkiId,
              tahun_zakat_id: input.tahun_zakat_id,
              tanggal_bayar: input.tanggal_bayar,
              jumlah_jiwa: input.jumlah_jiwa,
              jenis_zakat: 'beras',
              nilai_per_orang: typedTahunZakat.nilai_beras_kg,
              total_zakat: split.zakatAmount,
              jumlah_beras_kg: split.zakatAmount,
              jumlah_uang_rp: null,
              akun_uang: null,
              jumlah_uang_dibayar_rp: null,
              petugas_penerima: user.id,
              created_by: user.id,
            }).select().single();

            if (zakatError) throw zakatError;

            // Create sedekah beras record in pemasukan_beras
            const { error: sedekahError } = await muzakkiClient.from('pemasukan_beras').insert({
              tahun_zakat_id: input.tahun_zakat_id,
              muzakki_id: muzakkiId,
              kategori: 'infak_sedekah_beras',
              jumlah_beras_kg: split.sedekahAmount,
              tanggal: input.tanggal_bayar,
              catatan: `Kelebihan pembayaran dari ${input.nama_kk}`,
              created_by: user.id,
            });

            if (sedekahError) throw sedekahError;

            return zakatData;
          }
        } catch (error) {
          // Transaction failed, log and throw detailed error
          console.error('Split payment transaction error:', error);
          const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
          throw new Error(`Transaksi gagal: ${errorMessage}`);
        }
      } else {
        // Normal payment without split
        const { data, error } = await muzakkiClient.from('pembayaran_zakat').insert({
          muzakki_id: muzakkiId,
          tahun_zakat_id: input.tahun_zakat_id,
          tanggal_bayar: input.tanggal_bayar,
          jumlah_jiwa: input.jumlah_jiwa,
          jenis_zakat: input.jenis_zakat,
          jumlah_beras_kg: totalBerasKg,
          jumlah_uang_rp: totalUangRp,
          akun_uang: akunUang,
          jumlah_uang_dibayar_rp: jumlahUangDibayar,
          created_by: user.id,
        }).select().single();

        if (error) throw error;

        return data;
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['pembayaran-list'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      
      if (shouldSplitPayment(variables)) {
        toast.success('Pembayaran berhasil! Zakat dan Sedekah/Infak telah dicatat terpisah.');
      } else {
        toast.success('Pembayaran zakat berhasil ditambahkan');
      }
    },
    onError: (error: Error) => {
      console.error('Create pembayaran error:', error);
      toast.error(`Gagal menambahkan pembayaran: ${error.message}`);
    },
  });
}

// Update existing pembayaran
export function useUpdatePembayaran() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdatePembayaranInput) => {
      if (OFFLINE_MODE) {
        return offlineStore.updatePembayaran(input.id, {
          tanggal_bayar: input.tanggal_bayar,
          jumlah_jiwa: input.jumlah_jiwa,
          jenis_zakat: input.jenis_zakat,
          jumlah_beras_kg: input.jenis_zakat === 'beras' ? (input.jumlah_beras_dibayar_kg ?? null) : null,
          jumlah_uang_rp: input.jenis_zakat === 'uang' ? (input.jumlah_uang_dibayar_rp ?? null) : null,
          akun_uang: input.jenis_zakat === 'uang' ? (input.akun_uang ?? null) : null,
          jumlah_uang_dibayar_rp: input.jenis_zakat === 'uang' ? (input.jumlah_uang_dibayar_rp ?? null) : null,
        });
      }
      // Update muzakki
      await muzakkiClient.from('muzakki').update({
        nama_kk: input.nama_kk,
        alamat: input.alamat,
        no_telp: input.no_telp || null,
        updated_at: new Date().toISOString(),
      }).eq('id', input.muzakki_id);

      // Get nilai per orang from tahun_zakat
      const { data: tahunZakat, error: tahunError } = await supabase
        .from('tahun_zakat')
        .select('nilai_beras_kg, nilai_uang_rp')
        .eq('id', input.tahun_zakat_id)
        .single();

      if (tahunError) throw tahunError;

      const typedTahunZakat = tahunZakat as TahunZakatRecord;

      // Recalculate total (for beras) or use actual amount received (for uang)
      const totalBerasKg =
        input.jenis_zakat === 'beras'
          ? input.jumlah_beras_dibayar_kg ?? (input.jumlah_jiwa * typedTahunZakat.nilai_beras_kg)
          : null;
      
      // For uang: store actual amount received, not calculated kewajiban
      // nilai_uang_rp is only used as reference/suggestion
      const totalUangRp =
        input.jenis_zakat === 'uang'
          ? input.jumlah_uang_dibayar_rp ?? (input.jumlah_jiwa * typedTahunZakat.nilai_uang_rp)
          : null;

      const akunUang = input.jenis_zakat === 'uang' ? input.akun_uang || null : null;
      const jumlahUangDibayar =
        input.jenis_zakat === 'uang'
          ? input.jumlah_uang_dibayar_rp ?? totalUangRp ?? 0
          : null;

      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      // Update pembayaran
      const { data, error } = await muzakkiClient.from('pembayaran_zakat').update({
        tanggal_bayar: input.tanggal_bayar,
        jumlah_jiwa: input.jumlah_jiwa,
        jenis_zakat: input.jenis_zakat,
        nilai_per_orang: input.jenis_zakat === 'beras' 
          ? typedTahunZakat.nilai_beras_kg 
          : typedTahunZakat.nilai_uang_rp,
        total_zakat: totalBerasKg || totalUangRp,
        jumlah_beras_kg: totalBerasKg,
        jumlah_uang_rp: totalUangRp,
        akun_uang: akunUang,
        jumlah_uang_dibayar_rp: jumlahUangDibayar,
        petugas_penerima: user.id,
        updated_at: new Date().toISOString(),
      }).eq('id', input.id).select().single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pembayaran-list'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      toast.success('Pembayaran zakat berhasil diperbarui');
    },
    onError: (error: Error) => {
      toast.error(`Gagal memperbarui pembayaran: ${error.message}`);
    },
  });
}

// Delete pembayaran
export function useDeletePembayaran() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      if (OFFLINE_MODE) { offlineStore.deletePembayaran(id); return; }
      const { error } = await supabase.from('pembayaran_zakat').delete().eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pembayaran-list'] });
      queryClient.invalidateQueries({ queryKey: ['stok-check'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      toast.success('Pembayaran zakat berhasil dihapus');
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus pembayaran: ${error.message}`);
    },
  });
}

// Get single pembayaran for edit
export function usePembayaranDetail(id: string | null) {
  return useQuery({
    queryKey: ['pembayaran-detail', id],
    queryFn: async (): Promise<PembayaranZakat | null> => {
      if (!id) return null;
      if (OFFLINE_MODE) return offlineStore.getPembayaranList({}).data.find((p) => p.id === id) ?? null;

      const { data, error } = await supabase
        .from('pembayaran_zakat')
        .select(
          `
          *,
          muzakki:muzakki_id (
            id,
            nama_kk,
            alamat,
            no_telp
          )
        `
        )
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as unknown as PembayaranZakat;
    },
    enabled: !!id,
  });
}

export interface MuzakkiZakatHistory {
  id: string;
  tanggal_bayar: string | null;
  jenis_zakat: 'beras' | 'uang';
  jumlah_jiwa: number;
  jumlah_beras_kg: number | null;
  jumlah_uang_rp: number | null;
}

export interface MuzakkiQurbanHistory {
  id: string;
  event_nama: string;
  animal_nomor: string;
  animal_jenis: string;
  status_pembayaran: string;
  nominal: number;
}

export interface MuzakkiHistory {
  zakat: MuzakkiZakatHistory[];
  qurban: MuzakkiQurbanHistory[];
  sedekah: { id: string; receipt_number: string; category: string; amount: number; tanggal: string }[];
  pemasukanUang: { id: string; tanggal: string; kategori: string; jumlah_uang_rp: number }[];
  pemasukanBeras: { id: string; tanggal: string; kategori: string; jumlah_beras_kg: number }[];
  distribusi: { id: string; tanggal_distribusi: string; jenis_distribusi: string; jumlah_beras_kg: number | null; jumlah_uang_rp: number | null }[];
  pinjaman: { id: string; loan_number: string; status: string; principal: number; disbursement_date: string | null }[];
}

export async function fetchMuzakkiHistory(muzakkiId: string | null, includeLoans = false): Promise<MuzakkiHistory> {
      if (!muzakkiId) return { zakat: [], qurban: [], sedekah: [], pemasukanUang: [], pemasukanBeras: [], distribusi: [], pinjaman: [] };
      const client = supabase as unknown as SupabaseClient;

      const [zakatResult, qurbanResult, sedekahResult, mustahikResult, loanResult, uangResult, berasResult] = await Promise.all([
        supabase
          .from('pembayaran_zakat')
          .select('id, tanggal_bayar, jenis_zakat, jumlah_jiwa, jumlah_beras_kg, jumlah_uang_rp')
          .eq('muzakki_id', muzakkiId)
          .order('tanggal_bayar', { ascending: false }),
        supabase
          .from('qurban_shares')
          .select('id, status_pembayaran, nominal, qurban_animals(nomor, jenis, qurban_events(nama))')
          .eq('muzakki_id', muzakkiId)
          .order('created_at', { ascending: false }),
        client.from('bukti_sedekah').select('id,receipt_number,category,amount,tanggal').eq('donor_id', muzakkiId).order('tanggal', { ascending: false }),
        client.from('mustahik').select('id,distribusi_zakat(id,tanggal_distribusi,jenis_distribusi,jumlah_beras_kg,jumlah_uang_rp)').eq('orang_id', muzakkiId),
        includeLoans ? client.from('loan_customers').select('id,loans(id,loan_number,status,principal,disbursement_date)').eq('person_id', muzakkiId).maybeSingle() : Promise.resolve({ data: null, error: null }),
        client.from('pemasukan_uang').select('id,tanggal,kategori,jumlah_uang_rp').eq('muzakki_id', muzakkiId).order('tanggal', { ascending: false }),
        client.from('pemasukan_beras').select('id,tanggal,kategori,jumlah_beras_kg').eq('muzakki_id', muzakkiId).order('tanggal', { ascending: false }),
      ]);

      for (const result of [zakatResult, qurbanResult, sedekahResult, mustahikResult, loanResult, uangResult, berasResult]) if (result.error) throw result.error;

      const zakat: MuzakkiZakatHistory[] = (zakatResult.data || []).map(r => ({
        id: r.id,
        tanggal_bayar: r.tanggal_bayar,
        jenis_zakat: r.jenis_zakat as 'beras' | 'uang',
        jumlah_jiwa: r.jumlah_jiwa,
        jumlah_beras_kg: r.jumlah_beras_kg,
        jumlah_uang_rp: r.jumlah_uang_rp,
      }));

      const qurbanRows = (qurbanResult.data || []) as unknown as { id: string; status_pembayaran: string; nominal: number | null; qurban_animals: { nomor: string; jenis: string; qurban_events: { nama: string } | null } | null }[];
      const qurban: MuzakkiQurbanHistory[] = qurbanRows.map(r => ({
        id: r.id,
        event_nama: r.qurban_animals?.qurban_events?.nama ?? '-',
        animal_nomor: r.qurban_animals?.nomor ?? '-',
        animal_jenis: r.qurban_animals?.jenis ?? '-',
        status_pembayaran: r.status_pembayaran,
        nominal: r.nominal ?? 0,
      }));

      const relatedMustahik = (mustahikResult.data ?? []) as { distribusi_zakat: MuzakkiHistory['distribusi'] | null }[];
      const customer = loanResult.data as { loans: MuzakkiHistory['pinjaman'] | null } | null;
      return { zakat, qurban, sedekah: (sedekahResult.data ?? []) as MuzakkiHistory['sedekah'],
        pemasukanUang: (uangResult.data ?? []) as MuzakkiHistory['pemasukanUang'], pemasukanBeras: (berasResult.data ?? []) as MuzakkiHistory['pemasukanBeras'],
        distribusi: relatedMustahik.flatMap(item => item.distribusi_zakat ?? []), pinjaman: customer?.loans ?? [] };
}

export function useMuzakkiHistory(muzakkiId: string | null, includeLoans = false) {
  return useQuery({
    queryKey: ['muzakki-history', muzakkiId, includeLoans],
    queryFn: () => fetchMuzakkiHistory(muzakkiId, includeLoans),
    enabled: !!muzakkiId,
  });
}
