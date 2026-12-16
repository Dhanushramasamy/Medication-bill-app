import { useEffect, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Home, Loader2, Plus, Trash2 } from 'lucide-react';
import { formatQty, getISTDateString, sanitizeDecimalString } from '../lib/sheetSchema';
import type { BatchGroupLabel } from '../types/inventory';
import { CatalogManager } from './CatalogManager';
import { MedicineCombobox } from './MedicineCombobox';
import { DaySummary, GroupPicker, entryCount } from './SharedFlowUI';
import { Step1Home } from './Step1Home';
import { WizardShell } from './WizardShell';


type Material = { id: string; name: string; unit: 'kg'; is_active: boolean };
type Balance = Material & { received: number; used: number; balance: number };
type Data = {
  materials: Material[];
  balance: Balance[];
  loads: Array<{ id: string; load_date: string; lot_number: string; vehicle_number?: string | null }>;
  loadItems: Array<{ load_id: string; material_id: string; weight_kg: number }>;
  grinding: Array<{ id: string; grinding_date: string; batch_group: string; tons: number }>;
  grindingItems: Array<{ grinding_entry_id: string; material_id: string; kg_per_ton: number; total_kg: number }>;
};
type View = 'home' | 'past' | 'manage' | 'load' | 'batchSelect' | 'batchEntry' | 'review' | 'saved';
const emptyLine = () => ({ materialId: '', quantity: '' });

export function MaterialsPage({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [view, setView] = useState<View>('home');
  const [date, setDate] = useState(() => getISTDateString());
  const [lot, setLot] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [group, setGroup] = useState<BatchGroupLabel | null>(null);
  const [tons, setTons] = useState('');
  const [lines, setLines] = useState([emptyLine()]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  async function refresh(manual = false) {
    if (manual) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/materials', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load materials.');
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load materials.');
      if (view === 'manage') setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }
  useEffect(() => { void refresh(); }, []);

  function go(next: View) {
    if (next === 'home' || next === 'batchSelect') {
      setLines([emptyLine()]);
      setGroup(null);
      setLot('');
      setVehicle('');
      setTons('');
    }
    setError('');
    setView(next);
    window.scrollTo(0, 0);
  }

  function back() {
    if (view === 'home') return onBack();
    if (view === 'review') return go(group ? 'batchEntry' : 'load');
    go(view === 'batchEntry' ? 'batchSelect' : 'home');
  }

  const materials = data?.materials ?? [];
  const balances = new Map(data?.balance.map(item => [item.id, item]));
  const stock = data?.balance.reduce((sum, item) => sum + item.balance, 0) ?? 0;
  const choices = materials.map(m => ({ name: m.name, uom: m.unit, closingStock: balances.get(m.id)?.balance ?? 0 }));
  const usedNames = new Set(lines.map(line => balances.get(line.materialId)?.name ?? ''));
  const multiplier = group ? Number(tons) || 0 : 1;
  const total = lines.reduce((sum, line) => sum + Number(line.quantity || 0) * multiplier, 0);
  const hasDraft = !!(lot || vehicle || tons || lines.some(line => line.materialId || line.quantity));
  const ready = (group ? multiplier > 0 : !!(lot.trim() && vehicle.trim())) &&
    lines.every(line => line.materialId && Number(line.quantity) > 0);
  const done = data?.grinding.filter(item => item.grinding_date === date).map(item => item.batch_group) ?? [];
  const isEntry = view === 'batchEntry' || view === 'load';
  const caption = group ? `${group} · ${tons} tons` : `Lorry · ${vehicle} · Lot ${lot}`;

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    const body = group
      ? { date, batchGroup: group, tons: multiplier, items: lines.map(line => ({ materialId: line.materialId, kgPerTon: Number(line.quantity) })) }
      : { loadDate: date, lotNumber: lot, vehicleNumber: vehicle, items: lines.map(line => ({ materialId: line.materialId, weightKg: Number(line.quantity) })) };
    try {
      const response = await fetch(group ? '/api/materials/grinding' : '/api/materials/loads', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save.');
      setData(result);
      go('saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return <WizardShell section="materials" onBack={back} busy={busy}
    backLabel={view === 'home' ? 'Back to sections' : view === 'batchEntry' ? 'Back to batch groups' : view === 'review' ? 'Back' : 'Back to home'}
    entryDate={view === 'manage' ? undefined : date}
    onChangeEntryDate={view === 'saved' ? undefined : next => {
      if (hasDraft) go('home');
      setDate(next);
      window.scrollTo(0, 0);
    }} hasDraft={hasDraft}>
    <div className="space-y-5">
      {error && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800 font-semibold">
        {error}
        {!data && <button type="button" className="button-secondary ml-2" onClick={() => void refresh()}>Try again</button>}
      </div>}
      {view === 'home' && <Step1Home section="materials" stock={data ? formatQty(stock) + ' kg' : '—'}
        loading={loading} refreshing={refreshing} onRefresh={() => void refresh(true)}
        onBatch={() => go('batchSelect')} onStock={() => go('load')} onPast={() => go('past')} onManage={() => go('manage')} />}
      {view !== 'home' && (loading || refreshing) && <p role="status" className="flex gap-2 font-bold"><Loader2 className="animate-spin" />Loading materials…</p>}
      {view === 'manage' && <>
        <div>
          <h1 className="text-2xl font-extrabold">Manage materials</h1>
          <p className="mt-1 text-slate-700">Add, edit, or remove materials for future entries.</p>
        </div>
        {data && !refreshing && <CatalogManager kind="material" items={materials.map(item => ({ ...item, uom: item.unit }))} onRefresh={refresh} />}
      </>}
      {view === 'past' && data && <MaterialHistory data={data} date={date} onAdd={() => go('batchSelect')} />}
      {view === 'batchSelect' && <GroupPicker selected={group ? [group] : []} completed={done}
        onToggle={next => setGroup(next)} onNext={() => go('batchEntry')} />}
      {isEntry && data && <>
        <div>
          <h1 className="text-2xl font-extrabold">{group ? 'Materials for ' + group : 'Lorry stock'}</h1>
          <p className="text-slate-700">{group ? 'Enter the kg used for one ton.' : 'Add materials received by lorry.'}</p>
        </div>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          {group ? <label className="block font-bold">Total tons made
            <input inputMode="decimal" value={tons} onChange={e => setTons(sanitizeDecimalString(e.target.value))} placeholder="0" className="input" />
          </label> : <>
            <label className="block font-bold">Lot number<input value={lot} onChange={e => setLot(e.target.value)} className="input" /></label>
            <label className="block font-bold">Vehicle number<input value={vehicle} onChange={e => setVehicle(e.target.value)} className="input" /></label>
          </>}
        </section>
        {lines.map((line, index) => {
          const update = (patch: Partial<typeof line>) => setLines(prev => prev.map((row, i) => i === index ? { ...row, ...patch } : row));
          const item = balances.get(line.materialId);
          return <section key={index} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-700">Material {String(index + 1).padStart(2, '0')}</span>
              {lines.length > 1 && <button type="button" aria-label="Remove material" onClick={() => setLines(prev => prev.filter((_, i) => i !== index))}
                className="grid size-12 place-items-center rounded-xl bg-red-50 text-red-800"><Trash2 className="size-5" /></button>}
            </div>
            <MedicineCombobox kind="material" id={'material-' + index} value={item?.name ?? ''} stocks={choices}
              usedMedicineNames={usedNames} onChange={name => update({ materialId: materials.find(m => m.name === name)?.id ?? '' })} />
            {item && <>
              <div className="flex flex-wrap justify-between gap-2">In the mill now <strong>{formatQty(item.balance)} kg</strong></div>
              <label className="block font-bold">{group ? 'Kg per ton' : 'Weight (kg)'}
                <input inputMode="decimal" placeholder="0.00" value={line.quantity} onChange={e => update({ quantity: sanitizeDecimalString(e.target.value) })} className="input" />
              </label>
              {group && <p className="rounded-xl bg-[var(--tint)] p-3 font-bold text-[var(--accent)]">
                {formatQty(Number(line.quantity || 0))} kg × {multiplier} = {formatQty(Number(line.quantity || 0) * multiplier)} kg
              </p>}
            </>}
          </section>;
        })}
        <button type="button" className="button-secondary w-full" onClick={() => setLines(prev => [...prev, emptyLine()])}><Plus />Add another material</button>
        <p className="text-xl font-extrabold">Total · {formatQty(total)} kg</p>
        <button type="button" className="button-primary w-full" disabled={!ready} onClick={() => go('review')}>Check entry <ArrowRight /></button>
      </>}
      {(view === 'review' || view === 'saved') && <>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold">{view === 'saved' ? <><CheckCircle2 className="text-emerald-700" />Saved</> : 'Check entry'}</h1>
          <p className="mt-1 text-lg font-bold [overflow-wrap:anywhere]">{caption}</p>
        </div>
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {lines.map((line, i) => <li key={i} className="flex flex-wrap justify-between gap-2 p-4 text-lg">
            <strong>{balances.get(line.materialId)?.name}</strong>
            <span>{group ? '−' : '+'}{formatQty(Number(line.quantity) * multiplier)} kg</span>
          </li>)}
          <li className="p-4 text-xl font-bold">Total · {formatQty(total)} kg</li>
        </ul>
        {view === 'review' ? <button type="button" className="button-primary w-full" disabled={busy} onClick={() => void save()}>
          {busy ? <><Loader2 className="animate-spin" />Saving…</> : <><Check />Save entry</>}
        </button> : <button type="button" className="button-secondary w-full" onClick={() => go('home')}><Home />Back to home</button>}
      </>}
    </div>
  </WizardShell>;
}

function MaterialHistory({ data, date, onAdd }: { data: Data; date: string; onAdd: () => void }) {
  const loads = new Map(data.loads.map(row => [row.id, row.load_date]));
  const batches = new Map(data.grinding.map(row => [row.id, row.grinding_date]));
  const stock = new Map(data.balance.map(row => [row.id, { name: row.name, opening: 0, received: 0, used: 0 }]));
  for (const line of data.loadItems) {
    const day = loads.get(line.load_id), row = stock.get(line.material_id);
    if (!day || !row) continue;
    if (day < date) row.opening += Number(line.weight_kg);
    if (day === date) row.received += Number(line.weight_kg);
  }
  for (const line of data.grindingItems) {
    const day = batches.get(line.grinding_entry_id), row = stock.get(line.material_id);
    if (!day || !row) continue;
    if (day < date) row.opening -= Number(line.total_kg);
    if (day === date) row.used += Number(line.total_kg);
  }
  const rows = Array.from(stock.values());
  const sum = (key: 'opening' | 'received' | 'used') => rows.reduce((a, row) => a + row[key], 0);
  const opening = sum('opening'), received = sum('received'), used = sum('used');
  const activities = [
    ...data.grinding.filter(row => row.grinding_date === date).map(batch => ({
      id: batch.id, title: 'Set ' + batch.batch_group, detail: batch.tons + ' tons', color: '#174ba3',
      items: data.grindingItems.filter(line => line.grinding_entry_id === batch.id).map(line => ({ id: line.material_id, kg: line.total_kg })),
    })),
    ...data.loads.filter(row => row.load_date === date).map(load => ({
      id: load.id, title: load.vehicle_number ? 'Lorry · ' + load.vehicle_number : 'Lorry', detail: 'Lot ' + load.lot_number, color: '#06634e',
      items: data.loadItems.filter(line => line.load_id === load.id).map(line => ({ id: line.material_id, kg: line.weight_kg })),
    })),
  ];
  return <>
    <h1 className="text-2xl font-extrabold">Previous data</h1>
    <DaySummary opening={opening} closing={opening + received - used} received={received} used={used} source="From lorry" unit=" kg">
      <p className="font-bold text-slate-700">{entryCount(activities.length, 'entry')} · {entryCount(rows.filter(row => row.received || row.used).length, 'material')}</p>
    </DaySummary>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-extrabold">Entries for this date</h2>
      <button type="button" onClick={onAdd} className="button-primary"><Plus className="size-5" />Add set</button>
    </div>
    {!activities.length && <p>No entries were saved for this date.</p>}
    {activities.map(activity => <section key={activity.id} className="rounded-2xl border-2 bg-white" style={{ borderColor: activity.color }}>
      <h3 className="sticky top-[calc(142px+env(safe-area-inset-top))] flex flex-wrap items-center justify-between gap-2 rounded-t-xl px-4 py-2 text-xl font-extrabold text-white" style={{ backgroundColor: activity.color }}>
        {activity.title}<span className="text-base">{activity.detail}</span>
      </h3>
      {activity.items.map((item, i) => <div key={i} className="flex flex-wrap justify-between gap-2 border-b border-slate-200 p-3 text-xl font-extrabold">
        <strong>{stock.get(item.id)?.name}</strong><span>{formatQty(Number(item.kg))} kg</span>
      </div>)}
    </section>)}
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-xl font-extrabold">Stock left</h2>
      {rows.map(row => <div key={row.name} className="mt-3 border-t border-slate-200 pt-3">
        <div className="flex flex-wrap justify-between gap-2 text-lg"><strong>{row.name}</strong><strong>{formatQty(row.opening + row.received - row.used)} kg</strong></div>
        <p className="text-slate-700">Start {formatQty(row.opening)} · In {formatQty(row.received)} · Used {formatQty(row.used)} kg</p>
      </div>)}
    </section>
  </>;
}
