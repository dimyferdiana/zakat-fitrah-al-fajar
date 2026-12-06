export interface AmountRecord { kategori: string; jumlah: number }
export function summarizeCategories(records: AmountRecord[]) {
  const totals = new Map<string, number>();
  for (const row of records) totals.set(row.kategori, (totals.get(row.kategori) ?? 0) + Number(row.jumlah || 0));
  const total = [...totals.values()].reduce((sum, amount) => sum + amount, 0);
  const canShowShare = total > 0 && [...totals.values()].every(amount => amount >= 0);
  return [...totals.entries()].map(([kategori, amount]) => ({ kategori, amount, share: canShowShare ? amount / total * 100 : null })).sort((a, b) => b.amount - a.amount || a.kategori.localeCompare(b.kategori, 'id'));
}
export function changeSince(previous: number, current: number) {
  if (!Number.isFinite(previous) || !Number.isFinite(current) || previous <= 0) return null;
  return (current - previous) / previous * 100;
}
