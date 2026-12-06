import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AmountRecord } from './summaryMetrics';
import { summarizeCategories } from './summaryMetrics';

const colors = ['rgb(var(--chart-4))', 'rgb(var(--chart-2))', 'rgb(var(--chart-5))', 'rgb(var(--chart-1))', 'rgb(var(--chart-3))'];

export function CategoryBreakdown({ title, records, formatAmount }: { title: string; records: AmountRecord[]; formatAmount: (amount: number) => string }) {
  const categories = summarizeCategories(records);
  const showBar = categories.length > 0 && categories.every(item => item.share !== null);

  return <Card>
    <CardHeader className="pb-3"><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader>
    <CardContent>
      {!categories.length ? <p className="text-sm text-muted-foreground">Belum ada transaksi pada filter ini.</p> : <div className="space-y-4">
        {showBar && <div className="flex h-4 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          {categories.map((item, index) => <div key={item.kategori} style={{ width: `${item.share}%`, backgroundColor: colors[index % colors.length] }} />)}
        </div>}
        <ul className="space-y-2">
          {categories.map((item, index) => <li key={item.kategori} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: colors[index % colors.length] }} aria-hidden="true" />{item.kategori}</span>
            <span className="font-medium">{formatAmount(item.amount)}{item.share !== null && <span className="ml-2 text-xs font-normal text-muted-foreground">{item.share.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%</span>}</span>
          </li>)}
        </ul>
      </div>}
    </CardContent>
  </Card>;
}
