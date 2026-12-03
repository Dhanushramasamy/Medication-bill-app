import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getMedicineUom } from '../data/medicines';
import {
  BATCH_FIELDS,
  formatDisplayDate,
  formatQty,
  parseDecimalInput,
  roundQty,
  sanitizeDecimalString,
} from '../lib/sheetSchema';
import type { BatchKey, MedicineStockItem } from '../types/inventory';

export interface MedicineWizardEntry {
  id: string;
  medicineName: string;
  overrideEnabled: boolean;
  overrideValue: string;
  batches: Record<BatchKey, string>;
}

interface FlowBMedicineWizardProps {
  step: 2 | 3 | 4;
  entryDate: string;
  queuedEntries: MedicineWizardEntry[];
  currentEntry: MedicineWizardEntry;
  stocks: MedicineStockItem[];
  stockByName: Map<string, MedicineStockItem>;
  submitting: boolean;
  submitError: string | null;
  onSelectMedicine: (medicineName: string) => void;
  onAddNewMedicine: () => void;
  onUpdateCurrent: (patch: Partial<MedicineWizardEntry>) => void;
  onUpdateCurrentBatch: (key: BatchKey, value: string) => void;
  onQueueAndAddAnother: () => void;
  onRemoveQueued: (id: string) => void;
  onEditQueued: (id: string) => void;
  onGoToReviewWithQueued: () => void;
  onNext: () => void;
  onConfirmSave: () => void;
}

export function FlowBMedicineWizard({
  step,
  entryDate,
  queuedEntries,
  currentEntry,
  stocks,
  stockByName,
  submitting,
  submitError,
  onSelectMedicine,
  onAddNewMedicine,
  onUpdateCurrent,
  onUpdateCurrentBatch,
  onQueueAndAddAnother,
  onRemoveQueued,
  onEditQueued,
  onGoToReviewWithQueued,
  onNext,
  onConfirmSave,
}: FlowBMedicineWizardProps) {
  const [search, setSearch] = useState('');

  const filteredStocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return stocks;
    return stocks.filter((s) => s.name.toLowerCase().includes(q));
  }, [stocks, search]);

  function evaluateEntry(entry: MedicineWizardEntry) {
    const stock = entry.medicineName
      ? stockByName.get(entry.medicineName.toLowerCase())
      : undefined;
    const uom =
      stock?.uom ??
      (entry.medicineName ? getMedicineUom(entry.medicineName) : 'kg');
    const currentMillStock = stock?.closingStock ?? 0;
    const effectiveOpening =
      entry.overrideEnabled && entry.overrideValue.trim() !== ''
        ? parseDecimalInput(entry.overrideValue)
        : currentMillStock;
    const totalUsed = roundQty(
      BATCH_FIELDS.reduce(
        (sum, f) => sum + parseDecimalInput(entry.batches[f.key]),
        0
      )
    );
    const closingStock = roundQty(effectiveOpening - totalUsed);
    return {
      ...entry,
      uom,
      currentMillStock,
      effectiveOpening,
      totalUsed,
      closingStock,
      isNegative: closingStock < 0,
    };
  }

  // STEP 2: Pick a Medicine
  if (step === 2) {
    const queuedNames = new Set(queuedEntries.map((q) => q.medicineName));

    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            Pick a Medicine
          </h1>
          <p className="text-sm text-slate-600">
            Select a medicine to enter usage across sets for{' '}
            <span className="font-semibold text-slate-900">
              {formatDisplayDate(entryDate)}
            </span>
            .
          </p>
        </div>

        {queuedEntries.length > 0 && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-semibold text-emerald-950">
              {queuedEntries.length}{' '}
              {queuedEntries.length === 1 ? 'medicine' : 'medicines'} ready to
              save
            </span>
            <button
              type="button"
              onClick={onGoToReviewWithQueued}
              className="text-xs font-bold text-[#15803D] underline underline-offset-2 cursor-pointer"
            >
              Review &amp; Save
            </button>
          </div>
        )}

        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search 86 medicines..."
            className="w-full min-h-[52px] pl-11 pr-11 rounded-2xl bg-white border border-slate-300 text-base font-medium text-slate-950 placeholder:text-slate-400 focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute right-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button type="button" onClick={onAddNewMedicine} className="w-full min-h-[48px] rounded-2xl border-2 border-dashed border-[#15803D] text-[#166534] font-bold hover:bg-emerald-50 cursor-pointer">
          + Add new medicine
        </button>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[380px] overflow-y-auto divide-y divide-slate-100">
          {filteredStocks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No medicine matching &ldquo;{search}&rdquo;
            </div>
          ) : (
            filteredStocks.map((item) => {
              const isSelected = currentEntry.medicineName === item.name;
              const isQueued = queuedNames.has(item.name);

              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => onSelectMedicine(item.name)}
                  className={`w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 text-slate-950'
                      : 'bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    {isSelected && (
                      <Check
                        className="w-4 h-4 text-[#15803D] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-semibold truncate">
                        {item.name}
                      </div>
                      {isQueued && (
                        <div className="text-[11px] font-semibold text-[#15803D]">
                          Added to this batch
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-mono font-bold tabular-nums ${
                        item.closingStock <= 0
                          ? 'text-slate-400'
                          : 'text-slate-900'
                      }`}
                    >
                      {formatQty(item.closingStock)} {item.uom}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          disabled={!currentEntry.medicineName}
          onClick={onNext}
          className="w-full min-h-[54px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
        >
          <span>
            {currentEntry.medicineName
              ? `Next: Enter ${currentEntry.medicineName}`
              : 'Pick a Medicine to Continue'}
          </span>
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const currentEval = evaluateEntry(currentEntry);

  // STEP 3: Enter Set Quantities (Single-Column)
  if (step === 3) {
    const canProceed =
      !currentEval.isNegative &&
      (currentEval.totalUsed > 0 ||
        (currentEval.overrideEnabled &&
          currentEval.overrideValue.trim() !== ''));

    return (
      <div className="space-y-5">
        {/* Selected Medicine & Starting Stock Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">
                {currentEval.medicineName}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Leave any unused set blank (defaults to 0).
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] font-semibold text-slate-500">
                Current Mill Stock
              </div>
              <div className="text-lg font-mono font-bold text-slate-950 tabular-nums">
                {formatQty(currentEval.currentMillStock)} {currentEval.uom}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() =>
                onUpdateCurrent({
                  overrideEnabled: !currentEntry.overrideEnabled,
                  overrideValue: currentEntry.overrideEnabled
                    ? ''
                    : currentEntry.overrideValue,
                })
              }
              className="text-xs font-semibold text-[#15803D] hover:underline underline-offset-2 cursor-pointer"
            >
              {currentEntry.overrideEnabled
                ? 'Cancel Starting Opening Stock Edit'
                : 'Edit Starting Opening Stock'}
            </button>

            {currentEntry.overrideEnabled && (
              <div className="mt-2.5">
                <label
                  htmlFor="med-opening-override"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Manual Starting Opening Stock ({currentEval.uom})
                </label>
                <input
                  id="med-opening-override"
                  type="text"
                  inputMode="decimal"
                  placeholder={formatQty(currentEval.currentMillStock)}
                  value={currentEntry.overrideValue}
                  onChange={(e) =>
                    onUpdateCurrent({
                      overrideValue: sanitizeDecimalString(e.target.value),
                    })
                  }
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 border border-slate-300 font-mono text-base font-bold tabular-nums text-slate-950 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>

        {/* Single-Column Set Inputs */}
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {BATCH_FIELDS.map((field) => (
            <div
              key={field.key}
              className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4"
            >
              <label
                htmlFor={`flowb-${field.key}`}
                className="text-base font-bold text-slate-900 whitespace-nowrap"
              >
                {field.label}
              </label>
              <div className="flex items-center gap-2 w-40 sm:w-44">
                <input
                  id={`flowb-${field.key}`}
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={currentEntry.batches[field.key]}
                  onChange={(e) =>
                    onUpdateCurrentBatch(
                      field.key,
                      sanitizeDecimalString(e.target.value)
                    )
                  }
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 border border-slate-300 font-mono text-lg font-bold tabular-nums text-right text-slate-950 placeholder:text-slate-400 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
                />
                <span className="text-xs font-mono font-semibold text-slate-500 w-7">
                  {currentEval.uom}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Live Total Used & Closing Balance */}
        <div
          className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
            currentEval.isNegative
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div>
            <div className="text-xs font-semibold text-slate-500">
              Total Used
            </div>
            <div className="text-base font-mono font-bold tabular-nums">
              {formatQty(currentEval.totalUsed)} {currentEval.uom}
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs font-semibold text-slate-500">
              New Closing Stock
            </div>
            <div
              className={`text-lg font-mono font-extrabold tabular-nums ${
                currentEval.isNegative ? 'text-red-700' : 'text-slate-950'
              }`}
            >
              {formatQty(currentEval.closingStock)} {currentEval.uom}
            </div>
          </div>
        </div>

        {currentEval.isNegative && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-semibold text-red-800 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
            <span>
              New closing stock cannot be negative. Fix the set quantities or
              edit starting stock.
            </span>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={!canProceed}
            onClick={onNext}
            className="w-full min-h-[54px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Next: Review &amp; Save</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!canProceed}
            onClick={onQueueAndAddAnother}
            className="w-full min-h-[50px] px-4 rounded-2xl bg-white border border-slate-300 hover:border-[#15803D] hover:text-[#15803D] disabled:opacity-50 text-slate-800 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Another Medicine</span>
          </button>
        </div>
      </div>
    );
  }

  // STEP 4: Review & Save
  const allEntries = (
    currentEntry.medicineName &&
    !queuedEntries.some((q) => q.id === currentEntry.id)
      ? [...queuedEntries, currentEntry]
      : queuedEntries
  ).map(evaluateEntry);

  const anyNegative = allEntries.some((e) => e.isNegative);

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
          Review &amp; Save
        </h1>
        <p className="text-sm text-slate-600">
          {formatDisplayDate(entryDate)} · {allEntries.length}{' '}
          {allEntries.length === 1 ? 'medicine' : 'medicines'} ready to log.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-800 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
        {allEntries.map((item) => (
          <div
            key={item.id}
            className="px-5 py-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-base font-bold text-slate-950 truncate">
                {item.medicineName}
              </div>
              <div className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                Open {formatQty(item.effectiveOpening)} · Used -
                {formatQty(item.totalUsed)} {item.uom}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <div className="text-base font-mono font-extrabold text-slate-950 tabular-nums">
                  {formatQty(item.closingStock)} {item.uom}
                </div>
                <div className="text-[11px] text-slate-500">New Closing</div>
              </div>
              {allEntries.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove ${item.medicineName}`}
                  onClick={() => onRemoveQueued(item.id)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button type="button" onClick={() => onEditQueued(item.id)} className="min-h-[40px] px-2.5 rounded-lg text-xs font-bold text-[#166534] bg-emerald-50 border border-emerald-200 cursor-pointer">Change</button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        disabled={submitting || anyNegative || allEntries.length === 0}
        onClick={onConfirmSave}
        className="w-full min-h-[56px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-300 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
      >
        {submitting ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            <span>Saving to Sheet...</span>
          </>
        ) : (
          <>
            <Check className="w-5 h-5" aria-hidden="true" />
            <span>Confirm &amp; Save</span>
          </>
        )}
      </button>
    </div>
  );
}
