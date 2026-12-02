import { ArrowLeft, Calendar, Edit3, History } from 'lucide-react';
import { useState } from 'react';
import { BATCH_FIELDS, formatDisplayDate, formatQty, getISTDateString, parseDecimalInput, sanitizeDecimalString } from '../lib/sheetSchema';
import type { BatchKey, MedicineSubmissionItem, SubmissionRecord } from '../types/inventory';

interface PreviousDataViewProps {
  submissions: SubmissionRecord[];
  onBack: () => void;
  onEdit: (submission: SubmissionRecord) => void;
  onSaveInline: (submission: SubmissionRecord, itemIndex: number, item: MedicineSubmissionItem) => void;
}

export function PreviousDataView({ submissions, onBack, onEdit, onSaveInline }: PreviousDataViewProps) {
  const today = getISTDateString(0);
  const [date, setDate] = useState(submissions[0]?.entryDate ?? today);
  const entries = submissions.filter((item) => item.entryDate === date);
  const rows = entries.flatMap((submission) =>
    submission.items.map((item, itemIndex) => ({ submission, item, itemIndex }))
  );
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<MedicineSubmissionItem | null>(null);

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="min-h-[46px] px-3 rounded-xl text-base font-bold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-2 cursor-pointer">
        <ArrowLeft className="w-5 h-5" aria-hidden="true" /> Back to home
      </button>
      <div className="space-y-1">
        <div className="flex items-center gap-2"><History className="w-6 h-6 text-[#15803D]" aria-hidden="true" /><h1 className="text-3xl font-extrabold text-slate-950">Previous data</h1></div>
        <p className="text-base text-slate-700">Choose a date to see old stock details.</p>
      </div>
      <label className="bg-white border border-slate-300 rounded-2xl p-4 flex items-center gap-3 text-base font-bold text-slate-800">
        <Calendar className="w-5 h-5 text-[#15803D]" aria-hidden="true" />
        <span>Choose date</span>
        <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className="ml-auto min-h-[46px] rounded-xl border border-slate-300 px-3 text-base font-bold" />
      </label>
      {entries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-base text-slate-700">No data for {formatDisplayDate(date)}.</div>
      ) : <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-extrabold text-slate-950">{formatDisplayDate(date)}</h2><p className="text-sm text-slate-700">All medicines for this date ({rows.length})</p></div></div>
        <div className="overflow-x-auto rounded-xl border border-slate-300"><table className="w-full min-w-[760px] text-base"><thead className="bg-slate-100"><tr><th className="px-3 py-3 text-left">Medicine</th><th className="px-3 py-3 text-right">Start</th><th className="px-3 py-3 text-right">Godown</th><th className="px-3 py-3 text-right">Used</th><th className="px-3 py-3 text-right">Balance</th><th className="px-3 py-3 text-center">Change</th></tr></thead><tbody className="divide-y divide-slate-200">{rows.map(({ submission, item, itemIndex }, index) => { const key = `${submission.id}-${itemIndex}`; const isEditing = editingKey === key && draft; const fromGodown = Math.max(0, draft?.fromGodown ?? 0); const toGodown = Math.max(0, -(draft?.fromGodown ?? 0)); return <><tr key={key}><td className="px-3 py-3 font-bold">{item.medicineName}</td><td className="px-3 py-3 text-right">{formatQty(item.effectiveOpening)} {item.uom}</td><td className="px-3 py-3 text-right">{formatQty(item.fromGodown)} {item.uom}</td><td className="px-3 py-3 text-right">{formatQty(item.totalBatchUsage)} {item.uom}</td><td className="px-3 py-3 text-right font-extrabold">{formatQty(item.closingStock)} {item.uom}</td><td className="px-3 py-2 text-center"><button type="button" onClick={() => { setEditingKey(key); setDraft(JSON.parse(JSON.stringify(item))); }} className="min-h-[40px] px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[#166534] text-sm font-bold inline-flex items-center gap-1 cursor-pointer"><Edit3 className="w-4 h-4" aria-hidden="true" /> Edit</button></td></tr>{isEditing && <tr key={`${key}-edit`}><td colSpan={6} className="bg-emerald-50 p-4"><div className="grid grid-cols-2 sm:grid-cols-4 gap-3"><label className="text-sm font-bold">Start<input value={String(draft.effectiveOpening)} onChange={(e) => setDraft({ ...draft, effectiveOpening: parseDecimalInput(e.target.value), openingOverride: parseDecimalInput(e.target.value) })} className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2" /></label><label className="text-sm font-bold">From Godown<input value={String(fromGodown)} onChange={(e) => setDraft({ ...draft, fromGodown: parseDecimalInput(sanitizeDecimalString(e.target.value)) })} className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2" /></label><label className="text-sm font-bold">To Godown<input value={String(toGodown)} onChange={(e) => setDraft({ ...draft, fromGodown: -parseDecimalInput(sanitizeDecimalString(e.target.value)) })} className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2" /></label>{BATCH_FIELDS.map((field) => <label key={field.key} className="text-sm font-bold">{field.label}<input value={String(draft.batches[field.key] ?? '')} onChange={(e) => setDraft({ ...draft, batches: { ...draft.batches, [field.key]: parseDecimalInput(sanitizeDecimalString(e.target.value)) } })} className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-2" /></label>)}</div><p className="mt-3 text-sm font-semibold text-slate-700">Godown change = From Godown minus To Godown</p><div className="flex gap-2 mt-4"><button type="button" onClick={() => { onSaveInline(submission, itemIndex, draft); setEditingKey(null); setDraft(null); }} className="min-h-[46px] px-4 rounded-xl bg-[#15803D] text-white font-bold cursor-pointer">Save change</button><button type="button" onClick={() => { setEditingKey(null); setDraft(null); }} className="min-h-[46px] px-4 rounded-xl bg-white border border-slate-300 font-bold cursor-pointer">Cancel</button></div></td></tr>}</>; })}</tbody></table></div>
      </section>}
    </div>
  );
}
