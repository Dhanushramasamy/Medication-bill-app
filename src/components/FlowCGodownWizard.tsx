import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { getMedicineUom } from '../data/medicines';
import {
  formatDisplayDate,
  formatQty,
  parseDecimalInput,
  roundQty,
  sanitizeDecimalString,
} from '../lib/sheetSchema';
import type { MedicineStockItem } from '../types/inventory';
import { MedicineCombobox } from './MedicineCombobox';

export type GodownDirection = 'in' | 'out';

export interface GodownTransferLine {
  id: string;
  medicineName: string;
  quantity: string;
}

interface FlowCGodownWizardProps {
  step: 2 | 3 | 4;
  entryDate: string;
  direction: GodownDirection | null;
  lines: GodownTransferLine[];
  stocks: MedicineStockItem[];
  stockByName: Map<string, MedicineStockItem>;
  submitting: boolean;
  submitError: string | null;
  onSelectDirection: (dir: GodownDirection) => void;
  onUpdateLine: (id: string, patch: Partial<GodownTransferLine>) => void;
  onAddLine: () => void;
  onRemoveLine: (id: string) => void;
  onNext: () => void;
  onConfirmSave: () => void;
}

export function FlowCGodownWizard({
  step,
  entryDate,
  direction,
  lines,
  stocks,
  stockByName,
  submitting,
  submitError,
  onSelectDirection,
  onUpdateLine,
  onAddLine,
  onRemoveLine,
  onNext,
  onConfirmSave,
}: FlowCGodownWizardProps) {
  // STEP 2: Pick Direction
  if (step === 2) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            Pick Transfer Direction
          </h1>
          <p className="text-sm text-slate-600">
            Choose whether stock is coming into the Mill or returning to the
            Godown on{' '}
            <span className="font-semibold text-slate-900">
              {formatDisplayDate(entryDate)}
            </span>
            .
          </p>
        </div>

        <div className="space-y-3.5">
          <button
            type="button"
            onClick={() => onSelectDirection('in')}
            className={`w-full min-h-[104px] p-5 rounded-2xl border text-left flex items-center gap-4 transition-all active:scale-[0.99] cursor-pointer ${
              direction === 'in'
                ? 'bg-emerald-50 border-[#15803D] ring-2 ring-[#15803D]/25'
                : 'bg-white border-slate-200 hover:border-slate-400'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-base sm:text-lg font-extrabold text-slate-950">
                Received from Godown → Mill (+)
              </div>
              <div className="text-sm text-slate-600 mt-0.5">
                Adds incoming medicine to existing Mill stock.
              </div>
            </div>
            {direction === 'in' && (
              <span className="w-6 h-6 rounded-full bg-[#15803D] text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectDirection('out')}
            className={`w-full min-h-[104px] p-5 rounded-2xl border text-left flex items-center gap-4 transition-all active:scale-[0.99] cursor-pointer ${
              direction === 'out'
                ? 'bg-amber-50 border-amber-600 ring-2 ring-amber-500/20'
                : 'bg-white border-slate-200 hover:border-slate-400'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-base sm:text-lg font-extrabold text-slate-950">
                Returned from Mill → Godown (-)
              </div>
              <div className="text-sm text-slate-600 mt-0.5">
                Subtracts returned medicine from existing Mill stock.
              </div>
            </div>
            {direction === 'out' && (
              <span className="w-6 h-6 rounded-full bg-amber-700 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          disabled={!direction}
          onClick={onNext}
          className="w-full min-h-[54px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
        >
          <span>Next: Pick Medicine &amp; Quantity</span>
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const activeDir: GodownDirection = direction ?? 'in';
  const isIncoming = activeDir === 'in';
  const usedNames = new Set(lines.map((l) => l.medicineName).filter(Boolean));

  const evaluated = lines.map((line) => {
    const stock = line.medicineName
      ? stockByName.get(line.medicineName.toLowerCase())
      : undefined;
    const uom =
      stock?.uom ??
      (line.medicineName ? getMedicineUom(line.medicineName) : 'kg');
    const currentMillStock = stock?.closingStock ?? 0;
    const qty = parseDecimalInput(line.quantity);
    const delta = isIncoming ? qty : -qty;
    const newMillStock = roundQty(currentMillStock + delta);
    return {
      ...line,
      uom,
      currentMillStock,
      qty,
      delta,
      newMillStock,
      isNegative: newMillStock < 0,
      isIncomplete: !line.medicineName.trim() || qty <= 0,
    };
  });

  const hasNegative = evaluated.some((e) => e.isNegative);
  const hasIncomplete = evaluated.some((e) => e.isIncomplete);

  // STEP 3: Pick Medicine & Quantity
  if (step === 3) {
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            {isIncoming
              ? 'Received from Godown → Mill (+)'
              : 'Returned from Mill → Godown (-)'}
          </h1>
          <p className="text-sm text-slate-600">
            Pick each medicine and enter the quantity{' '}
            {isIncoming ? 'received into Mill' : 'returned to Godown'}.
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
                  TRANSFER {String(idx + 1).padStart(2, '0')}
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
                id={`godown-med-${item.id}`}
                value={item.medicineName}
                stocks={stocks}
                usedMedicineNames={usedNames}
                onChange={(medicineName) =>
                  onUpdateLine(item.id, { medicineName })
                }
              />

              {item.medicineName && (
                <div className="space-y-3 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Current Mill Stock</span>
                    <span className="font-mono font-bold text-slate-950 tabular-nums">
                      {formatQty(item.currentMillStock)} {item.uom}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor={`godown-qty-${item.id}`}
                      className="block text-sm font-bold text-slate-900 mb-1.5"
                    >
                      {isIncoming
                        ? `Quantity Received (${item.uom})`
                        : `Quantity Returned (${item.uom})`}
                    </label>
                    <input
                      id={`godown-qty-${item.id}`}
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={item.quantity}
                      onChange={(e) =>
                        onUpdateLine(item.id, {
                          quantity: sanitizeDecimalString(e.target.value),
                        })
                      }
                      className="w-full min-h-[54px] px-4 rounded-xl bg-slate-50 border border-slate-300 font-mono text-xl font-bold tabular-nums text-slate-950 placeholder:text-slate-400 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
                    />
                  </div>

                  <div
                    className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm font-semibold ${
                      item.isNegative
                        ? 'bg-red-50 border border-red-200 text-red-800'
                        : isIncoming
                        ? 'bg-emerald-50/70 border border-emerald-200 text-emerald-950'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {item.isNegative && (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span>New Mill Stock</span>
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        item.isNegative ? 'text-red-700' : 'text-slate-950'
                      }`}
                    >
                      {formatQty(item.newMillStock)} {item.uom}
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
              Cannot return more than available Mill stock. Fix the quantity to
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

  // STEP 4: Review & Save
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
          Review Transfer
        </h1>
        <p className="text-sm text-slate-600">
          {formatDisplayDate(entryDate)} ·{' '}
          {isIncoming
            ? 'Received from Godown → Mill (+)'
            : 'Returned from Mill → Godown (-)'}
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
        {evaluated.map((item) => (
          <div
            key={item.id}
            className="px-5 py-4 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="text-base font-bold text-slate-950 truncate">
                {item.medicineName}
              </div>
              <div className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                {formatQty(item.currentMillStock)} →{' '}
                {formatQty(item.newMillStock)} {item.uom}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span
                className={`text-base font-mono font-extrabold tabular-nums ${
                  isIncoming ? 'text-[#15803D]' : 'text-amber-700'
                }`}
              >
                {isIncoming ? '+' : '-'}
                {formatQty(item.qty)} {item.uom}
              </span>
            </div>
          </div>
        ))}
      </div>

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
