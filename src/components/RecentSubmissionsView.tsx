import { useState } from 'react';
import { ChevronDown, MessageSquareShare, Plus } from 'lucide-react';
import { formatDisplayDate, formatQty } from '../lib/sheetSchema';
import type { SubmissionRecord } from '../types/inventory';

interface RecentSubmissionsViewProps {
  submissions: SubmissionRecord[];
  onShareSubmission: (record: SubmissionRecord) => void;
  onStartNewEntry: () => void;
}

export function RecentSubmissionsView({
  submissions,
  onShareSubmission,
  onStartNewEntry,
}: RecentSubmissionsViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    submissions[0]?.id ?? null
  );

  if (submissions.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl px-6 py-14 text-center space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          No Submissions Logged Yet
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Submitted medicine mill batches will appear here with chunked sheet
          row counts and one-tap WhatsApp sharing.
        </p>
        <button
          type="button"
          onClick={onStartNewEntry}
          className="min-h-[44px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Log First Entry</span>
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-4 pb-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Recent Submissions
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tap any batch to inspect per-medicine totals or re-share on
            WhatsApp.
          </p>
        </div>
        <div className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
          {submissions.length}{' '}
          {submissions.length === 1 ? 'batch' : 'batches'}
        </div>
      </div>

      <div className="space-y-3">
        {submissions.map((sub) => {
          const isOpen = expandedId === sub.id;

          return (
            <article
              key={sub.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
            >
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : sub.id)}
                  className="text-left flex-1 min-w-0 flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm sm:text-base font-bold text-slate-950">
                        {formatDisplayDate(sub.entryDate)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-slate-700">
                        {sub.entryType}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap font-mono tabular-nums">
                      <span>{sub.timestampIST} IST</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span>
                        {sub.items.length}{' '}
                        {sub.items.length === 1 ? 'medicine' : 'medicines'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span>
                        {sub.rowsAppended} sheet{' '}
                        {sub.rowsAppended === 1 ? 'row' : 'rows'}
                      </span>
                    </div>
                  </div>

                  <ChevronDown
                    className={`w-5 h-5 text-slate-400 shrink-0 mt-0.5 transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                  <div className="text-xs font-mono tabular-nums flex items-center gap-3">
                    <span className="text-[#15803D] font-semibold">
                      In +{formatQty(sub.totalFromGodown)}
                    </span>
                    <span className="text-slate-800 font-semibold">
                      Used -{formatQty(sub.totalBatchUsage)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onShareSubmission(sub)}
                    className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#15803D] hover:text-[#15803D] text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <MessageSquareShare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-slate-100 overflow-x-auto bg-slate-50/50">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 pl-4 sm:pl-5 pr-3">Medicine</th>
                        <th className="py-2.5 px-3 text-right">Opening</th>
                        <th className="py-2.5 px-3 text-right">From Godown</th>
                        <th className="py-2.5 px-3 text-right">Batch Usage</th>
                        <th className="py-2.5 pl-3 pr-4 sm:pr-5 text-right">
                          Closing
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {sub.items.map((item, idx) => (
                        <tr key={`${sub.id}-${item.medicineName}-${idx}`}>
                          <td className="py-2.5 pl-4 sm:pl-5 pr-3 font-semibold text-slate-900">
                            {item.medicineName}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              ({item.uom})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatQty(item.effectiveOpening)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#15803D] font-semibold">
                            +{formatQty(item.fromGodown)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                            -{formatQty(item.totalBatchUsage)}
                          </td>
                          <td className="py-2.5 pl-3 pr-4 sm:pr-5 text-right font-mono font-bold tabular-nums text-slate-950">
                            {formatQty(item.closingStock)} {item.uom}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
