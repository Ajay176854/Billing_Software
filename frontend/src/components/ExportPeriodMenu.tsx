import { Calendar, ChevronDown, FileSpreadsheet } from 'lucide-react';

export type ExportPeriodMode = 'today' | 'month' | 'custom' | 'all' | 'current';

interface ExportPeriodMenuProps {
  label: string;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  exporting?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  customStart: string;
  customEnd: string;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
  onExport: (mode: ExportPeriodMode) => void;
  currentCount?: number;
  todaySubtitle?: string;
  allTimeSubtitle?: string;
}

export default function ExportPeriodMenu({
  label,
  isOpen,
  onToggle,
  onClose,
  exporting = false,
  disabled = false,
  variant = 'secondary',
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  onExport,
  currentCount,
  todaySubtitle = "Only today's records",
  allTimeSubtitle = 'All records ever saved',
}: ExportPeriodMenuProps) {
  const buttonClass =
    variant === 'primary'
      ? 'flex items-center gap-2 rounded-lg border border-border bg-accent text-white px-4 py-2 text-sm font-medium transition-all hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm'
      : 'flex items-center gap-2 rounded-lg border border-border bg-bg-card px-3.5 py-2 text-xs font-semibold text-text-primary hover:border-emerald-500 hover:text-emerald-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled || exporting}
        className={buttonClass}
      >
        <FileSpreadsheet className={`h-4 w-4 ${variant === 'primary' ? '' : 'text-emerald-500'}`} />
        {exporting ? 'Exporting...' : label}
        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <div className="absolute right-0 mt-2 w-72 rounded-xl border border-border bg-bg-card p-2 shadow-xl z-50 space-y-1">
            <button
              type="button"
              onClick={() => onExport('today')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-text-primary hover:bg-bg-hover transition-colors"
            >
              <Calendar className="h-4 w-4 text-emerald-500 shrink-0" />
              <div>
                <div>Today</div>
                <div className="text-[10px] font-normal text-text-muted">{todaySubtitle}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onExport('month')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-text-primary hover:bg-bg-hover transition-colors"
            >
              <Calendar className="h-4 w-4 text-indigo-400 shrink-0" />
              <div>
                <div>This Month</div>
                <div className="text-[10px] font-normal text-text-muted">1st of month to today</div>
              </div>
            </button>

            <div className="my-1 border-t border-border/60" />

            <div className="rounded-lg bg-bg-secondary/50 p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <Calendar className="h-3.5 w-3.5 text-amber-500" />
                Custom Date Range
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10px] text-text-muted mb-0.5">From</label>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => onCustomStartChange(e.target.value)}
                    className="w-full rounded border border-border bg-bg-input px-2 py-1 text-[11px] text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-text-muted mb-0.5">To</label>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => onCustomEndChange(e.target.value)}
                    className="w-full rounded border border-border bg-bg-input px-2 py-1 text-[11px] text-text-primary"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => onExport('custom')}
                className={`w-full rounded-md px-3 py-1.5 text-xs font-semibold text-white transition-colors ${
                  variant === 'primary' ? 'bg-accent hover:bg-accent/90' : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                Export Custom Range
              </button>
            </div>

            <div className="my-1 border-t border-border/60" />

            <button
              type="button"
              onClick={() => onExport('all')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-text-primary hover:bg-bg-hover transition-colors"
            >
              <FileSpreadsheet className="h-4 w-4 text-accent shrink-0" />
              <div>
                <div>Whole Data (All Time)</div>
                <div className="text-[10px] font-normal text-text-muted">{allTimeSubtitle}</div>
              </div>
            </button>

            {currentCount !== undefined && (
              <button
                type="button"
                onClick={() => onExport('current')}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-text-primary hover:bg-bg-hover transition-colors"
              >
                <FileSpreadsheet className="h-4 w-4 text-text-muted shrink-0" />
                <div>
                  <div>Current Table View ({currentCount})</div>
                  <div className="text-[10px] font-normal text-text-muted">Matches active filters &amp; search</div>
                </div>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
