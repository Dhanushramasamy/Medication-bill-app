import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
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
import type {
  BatchGroupLabel,
  BatchKey,
  MedicineStockItem,
} from '../types/inventory';
import { MedicineCombobox } from './MedicineCombobox';

export interface SetMedicineLine {
  id: string;
  medicineName: string;
  quantities: Partial<Record<BatchKey, string>>;
}

interface FlowASetWizardProps {
  step: 2 | 3 | 4;
  entryDate: string;
  selectedGroups: BatchGroupLabel[];
  completedSetsForDate: BatchGroupLabel[];
  lines: SetMedicineLine[];
  markComplete: boolean;
  stocks: MedicineStockItem[];
  stockByName: Map<string, MedicineStockItem>;
  submitting: boolean;
  submitError: string | null;
  onToggleGroup: (group: BatchGroupLabel) => void;
  onSelectAllGroups: () => void;
  onClearGroups: () => void;
  onUpdateLineMedicine: (id: string, medicineName: string) => void;
  onUpdateLineQuantity: (id: string, key: BatchKey, value: string) => void;
  onAddLine: () => void;
  onRemoveLine: (id: string) => void;
  onToggleMarkComplete: (val: boolean) => void;
  onNext: () => void;
  onConfirmSave: () => void;
}

export function FlowASetWizard({
  step,
  entryDate,
  selectedGroups,
  completedSetsForDate,
  lines,
  markComplete,
  stocks,
  stockByName,
  submitting,
  submitError,
  onToggleGroup,
  onSelectAllGroups,
  onClearGroups,
  onUpdateLineMedicine,
  onUpdateLineQuantity,
  onAddLine,
  onRemoveLine,
  onToggleMarkComplete,
  onNext,
  onConfirmSave,
}: FlowASetWizardProps) {
  const completedLookup = new Set<BatchGroupLabel>(completedSetsForDate);
  const selectedLookup = new Set<BatchGroupLabel>(selectedGroups);

  // Preserve canonical 7-group order everywhere
  const orderedSelectedDefs = BATCH_FIELDS.filter((g) =>
    selectedLookup.has(g.label)
  );
  const selectedLabelsText = orderedSelectedDefs.map((g) => g.label).join(', ');

  // STEP 2: Pick One or More Connected Batch Groups (7 Fixed Groups Only)
  if (step === 2) {
    const allSelected = selectedGroups.length === BATCH_FIELDS.length;

    return (
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
              Select Batch Groups
            </h1>
            <p className="text-sm text-slate-600">
              Tap one or more connected groups finished on{' '}
              <span className="font-semibold text-slate-900">
                {formatDisplayDate(entryDate)}
              </span>
              .
            </p>
          </div>

          <button
            type="button"
            onClick={allSelected ? onClearGroups : onSelectAllGroups}
            className="min-h-[38px] px-3 rounded-lg text-xs font-bold text-[#15803D] hover:bg-emerald-50 shrink-0 cursor-pointer"
          >
            {allSelected ? 'Clear All' : 'Select All'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {BATCH_FIELDS.map((group, idx) => {
            const isSelected = selectedLookup.has(group.label);
            const isDone = completedLookup.has(group.label);
            const isOddLastCard =
              idx === BATCH_FIELDS.length - 1 && BATCH_FIELDS.length % 2 === 1;

            return (
              <button
                key={group.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onToggleGroup(group.label)}
                className={`min-h-[84px] p-4 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between ${
                  isOddLastCard ? 'col-span-2' : ''
                } ${
                  isSelected
                    ? 'bg-emerald-50 border-[#15803D] ring-2 ring-[#15803D]/25'
                    : 'bg-white border-slate-200 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-xl font-extrabold font-mono text-slate-950">
                    {group.label}
                  </span>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#15803D] text-white'
                        : 'border border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </span>
                </div>

                <div className="mt-2 text-xs">
                  {isDone ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                      <CheckCircle2
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Grinding Complete</span>
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      {isSelected ? 'Selected for grind' : 'Tap to include'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={orderedSelectedDefs.length === 0}
          onClick={onNext}
          className="w-full min-h-[54px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
        >
          <span>
            {orderedSelectedDefs.length === 0
              ? 'Select a Batch Group to Continue'
              : orderedSelectedDefs.length === 1
              ? `Next: Enter ${orderedSelectedDefs[0].label} Medicines`
              : `Next: Enter Medicines (${orderedSelectedDefs.length} Groups)`}
          </span>
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const usedNames = new Set(lines.map((l) => l.medicineName).filter(Boolean));

  const evaluated = lines.map((line) => {
    const stock = line.medicineName
      ? stockByName.get(line.medicineName.toLowerCase())
      : undefined;
    const uom =
      stock?.uom ??
      (line.medicineName ? getMedicineUom(line.medicineName) : 'kg');
    const available = stock?.closingStock ?? 0;

    const groupBreakdown = orderedSelectedDefs.map((group) => ({
      key: group.key,
      label: group.label,
      raw: line.quantities[group.key] ?? '',
      value: parseDecimalInput(line.quantities[group.key] ?? ''),
    }));

    const totalUsed = roundQty(
      groupBreakdown.reduce((sum, g) => sum + g.value, 0)
    );
    const remaining = roundQty(available - totalUsed);

    return {
      ...line,
      uom,
      available,
      groupBreakdown,
      totalUsed,
      remaining,
      isNegative: remaining < 0,
      isIncomplete: !line.medicineName.trim() || totalUsed <= 0,
    };
  });

  const hasNegative = evaluated.some((e) => e.isNegative);
  const hasIncomplete = evaluated.some((e) => e.isIncomplete);

  // STEP 3: Select Medicines & Enter Weights per Selected Connected Group
  if (step === 3) {
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            Medicines for {selectedLabelsText}
          </h1>
          <p className="text-sm text-slate-600">
            {orderedSelectedDefs.length === 1
              ? `Pick each medicine used for ${orderedSelectedDefs[0].label} and enter the weight.`
              : 'Pick each medicine used and enter weights for the selected batch groups (leave blank if 0).'}
          </p>
        </div>

        <div className="space-y-4">
          {evaluated.map((item, idx) => (
            <div
              key={item.id}
              className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-4 ${
                item.isNegative
                  ? 'border-red-300 ring-1 ring-red-200'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-slate-400">
                  MEDICINE {String(idx + 1).padStart(2, '0')}
                </span>
                {lines.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove medicine"
                    onClick={() => onRemoveLine(item.id)}
                    className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <MedicineCombobox
                id={`group-med-${item.id}`}
                value={item.medicineName}
                stocks={stocks}
                usedMedicineNames={usedNames}
                onChange={(medicineName) =>
                  onUpdateLineMedicine(item.id, medicineName)
                }
              />

              {item.medicineName && (
                <div className="space-y-3 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Available Mill Stock</span>
                    <span className="font-mono font-bold text-slate-950 tabular-nums">
                      {formatQty(item.available)} {item.uom}
                    </span>
                  </div>

                  {/* Single-column inputs for each selected connected group */}
                  <div className="space-y-2.5">
                    {item.groupBreakdown.map((group) => (
                      <div
                        key={group.key}
                        className={
                          orderedSelectedDefs.length === 1
                            ? 'space-y-1.5'
                            : 'flex items-center justify-between gap-3'
                        }
                      >
                        <label
                          htmlFor={`group-wt-${item.id}-${group.key}`}
                          className={
                            orderedSelectedDefs.length === 1
                              ? 'block text-sm font-bold text-slate-900'
                              : 'text-base font-mono font-extrabold text-slate-900 w-24 shrink-0'
                          }
                        >
                          {orderedSelectedDefs.length === 1
                            ? `Used for ${group.label} (${item.uom})`
                            : group.label}
                        </label>
                        <div className="relative flex-1">
                          <input
                            id={`group-wt-${item.id}-${group.key}`}
                            type="text"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={group.raw}
                            onChange={(e) =>
                              onUpdateLineQuantity(
                                item.id,
                                group.key,
                                sanitizeDecimalString(e.target.value)
                              )
                            }
                            className={`w-full px-4 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold tabular-nums text-slate-950 placeholder:text-slate-400 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none ${
                              orderedSelectedDefs.length === 1
                                ? 'min-h-[54px] text-xl'
                                : 'min-h-[50px] pr-12 text-lg text-right'
                            }`}
                          />
                          {orderedSelectedDefs.length > 1 && (
                            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400">
                              {item.uom}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {orderedSelectedDefs.length > 1 && (
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 px-1">
                      <span>Total Used ({orderedSelectedDefs.length} groups)</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        -{formatQty(item.totalUsed)} {item.uom}
                      </span>
                    </div>
                  )}

                  <div
                    className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm font-semibold ${
                      item.isNegative
                        ? 'bg-red-50 border border-red-200 text-red-800'
                        : 'bg-slate-50 border border-slate-200 text-slate-700'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {item.isNegative && (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span>Remaining after grind</span>
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        item.isNegative ? 'text-red-700' : 'text-slate-950'
                      }`}
                    >
                      {formatQty(item.remaining)} {item.uom}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onAddLine}
          className="w-full min-h-[50px] px-4 rounded-2xl border border-dashed border-slate-300 bg-white hover:border-[#15803D] hover:bg-emerald-50/40 text-sm font-bold text-slate-800 hover:text-[#15803D] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Another Medicine</span>
        </button>

        {hasNegative && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-semibold text-red-800 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
            <span>
              Remaining stock cannot be negative. Fix the highlighted weight to
              continue.
            </span>
          </div>
        )}

        <button
          type="button"
          disabled={hasNegative || hasIncomplete}
          onClick={onNext}
          className="w-full min-h-[54px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
        >
          <span>Next: Review &amp; Confirm</span>
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  // STEP 4: Confirm Grinding Complete
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
          Confirm {selectedLabelsText}
        </h1>
        <p className="text-sm text-slate-600">
          {formatDisplayDate(entryDate)} · {orderedSelectedDefs.length}{' '}
          connected {orderedSelectedDefs.length === 1 ? 'group' : 'groups'}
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

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-slate-900 truncate">
            {selectedLabelsText} Summary
          </span>
          <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
            {evaluated.length}{' '}
            {evaluated.length === 1 ? 'medicine' : 'medicines'}
          </span>
        </div>

        <ul className="divide-y divide-slate-100">
          {evaluated.map((item) => {
            const nonZeroGroups = item.groupBreakdown.filter((g) => g.value > 0);
            return (
              <li
                key={item.id}
                className="px-5 py-3.5 flex items-start justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-base font-bold text-slate-950 truncate">
                    {item.medicineName}
                  </div>
                  <div className="text-xs font-mono text-slate-600 tabular-nums">
                    {nonZeroGroups
                      .map((g) => `${g.label}: ${formatQty(g.value)}`)
                      .join(' · ')}
                  </div>
                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    {formatQty(item.available)} → {formatQty(item.remaining)}{' '}
                    {item.uom} remaining
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-base font-mono font-bold text-slate-950 tabular-nums">
                    -{formatQty(item.totalUsed)} {item.uom}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Mark Grinding Complete Toggle Card */}
      <label className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer select-none">
        <div>
          <div className="text-base font-bold text-slate-950">
            Mark {selectedLabelsText} Grinding Complete
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Shows a Grinding Complete badge on{' '}
            {orderedSelectedDefs.length === 1 ? 'this group' : 'these groups'}{' '}
            for {formatDisplayDate(entryDate)}.
          </div>
        </div>
        <input
          type="checkbox"
          checked={markComplete}
          onChange={(e) => onToggleMarkComplete(e.target.checked)}
          className="w-6 h-6 accent-[#15803D] rounded-md shrink-0 cursor-pointer"
        />
      </label>

      <button
        type="button"
        disabled={submitting}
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
