import { useRef, useState, type FormEvent } from 'react';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Uom } from '../types/inventory';

export interface CatalogItem { id?: string; name: string; uom: Uom }
type Action = { type: 'add' } | { type: 'edit' | 'remove'; item: CatalogItem };
interface Props {
  kind: 'medicine' | 'material';
  items: CatalogItem[];
  onRefresh: () => Promise<void>;
}

export function CatalogManager({ kind, items, onRefresh }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<Action>({ type: 'add' });
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<Uom>('kg');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const removing = action.type === 'remove';
  const material = kind === 'material';

  function open(next: Action) {
    setAction(next);
    setName(next.type === 'add' ? '' : next.item.name);
    setUnit(next.type === 'add' ? 'kg' : next.item.uom);
    setError('');
    setMessage('');
    dialog.current?.showModal();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || (!removing && !name.trim())) return;
    const item = action.type === 'add' ? undefined : action.item;
    const byId = removing || (material && action.type === 'edit');
    const id = item?.id;
    if (byId && !id) {
      setError('Please refresh the list and try again.');
      return;
    }
    setSaving(true);
    setError('');
    const base = material ? '/api/materials/catalog' : '/api/medicines';
    const path = byId && id ? base + '/' + encodeURIComponent(id) : base;
    const body = material ? { name: name.trim() } : { oldName: item?.name ?? '', name: name.trim(), uom: unit };
    try {
      const response = await fetch(path, removing ? { method: 'DELETE' } : {
        method: byId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save the change.');
      await onRefresh();
      setMessage(removing ? `${item?.name} removed from new entries.` : `${name.trim()} saved.`);
      dialog.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the change.');
    } finally {
      setSaving(false);
    }
  }

  return <section className="space-y-3">
    <button type="button" onClick={() => open({ type: 'add' })} className="button-primary w-full">
      <Plus className="size-5" /> Add new {kind}
    </button>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 font-bold text-emerald-900">{message}</p>}
    {items.map(item => <div key={item.id || item.name} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="min-w-0 flex-[1_1_7rem]">
        <div className="text-lg font-extrabold [overflow-wrap:anywhere]">{item.name}</div>
        <div className="text-slate-600">Unit: {item.uom}</div>
      </div>
      <div className="flex gap-2">
        <button type="button" aria-label={`Edit ${item.name}`} onClick={() => open({ type: 'edit', item })}
          className="inline-flex min-h-12 cursor-pointer items-center gap-1 rounded-xl bg-emerald-50 px-3 font-bold text-emerald-900">
          <Pencil className="size-4" /> Edit
        </button>
        <button type="button" aria-label={`Remove ${item.name}`} onClick={() => open({ type: 'remove', item })}
          className="inline-flex min-h-12 cursor-pointer items-center gap-1 rounded-xl bg-red-50 px-3 font-bold text-red-800">
          <Trash2 className="size-4" /> Remove
        </button>
      </div>
    </div>)}
    <dialog ref={dialog} aria-labelledby="catalog-title" onCancel={event => { if (saving) event.preventDefault(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-5 text-slate-950 shadow-xl backdrop:bg-slate-950/50">
      <form onSubmit={submit} className="space-y-4">
        <h2 id="catalog-title" className="text-xl font-extrabold [overflow-wrap:anywhere]">
          {action.type === 'remove' ? `Remove ${action.item.name}?` : `${action.type === 'edit' ? 'Edit' : 'Add'} ${kind}`}
        </h2>
        {removing ? <p className="text-lg text-slate-700">It will disappear from new entries. Old records will stay safe.</p> : <>
          <label className="block font-bold">{material ? 'Material name' : 'Medicine name'}
            <input value={name} onChange={e => setName(e.target.value)} className="input text-lg" disabled={saving} required />
          </label>
          {material ? <p className="font-bold">Unit: kg</p> : <fieldset disabled={saving}>
            <legend className="font-bold">Unit</legend>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(['kg', 'lit'] as const).map(uom => <label key={uom} className="flex min-h-12 items-center gap-2 rounded-xl border px-4 font-bold">
                <input type="radio" name="unit" checked={unit === uom} onChange={() => setUnit(uom)} />{uom}
              </label>)}
            </div>
          </fieldset>}
        </>}
        {error && <p role="alert" className="font-bold text-red-800">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className="button-secondary">Cancel</button>
          <button type="submit" disabled={saving || (!removing && !name.trim())}
            className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-1 rounded-xl font-bold text-white disabled:opacity-60 ${removing ? 'bg-red-700' : 'bg-emerald-700'}`}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {removing ? (saving ? 'Removing…' : 'Remove') : (saving ? 'Saving…' : 'Save')}
          </button>
        </div>
      </form>
    </dialog>
  </section>;
}
