import { RefreshCw } from 'lucide-react';
import { formatDisplayDate, formatQty } from '../lib/sheetSchema';
import type { KpiSummary } from '../types/inventory';

interface KpiStripProps {
  kpis: KpiSummary | null;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}

export function KpiStrip({
  kpis,
  loading,
  refreshing,
  onRefresh,
}: KpiStripProps) {
  return (
    <section
      aria-label="Latest mill summary statistics"
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-4">
        <div className="text-xs font-medium text-slate-600 flex items-center gap-2 min-w-0">
          <span className="font-semibold text-slate-900 whitespace-nowrap">
            Mill Stock Snapshot
          </span>
          {kpis && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="truncate">
                {kpis.activeMedicineCount} items in stock
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing || loading}
          className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#15803D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{refreshing ? 'Syncing' : 'Refresh'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100">
        <KpiCell
          label="Report Date"
          value={kpis ? formatDisplayDate(kpis.reportDate) : ''}
          loading={loading}
          tone="neutral"
        />
        <KpiCell
          label="Total From Godown"
          value={kpis ? `+${formatQty(kpis.totalFromGodown)}` : ''}
          subtext="kg / lit received"
          loading={loading}
          tone="positive"
        />
        <KpiCell
          label="Total Batch Usage"
          value={kpis ? `-${formatQty(kpis.totalBatchUsage)}` : ''}
          subtext="kg / lit consumed"
          loading={loading}
          tone="usage"
        />
        <KpiCell
          label="Total Closing Stock"
          value={kpis ? formatQty(kpis.totalClosingStock) : ''}
          subtext="kg / lit on hand"
          loading={loading}
          tone="primary"
        />
      </div>
    </section>
  );
}

interface KpiCellProps {
  label: string;
  value: string;
  subtext?: string;
  loading: boolean;
  tone: 'neutral' | 'positive' | 'usage' | 'primary';
}

function KpiCell({ label, value, subtext, loading, tone }: KpiCellProps) {
  const valueColor =
    tone === 'positive'
      ? 'text-[#15803D]'
      : tone === 'usage'
      ? 'text-slate-900'
      : tone === 'primary'
      ? 'text-slate-950'
      : 'text-slate-900';

  return (
    <div className="px-4 sm:px-5 py-3.5 sm:py-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      {loading ? (
        <div className="mt-1.5 h-7 w-24 rounded-md bg-slate-100 animate-pulse" />
      ) : (
        <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
          <span
            className={`text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight ${valueColor}`}
          >
            {value}
          </span>
          {subtext && (
            <span className="text-[11px] text-slate-500 whitespace-nowrap">
              {subtext}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
