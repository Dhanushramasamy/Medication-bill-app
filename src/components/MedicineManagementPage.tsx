import { useState } from 'react';
import { ArrowLeft, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Uom } from '../types/inventory';

interface Medicine { id?: string; name: string; uom: Uom; is_active?: boolean }
interface Props { medicines: Medicine[]; onBack: () => void; onRefresh: () => Promise<void>; }

export function MedicineManagementPage({ medicines, onBack, onRefresh }: Props) {
  const [adding, setAdding] = useState(false); const [editing, setEditing] = useState<Medicine | null>(null); const [name, setName] = useState(''); const [uom, setUom] = useState<Uom>('kg'); const [confirm, setConfirm] = useState<Medicine | null>(null); const [error, setError] = useState(''); const [saving, setSaving] = useState(false);
  function openAdd() { setError(''); setAdding(true); setEditing(null); setName(''); setUom('kg'); }
  function openEdit(medicine: Medicine) { setError(''); setAdding(false); setEditing(medicine); setName(medicine.name); setUom(medicine.uom); }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/medicines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oldName: editing?.name ?? '', name: name.trim(), uom }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not save medicine.');
      await onRefresh();
      setAdding(false);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh the medicine list.');
    } finally {
      setSaving(false);
    }
  }
  async function softDelete() {
    if (!confirm?.id) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/medicines/${encodeURIComponent(confirm.id)}`, { method: 'DELETE' });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not remove medicine.');
      await onRefresh();
      setConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh the medicine list.');
    } finally {
      setSaving(false);
    }
  }
  return <div className="space-y-5"><button type="button" onClick={onBack} className="min-h-[44px] font-bold text-slate-700 inline-flex items-center gap-2"><ArrowLeft className="w-5 h-5"/>Back to home</button><div><h1 className="text-3xl font-extrabold">Medicines</h1><p className="mt-1 text-slate-700">Add, edit, or remove medicines for future entries.</p></div>{error && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800 font-semibold">{error}</div>}<button type="button" onClick={openAdd} className="w-full min-h-[54px] rounded-2xl bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-2"><Plus className="w-5 h-5"/>Add new medicine</button>{(adding||editing)&&<form onSubmit={save} className="bg-white border rounded-2xl p-5 space-y-4"><div className="flex justify-between"><h2 className="text-xl font-extrabold">{editing?'Edit medicine':'Add medicine'}</h2><button type="button" onClick={()=>{setAdding(false);setEditing(null)}}><X/></button></div><label className="block font-bold">Medicine name<input value={name} onChange={e=>setName(e.target.value)} className="mt-2 w-full min-h-[50px] rounded-xl border px-3 text-lg" required/></label><fieldset><legend className="font-bold">Unit</legend><div className="grid grid-cols-2 gap-3 mt-2">{(['kg','lit'] as Uom[]).map(unit=><label key={unit} className="min-h-[50px] rounded-xl border px-4 flex items-center gap-2 font-bold"><input type="radio" checked={uom===unit} onChange={()=>setUom(unit)}/>{unit}</label>)}</div></fieldset>{error&&<p className="text-red-700 font-bold">{error}</p>}<button disabled={saving} className="w-full min-h-[50px] rounded-xl bg-emerald-700 text-white font-bold">{saving?<><Loader2 className="w-4 h-4 animate-spin" />Saving…</>:'Save'}</button></form>}<div className="space-y-3">{medicines.map(medicine=><div key={medicine.id||medicine.name} className="bg-white border rounded-2xl p-4 flex items-center justify-between gap-3"><div><div className="text-lg font-extrabold">{medicine.name}</div><div className="text-slate-600">Unit: {medicine.uom}</div></div><div className="flex gap-2"><button type="button" aria-label={`Edit ${medicine.name}`} onClick={()=>openEdit(medicine)} className="min-h-[40px] min-w-[40px] rounded-lg bg-emerald-50 text-emerald-800 inline-flex items-center justify-center"><Pencil className="w-4 h-4"/></button><button type="button" aria-label={`Remove ${medicine.name}`} onClick={()=>setConfirm(medicine)} className="min-h-[40px] min-w-[40px] rounded-lg bg-red-50 text-red-800 inline-flex items-center justify-center"><Trash2 className="w-4 h-4"/></button></div></div>)}</div>{confirm&&<div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-5"><div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"><h2 className="text-xl font-extrabold">Remove {confirm.name}?</h2><p className="mt-2 text-slate-700">It will disappear from new entries. Old records will stay safe.</p><div className="mt-5 grid grid-cols-2 gap-3"><button type="button" onClick={()=>setConfirm(null)} className="min-h-[48px] rounded-xl bg-slate-100 font-bold">Cancel</button><button type="button" disabled={saving} onClick={()=>void softDelete()} className="min-h-[48px] rounded-xl bg-red-600 text-white font-bold">{saving?<><Loader2 className="w-4 h-4 animate-spin" />Removing…</>:'Remove'}</button></div></div></div>}</div>;
}


