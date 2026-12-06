import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { BRANDING } from '@/lib/branding';

type IncomeRow = {
  tanggal_bayar?: string | null; tanggal?: string | null;
  muzakki?: string | { nama_kk?: string | null; alamat?: string | null } | null;
  jumlah_jiwa?: number | null; jenis?: string; jenis_zakat?: string;
  tag?: { name?: string | null } | null; nominalDisplay?: string;
  jumlah_beras_kg?: number | null; jumlah_uang_rp?: number | null;
};
type IncomeSummary = { totalBeras: number; totalUang: number; totalMuzakki: number; dateFrom?: Date; dateTo?: Date; jenisFilter?: string };
type DistributionRow = { tanggal_distribusi: string; jenis_distribusi: string; jumlah: number; status: string; tag?: { name?: string | null } | null; mustahik?: { nama?: string | null; alamat?: string | null; kategori_mustahik?: { nama?: string | null } | null } | null };
type DistributionSummary = { kategori: string; count: number; totalBeras: number; totalUang: number };
type RecipientGroup = { kategori: string; totalCount: number; mustahikList: { nama: string; alamat: string; jumlah_anggota: number; no_telp: string | null; is_active: boolean | null }[] };
type RecipientSummary = { totalMustahik: number; totalAktif: number; totalNonAktif: number; totalAnggota: number };
type PdfWithAutoTable = jsPDF & { lastAutoTable: { finalY: number } };
const incomeName = (muzakki: IncomeRow['muzakki']) => typeof muzakki === 'string' ? muzakki : muzakki?.nama_kk || '';
const incomeAddress = (muzakki: IncomeRow['muzakki']) => typeof muzakki === 'object' && muzakki ? muzakki.alamat || '' : '';

// Formatting helpers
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

const formatPercentage = (value: number) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'decimal',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value) + '%';
};

const formatDate = (date: string | Date | null | undefined): string => {
  if (!date) return '-';
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '-';
  return format(d, 'dd/MM/yyyy', { locale: localeId });
};

// PDF Header
const addPDFHeader = (pdf: jsPDF, title: string) => {
  const pageWidth = pdf.internal.pageSize.getWidth();
  
  pdf.setFontSize(16);
  pdf.setFont('helvetica', 'bold');
  pdf.text(title, pageWidth / 2, 20, { align: 'center' });
  
  pdf.setFontSize(12);
  pdf.setFont('helvetica', 'normal');
  pdf.text(BRANDING.MOSQUE_NAME, pageWidth / 2, 28, { align: 'center' });
  
  pdf.setFontSize(10);
  pdf.text(BRANDING.ADDRESS, pageWidth / 2, 34, { align: 'center' });
  
  pdf.setLineWidth(0.5);
  pdf.line(20, 38, pageWidth - 20, 38);
};

// PDF Footer
const addPDFFooter = (pdf: jsPDF) => {
  const pageHeight = pdf.internal.pageSize.getHeight();
  const pageWidth = pdf.internal.pageSize.getWidth();
  
  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'italic');
  pdf.text(
    `Dicetak pada: ${format(new Date(), 'dd MMMM yyyy HH:mm', { locale: localeId })}`,
    20,
    pageHeight - 10
  );
  pdf.text(
    `Halaman ${(pdf.internal as typeof pdf.internal & { getCurrentPageInfo: () => { pageNumber: number } }).getCurrentPageInfo().pageNumber}`,
    pageWidth - 20,
    pageHeight - 10,
    { align: 'right' }
  );
};

// ============================================================================
// PEMASUKAN EXPORTS
// ============================================================================

export const exportPemasukanPDF = (data: IncomeRow[], summary: IncomeSummary) => {
  const pdf = new jsPDF('p', 'mm', 'a4');
  
  addPDFHeader(pdf, BRANDING.REPORT_INCOME_HEADER);
  
  // Summary
  let y = 45;
  pdf.setFontSize(10);
  pdf.text(`Total Beras: ${formatNumber(summary.totalBeras)} kg`, 20, y);
  y += 6;
  pdf.text(`Total Uang: ${formatCurrency(summary.totalUang)}`, 20, y);
  y += 6;
  pdf.text(`Total Muzakki: ${summary.totalMuzakki} KK`, 20, y);
  y += 10;
  
  if (summary.dateFrom || summary.dateTo) {
    pdf.setFontSize(9);
    const periodText = summary.dateFrom && summary.dateTo
      ? `Periode: ${formatDate(summary.dateFrom)} - ${formatDate(summary.dateTo)}`
      : summary.dateFrom
      ? `Dari: ${formatDate(summary.dateFrom)}`
      : `Sampai: ${formatDate(summary.dateTo)}`;
    pdf.text(periodText, 20, y);
    y += 8;
  }
  
  // Table — supports both old (tanggal_bayar) and new (tanggal) field names
  const tableData = data.map((item) => [
    formatDate(item.tanggal_bayar || item.tanggal),
    incomeName(item.muzakki),
    item.jumlah_jiwa ?? '-',
    item.jenis ?? (item.jenis_zakat === 'beras' ? 'Beras' : 'Uang'),
    item.tag?.name || '-',
    item.nominalDisplay
      ?? (item.jenis_zakat === 'beras'
        ? `${formatNumber(item.jumlah_beras_kg ?? 0)} kg`
        : formatCurrency(item.jumlah_uang_rp ?? 0)),
  ]);

  autoTable(pdf, {
    startY: y,
    head: [['Tanggal', 'Nama KK / Muzakki', 'Jiwa', 'Jenis', 'Tag', 'Jumlah']],
    body: tableData,
    styles: { fontSize: 9 },
    headStyles: { fillColor: [59, 130, 246] },
  });
  
  addPDFFooter(pdf);
  pdf.save(`Laporan-Pemasukan-${Date.now()}.pdf`);
};

export const exportPemasukanExcel = (data: IncomeRow[], summary: IncomeSummary) => {
  const ws = XLSX.utils.aoa_to_sheet([
    ['LAPORAN PEMASUKAN ZAKAT FITRAH'],
    [BRANDING.MOSQUE_NAME],
    [],
    ['Total Beras', `${formatNumber(summary.totalBeras)} kg`],
    ['Total Uang', formatCurrency(summary.totalUang)],
    ['Total Muzakki', `${summary.totalMuzakki} KK`],
    [],
    ['Tanggal', 'Nama KK / Muzakki', 'Alamat', 'Jiwa', 'Jenis', 'Tag', 'Jumlah'],
    ...data.map((item) => [
      formatDate(item.tanggal_bayar || item.tanggal),
      incomeName(item.muzakki),
      incomeAddress(item.muzakki),
      item.jumlah_jiwa ?? '-',
      item.jenis ?? (item.jenis_zakat === 'beras' ? 'Beras' : 'Uang'),
      item.tag?.name || '-',
      item.nominalDisplay
        ?? (item.jenis_zakat === 'beras'
          ? `${formatNumber(item.jumlah_beras_kg ?? 0)} kg`
          : formatCurrency(item.jumlah_uang_rp ?? 0)),
    ]),
  ]);
  
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pemasukan');
  XLSX.writeFile(wb, `Laporan-Pemasukan-${Date.now()}.xlsx`);
};

// ============================================================================
// DISTRIBUSI EXPORTS
// ============================================================================

export const exportDistribusiPDF = (data: DistributionRow[], summary: DistributionSummary[]) => {
  const pdf = new jsPDF('p', 'mm', 'a4');
  
  addPDFHeader(pdf, BRANDING.REPORT_DISTRIBUTION_HEADER);
  
  let y = 45;
  
  // Summary per kategori
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Ringkasan Per Kategori:', 20, y);
  y += 8;
  
  pdf.setFontSize(9);
  pdf.setFont('helvetica', 'normal');
  
  const summaryTableData = summary.map((s) => [
    s.kategori,
    s.count.toString(),
    `${formatNumber(s.totalBeras)} kg`,
    formatCurrency(s.totalUang),
  ]);
  
  autoTable(pdf, {
    startY: y,
    head: [['Kategori', 'Penerima', 'Beras (kg)', 'Uang (Rp)']],
    body: summaryTableData,
    styles: { fontSize: 9 },
    headStyles: { fillColor: [59, 130, 246] },
  });
  
  y = (pdf as PdfWithAutoTable).lastAutoTable.finalY + 10;
  
  // Detail distribusi
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Detail Distribusi:', 20, y);
  y += 8;
  
  const detailTableData = data.map((item) => [
    formatDate(item.tanggal_distribusi),
    item.mustahik?.nama || '',
    item.mustahik?.kategori_mustahik?.nama || '',
    item.jenis_distribusi === 'beras' ? 'Beras' : 'Uang',
    item.tag?.name || '-',
    item.jenis_distribusi === 'beras'
      ? `${formatNumber(item.jumlah)} kg`
      : formatCurrency(item.jumlah),
  ]);

  autoTable(pdf, {
    startY: y,
    head: [['Tanggal', 'Mustahik', 'Kategori', 'Jenis', 'Tag', 'Jumlah']],
    body: detailTableData,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [59, 130, 246] },
  });
  
  addPDFFooter(pdf);
  pdf.save(`Laporan-Distribusi-${Date.now()}.pdf`);
};

export const exportDistribusiExcel = (data: DistributionRow[], summary: DistributionSummary[]) => {
  const ws = XLSX.utils.aoa_to_sheet([
    ['LAPORAN DISTRIBUSI ZAKAT FITRAH'],
    [BRANDING.MOSQUE_NAME],
    [],
    ['Ringkasan Per Kategori'],
    ['Kategori', 'Penerima', 'Beras (kg)', 'Uang (Rp)'],
    ...summary.map((s) => [
      s.kategori,
      s.count,
      `${formatNumber(s.totalBeras)} kg`,
      formatCurrency(s.totalUang),
    ]),
    [],
    ['Detail Distribusi'],
    ['Tanggal', 'Mustahik', 'Alamat', 'Kategori', 'Jenis', 'Tag', 'Jumlah', 'Status'],
    ...data.map((item) => [
      formatDate(item.tanggal_distribusi),
      item.mustahik?.nama || '',
      item.mustahik?.alamat || '',
      item.mustahik?.kategori_mustahik?.nama || '',
      item.jenis_distribusi === 'beras' ? 'Beras' : 'Uang',
      item.tag?.name || '-',
      item.jenis_distribusi === 'beras'
        ? `${formatNumber(item.jumlah)} kg`
        : formatCurrency(item.jumlah),
      item.status === 'selesai' ? 'Selesai' : 'Pending',
    ]),
  ]);
  
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Distribusi');
  XLSX.writeFile(wb, `Laporan-Distribusi-${Date.now()}.xlsx`);
};

// ============================================================================
// MUSTAHIK EXPORTS
// ============================================================================

export const exportMustahikPDF = (groupedData: RecipientGroup[], summary: RecipientSummary) => {
  const pdf = new jsPDF('p', 'mm', 'a4');
  
  addPDFHeader(pdf, 'LAPORAN DAFTAR MUSTAHIK');
  
  let y = 45;
  
  // Summary
  pdf.setFontSize(10);
  pdf.text(`Total Mustahik: ${summary.totalMustahik} KK`, 20, y);
  y += 6;
  pdf.text(`Aktif: ${summary.totalAktif} KK | Non-Aktif: ${summary.totalNonAktif} KK`, 20, y);
  y += 6;
  pdf.text(`Total Anggota: ${summary.totalAnggota} jiwa`, 20, y);
  y += 10;
  
  // Loop through each kategori
  groupedData.forEach((group) => {
    if (group.mustahikList.length === 0) return;
    
    // Check if we need a new page
    if (y > 250) {
      pdf.addPage();
      y = 20;
    }
    
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${group.kategori} (${group.totalCount} mustahik)`, 20, y);
    y += 6;
    
    const tableData = group.mustahikList.map((m) => [
      m.nama,
      m.alamat,
      m.jumlah_anggota.toString(),
      m.no_telp || '-',
      m.is_active ? 'Aktif' : 'Non-Aktif',
    ]);
    
    autoTable(pdf, {
      startY: y,
      head: [['Nama', 'Alamat', 'Anggota', 'No. Telp', 'Status']],
      body: tableData,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [59, 130, 246] },
    });
    
    y = (pdf as PdfWithAutoTable).lastAutoTable.finalY + 8;
  });
  
  addPDFFooter(pdf);
  pdf.save(`Laporan-Mustahik-${Date.now()}.pdf`);
};

export const exportMustahikExcel = (groupedData: RecipientGroup[], summary: RecipientSummary) => {
  const rows: (string | number)[][] = [
    ['LAPORAN DAFTAR MUSTAHIK'],
    [BRANDING.MOSQUE_NAME],
    [],
    ['Total Mustahik', `${summary.totalMustahik} KK`],
    ['Aktif', `${summary.totalAktif} KK`],
    ['Non-Aktif', `${summary.totalNonAktif} KK`],
    ['Total Anggota', `${summary.totalAnggota} jiwa`],
    [],
  ];
  
  groupedData.forEach((group) => {
    rows.push([`${group.kategori} (${group.totalCount} mustahik)`]);
    rows.push(['Nama', 'Alamat', 'Anggota', 'No. Telp', 'Status']);
    
    group.mustahikList.forEach((m) => {
      rows.push([
        m.nama,
        m.alamat,
        m.jumlah_anggota,
        m.no_telp || '-',
        m.is_active ? 'Aktif' : 'Non-Aktif',
      ]);
    });
    
    rows.push([]);
  });
  
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mustahik');
  XLSX.writeFile(wb, `Laporan-Mustahik-${Date.now()}.xlsx`);
};

// ============================================================================
// HAK AMIL EXPORTS
// ============================================================================

// Helper: Map kategori to Indonesian labels
const getKategoriLabel = (kategori: string): string => {
  const labels: Record<string, string> = {
    'zakat_fitrah': 'Zakat Fitrah',
    'zakat_maal': 'Zakat Maal',
    'infak': 'Infak',
    'fidyah': 'Fidyah',
    'beras': 'Beras',
  };
  return labels[kategori] || kategori;
};

// Helper: Map basis mode to Indonesian labels
const getBasisModeLabel = (basisMode: string): string => {
  const labels: Record<string, string> = {
    'net_after_reconciliation': 'Neto Setelah Rekonsiliasi',
    'gross_before_reconciliation': 'Bruto Sebelum Rekonsiliasi',
  };
  return labels[basisMode] || basisMode;
};

// HAK AMIL Summary interface (matching useHakAmil.ts)
export interface HakAmilSummary {
  categories: Array<{
    kategori: 'zakat_fitrah' | 'zakat_maal' | 'infak' | 'fidyah' | 'beras';
    total_bruto: number;
    total_rekonsiliasi: number;
    total_neto: number;
    persen_hak_amil: number;
    nominal_hak_amil: number;
  }>;
  grand_total_bruto: number;
  grand_total_rekonsiliasi: number;
  grand_total_neto: number;
  grand_total_hak_amil: number;
  beras_metrics?: { total_bruto_kg: number; total_rekonsiliasi_kg: number; total_neto_kg: number; nominal_hak_amil_kg: number };
  rekonsiliasi_belum_ditinjau?: { count: number; uang: number; beras: number };
}

export interface HakAmilExportFilters {
  periode: string; // e.g., "Januari 2026" or "Tahun 2026"
  tahunZakatNama: string; // e.g., "1445 H / 2024 M"
  basisMode: string; // e.g., "net_after_reconciliation"
}

export const exportHakAmilPDF = (
  summary: HakAmilSummary,
  filters: HakAmilExportFilters
) => {
  const pdf = new jsPDF('p', 'mm', 'a4');
  
  addPDFHeader(pdf, 'LAPORAN HAK AMIL');
  
  let y = 45;
  
  // Filter metadata
  pdf.setFontSize(10);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Periode:', 20, y);
  pdf.setFont('helvetica', 'normal');
  pdf.text(filters.periode, 45, y);
  y += 6;
  
  pdf.setFont('helvetica', 'bold');
  pdf.text('Tahun Zakat:', 20, y);
  pdf.setFont('helvetica', 'normal');
  pdf.text(filters.tahunZakatNama, 45, y);
  y += 6;
  
  pdf.setFont('helvetica', 'bold');
  pdf.text('Basis Kalkulasi:', 20, y);
  pdf.setFont('helvetica', 'normal');
  pdf.text(getBasisModeLabel(filters.basisMode), 45, y);
  y += 10;
  if (summary.rekonsiliasi_belum_ditinjau?.count) {
    pdf.setFontSize(8);
    pdf.text(`Catatan: ${summary.rekonsiliasi_belum_ditinjau.count} rekonsiliasi belum berkategori tidak dihitung.`, 20, y);
    y += 6;
  }
  
  // Category table
  const tableData = summary.categories.filter(cat => cat.kategori !== 'beras').map((cat) => [
    getKategoriLabel(cat.kategori),
    formatCurrency(cat.total_bruto),
    formatCurrency(cat.total_rekonsiliasi),
    formatCurrency(cat.total_neto),
    formatPercentage(cat.persen_hak_amil),
    formatCurrency(cat.nominal_hak_amil),
  ]);
  
  // Add grand total row
  tableData.push([
    'TOTAL UANG',
    formatCurrency(summary.grand_total_bruto),
    formatCurrency(summary.grand_total_rekonsiliasi),
    formatCurrency(summary.grand_total_neto),
    '-',
    formatCurrency(summary.grand_total_hak_amil),
  ]);
  if (summary.beras_metrics) tableData.push(['Beras (kg)', `${summary.beras_metrics.total_bruto_kg} kg`, `${summary.beras_metrics.total_rekonsiliasi_kg} kg`, `${summary.beras_metrics.total_neto_kg} kg`, formatPercentage(summary.categories.find(cat => cat.kategori === 'beras')?.persen_hak_amil ?? 0), `${summary.beras_metrics.nominal_hak_amil_kg} kg`]);
  
  autoTable(pdf, {
    startY: y,
    head: [['Kategori', 'Bruto', 'Rekonsiliasi', 'Neto', 'Persen (%)', 'Nominal Hak Amil']],
    body: tableData,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [59, 130, 246] },
    footStyles: { fillColor: [229, 231, 235], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 30 },
      1: { halign: 'right', cellWidth: 28 },
      2: { halign: 'right', cellWidth: 28 },
      3: { halign: 'right', cellWidth: 28 },
      4: { halign: 'center', cellWidth: 20 },
      5: { halign: 'right', cellWidth: 28 },
    },
    didParseCell: function(data) {
      // Make the last row (TOTAL) bold
      if (data.row.index === tableData.findIndex(row => row[0] === 'TOTAL UANG')) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [229, 231, 235];
      }
    },
  });
  
  addPDFFooter(pdf);
  pdf.save(`Laporan-Hak-Amil-${Date.now()}.pdf`);
};

export const exportHakAmilExcel = (
  summary: HakAmilSummary,
  filters: HakAmilExportFilters
) => {
  const rows: (string | number)[][] = [
    ['LAPORAN HAK AMIL'],
    [BRANDING.MOSQUE_NAME],
    [],
    ['Periode', filters.periode],
    ['Tahun Zakat', filters.tahunZakatNama],
    ['Basis Kalkulasi', getBasisModeLabel(filters.basisMode)],
    ...(summary.rekonsiliasi_belum_ditinjau?.count ? [['Catatan', `${summary.rekonsiliasi_belum_ditinjau.count} rekonsiliasi belum berkategori tidak dihitung.`]] : []),
    [],
    ['Kategori', 'Bruto', 'Rekonsiliasi', 'Neto', 'Persen (%)', 'Nominal Hak Amil'],
  ];
  
  // Add category rows
  summary.categories.filter(cat => cat.kategori !== 'beras').forEach((cat) => {
    rows.push([
      getKategoriLabel(cat.kategori),
      formatCurrency(cat.total_bruto),
      formatCurrency(cat.total_rekonsiliasi),
      formatCurrency(cat.total_neto),
      formatPercentage(cat.persen_hak_amil),
      formatCurrency(cat.nominal_hak_amil),
    ]);
  });
  
  // Add grand total row
  rows.push([
    'TOTAL UANG',
    formatCurrency(summary.grand_total_bruto),
    formatCurrency(summary.grand_total_rekonsiliasi),
    formatCurrency(summary.grand_total_neto),
    '-',
    formatCurrency(summary.grand_total_hak_amil),
  ]);
  if (summary.beras_metrics) rows.push(['Beras (kg)', summary.beras_metrics.total_bruto_kg, summary.beras_metrics.total_rekonsiliasi_kg, summary.beras_metrics.total_neto_kg, formatPercentage(summary.categories.find(cat => cat.kategori === 'beras')?.persen_hak_amil ?? 0), summary.beras_metrics.nominal_hak_amil_kg]);
  
  const ws = XLSX.utils.aoa_to_sheet(rows);
  
  // Add styling for header rows (bold)
  if (!ws['!cols']) ws['!cols'] = [];
  ws['!cols'][0] = { width: 20 };
  ws['!cols'][1] = { width: 18 };
  ws['!cols'][2] = { width: 18 };
  ws['!cols'][3] = { width: 18 };
  ws['!cols'][4] = { width: 12 };
  ws['!cols'][5] = { width: 20 };
  
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Hak Amil');
  XLSX.writeFile(wb, `Laporan-Hak-Amil-${Date.now()}.xlsx`);
};
