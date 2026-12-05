import { ArrowLeft, Calendar, Edit3, History } from "lucide-react";
import { Fragment, useState } from "react";
import {
  BATCH_FIELDS,
  formatDisplayDate,
  formatQty,
  getISTDateString,
  parseDecimalInput,
  sanitizeDecimalString,
} from "../lib/sheetSchema";
import type {
  MedicineSubmissionItem,
  SubmissionRecord,
} from "../types/inventory";

interface PreviousDataViewProps {
  submissions: SubmissionRecord[];
  onBack: () => void;
  onEdit: (submission: SubmissionRecord) => void;
  onSaveInline: (
    submission: SubmissionRecord,
    itemIndex: number,
    item: MedicineSubmissionItem,
  ) => void;
  onDeleteEntry: (submission: SubmissionRecord) => void;
  onDeleteItem: (submission: SubmissionRecord, itemIndex: number) => void;
}

export function PreviousDataView({
  submissions,
  onBack,
  onSaveInline,
  onDeleteEntry,
  onDeleteItem,
}: PreviousDataViewProps) {
  const today = getISTDateString(0);
  const [date, setDate] = useState(submissions[0]?.entryDate ?? today);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<MedicineSubmissionItem | null>(null);
  const entries = submissions.filter((item) => item.entryDate === date);
  const dayEntries = [...entries].sort(
    (a, b) =>
      new Date(a.timestampIST).getTime() - new Date(b.timestampIST).getTime(),
  );
  const dailyByMedicine = new Map<
    string,
    {
      submission: SubmissionRecord;
      item: MedicineSubmissionItem;
      itemIndex: number;
    }
  >();
  for (const submission of dayEntries) {
    submission.items.forEach((item, itemIndex) => {
      const medicineKey = item.medicineName.trim().toLowerCase();
      const old = dailyByMedicine.get(medicineKey);
      if (!old) {
        dailyByMedicine.set(medicineKey, {
          submission,
          item: {
            ...item,
            batches: { ...item.batches },
            fromGodown: item.fromGodown,
            totalBatchUsage: item.totalBatchUsage,
          },
          itemIndex,
        });
        return;
      }
      const batches = { ...old.item.batches };
      for (const field of BATCH_FIELDS)
        batches[field.key] =
          (batches[field.key] || 0) + (item.batches[field.key] || 0);
      old.item = {
        ...old.item,
        batches,
        fromGodown: old.item.fromGodown + item.fromGodown,
        totalBatchUsage: old.item.totalBatchUsage + item.totalBatchUsage,
        closingStock: item.closingStock,
      };
      old.submission = submission;
      old.itemIndex = itemIndex;
    });
  }
  const rows = Array.from(dailyByMedicine.values());
  return (
    <div className="space-y-5 previous-data-table">
      <style>{`.previous-data-table th:first-child,.previous-data-table td:first-child{position:sticky;left:0}.previous-data-table th:first-child{z-index:20;background:#f1f5f9}.previous-data-table td:first-child{z-index:10;background:#fff;box-shadow:3px 0 5px -3px rgba(15,23,42,.35)}`}</style>
      {entries.length > 0 && (
        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                `Delete the complete entry for ${entries[0].entryDate}?`,
              )
            )
              onDeleteEntry(entries[0]);
          }}
          className="min-h-[42px] px-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold cursor-pointer"
        >
          Delete latest entry
        </button>
      )}
      <button
        type="button"
        onClick={onBack}
        className="min-h-[46px] px-3 rounded-xl text-base font-bold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-2 cursor-pointer"
      >
        <ArrowLeft className="w-5 h-5" aria-hidden="true" /> Back to home
      </button>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <History className="w-6 h-6 text-[#15803D]" aria-hidden="true" />
          <h1 className="text-3xl font-extrabold text-slate-950">
            Previous data
          </h1>
        </div>
        <p className="text-base text-slate-700">
          Choose a date to see old stock details.
        </p>
      </div>
      <label className="bg-white border border-slate-300 rounded-2xl p-4 flex items-center gap-3 text-base font-bold text-slate-800">
        <Calendar className="w-5 h-5 text-[#15803D]" aria-hidden="true" />
        <span>Choose date</span>
        <input
          type="date"
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="ml-auto min-h-[46px] rounded-xl border border-slate-300 px-3 text-base font-bold"
        />
      </label>
      {entries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-base text-slate-700">
          No data for {formatDisplayDate(date)}.
        </div>
      ) : (
        (() => {
          const totals = rows.reduce(
            (sum, row) => ({
              opening: sum.opening + row.item.effectiveOpening,
              godown: sum.godown + row.item.fromGodown,
              used: sum.used + row.item.totalBatchUsage,
              closing: sum.closing + row.item.closingStock,
              batches: BATCH_FIELDS.reduce(
                (batchSum, field) => ({
                  ...batchSum,
                  [field.key]:
                    batchSum[field.key] + (row.item.batches[field.key] || 0),
                }),
                sum.batches,
              ),
            }),
            {
              opening: 0,
              godown: 0,
              used: 0,
              closing: 0,
              batches: Object.fromEntries(
                BATCH_FIELDS.map((field) => [field.key, 0]),
              ) as Record<string, number>,
            },
          );
          return (
            <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-950">
                  {formatDisplayDate(date)}
                </h2>
                <p className="text-sm text-slate-700">
                  All poultry farm details for this date ({rows.length}{" "}
                  medicines)
                </p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                <Summary
                  title="Opening stock"
                  value={formatQty(totals.opening)}
                />
                <Summary title="From Godown" value={formatQty(totals.godown)} />
                <Summary title="Used in farm" value={formatQty(totals.used)} />
                <Summary
                  title="Closing stock"
                  value={formatQty(totals.closing)}
                />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-950 mb-2">
                  Poultry farm groups
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {BATCH_FIELDS.map((field) => (
                    <div
                      key={field.key}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-2"
                    >
                      <div className="text-xs font-bold text-slate-600">
                        {field.label}
                      </div>
                      <div className="text-lg font-extrabold text-slate-950">
                        {formatQty(totals.batches[field.key])}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-300">
                <table className="w-full min-w-[1320px] text-base">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="px-3 py-3 text-left">Medicine</th>
                      <th className="px-3 py-3 text-right">Start</th>
                      {BATCH_FIELDS.map((field) => (
                        <th key={field.key} className="px-3 py-3 text-right">
                          {field.label}
                        </th>
                      ))}
                      <th className="px-3 py-3 text-right">From Godown</th>
                      <th className="px-3 py-3 text-right">Used</th>
                      <th className="px-3 py-3 text-right">Balance</th>
                      <th className="px-3 py-3 text-center">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map(({ submission, item, itemIndex }) => {
                      const key = `${submission.id}-${itemIndex}`;
                      const isEditing = editingKey === key && draft;
                      const fromGodown = Math.max(0, draft?.fromGodown ?? 0);
                      const toGodown = Math.max(0, -(draft?.fromGodown ?? 0));
                      return (
                        <Fragment key={key}>
                          <tr>
                            <td className="px-3 py-3 font-bold">
                              {item.medicineName}
                              <span className="block text-xs font-normal text-slate-500">
                                Unit: {item.uom}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right">
                              {formatQty(item.effectiveOpening)}
                            </td>
                            {BATCH_FIELDS.map((field) => (
                              <td
                                key={field.key}
                                className="px-3 py-3 text-right"
                              >
                                {formatQty(item.batches[field.key] || 0)}
                              </td>
                            ))}
                            <td className="px-3 py-3 text-right">
                              {formatQty(item.fromGodown)}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {formatQty(item.totalBatchUsage)}
                            </td>
                            <td className="px-3 py-3 text-right font-extrabold">
                              {formatQty(item.closingStock)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingKey(key);
                                  setDraft(JSON.parse(JSON.stringify(item)));
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[#166534] text-sm font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" aria-hidden="true" />{" "}
                                Edit
                              </button>
                            </td>
                          </tr>
                          {isEditing && (
                            <tr>
                              <td
                                colSpan={BATCH_FIELDS.length + 6}
                                className="bg-emerald-50 p-4"
                              >
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                  <label className="text-sm font-bold">
                                    Start
                                    <input
                                      value={String(draft.effectiveOpening)}
                                      onChange={(e) =>
                                        setDraft({
                                          ...draft,
                                          effectiveOpening: parseDecimalInput(
                                            e.target.value,
                                          ),
                                          openingOverride: parseDecimalInput(
                                            e.target.value,
                                          ),
                                        })
                                      }
                                      className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2"
                                    />
                                  </label>
                                  <label className="text-sm font-bold">
                                    From Godown
                                    <input
                                      value={String(fromGodown)}
                                      onChange={(e) =>
                                        setDraft({
                                          ...draft,
                                          fromGodown: parseDecimalInput(
                                            sanitizeDecimalString(
                                              e.target.value,
                                            ),
                                          ),
                                        })
                                      }
                                      className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2"
                                    />
                                  </label>
                                  <label className="text-sm font-bold">
                                    To Godown
                                    <input
                                      value={String(toGodown)}
                                      onChange={(e) =>
                                        setDraft({
                                          ...draft,
                                          fromGodown: -parseDecimalInput(
                                            sanitizeDecimalString(
                                              e.target.value,
                                            ),
                                          ),
                                        })
                                      }
                                      className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2"
                                    />
                                  </label>
                                  {BATCH_FIELDS.map((field) => (
                                    <label
                                      key={field.key}
                                      className="text-sm font-bold"
                                    >
                                      {field.label}
                                      <input
                                        value={String(
                                          draft.batches[field.key] ?? "",
                                        )}
                                        onChange={(e) =>
                                          setDraft({
                                            ...draft,
                                            batches: {
                                              ...draft.batches,
                                              [field.key]: parseDecimalInput(
                                                sanitizeDecimalString(
                                                  e.target.value,
                                                ),
                                              ),
                                            },
                                          })
                                        }
                                        className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2"
                                      />
                                    </label>
                                  ))}
                                </div>
                                <p className="mt-3 text-sm font-semibold text-slate-700">
                                  Godown change = From Godown minus To Godown
                                </p>
                                <div className="flex gap-2 mt-4">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSaveInline(
                                        submission,
                                        itemIndex,
                                        draft,
                                      );
                                      setEditingKey(null);
                                      setDraft(null);
                                    }}
                                    className="min-h-[46px] px-4 rounded-xl bg-[#15803D] text-white font-bold cursor-pointer"
                                  >
                                    Save change
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`Delete ${item.medicineName} from this entry?`)) {
                                        onDeleteItem(submission, itemIndex);
                                        setEditingKey(null);
                                        setDraft(null);
                                      }
                                    }}
                                    className="min-h-[46px] px-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold cursor-pointer"
                                  >
                                    Delete this medicine
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingKey(null);
                                      setDraft(null);
                                    }}
                                    className="min-h-[46px] px-4 rounded-xl bg-white border border-slate-300 font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()
      )}
    </div>
  );
}

function Summary({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="text-sm font-bold text-slate-600">{title}</div>
      <div className="text-xl font-extrabold text-slate-950">{value}</div>
    </div>
  );
}
