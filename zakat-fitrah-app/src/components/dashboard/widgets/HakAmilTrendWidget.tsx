import { HakAmilTrendChart } from '@/components/dashboard/HakAmilTrendChart';

interface HakAmilTrendWidgetProps {
  tahunZakatId?: string;
  year?: number;
  range?: { startDate: string; endDate: string; label: string };
}

export function HakAmilTrendWidget({ tahunZakatId, year, range }: HakAmilTrendWidgetProps) {
  return <HakAmilTrendChart tahunZakatId={tahunZakatId} year={year} range={range} />;
}
