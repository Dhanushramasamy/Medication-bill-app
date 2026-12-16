import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, Check, CheckCircle2, ChevronRight, CircleAlert, History, Pill, Wheat } from 'lucide-react';
import { BATCH_FIELDS, formatDisplayDate, formatQty, getISTDateString } from '../lib/sheetSchema';
import type { BatchGroupLabel } from '../types/inventory';

export const sections = {
  medication: { title: 'Medicines', icon: Pill, hint: 'Use or move stock' },
  materials: { title: 'Materials', icon: Wheat, hint: 'Feed and lorry loads' },
};
export type Section = keyof typeof sections;

export function SectionChooser({ onSelect }: { onSelect: (section: Section) => void }) {
  return <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-5 py-8">
    <div>
      <p className="mb-2 text-lg font-bold text-slate-600">NSR Poultry Farm</p>
      <h1 className="text-3xl font-extrabold">Choose a section</h1>
    </div>
    {(Object.keys(sections) as Section[]).map(key => {
      const { title, icon: Icon, hint } = sections[key];
      return <button type="button" key={key} data-section={key} onClick={() => onSelect(key)}
        className="flex min-h-36 w-full cursor-pointer items-center gap-3 rounded-3xl bg-[var(--accent)] p-4 text-left text-white shadow-sm active:scale-[.98] sm:gap-5 sm:p-6">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white text-[var(--accent)]"><Icon className="size-10" /></span>
        <span className="min-w-0 flex-1"><strong className="block text-2xl font-extrabold">{title}</strong>
          <span className="mt-1 block text-base leading-snug">{hint}</span>
        </span>
        <ChevronRight className="size-7 shrink-0" />
      </button>;
    })}
  </main>;
}

interface DateProps {
  date: string;
  onChange?: (date: string) => void;
  disabled?: boolean;
  hasDraft?: boolean;
  label?: string;
}

export function DateControl({ date, onChange, disabled, hasDraft, label = 'Change date' }: DateProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [next, setNext] = useState(date);
  const [today, setToday] = useState(() => getISTDateString());
  useEffect(() => {
    const check = () => setToday(getISTDateString());
    const timer = window.setInterval(check, 30000);
    window.addEventListener('focus', check);
    return () => { clearInterval(timer); window.removeEventListener('focus', check); };
  }, []);
  const past = date !== today;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(next) && next <= today && next !== date;
  const weekday = new Date(date + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  const Icon = past ? History : CalendarDays;
  const dateContent = <>
    <Icon className="size-7 shrink-0" />
    <span className="min-w-0 flex-1 text-left leading-tight" aria-live="polite">
      <span className="block font-bold">{past ? 'Past day' : 'Today'} · {weekday}</span>
      <strong className="block text-[1.35rem] font-extrabold tabular-nums leading-tight">{formatDisplayDate(date)}</strong>
    </span>
  </>;
  return <div className={past ? 'border-b-2 border-amber-500 bg-amber-100 text-amber-950' : 'border-b border-slate-200 bg-white text-slate-950'}>
    {onChange ? <button type="button" disabled={disabled} aria-label={label + ', ' + (past ? 'Past day' : 'Today') + ', ' + formatDisplayDate(date)}
      onClick={() => { setNext(date); dialog.current?.showModal(); }}
      className="mx-auto flex min-h-[76px] w-full max-w-xl cursor-pointer items-center gap-3 px-4 py-2 sm:px-6">
      {dateContent}
      <span className="flex min-h-12 items-center gap-1 rounded-xl border border-current bg-white px-3 font-bold">
        Change <ChevronRight className="size-4" />
      </span>
    </button> : <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3 sm:px-6">{dateContent}</div>}
    <dialog ref={dialog} aria-label={label} className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-white p-5 text-slate-950 shadow-xl backdrop:bg-slate-950/50">
      <form className="space-y-4" onSubmit={e => {
        e.preventDefault();
        if (!valid || disabled || next > getISTDateString()) return;
        dialog.current?.close();
        onChange?.(next);
      }}>
        <h2 className="text-2xl font-extrabold">{label}</h2>
        <div className="grid grid-cols-2 gap-2">
          {['Today', 'Yesterday'].map((text, i) => {
            const day = getISTDateString(-i);
            return <button key={text} type="button" aria-pressed={next === day} onClick={() => setNext(day)}
              className="button-secondary flex-col !gap-0 aria-pressed:!bg-slate-900 aria-pressed:!text-white">
              {text}<span className="text-sm">{formatDisplayDate(day).slice(0,6)}</span>
            </button>;
          })}
        </div>
        <label className="block font-bold">Choose date
          <input type="date" required value={next} max={today} onChange={e => setNext(e.target.value)} className="input min-w-0 text-xl" />
        </label>
        {next > today && <p role="alert" className="font-bold text-red-800">Choose today or an earlier day.</p>}
        {valid && hasDraft && <p role="alert" className="flex gap-2 rounded-xl bg-amber-100 p-3 font-bold text-amber-950">
          <CircleAlert className="shrink-0" />Changing the date clears what you just typed. Saved entries stay safe.
        </p>}
        <button className="button-primary w-full" disabled={!valid || disabled}>
          {valid && <Check />}{valid ? 'Use ' + formatDisplayDate(next) : 'Pick a day'}
        </button>
        <button type="button" onClick={() => dialog.current?.close()} className="button-secondary w-full">Cancel</button>
      </form>
    </dialog>
  </div>;
}

export function FlowActionCard({ icon, title, description, onClick }: { icon: ReactNode; title: string; description: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex min-h-24 w-full cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm active:scale-[.98] hover:border-[var(--accent)] sm:p-4">
    <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-[var(--tint)] text-[var(--accent)]">{icon}</span>
    <span className="min-w-0 flex-1">
      <strong className="block text-xl font-extrabold leading-tight text-slate-950">{title}</strong>
      <span className="mt-1 block text-base leading-tight text-slate-700">{description}</span>
    </span>
    <ChevronRight className="size-6 shrink-0 text-slate-600" />
  </button>;
}

interface GroupProps {
  selected: BatchGroupLabel[];
  completed: string[];
  onToggle: (label: BatchGroupLabel) => void;
  onToggleAll?: () => void;
  onNext: () => void;
}

export function GroupPicker({ selected, completed, onToggle, onToggleAll, onNext }: GroupProps) {
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div>
        <h1 className="text-2xl font-extrabold">Batch group</h1>
        <p className="text-slate-700">{onToggleAll ? 'Pick one or more sets.' : 'Pick one set.'}</p>
      </div>
      {onToggleAll && <button className="button-secondary" type="button" onClick={onToggleAll}>
        {selected.length === BATCH_FIELDS.length ? 'Clear all' : 'Select all'}
      </button>}
    </div>
    <div className="grid grid-cols-2 gap-3">
      {BATCH_FIELDS.map(({ label }) => {
        const checked = selected.includes(label);
        return <button key={label} type="button" aria-pressed={checked} onClick={() => onToggle(label)}
          className="flex min-h-20 cursor-pointer flex-col justify-center gap-1 rounded-2xl border-2 border-slate-200 bg-white p-3 text-left last:col-span-2 aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent)] aria-pressed:text-white">
          <span className="flex w-full items-center justify-between gap-1 text-xl font-extrabold">
            {label}
            <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-current">
              {checked && <Check className="size-4" strokeWidth={4} />}
            </span>
          </span>
          {completed.includes(label) && <span className="flex items-center gap-1 text-sm font-bold"><CheckCircle2 className="size-4" />Saved</span>}
        </button>;
      })}
    </div>
    <button type="button" className="button-primary w-full" disabled={!selected.length} onClick={onNext}>
      {selected.length === 0 ? 'Pick a set' : selected.length === 1 ? 'Next · ' + selected[0] : 'Next · ' + selected.length + ' sets'} <ArrowRight />
    </button>
  </div>;
}

export function entryCount(n: number, noun: string) {
  const plural = noun === 'entry' ? 'entries' : noun + 's';
  return `${n} ${n === 1 ? noun : plural}`;
}

export function DaySummary({ opening, closing, received, used, source, unit = '', children }: {
  opening: number; closing: number; received: number; used: number; source: string; unit?: string; children?: ReactNode;
}) {
  return <section className="space-y-3">
    <div className="grid grid-cols-2 gap-2">
      {([['Opening stock', opening], ['Closing stock', closing], [source, received], ['Used in sets', used]] as const).map(([label, value]) =>
        <div key={label} className="rounded-2xl border border-slate-200 bg-white p-3">
          <div className="font-bold text-slate-700">{label}</div>
          <div className="text-xl font-extrabold tabular-nums [overflow-wrap:anywhere]">{formatQty(value)}{unit}</div>
        </div>)}
    </div>
    {children}
  </section>;
}
