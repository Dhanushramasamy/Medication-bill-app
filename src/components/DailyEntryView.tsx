import { AlertTriangle, Calendar, Loader2, Plus, Send } from 'lucide-react';
import {
  BATCH_FIELDS,
  formatDisplayDate,
  formatQty,
  getISTDateString,
  parseDecimalInput,
  roundQty,
} from '../lib/sheetSchema';
import type {
  BatchKey,
  EntryType,
  MedicineEntryDraft,
  MedicineStockItem,
} from '../types/inventory';
import { MedicineCard } from './MedicineCard';

interface DailyEntryViewProps {
  entryType: EntryType;
  entryDate: string;
  drafts: MedicineEntryDraft[];
  stocks: MedicineStockItem[];
  stockByName: Map<string, MedicineStockItem>;
  submitting: boolean;
  submitError: string | null;
  onChangeEntryType: (type: EntryType) => void;
  onChangeEntryDate: (date: string) => void;
  onAddCard: () => void;
  onUpdateCard: (id: string, patch: Partial<MedicineEntryDraft>) => void;
  onUpdateBatch: (id: string, key: BatchKey, value: string) => void;
  onRequestRemoveCard: (id: string) => void;
  onConfirmRemoveCard: (id: string) => void;
  onCancelRemoveCard: (id: string) => void;
  onSubmit: () => void;
}

const ENTRY_MODES: Array<{ id: EntryType; label: string; shortLabel: string }> = [
  { id: "Today's Entry", label: "Today's Entry", shortLabel: "Today's Entry" },
  {
    id: 'Missed / Past Date Entry',
    label: 'Missed / Past Date Entry',
    shortLabel: 'Missed / Past Date',
  },
  { id: 'Opening Stock', label: 'Opening Stock', shortLabel: 'Opening Stock' },
];

export function DailyEntryView({
  entryType,
  entryDate,
  drafts,
  stocks,
  stockByName,
  submitting,
  submitError,
  onChangeEntryType,
  onChangeEntryDate,
  onAddCard,
  onUpdateCard,
  onUpdateBatch,
  onRequestRemoveCard,
  onConfirmRemoveCard,
  onCancelRemoveCard,
  onSubmit,
}: DailyEntryViewProps) {
  const todayIST = getISTDateString(0);

  const nameCounts = new Map<string, number>();
  const usedMedicineNames = new Set<string>();
  for (const d of drafts) {
    if (d.medicineName) {
      usedMedicineNames.add(d.medicineName);
      nameCounts.set(
        d.medicineName,
        (nameCounts.get(d.medicineName) ?? 0) + 1
      );
    }
  }

  let totalGodown = 0;
  let totalUsage = 0;
  const negativeMedicines: string[] = [];
  let missingNameCount = 0;

  for (const draft of drafts) {
    if (!draft.medicineName.trim()) {
      missingNameCount += 1;
    }
    const matched = draft.medicineName
      ? stockByName.get(draft.medicineName.toLowerCase())
      : undefined;
    const expectedOpening = matched?.closingStock ?? 0;
    const effectiveOpening =
      draft.overrideOpeningEnabled && draft.overrideOpeningValue.trim() !== ''
        ? parseDecimalInput(draft.overrideOpeningValue)
        : expectedOpening;

    const batchSum = roundQty(
      BATCH_FIELDS.reduce(
        (sum, f) => sum + parseDecimalInput(draft.batches[f.key]),
        0
      )
    );
    const godown = parseDecimalInput(draft.fromGodown);
    const closing = roundQty(effectiveOpening + godown - batchSum);

    totalGodown = roundQty(totalGodown + godown);
    totalUsage = roundQty(totalUsage + batchSum);

    if (closing < 0) {
      negativeMedicines.push(draft.medicineName || 'Unnamed card');
    }
  }

  const chunkedRowsCount = Math.ceil(drafts.length / 5);
  const hasNegativeBlocker = negativeMedicines.length > 0;
  const isSubmitDisabled =
    submitting ||
    drafts.length === 0 ||
    missingNameCount > 0 ||
    hasNegativeBlocker ||
    !entryDate;

  const blockerMessage = hasNegativeBlocker
    ? `Blocked: Negative closing stock on ${negativeMedicines.join(', ')}. Fix values to submit.`
    : missingNameCount > 0
    ? `Select a medicine on ${
        missingNameCount === 1 ? '1 card' : `${missingNameCount} cards`
      } to submit.`
    : null;

  return (
    <div className="space-y-5 pb-28 lg:pb-10">
      {/* Entry Mode Selector Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Entry Mode &amp; Report Date
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              All timestamps and dates are recorded in IST (Asia/Kolkata).
            </p>
          </div>
          <div className="text-xs sm:text-sm font-mono font-semibold text-slate-800 tabular-nums">
            {formatDisplayDate(entryDate)} · IST
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Entry mode"
          className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl"
        >
          {ENTRY_MODES.map((mode) => {
            const active = entryType === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChangeEntryType(mode.id)}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                  active
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="sm:hidden">{mode.shortLabel}</span>
                <span className="hidden sm:inline">{mode.label}</span>
              </button>
            );
          })}
        </div>

        {entryType !== "Today's Entry" && (
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <label
              htmlFor="entry-date-picker"
              className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Calendar className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>
                {entryType === 'Opening Stock'
                  ? 'Opening Stock Date (IST)'
                  : 'Missed / Past Date (IST)'}
              </span>
            </label>
            <input
              id="entry-date-picker"
              type="date"
              max={todayIST}
              value={entryDate}
              onChange={(e) => onChangeEntryDate(e.target.value)}
              className="min-h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-300 font-mono text-sm font-semibold text-slate-900 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
            />
          </div>
        )}
      </section>

      {submitError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
        >
          <AlertTriangle
            className="w-4 h-4 text-red-600 mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{submitError}</span>
        </div>
      )}

      {/* Main 2-column Desktop Workspace (1-column Mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        {/* Left: Unlimited Medicine Cards */}
        <div className="space-y-4">
          {drafts.map((draft, idx) => (
            <MedicineCard
              key={draft.id}
              index={idx}
              draft={draft}
              stocks={stocks}
              stockByName={stockByName}
              usedMedicineNames={usedMedicineNames}
              duplicateCount={
                draft.medicineName
                  ? nameCounts.get(draft.medicineName) ?? 0
                  : 0
              }
              canRemove={drafts.length > 1}
              onUpdate={onUpdateCard}
              onUpdateBatch={onUpdateBatch}
              onRequestRemove={onRequestRemoveCard}
              onConfirmRemove={onConfirmRemoveCard}
              onCancelRemove={onCancelRemoveCard}
            />
          ))}

          <button
            type="button"
            onClick={onAddCard}
            className="w-full min-h-[52px] rounded-2xl border border-dashed border-slate-300 bg-white hover:border-[#15803D] hover:bg-emerald-50/30 text-sm font-semibold text-slate-700 hover:text-[#15803D] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Another Medicine</span>
          </button>
        </div>

        {/* Right: Desktop Sticky Submission Summary Panel */}
        <aside className="hidden lg:block sticky top-20 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Submission Summary
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Automatically chunks into groups of 5 for the 52-column Form
              Responses sheet.
            </p>
          </div>

          <dl className="space-y-3 text-sm border-t border-b border-slate-100 py-4">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-600">Entry Date</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatDisplayDate(entryDate)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-600">Medicines Ready</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {drafts.length}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-600">Sheet Rows to Append</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {chunkedRowsCount} {chunkedRowsCount === 1 ? 'row' : 'rows'} (52
                cols)
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-600">Total From Godown</dt>
              <dd className="font-mono font-bold text-[#15803D] tabular-nums">
                +{formatQty(totalGodown)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-600">Total Batch Usage</dt>
              <dd className="font-mono font-bold text-slate-950 tabular-nums">
                -{formatQty(totalUsage)}
              </dd>
            </div>
          </dl>

          {blockerMessage && (
            <div
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2 ${
                hasNegativeBlocker
                  ? 'bg-red-50 border border-red-200 text-red-800'
                  : 'bg-slate-50 border border-slate-200 text-slate-700'
              }`}
            >
              <AlertTriangle
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  hasNegativeBlocker ? 'text-red-600' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span>{blockerMessage}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitDisabled}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Saving to Sheet...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Submit All ({drafts.length}{' '}
                    {drafts.length === 1 ? 'Medicine' : 'Medicines'})
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onAddCard}
              className="w-full min-h-[44px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Medicine</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Thumb-Zone Action Bar (strictly <= 15% mobile viewport height) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        {hasNegativeBlocker && (
          <div className="px-4 py-1.5 bg-red-600 text-white text-[11px] font-semibold flex items-center gap-1.5 truncate">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Negative closing stock on {negativeMedicines.length}{' '}
              {negativeMedicines.length === 1 ? 'item' : 'items'} — fix to
              submit
            </span>
          </div>
        )}
        <div className="px-4 py-2.5 pb-safe flex items-center gap-2.5">
          <button
            type="button"
            onClick={onAddCard}
            className="min-h-[48px] px-3.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 active:scale-[0.98] text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-transform cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Medicine</span>
          </button>

          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitDisabled}
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Submit All ({drafts.length})
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
