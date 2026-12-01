import { CheckCircle2, Home, MessageSquareShare } from 'lucide-react';
import {
  formatDisplayDate,
  formatQty,
  formatSignedGodown,
} from '../lib/sheetSchema';
import type { SubmissionRecord } from '../types/inventory';

interface WizardSuccessScreenProps {
  submission: SubmissionRecord;
  onOpenWhatsApp: () => void;
  onBackHome: () => void;
}

export function WizardSuccessScreen({
  submission,
  onOpenWhatsApp,
  onBackHome,
}: WizardSuccessScreenProps) {
  return (
    <div className="space-y-6">
      {/* Big Green Checkmark Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-3">
        <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 mx-auto flex items-center justify-center">
          <CheckCircle2 className="w-9 h-9 text-[#15803D]" aria-hidden="true" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
          Saved Successfully
        </h1>
        <p className="text-sm text-slate-600">
          {formatDisplayDate(submission.entryDate)} · {submission.entryType}
          {submission.completedSets && submission.completedSets.length > 0
            ? ` · ${submission.completedSets.join(', ')} Grinding Complete`
            : ''}
        </p>
      </div>

      {/* Updated Closing Stock Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">
            Updated Closing Stock
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {submission.items.length}{' '}
            {submission.items.length === 1 ? 'medicine' : 'medicines'}
          </span>
        </div>

        <ul className="divide-y divide-slate-100">
          {submission.items.map((item, idx) => (
            <li
              key={`${item.medicineName}-${idx}`}
              className="px-5 py-3.5 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold text-slate-950 truncate">
                  {item.medicineName}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  Open {formatQty(item.effectiveOpening)}
                  {item.fromGodown !== 0 &&
                    ` · Godown ${formatSignedGodown(item.fromGodown)}`}
                  {item.totalBatchUsage > 0 &&
                    ` · Used -${formatQty(item.totalBatchUsage)}`}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-base font-mono font-bold text-slate-950 tabular-nums">
                  {formatQty(item.closingStock)} {item.uom}
                </div>
                <div className="text-[11px] text-slate-500">New Closing</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Primary WhatsApp Share + Back to Home */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={onOpenWhatsApp}
          className="w-full min-h-[54px] px-5 rounded-2xl bg-[#15803D] hover:bg-[#166534] active:scale-[0.99] text-white text-base font-bold inline-flex items-center justify-center gap-2.5 transition-all cursor-pointer"
        >
          <MessageSquareShare className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Share on WhatsApp</span>
        </button>

        <button
          type="button"
          onClick={onBackHome}
          className="w-full min-h-[52px] px-5 rounded-2xl bg-white border border-slate-300 hover:bg-slate-50 active:scale-[0.99] text-slate-900 text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Home className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Back to Home</span>
        </button>
      </div>
    </div>
  );
}
