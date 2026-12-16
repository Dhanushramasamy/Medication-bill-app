import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, History, Layers, Loader2, Plus, RefreshCw, Save, Settings, Trash2, Truck } from 'lucide-react';
import { getISTDateString } from '../lib/sheetSchema';
import { BackToSections, BatchGroupCard, DateSelector, EntryDateBanner, FlowActionCard } from './SharedFlowUI';

type Material = { id: string; name: string; unit: 'kg'; is_active: boolean };
type Balance = Material & { received: number; used: number; balance: number };
type Data = { materials: Material[]; balance: Balance[]; loads: Array<{ id: string; load_date: string; lot_number: string | null; vehicle_number?: string | null }>; loadItems: Array<{ load_id: string; material_id: string; weight_kg: number }>; grinding: Array<{ id: string; grinding_date: string; batch_group: string; tons: number }>; grindingItems: Array<{ grinding_entry_id: string; material_id: string; kg_per_ton: number; total_kg: number }> };
type LoadLine = { materialId: string; weightKg: string };
type UseLine = { materialId: string; kgPerTon: string };
type View = 'home' | 'past' | 'manage' | 'load' | 'batchSelect' | 'batchEntry';

const groups = ['B1&B3', 'B2&B5', 'B4&B6', 'B8&B9', 'B7&B10', 'C1&C2', 'G1&G2'];
const today = () => getISTDateString(0);

export function MaterialsPage({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [view, setView] = useState<View>('home');
  const [date, setDate] = useState(today());
  const [lot, setLot] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [loadLines, setLoadLines] = useState<LoadLine[]>([{ materialId: '', weightKg: '' }]);
  const [group, setGroup] = useState(groups[0]);
  const [tons, setTons] = useState('');
  const [useLines, setUseLines] = useState<UseLine[]>([{ materialId: '', kgPerTon: '' }]);
  const [newMaterial, setNewMaterial] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function refresh(isManual = false) {
    if (isManual) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/materials', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load materials.');
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load materials.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  const materials = data?.materials ?? [];
  const tonsNumber = Number(tons) || 0;
  const totalStock = data?.balance.reduce((sum, item) => sum + item.balance, 0) ?? 0;
  const totalUse = useMemo(() => useLines.reduce((sum, line) => sum + (Number(line.kgPerTon) || 0) * tonsNumber, 0), [useLines, tonsNumber]);

  function updateLoad(index: number, key: keyof LoadLine, value: string) { setLoadLines(lines => lines.map((line, i) => i === index ? { ...line, [key]: value } : line)); }
  function updateUse(index: number, key: keyof UseLine, value: string) { setUseLines(lines => lines.map((line, i) => i === index ? { ...line, [key]: value } : line)); }

  async function save(path: string, body: unknown) {
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save.');
      await refresh();
      setMessage('Saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function addMaterial() {
    if (!newMaterial.trim()) return;
    await save('/api/materials/catalog', { name: newMaterial });
    setNewMaterial('');
  }

  function saveLoad() {
    const items = loadLines.filter(line => line.materialId && Number(line.weightKg) > 0).map(line => ({ materialId: line.materialId, weightKg: Number(line.weightKg) }));
    if (!lot.trim() || !vehicleNumber.trim() || !items.length) { setError('Enter lot number, vehicle number, and at least one material.'); return; }
    void save('/api/materials/loads', { loadDate: date, lotNumber: lot, vehicleNumber, items });
  }

  function saveUse() {
    const items = useLines.filter(line => line.materialId && Number(line.kgPerTon) > 0).map(line => ({ materialId: line.materialId, kgPerTon: Number(line.kgPerTon) }));
    if (tonsNumber <= 0 || !items.length) { setError('Enter tons and at least one material.'); return; }
    void save('/api/materials/grinding', { date, batchGroup: group, tons: tonsNumber, items });
  }

  const materialName = (id: string) => materials.find(item => item.id === id)?.name ?? 'Unknown material';
  const back = () => { setView(view === 'batchEntry' ? 'batchSelect' : 'home'); setError(''); setMessage(''); };
  const isToday = date === today();

  if (view === 'home') return <div className="space-y-6">
    <BackToSections onClick={onBack} />
    <DateSelector date={date} isToday={isToday} onToday={() => setDate(today())} onMissedDay={() => setDate(getISTDateString(-1))} onDateChange={setDate} label="Choose date" />
    <div className="flex items-center justify-between gap-3 px-1"><div className="text-base text-slate-700">{loading ? 'Loading material stock…' : <>Mill material stock: <span className="font-bold text-slate-950">{totalStock.toFixed(2)} kg</span></>}</div><button type="button" onClick={() => void refresh(true)} disabled={refreshing || loading} className="min-h-[44px] px-3 rounded-xl text-base font-bold text-slate-700 inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"><RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />Refresh</button></div>
    {error && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800 font-semibold">{error}</div>}
    <div className="space-y-1"><h1 className="text-3xl font-extrabold tracking-tight text-slate-950">What do you want to do?</h1><p className="text-base text-slate-700">Choose one option.</p></div>
    <div className="space-y-3.5"><FlowActionCard icon={<Layers className="w-7 h-7 text-[#15803D]" />} title="Batch group" description="Choose a group, then enter materials used." onClick={() => setView('batchSelect')} /><FlowActionCard icon={<Truck className="w-7 h-7 text-slate-800" />} title="Lorry stock" description="Add materials received from a lorry." onClick={() => setView('load')} /><FlowActionCard icon={<History className="w-7 h-7 text-[#15803D]" />} title="Previous data" description="See saved material data for an older date." onClick={() => setView('past')} /><FlowActionCard icon={<Settings className="w-7 h-7 text-slate-800" />} title="Manage materials" description="Add and manage material names." onClick={() => setView('manage')} /></div>
  </div>;

  return <div className="space-y-5"><button type="button" onClick={back} className="inline-flex items-center gap-2 text-base font-bold text-slate-700 cursor-pointer"><ArrowLeft className="w-5 h-5" /> {view === 'batchEntry' ? 'Back to batch groups' : 'Back to Materials'}</button>{view !== 'manage' && <EntryDateBanner date={date} onChange={setDate} className="-mx-4 sm:-mx-6" />}<div><h1 className="text-3xl font-extrabold text-slate-950">{view === 'past' ? 'Past data' : view === 'manage' ? 'Manage materials' : view === 'load' ? 'Lorry stock' : view === 'batchSelect' ? 'Batch group' : `Enter materials for ${group}`}</h1><p className="text-base text-slate-700 mt-1">{view === 'past' ? 'Choose a date to see what happened.' : view === 'manage' ? 'Add the material names used in the mill.' : view === 'load' ? 'Add materials received by lorry.' : view === 'batchSelect' ? 'Choose the connected houses first.' : 'Enter the material amount for one ton, then the app calculates the full batch.'}</p></div>{error && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800 font-semibold">{error}</div>}{message && <div className="rounded-xl bg-green-50 border border-green-200 p-3 text-green-800 font-semibold">{message}</div>}
    {view === 'manage' && <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4"><h2 className="text-xl font-extrabold">Material names</h2><div className="flex gap-2"><input value={newMaterial} onChange={event => setNewMaterial(event.target.value)} placeholder="Example: Maize" className="input flex-1" /><button onClick={() => void addMaterial()} disabled={busy} className="button-primary">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {busy ? 'Saving…' : 'Add'}</button></div><div className="divide-y">{materials.map(item => <div key={item.id} className="py-3 flex justify-between font-bold"><span>{item.name}<small className="block text-slate-500 font-normal">Unit: kg</small></span><span>Active</span></div>)}</div></section>}
    {view === 'past' && <section className="space-y-4"><section className="bg-white border rounded-2xl p-4 space-y-3"><h2 className="text-xl font-extrabold">Stock on {date}</h2>{data?.balance.map(item => <div key={item.id} className="flex justify-between border-b py-3"><span className="font-bold">{item.name}<small className="block text-slate-500 font-normal">Received {item.received} kg · Used {item.used} kg</small></span><strong>{item.balance} kg</strong></div>)}</section><section className="bg-white border rounded-2xl p-4 space-y-3"><h2 className="text-xl font-extrabold">Lorry loads on this date</h2>{(data?.loads.filter(load => load.load_date === date) ?? []).map(load => <div key={load.id} className="border-b py-3"><b>Lot: {load.lot_number || 'No lot number'}</b><div className="text-slate-600">Vehicle: {load.vehicle_number || 'Not entered'}</div>{data?.loadItems.filter(item => item.load_id === load.id).map(item => <div key={item.material_id}>{materialName(item.material_id)} — {item.weight_kg} kg</div>)}</div>)}{!(data?.loads.some(load => load.load_date === date)) && <p className="text-slate-600">No lorry load on this date.</p>}</section><section className="bg-white border rounded-2xl p-4 space-y-3"><h2 className="text-xl font-extrabold">Batch use on this date</h2>{(data?.grinding.filter(entry => entry.grinding_date === date) ?? []).map(entry => <div key={entry.id} className="border-b py-3"><b>{entry.batch_group} · {entry.tons} tons</b>{data?.grindingItems.filter(item => item.grinding_entry_id === entry.id).map(item => <div key={item.material_id}>{materialName(item.material_id)} — {item.total_kg} kg</div>)}</div>)}{!(data?.grinding.some(entry => entry.grinding_date === date)) && <p className="text-slate-600">No batch use on this date.</p>}</section></section>}
    {view === 'load' && <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4"><label>Lot number<input value={lot} onChange={event => setLot(event.target.value)} placeholder="Example: Lot 12" className="input" /></label><label>Vehicle number<input value={vehicleNumber} onChange={event => setVehicleNumber(event.target.value)} placeholder="Example: TN 38 AB 1234" className="input" /></label>{loadLines.map((line, index) => <div className="grid grid-cols-[1fr_7rem_auto] gap-2 items-end" key={index}><label>Material<select value={line.materialId} onChange={event => updateLoad(index, 'materialId', event.target.value)} className="input"><option value="">Choose</option>{materials.map(material => <option key={material.id} value={material.id}>{material.name}</option>)}</select></label><label>Weight kg<input type="number" min="0" value={line.weightKg} onChange={event => updateLoad(index, 'weightKg', event.target.value)} className="input" /></label><button onClick={() => setLoadLines(lines => lines.filter((_, itemIndex) => itemIndex !== index))} className="p-3 text-red-700 cursor-pointer" aria-label="Remove"><Trash2 className="w-5 h-5" /></button></div>)}<button onClick={() => setLoadLines(lines => [...lines, { materialId: '', weightKg: '' }])} className="button-secondary"><Plus className="w-4 h-4" /> Add another material</button><button onClick={saveLoad} disabled={busy} className="button-primary w-full">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} {busy ? 'Saving…' : 'Save lorry stock'}</button></section>}
    {view === 'batchSelect' && <section className="grid grid-cols-2 gap-3">{groups.map((item, index) => <div key={item} className={index === groups.length - 1 && groups.length % 2 === 1 ? "col-span-2" : ""}><BatchGroupCard label={item} isSelected={group === item} onClick={() => { setGroup(item); setView("batchEntry"); }} /></div>)}</section>}
    {view === 'batchEntry' && <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-5"><div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3"><div className="text-sm text-emerald-800 font-bold">Selected batch group</div><div className="text-2xl font-extrabold text-slate-950">{group}</div></div><label>Total tons made<input type="number" min="0" value={tons} onChange={event => setTons(event.target.value)} placeholder="Example: 10" className="input" /><span className="block mt-1 text-sm text-slate-600">Example: if you made 10 tons, the app multiplies each kg-per-ton value by 10.</span></label><div className="border-t border-slate-200 pt-4 space-y-4"><div><h2 className="text-xl font-extrabold">Materials used</h2><p className="text-sm text-slate-600 mt-1">Enter the kg used for one ton of feed.</p></div>{useLines.map((line, index) => <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 grid grid-cols-[1fr_7rem_auto] gap-2 items-end" key={index}><label>Material<select value={line.materialId} onChange={event => updateUse(index, 'materialId', event.target.value)} className="input"><option value="">Choose</option>{materials.map(material => <option key={material.id} value={material.id}>{material.name}</option>)}</select></label><label>Kg per ton<input type="number" min="0" step="0.01" value={line.kgPerTon} onChange={event => updateUse(index, 'kgPerTon', event.target.value)} className="input" /></label><button type="button" onClick={() => setUseLines(lines => lines.filter((_, itemIndex) => itemIndex !== index))} className="p-3 text-red-700 cursor-pointer" aria-label="Remove material"><Trash2 className="w-5 h-5" /></button><div className="col-span-3 text-sm text-slate-600">Total for this batch: <strong>{((Number(line.kgPerTon) || 0) * tonsNumber).toFixed(2)} kg</strong></div></div>)}<button type="button" onClick={() => setUseLines(lines => [...lines, { materialId: '', kgPerTon: '' }])} className="button-secondary"><Plus className="w-4 h-4" /> Add another material</button></div><div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 font-bold">Total materials used: {totalUse.toFixed(2)} kg</div><button type="button" onClick={saveUse} disabled={busy} className="button-primary w-full">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} {busy ? 'Saving…' : 'Save batch entry'}</button></section>}
  </div>;
}

