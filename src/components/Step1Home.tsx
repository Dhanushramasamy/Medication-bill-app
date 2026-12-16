import { ArrowLeftRight, History, Layers, RefreshCw, Settings } from 'lucide-react';
import { formatQty } from '../lib/sheetSchema';
import type { EntryType, KpiSummary } from '../types/inventory';
import { DateSelector, FlowActionCard } from './SharedFlowUI';

export type WizardFlowId = 'set' | 'medicine' | 'godown' | 'manageMedicines' | 'materials';

interface Step1HomeProps { entryType: EntryType; entryDate: string; kpis: KpiSummary | null; loadingStock: boolean; refreshingStock: boolean; completedSetsCount: number; onChangeDateMode: (mode: 'today' | 'past') => void; onChangeEntryDate: (date: string) => void; onRefreshStock: () => void; onSelectFlow: (flow: WizardFlowId) => void; onOpenPreviousData: () => void; }

export function Step1Home({ entryType, entryDate, kpis, loadingStock, refreshingStock, completedSetsCount, onChangeDateMode, onChangeEntryDate, onRefreshStock, onSelectFlow, onOpenPreviousData }: Step1HomeProps) {
  const isToday = entryType === "Today's Entry";
  return <div className="space-y-6">
    <DateSelector date={entryDate} isToday={isToday} onToday={() => onChangeDateMode('today')} onMissedDay={() => onChangeDateMode('past')} onDateChange={onChangeEntryDate} label="Choose date" />
    <div className="flex items-center justify-between gap-3 px-1"><div className="text-base text-slate-700">{loadingStock ? 'Loading stock…' : kpis ? <>Mill stock: <span className="font-bold text-slate-950">{formatQty(kpis.totalClosingStock)}</span>{completedSetsCount > 0 && <span className="text-[#15803D] font-bold"> · {completedSetsCount} group done</span>}</> : 'Ready'}</div><button type="button" onClick={onRefreshStock} disabled={refreshingStock || loadingStock} className="min-h-[44px] px-3 rounded-xl text-base font-bold text-slate-700 inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"><RefreshCw className={`w-4 h-4 ${refreshingStock ? 'animate-spin' : ''}`} aria-hidden="true" />Refresh</button></div>
    <div className="space-y-1"><h1 className="text-3xl font-extrabold tracking-tight text-slate-950">What do you want to do?</h1><p className="text-base text-slate-700">Choose one option.</p></div>
    <div className="space-y-3.5"><FlowActionCard icon={<Layers className="w-7 h-7 text-[#15803D]" aria-hidden="true" />} title="Batch group" description="Enter medicines used after grinding." onClick={() => onSelectFlow('set')} /><FlowActionCard icon={<ArrowLeftRight className="w-7 h-7 text-slate-800" aria-hidden="true" />} title="Godown stock" description="Add stock from Godown or send stock back." onClick={() => onSelectFlow('godown')} /><FlowActionCard icon={<History className="w-7 h-7 text-[#15803D]" aria-hidden="true" />} title="Previous data" description="See saved data for an older date." onClick={onOpenPreviousData} /><FlowActionCard icon={<Settings className="w-7 h-7 text-slate-800" aria-hidden="true" />} title="Manage medicines" description="Add, edit, or remove medicines." onClick={() => onSelectFlow('manageMedicines')} /></div>
  </div>;
}
