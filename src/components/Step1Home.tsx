import {
  ArrowLeftRight,
  Calendar,
  ChevronRight,
  Layers,
  Package,
  RefreshCw,
} from 'lucide-react';
import {
  formatDisplayDate,
  formatQty,
  getISTDateString,
} from '../lib/sheetSchema';
import type { EntryType, KpiSummary } from '../types/inventory';

export type WizardFlowId = 'set' | 'medicine' | 'godown';

interface Step1HomeProps {
  entryType: EntryType;
  entryDate: string;
  kpis: KpiSummary | null;
  loadingStock: boolean;
  refreshingStock: boolean;
  completedSetsCount: number;
  onChangeDateMode: (mode: 'today' | 'past') => void;
  onChangeEntryDate: (date: string) => void;
  onRefreshStock: () => void;
  onSelectFlow: (flow: WizardFlowId) => void;
}

export function Step1Home({
  entryType,
  entryDate,
  kpis,
  loadingStock,
  refreshingStock,
  completedSetsCount,
  onChangeDateMode,
  onChangeEntryDate,
  onRefreshStock,
  onSelectFlow,
}: Step1HomeProps) {
  const todayIST = getISTDateString(0);
  const isToday = entryType === "Today's Entry";

  return (
    <div className="space-y-6">
      {/* Compact Date Selector */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">
            Entry Date (IST)
          </span>
          <span className="text-sm font-mono font-bold text-slate-950 tabular-nums">
            {formatDisplayDate(entryDate)}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Entry date mode"
          className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl"
        >
          <button
            type="button"
            role="radio"
            aria-checked={isToday}
            onClick={() => onChangeDateMode('today')}
            className={`min-h-[44px] px-3 rounded-lg text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
              isToday
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!isToday}
            onClick={() => onChangeDateMode('past')}
            className={`min-h-[44px] px-3 rounded-lg text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
              !isToday
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Past / Missed Date
          </button>
        </div>

        {!isToday && (
          <div className="pt-1 flex items-center gap-3">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            <input
              type="date"
              aria-label="Choose past or missed date"
              max={todayIST}
              value={entryDate}
              onChange={(e) => onChangeEntryDate(e.target.value)}
              className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-300 font-mono text-sm font-semibold text-slate-950 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
            />
          </div>
        )}
      </section>

      {/* Quiet 1-line Live Mill Stock Status */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="text-xs sm:text-sm text-slate-600 flex items-center gap-2 flex-wrap">
          {loadingStock ? (
            <span className="inline-block h-4 w-44 rounded bg-slate-200 animate-pulse" />
          ) : kpis ? (
            <>
              <span>Mill Stock:</span>
              <span className="font-mono font-bold text-slate-950 tabular-nums">
                {formatQty(kpis.totalClosingStock)}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>{kpis.activeMedicineCount} items</span>
              {completedSetsCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-semibold text-[#15803D]">
                    {completedSetsCount}{' '}
                    {completedSetsCount === 1 ? 'group' : 'groups'} done
                  </span>
                </>
              )}
            </>
          ) : (
            <span>Ready to record entry</span>
          )}
        </div>

        <button
          type="button"
          onClick={onRefreshStock}
          disabled={refreshingStock || loadingStock}
          aria-label="Refresh stock"
          className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#15803D] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshingStock ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Sync</span>
        </button>
      </div>

      {/* Heading */}
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
          What do you want to do?
        </h1>
        <p className="text-sm text-slate-600">
          Choose one option to start a quick step-by-step entry.
        </p>
      </div>

      {/* 3 Large Tap Cards Only */}
      <div className="space-y-3.5">
        <ActionCard
          icon={<Layers className="w-6 h-6 text-[#15803D]" aria-hidden="true" />}
          title="Log by Batch Group (Grinding Done)"
          description="Pick one or more connected groups (B1&B3, C1&C2, G1&G2, etc.), enter medicines used, and mark grinding complete."
          onClick={() => onSelectFlow('set')}
        />

        <ActionCard
          icon={<Package className="w-6 h-6 text-slate-800" aria-hidden="true" />}
          title="Log by Medicine (End-of-Day / Direct)"
          description="Pick a medicine and enter weights across the 7 connected batch groups."
          onClick={() => onSelectFlow('medicine')}
        />

        <ActionCard
          icon={
            <ArrowLeftRight
              className="w-6 h-6 text-slate-800"
              aria-hidden="true"
            />
          }
          title="Godown Stock Transfer (In / Out)"
          description="Add medicine received from Godown to Mill, or returned from Mill to Godown."
          onClick={() => onSelectFlow('godown')}
        />
      </div>
    </div>
  );
}

interface ActionCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}

function ActionCard({ icon, title, description, onClick }: ActionCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[96px] p-5 bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-200 hover:border-[#15803D] rounded-2xl text-left flex items-center gap-4 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
    >
      <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="text-base sm:text-lg font-bold text-slate-950 leading-snug">
          {title}
        </div>
        <div className="text-sm text-slate-600 leading-snug">{description}</div>
      </div>
      <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
    </button>
  );
}
