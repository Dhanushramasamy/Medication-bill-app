import type { ReactNode } from 'react';
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronRight } from 'lucide-react';
import { formatDisplayDate, getISTDateString } from '../lib/sheetSchema';

export function BackToSections({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="button-secondary hover:bg-slate-50">
      <ArrowLeft className="w-5 h-5" aria-hidden="true" />
      Back to sections
    </button>
  );
}

interface DateSelectorProps {
  date: string;
  isToday: boolean;
  onToday: () => void;
  onMissedDay: () => void;
  onDateChange: (date: string) => void;
  label?: string;
}

export function DateSelector({ date, isToday, onToday, onMissedDay, onDateChange, label = 'Choose date' }: DateSelectorProps) {
  return <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"><div className="flex items-center justify-between gap-2"><span className="text-base font-bold text-slate-700">Date</span><span className="text-base font-bold text-slate-950">{formatDisplayDate(date)}</span></div><div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl"><button type="button" role="radio" aria-checked={isToday} onClick={onToday} className={`min-h-[50px] px-3 rounded-lg text-base font-bold cursor-pointer ${isToday ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'}`}>Today</button><button type="button" role="radio" aria-checked={!isToday} onClick={onMissedDay} className={`min-h-[50px] px-3 rounded-lg text-base font-bold cursor-pointer ${!isToday ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'}`}>Missed day</button></div>{!isToday && <div className="pt-1 flex items-center gap-3"><Calendar className="w-5 h-5 text-slate-500" aria-hidden="true" /><input type="date" aria-label={label} max={getISTDateString(0)} value={date} onChange={event => onDateChange(event.target.value)} className="flex-1 min-h-[50px] px-3 rounded-xl bg-slate-50 border border-slate-300 text-base font-bold text-slate-950" /></div>}</section>;
}

export function EntryDateBanner({ date, onChange, className = '' }: { date: string; onChange: (date: string) => void; className?: string }) {
  return <div className={`bg-emerald-50 border-y border-emerald-200 ${className}`}><div className="max-w-xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3"><div className="min-w-0 flex-1"><div className="text-xs font-bold uppercase tracking-wide text-emerald-800">Entry date</div><div className="text-lg font-extrabold text-slate-950">{formatDisplayDate(date)}</div></div><label className="shrink-0 text-sm font-bold text-emerald-900">Change<input aria-label="Change entry date" type="date" value={date} onChange={event => onChange(event.target.value)} max={getISTDateString(0)} className="ml-2 min-h-[40px] rounded-lg border border-emerald-300 bg-white px-2 font-bold text-slate-950" /></label></div></div>;
}

export function FlowActionCard({ icon, title, description, onClick }: { icon: ReactNode; title: string; description: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="w-full min-h-[112px] p-5 bg-white hover:bg-slate-50 border border-slate-200 hover:border-[#15803D] rounded-2xl text-left flex items-center gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"><div className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">{icon}</div><div className="flex-1 min-w-0 space-y-1"><div className="text-xl font-extrabold text-slate-950 leading-snug">{title}</div><div className="text-base text-slate-700 leading-snug">{description}</div></div><ChevronRight className="w-6 h-6 text-slate-400 shrink-0" aria-hidden="true" /></button>;
}

export function BatchGroupCard({ label, isSelected, isDone = false, onClick }: { label: string; isSelected: boolean; isDone?: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={isSelected} onClick={onClick} className={`min-h-[84px] p-4 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between ${isSelected ? 'bg-emerald-50 border-[#15803D] ring-2 ring-[#15803D]/25' : 'bg-white border-slate-200 hover:border-slate-400'}`}><div className="flex items-center justify-between gap-2 w-full"><span className="text-xl font-extrabold font-mono text-slate-950">{label}</span><span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${isSelected ? 'bg-[#15803D] text-white' : 'border border-slate-300 bg-white'}`}>{isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}</span></div><div className="mt-2 text-xs">{isDone ? <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]"><CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> <span>Grinding Complete</span></span> : <span className="text-slate-500">{isSelected ? 'Selected for grind' : 'Tap to include'}</span>}</div></button>;
}
