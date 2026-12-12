import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';

type Material = { id: string; name: string; unit: 'kg'; is_active: boolean };
type Balance = Material & { received: number; used: number; balance: number };
type Data = { materials: Material[]; balance: Balance[]; loads: Array<{ id: string; load_date: string; lot_number: string | null }>; grinding: Array<{ id: string; grinding_date: string; batch_group: string; tons: number }> };
type LoadLine = { materialId: string; weightKg: string };
type UseLine = { materialId: string; kgPerTon: string };
const groups = ['B1&B3', 'B2&B5', 'B4&B6', 'B8&B9', 'B7&B10', 'C1&C2', 'G1&G2'];
const today = () => new Date().toISOString().slice(0, 10);

export function MaterialsPage({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<'stock' | 'load' | 'use'>('stock');
  const [date, setDate] = useState(today());
  const [lot, setLot] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [loadLines, setLoadLines] = useState<LoadLine[]>([{ materialId: '', weightKg: '' }]);
  const [group, setGroup] = useState(groups[0]);
  const [tons, setTons] = useState('');
  const [useLines, setUseLines] = useState<UseLine[]>([{ materialId: '', kgPerTon: '' }]);
  const [newMaterial, setNewMaterial] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function refresh() {
    setError('');
    const response = await fetch('/api/materials');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load materials.');
    setData(result);
  }
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, []);
  const materials = data?.materials ?? [];
  const tonsNumber = Number(tons) || 0;
  const totalUse = useMemo(() => useLines.reduce((sum, line) => sum + (Number(line.kgPerTon) || 0) * tonsNumber, 0), [useLines, tonsNumber]);

  function updateLoad(index: number, key: keyof LoadLine, value: string) { setLoadLines(lines => lines.map((line, i) => i === index ? { ...line, [key]: value } : line)); }
  function updateUse(index: number, key: keyof UseLine, value: string) { setUseLines(lines => lines.map((line, i) => i === index ? { ...line, [key]: value } : line)); }
  async function save(path: string, body: unknown) {
    setBusy(true); setError(''); setMessage('');
    try { const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not save.'); setData(result); setMessage('Saved.'); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); } finally { setBusy(false); }
  }
  async function addMaterial() { if (!newMaterial.trim()) return; setBusy(true); setError(''); try { await save('/api/materials/catalog', { name: newMaterial }); setNewMaterial(''); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not add material.'); } finally { setBusy(false); } }
  function saveLoad() { const items = loadLines.filter(x => x.materialId && Number(x.weightKg) > 0).map(x => ({ materialId: x.materialId, weightKg: Number(x.weightKg) })); if (!lot.trim() || !vehicleNumber.trim() || !items.length) { setError('Enter lot number, vehicle number, and at least one material.'); return; } void save('/api/materials/loads', { loadDate: date, lotNumber: lot, vehicleNumber, items }); }
  function saveUse() { const items = useLines.filter(x => x.materialId && Number(x.kgPerTon) > 0).map(x => ({ materialId: x.materialId, kgPerTon: Number(x.kgPerTon) })); if (tonsNumber <= 0 || !items.length) { setError('Enter tons and at least one material.'); return; } void save('/api/materials/grinding', { date, batchGroup: group, tons: tonsNumber, items }); }

  return <div className="space-y-5">
    <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-base font-bold text-slate-700 cursor-pointer"><ArrowLeft className="w-5 h-5" /> Back to home</button>
    <div><h1 className="text-3xl font-extrabold text-slate-950">Materials stock</h1><p className="text-base text-slate-700 mt-1">Record lorry loads and materials used for grinding.</p></div>
    <div className="grid grid-cols-3 gap-2"><button onClick={() => setTab('stock')} className={`min-h-12 rounded-xl font-bold ${tab === 'stock' ? 'bg-[#15803D] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>Stock</button><button onClick={() => setTab('load')} className={`min-h-12 rounded-xl font-bold ${tab === 'load' ? 'bg-[#15803D] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>Lorry load</button><button onClick={() => setTab('use')} className={`min-h-12 rounded-xl font-bold ${tab === 'use' ? 'bg-[#15803D] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>Grinding use</button></div>
    {error && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800 font-semibold">{error}</div>}{message && <div className="rounded-xl bg-green-50 border border-green-200 p-3 text-green-800 font-semibold">{message}</div>}
    {tab === 'stock' && <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4"><div className="flex justify-between items-center"><h2 className="text-xl font-extrabold">Mill stock now</h2><button onClick={() => void refresh()} className="p-2 cursor-pointer" aria-label="Refresh"><RefreshCw className="w-5 h-5" /></button></div>{!data ? <p>Loading…</p> : data.balance.length ? <div className="space-y-2">{data.balance.map(item => <div key={item.id} className="flex justify-between gap-3 border-b border-slate-100 py-3"><span className="font-bold">{item.name}<small className="block text-slate-500 font-normal">Received {item.received} kg · Used {item.used} kg</small></span><strong className="text-lg">{item.balance} kg</strong></div>)}</div> : <p>No materials yet. Add your first material below.</p>}<div className="border-t pt-4"><h3 className="font-extrabold mb-2">Add material name</h3><div className="flex gap-2"><input value={newMaterial} onChange={e => setNewMaterial(e.target.value)} placeholder="Example: Maize" className="input flex-1" /><button onClick={() => void addMaterial()} disabled={busy} className="button-primary"><Plus className="w-4 h-4" /> Add</button></div></div></section>}
    {tab === 'load' && <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4"><h2 className="text-xl font-extrabold">New lorry load</h2><label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} className="input" /></label><label>Lot number<input value={lot} onChange={e => setLot(e.target.value)} placeholder="Example: Lot 12" className="input" /></label><label>Vehicle number<input value={vehicleNumber} onChange={e => setVehicleNumber(e.target.value)} placeholder="Example: TN 38 AB 1234" className="input" /></label>{loadLines.map((line, i) => <div className="grid grid-cols-[1fr_7rem_auto] gap-2 items-end" key={i}><label>Material<select value={line.materialId} onChange={e => updateLoad(i, 'materialId', e.target.value)} className="input"><option value="">Choose</option>{materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Weight kg<input type="number" min="0" value={line.weightKg} onChange={e => updateLoad(i, 'weightKg', e.target.value)} className="input" /></label><button onClick={() => setLoadLines(lines => lines.filter((_, j) => j !== i))} className="p-3 text-red-700 cursor-pointer" aria-label="Remove"><Trash2 className="w-5 h-5" /></button></div>)}<button onClick={() => setLoadLines(lines => [...lines, { materialId: '', weightKg: '' }])} className="button-secondary"><Plus className="w-4 h-4" /> Add another material</button><button onClick={saveLoad} disabled={busy} className="button-primary w-full"><Save className="w-4 h-4" /> Save load</button></section>}
    {tab === 'use' && <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4"><h2 className="text-xl font-extrabold">Materials used for grinding</h2><label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} className="input" /></label><label>Batch group<select value={group} onChange={e => setGroup(e.target.value)} className="input">{groups.map(g => <option key={g}>{g}</option>)}</select></label><label>Total tons made<input type="number" min="0" value={tons} onChange={e => setTons(e.target.value)} placeholder="Example: 10" className="input" /></label>{useLines.map((line, i) => <div className="grid grid-cols-[1fr_7rem_auto] gap-2 items-end" key={i}><label>Material<select value={line.materialId} onChange={e => updateUse(i, 'materialId', e.target.value)} className="input"><option value="">Choose</option>{materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>kg per ton<input type="number" min="0" value={line.kgPerTon} onChange={e => updateUse(i, 'kgPerTon', e.target.value)} className="input" /></label><button onClick={() => setUseLines(lines => lines.filter((_, j) => j !== i))} className="p-3 text-red-700 cursor-pointer" aria-label="Remove"><Trash2 className="w-5 h-5" /></button><div className="col-span-3 text-sm text-slate-600">Total: <strong>{((Number(line.kgPerTon) || 0) * tonsNumber).toFixed(2)} kg</strong></div></div>)}<button onClick={() => setUseLines(lines => [...lines, { materialId: '', kgPerTon: '' }])} className="button-secondary"><Plus className="w-4 h-4" /> Add another material</button><div className="rounded-xl bg-slate-100 p-3 font-bold">Total materials used: {totalUse.toFixed(2)} kg</div><button onClick={saveUse} disabled={busy} className="button-primary w-full"><Save className="w-4 h-4" /> Save grinding use</button></section>}
  </div>;
}
