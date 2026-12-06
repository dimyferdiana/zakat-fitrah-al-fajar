import { HakAmilCard } from '@/components/dashboard/HakAmilCard';

interface HakAmilWidgetProps {
  tahunZakatId?: string;
  range?: { startDate: string; endDate: string; label: string };
}

export function HakAmilWidget({ tahunZakatId, range }: HakAmilWidgetProps) {
  return <HakAmilCard tahunZakatId={tahunZakatId} range={range} />;
}
