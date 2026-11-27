import { AlertTriangle, Trash2 } from 'lucide-react';
import {
  BATCH_FIELDS,
  formatQty,
  parseDecimalInput,
  roundQty,
  sanitizeDecimalString,
} from '../lib/sheetSchema';
import { getMedicineUom } from '../data/medicines';
import type {
  BatchKey,
  MedicineEntryDraft,
  MedicineStockItem,
} from '../types/inventory';
import { MedicineCombobox } from './MedicineCombobox';

interface MedicineCardProps {
  index: number;
  draft: MedicineEntryDraft;
  stocks: MedicineStockItem[];
  stockByName: Map<string, MedicineStockItem>;
  usedMedicineNames: Set<string>;
  duplicateCount: number;
  canRemove: boolean;
  onUpdate: (id: string, patch: Partial<MedicineEntryDraft>) => void;
  onUpdateBatch: (id: string, key: BatchKey, value: string) => void;
  onRequestRemove: (id: string) => void;
  onConfirmRemove: (id: string) => void;
  onCancelRemove: (id: string) => void;
}

export function MedicineCard({
  index,
  draft,
  stocks,
  stockByName,
  usedMedicineNames,
  duplicateCount,
  canRemove,
  onUpdate,
  onUpdateBatch,
  onRequestRemove,
  onConfirmRemove,
  onCancelRemove,
}: MedicineCardProps) {
  const matchedStock = draft.medicineName
    ? stockByName.get(draft.medicineName.toLowerCase())
    : undefined;
  const uom = matchedStock?.uom ?? (draft.medicineName ? getMedicineUom(draft.medicineName) : 'kg');
  const expectedOpening = matchedStock?.closingStock ?? 0;

  const effectiveOpening =
    draft.overrideOpeningEnabled && draft.overrideOpeningValue.trim() !== ''
      ? parseDecimalInput(draft.overrideOpeningValue)
      : expectedOpening;

  const totalBatchUsage = roundQty(
    BATCH_FIELDS.reduce(
      (sum, f) => sum + parseDecimalInput(draft.batches[f.key]),
      0
    )
  );
  const fromGodown = parseDecimalInput(draft.fromGodown);
  const closingStock = roundQty(effectiveOpening + fromGodown - totalBatchUsage);
  const isNegative = closingStock < 0;

  const isDuplicate = duplicateCount > 1;
  const cardNumber = String(index + 1).padStart(2, '0');

  return (
    <article
      className={`bg-white rounded-2xl border transition-colors ${
        isNegative
          ? 'border-red-300 ring-1 ring-red-200'
          : 'border-slate-200'
      }`}
    >
      {/* Card Header */}
      <div className="px-4 sm:px-5 pt-4 pb-3 flex items-center justify-between gap-3 border-b border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
            {cardNumber}.
          </span>
          <h3 className="text-sm font-bold text-slate-900 truncate">
            {draft.medicineName || 'Select Medicine'}
          </h3>
          {isDuplicate && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">
                Duplicate entry
              </span>
            </>
          )}
        </div>

        {canRemove && !draft.confirmRemove && (
          <button
            type="button"
            aria-label={`Remove medicine card ${index + 1}`}
            onClick={() => onRequestRemove(draft.id)}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Inline Remove Confirmation (avoids window.confirm in iframe) */}
      {draft.confirmRemove && (
        <div className="px-4 sm:px-5 py-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 flex-wrap">
          <span className="text-xs sm:text-sm font-medium text-red-900">
            Remove {draft.medicineName || `Medicine ${cardNumber}`} and discard entered values?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCancelRemove(draft.id)}
              className="min-h-[40px] px-3 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirmRemove(draft.id)}
              className="min-h-[40px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white cursor-pointer"
            >
              Remove Card
            </button>
          </div>
        </div>
      )}

      {/* Card Body */}
      <div className="p-4 sm:p-5 space-y-4">
        <MedicineCombobox
          id={`med-select-${draft.id}`}
          value={draft.medicineName}
          stocks={stocks}
          usedMedicineNames={usedMedicineNames}
          onChange={(medicineName) => onUpdate(draft.id, { medicineName })}
        />

        {/* Expected Opening Carry-Over Line + Collapsed Override Toggle */}
        <div className="pt-1 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-xs sm:text-sm text-slate-600 flex items-center gap-2 flex-wrap">
              <span>Expected Opening:</span>
              <span className="font-mono font-bold text-slate-950 tabular-nums">
                {draft.medicineName
                  ? `${formatQty(expectedOpening)} ${uom}`
                  : '—'}
              </span>
              {draft.medicineName && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-xs text-slate-500">
                    {draft.overrideOpeningEnabled &&
                    draft.overrideOpeningValue.trim() !== ''
                      ? 'Manual override active'
                      : 'Auto carry-over'}
                  </span>
                </>
              )}
            </div>

            <label className="min-h-[44px] inline-flex items-center gap-2.5 cursor-pointer select-none">
              <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                Override Opening(Mill)
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={draft.overrideOpeningEnabled}
                onClick={() =>
                  onUpdate(draft.id, {
                    overrideOpeningEnabled: !draft.overrideOpeningEnabled,
                    overrideOpeningValue: draft.overrideOpeningEnabled
                      ? ''
                      : draft.overrideOpeningValue,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#15803D] ${
                  draft.overrideOpeningEnabled
                    ? 'bg-[#15803D]'
                    : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                    draft.overrideOpeningEnabled
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>

          {draft.overrideOpeningEnabled && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor={`override-${draft.id}`}
                  className="text-xs font-semibold text-slate-800"
                >
                  Manual Opening(Mill) ({uom})
                </label>
                <span className="text-[11px] text-slate-500">
                  Leave blank for auto carry-over
                </span>
              </div>
              <input
                id={`override-${draft.id}`}
                type="text"
                inputMode="decimal"
                placeholder={formatQty(expectedOpening)}
                value={draft.overrideOpeningValue}
                onChange={(e) =>
                  onUpdate(draft.id, {
                    overrideOpeningValue: sanitizeDecimalString(e.target.value),
                  })
                }
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-slate-300 font-mono text-base font-semibold tabular-nums text-slate-950 placeholder:text-slate-400 focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Batch Usage 2x3 Mobile Grid */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-700">
              Batch Usage ({uom})
            </span>
            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
              Total: {formatQty(totalBatchUsage)} {uom}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
            {BATCH_FIELDS.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={`${draft.id}-${field.key}`}
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  {field.label}
                </label>
                <input
                  id={`${draft.id}-${field.key}`}
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={draft.batches[field.key]}
                  onChange={(e) =>
                    onUpdateBatch(
                      draft.id,
                      field.key,
                      sanitizeDecimalString(e.target.value)
                    )
                  }
                  className="w-full min-h-[48px] px-3 rounded-xl bg-slate-50 border border-slate-300 font-mono text-base font-semibold tabular-nums text-slate-950 placeholder:text-slate-400 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none transition-colors"
                />
              </div>
            ))}
          </div>
        </div>

        {/* From Godown (+) Input */}
        <div className="pt-1">
          <label
            htmlFor={`${draft.id}-godown`}
            className="block text-xs font-semibold text-[#15803D] mb-1.5"
          >
            From Godown (+) ({uom})
          </label>
          <input
            id={`${draft.id}-godown`}
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={draft.fromGodown}
            onChange={(e) =>
              onUpdate(draft.id, {
                fromGodown: sanitizeDecimalString(e.target.value),
              })
            }
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-emerald-50/40 border border-emerald-300 font-mono text-base font-semibold tabular-nums text-slate-950 placeholder:text-slate-400 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* Live Preview Footer */}
      <div
        className={`px-4 sm:px-5 py-3.5 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
          isNegative
            ? 'bg-red-50 border-red-200 text-red-900'
            : 'rounded-b-2xl bg-slate-50 border-slate-200 text-slate-700'
        }`}
      >
        <div className="text-xs font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
          <span>Open {formatQty(effectiveOpening)}</span>
          <span className="text-slate-400">+</span>
          <span className="text-[#15803D] font-semibold">
            In {formatQty(fromGodown)}
          </span>
          <span className="text-slate-400">−</span>
          <span>Used {formatQty(totalBatchUsage)}</span>
        </div>

        <div className="flex items-center gap-2">
          {isNegative && (
            <AlertTriangle
              className="w-4 h-4 text-red-600 shrink-0"
              aria-hidden="true"
            />
          )}
          <span
            className={`text-sm font-mono font-bold tabular-nums ${
              isNegative ? 'text-red-700' : 'text-slate-950'
            }`}
          >
            Closing: {formatQty(closingStock)} {uom}
          </span>
        </div>
      </div>

      {isNegative && (
        <div className="px-4 sm:px-5 py-2.5 bg-red-600 text-white text-xs font-semibold rounded-b-2xl flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Negative closing stock ({formatQty(closingStock)} {uom}) — fix batch
            usage, godown receipt, or opening override before submitting.
          </span>
        </div>
      )}
    </article>
  );
}
