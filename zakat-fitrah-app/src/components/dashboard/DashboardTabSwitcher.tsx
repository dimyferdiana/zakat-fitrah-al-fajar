import { cn } from '@/lib/utils';
import type { DashboardConfig } from '@/types/dashboard';

interface DashboardTabSwitcherProps {
  dashboards: DashboardConfig[];
  activeDashboardId: string | undefined;
  onSelect: (id: string) => void;
}

export function DashboardTabSwitcher({
  dashboards,
  activeDashboardId,
  onSelect,
}: DashboardTabSwitcherProps) {
  if (!dashboards || dashboards.length <= 1) {
    return null;
  }

  return (
    <nav aria-label="Pilih dashboard" className="flex gap-4 overflow-x-auto border-b px-4 sm:px-6">
      {dashboards.map((d) => (
        <button
          key={d.id}
          type="button"
          aria-current={activeDashboardId === d.id ? 'page' : undefined}
          onClick={() => onSelect(d.id)}
          className={cn(
            'shrink-0 whitespace-nowrap border-b-2 px-1 py-3 text-sm font-medium transition-colors',
            activeDashboardId === d.id
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground'
          )}
        >
          {d.title}
        </button>
      ))}
    </nav>
  );
}
