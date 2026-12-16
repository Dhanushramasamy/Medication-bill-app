import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { getMedicineUom } from '../data/medicines';
import {
  BATCH_FIELDS,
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
import { GroupPicker } from './SharedFlowUI';

export interface SetMedicineLine {
  id: string;
  medicineName: string;
  quantities: Partial<Record<BatchKey, string>>;
}

interface FlowASetWizardProps {
  step: 2 | 3 | 4;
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

  const selectedLookup = new Set<BatchGroupLabel>(selectedGroups);

  // Preserve canonical 7-group order everywhere
  const orderedSelectedDefs = BATCH_FIELDS.filter((g) =>
    selectedLookup.has(g.label)
  );
  const selectedLabelsText = orderedSelectedDefs.map((g) => g.label).join(', ');

  // STEP 2: Pick One or More Connected Batch Groups (7 Fixed Groups Only)
  if (step === 2) {
    return <GroupPicker selected={selectedGroups} completed={completedSetsForDate} onToggle={onToggleGroup}
      onToggleAll={selectedGroups.length === BATCH_FIELDS.length ? onClearGroups : onSelectAllGroups} onNext={onNext} />;
  }

  const usedNames = new Set(lines.map(line => line.medicineName).filter(Boolean));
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
          <p className="text-base text-slate-700">
            Choose a medicine. Enter how much you used.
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
                <span className="text-base font-bold text-slate-700">
                  Medicine {String(idx + 1).padStart(2, '0')}
                </span>
                {lines.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove medicine"
                    onClick={() => onRemoveLine(item.id)}
                    className="size-12 flex items-center justify-center rounded-xl bg-red-50 text-red-800 hover:text-red-600 hover:bg-red-50 cursor-pointer"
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
                    <span className="text-slate-600">In the mill now</span>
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
                              ? 'block text-base font-bold text-slate-900'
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
                            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-base font-mono font-semibold text-slate-400">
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
                      <span>Stock left</span>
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
          className="button-secondary w-full"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add another medicine</span>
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
          className="button-primary w-full"
        >
          <span>Check entry</span>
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
          <span className="text-base font-bold text-slate-900 truncate">
            {selectedLabelsText} Summary
          </span>
          <span className="text-base font-mono text-slate-500 tabular-nums shrink-0">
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
                  <div className="text-base font-bold text-slate-950 [overflow-wrap:anywhere]">
                    {item.medicineName}
                  </div>
                  <div className="text-base font-mono text-slate-600 tabular-nums">
                    {nonZeroGroups
                      .map((g) => `${g.label}: ${formatQty(g.value)}`)
                      .join(' · ')}
                  </div>
                  <div className="text-base font-mono text-slate-500 tabular-nums">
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
            Grinding done for {selectedLabelsText}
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
        className="button-primary w-full"
      >
        {submitting ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            <span>Saving to Sheet...</span>
          </>
        ) : (
          <>
            <Check className="w-5 h-5" aria-hidden="true" />
            <span>Save entry</span>
          </>
        )}
      </button>
    </div>
  );
}
