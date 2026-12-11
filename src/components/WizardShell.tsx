import type { ReactNode } from 'react';
import { ArrowLeft, MessageSquareShare } from 'lucide-react';
import { formatDisplayDate } from '../lib/sheetSchema';

interface WizardShellProps {
  step: number;
  totalSteps: number;
  flowTitle?: string;
  canGoBack: boolean;
  onBack: () => void;
  onHome: () => void;
  onOpenWhatsAppSummary: () => void;
  entryDate?: string;
  onChangeEntryDate?: (date: string) => void;
  children: ReactNode;
}

export function WizardShell({
  step,
  totalSteps,
  flowTitle,
  canGoBack,
  onBack,
  onHome,
  onOpenWhatsAppSummary,
  entryDate,
  onChangeEntryDate,
  children,
}: WizardShellProps) {
  const showProgress = step >= 1 && step <= totalSteps;
  const pct = Math.min(100, Math.max(0, (step / totalSteps) * 100));

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Minimal Top Bar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-xl mx-auto px-4 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onHome}
            className="text-left text-base sm:text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap truncate min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded-md"
          >
            NSR Medicine Mill
          </button>

          <button type="button" onClick={onOpenWhatsAppSummary} className="min-h-[44px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#15803D] border border-emerald-200 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"><MessageSquareShare className="w-4 h-4" aria-hidden="true" /><span>Share</span></button>
        </div>

        {/* Clean Step Progress Bar */}
        {showProgress && (
          <div className="border-t border-slate-100 bg-white">
            <div className="max-w-xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {canGoBack ? (
                  <button
                    type="button"
                    onClick={onBack}
                    className="min-h-[40px] -ml-2 px-2.5 rounded-xl text-sm font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Back</span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                    NSR Poultry Farm
                  </span>
                )}
                {flowTitle && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-xs font-semibold text-slate-600 truncate">
                      {flowTitle}
                    </span>
                  </>
                )}
              </div>

              <span className="text-xs font-mono font-bold text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                Step {step} of {totalSteps}
              </span>
            </div>

            <div className="h-1 bg-slate-100 w-full">
              <div
                className="h-full bg-[#15803D] transition-all duration-200 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </header>

      {entryDate && onChangeEntryDate && (
        <div className="bg-emerald-50 border-b border-emerald-200">
          <div className="max-w-xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">Entry date</div>
              <div className="text-lg font-extrabold text-slate-950 truncate">{formatDisplayDate(entryDate)}</div>
            </div>
            <label className="shrink-0 text-sm font-bold text-emerald-900">
              Change
              <input
                aria-label="Change entry date"
                type="date"
                value={entryDate}
                onChange={(event) => onChangeEntryDate(event.target.value)}
                onInput={(event) => onChangeEntryDate(event.currentTarget.value)}
                max={new Date().toISOString().slice(0, 10)}
                className="ml-2 min-h-[40px] rounded-lg border border-emerald-300 bg-white px-2 font-bold text-slate-950"
              />
            </label>
          </div>
        </div>
      )}

      {/* Single-Focus Wizard Content */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
