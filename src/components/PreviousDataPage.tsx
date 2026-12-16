import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { BatchGroupLabel, MedicineSubmissionItem, StockSummaryResponse, SubmissionRecord } from '../types/inventory';
import { BATCH_FIELDS as groups, formatDisplayDate, formatQty } from '../lib/sheetSchema';

type ActivityKind = BatchGroupLabel | 'Opening stock' | 'From Godown' | 'To Godown';

interface Props {
  submissions: SubmissionRecord[];
  date: string;
  onDateChange: (date: string) => void;
  onBack: () => void;
  onSaveEdit: (submission: SubmissionRecord, items: MedicineSubmissionItem[]) => Promise<void>;
  onDeleteItem: (submission: SubmissionRecord, index: number) => Promise<void>;
  onDeleteGroup: (submission: SubmissionRecord, group: BatchGroupLabel) => Promise<void>;
  onDeleteGroupItem: (submission: SubmissionRecord, group: BatchGroupLabel, index: number) => Promise<void>;
  onDeleteEntry: (submission: SubmissionRecord) => Promise<void>;
  onAddSet: () => void;
  refreshKey: number;
}

const activityOrder: ActivityKind[] = ['Opening stock', ...groups.map(group => group.label), 'From Godown', 'To Godown'];

function activityStyle(kind: ActivityKind) {
  switch (kind) {
    case 'Opening stock':
      return { title: kind, color: '#334155', tint: '#f1f5f9' };
    case 'From Godown':
      return { title: 'Godown → Mill', color: '#06634e', tint: '#ecfdf5' };
    case 'To Godown':
      return { title: 'Mill → Godown', color: '#92400e', tint: '#fffbeb' };
    default:
      return { title: `Set ${kind}`, color: '#174ba3', tint: '#eaf2ff' };
  }
}

function jumpTo(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start' });
}

interface ActivityRow { submission: SubmissionRecord; item: MedicineSubmissionItem; index: number; quantity: number }
interface EditingRow { submission: SubmissionRecord; item: MedicineSubmissionItem; index: number; kind: ActivityKind }

export function PreviousDataPage({ submissions, date, onDateChange, onBack, onSaveEdit, onDeleteItem, onDeleteGroup, onDeleteGroupItem, onDeleteEntry, onAddSet, refreshKey }: Props) {
  const [editing, setEditing] = useState<EditingRow | null>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<MedicineSubmissionItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ submission: SubmissionRecord; index: number; name: string; kind: ActivityKind } | null>(null);
  const [pendingDeleteGroup, setPendingDeleteGroup] = useState<{ submission: SubmissionRecord; group: BatchGroupLabel } | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<SubmissionRecord | null>(null);
  const [summary, setSummary] = useState<StockSummaryResponse | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [deletingEntry, setDeletingEntry] = useState(false);
  const [actionError, setActionError] = useState('');

  useLayoutEffect(() => {
    // Automatic centering can bring the previous set back above the active one.
    const input = editInput.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.closest('li')?.scrollIntoView({ block: 'nearest' });
  }, [editing]);

  useEffect(() => {
    let active = true;
    setLoadingSummary(true);
    setSummary(null);
    void fetch(`/api/summary?date=${encodeURIComponent(date)}`, { cache: 'no-store' })
      .then(async response => {
        const data = await response.json() as StockSummaryResponse & { error?: string };
        if (!response.ok) throw new Error(data.error || 'Could not load this date.');
        if (active) setSummary(data);
      })
      .catch(error => { if (active) setActionError(error instanceof Error ? error.message : 'Could not load this date.'); })
      .finally(() => { if (active) setLoadingSummary(false); });
    return () => { active = false; };
  }, [date, refreshKey]);

  // The home screen only has the most recent entries. Prefer the selected day's records.
  const day = useMemo(() => {
    const records = summary?.kpis.reportDate === date ? summary.recentSubmissions : submissions;
    return records.filter(entry => entry.entryDate === date);
  }, [submissions, summary, date]);
  const stockRows = useMemo(() => summary?.stocks.filter(item => item.openingStock !== 0 || item.fromGodown !== 0 || item.batchUsage !== 0 || item.closingStock !== 0) ?? [], [summary]);

  function activityRows(kind: ActivityKind): ActivityRow[] {
    return day.flatMap(submission => submission.items.flatMap((item, index) => {
      let quantity = 0;
      if (kind === 'Opening stock' && submission.entryType === 'Opening Stock' && item.openingOverride !== null) quantity = item.openingOverride;
      if (kind === 'From Godown' && submission.transferDirection === 'in') quantity = item.fromGodown;
      if (kind === 'To Godown' && submission.transferDirection === 'out') quantity = Math.abs(item.fromGodown);
      const group = groups.find(candidate => candidate.label === kind);
      if (group) quantity = item.batches[group.key];
      return quantity > 0 ? [{ submission, item, index, quantity }] : [];
    }));
  }

  function openEdit(row: ActivityRow, kind: ActivityKind) {
    setActionError('');
    setEditing({ submission: row.submission, item: row.item, index: row.index, kind });
    setDraft({ ...row.item, batches: { ...row.item.batches } });
  }

  function draftQuantity(kind: ActivityKind) {
    if (!draft) return 0;
    if (kind === 'Opening stock') return draft.openingOverride ?? 0;
    if (kind === 'From Godown') return draft.fromGodown;
    if (kind === 'To Godown') return Math.abs(draft.fromGodown);
    const group = groups.find(candidate => candidate.label === kind);
    return group ? draft.batches[group.key] : 0;
  }

  function updateDraftQuantity(kind: ActivityKind, value: string) {
    if (!draft) return;
    const quantity = Number(value) || 0;
    if (kind === 'Opening stock') setDraft({ ...draft, openingOverride: quantity });
    else if (kind === 'From Godown') setDraft({ ...draft, fromGodown: quantity });
    else if (kind === 'To Godown') setDraft({ ...draft, fromGodown: -quantity });
    else {
      const group = groups.find(candidate => candidate.label === kind);
      if (group) setDraft({ ...draft, batches: { ...draft.batches, [group.key]: quantity } });
    }
  }

  async function saveEdit() {
    if (!editing || !draft) return;
    setSavingEdit(true); setActionError('');
    try { await onSaveEdit(editing.submission, editing.submission.items.map((item, index) => index === editing.index ? draft : item)); setEditing(null); setDraft(null); }
    catch (error) { setActionError(error instanceof Error ? error.message : 'Could not save this change.'); }
    finally { setSavingEdit(false); }
  }

  async function deleteItem() {
    if (!pendingDelete) return;
    setDeleting(true); setActionError('');
    try {
      if (groups.some(group => group.label === pendingDelete.kind)) await onDeleteGroupItem(pendingDelete.submission, pendingDelete.kind as BatchGroupLabel, pendingDelete.index);
      else await onDeleteItem(pendingDelete.submission, pendingDelete.index);
      setPendingDelete(null);
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Could not delete this medicine.'); }
    finally { setDeleting(false); }
  }

  async function deleteGroup() {
    if (!pendingDeleteGroup) return;
    setDeletingGroup(true); setActionError('');
    try { await onDeleteGroup(pendingDeleteGroup.submission, pendingDeleteGroup.group); setPendingDeleteGroup(null); }
    catch (error) { setActionError(error instanceof Error ? error.message : 'Could not delete this set.'); }
    finally { setDeletingGroup(false); }
  }

  async function deleteEntry() {
    if (!pendingDeleteEntry) return;
    setDeletingEntry(true); setActionError('');
    try { await onDeleteEntry(pendingDeleteEntry); setPendingDeleteEntry(null); }
    catch (error) { setActionError(error instanceof Error ? error.message : 'Could not delete this entry.'); }
    finally { setDeletingEntry(false); }
  }

  const populatedActivities = activityOrder.map(kind => ({
    kind,
    id: `activity-${kind.replace(/[^a-z0-9]/gi, '-')}`,
    rows: activityRows(kind),
  })).filter(activity => activity.rows.length > 0);
  const groupCount = populatedActivities.filter(activity => groups.some(group => group.label === activity.kind)).length;
  const busy = savingEdit || deleting || deletingGroup || deletingEntry;

  return <div className="space-y-5">
    <button type="button" onClick={onBack} className="min-h-[44px] font-bold text-slate-700">← Back to home</button>
    <div><h1 className="text-3xl font-extrabold">Previous data</h1><p className="text-base text-slate-600">Choose a date. See each set and transfer clearly.</p></div>
    <label className="block bg-white border border-slate-200 rounded-2xl p-4 font-bold">
      Choose date
      <input type="date" value={date} disabled={busy} onChange={event => {
        if (!event.target.value) return;
        setEditing(null);
        setDraft(null);
        setActionError('');
        onDateChange(event.target.value);
      }} className="mt-2 w-full min-h-[52px] rounded-xl border border-slate-300 px-3 text-lg" />
    </label>
    {actionError && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800 font-semibold">{actionError}</div>}
    {loadingSummary && <div className="rounded-xl bg-white border border-slate-200 p-4 text-slate-700 font-bold inline-flex items-center gap-2"><Loader2 className="w-5 h-5 animate-spin text-emerald-700" />Loading this date…</div>}

    <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
      <div><div className="text-sm font-bold uppercase tracking-wide text-slate-500">Date summary</div><h2 className="text-2xl font-extrabold">{formatDisplayDate(date)}</h2></div>
      <div className="grid grid-cols-2 gap-3"><SummaryCard label="Opening stock" value={summary?.kpis.totalOpeningStock ?? 0} /><SummaryCard label="Closing stock" value={summary?.kpis.totalClosingStock ?? 0} /><SummaryCard label="From Godown" value={summary?.kpis.totalFromGodown ?? 0} /><SummaryCard label="Used in sets" value={summary?.kpis.totalBatchUsage ?? 0} /></div>
      <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-950"><b>Quick insight:</b> {day.length} saved {day.length === 1 ? 'entry' : 'entries'} · {groupCount} set{groupCount === 1 ? '' : 's'} used · {stockRows.length} medicines moved.</div>
    </section>

    <section className="space-y-5">
      <div id="day-entries" tabIndex={-1} className="scroll-mt-3 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-xl font-extrabold">Entries for this date</h2>
          <button type="button" onClick={onAddSet} disabled={busy}
            className="button-primary">
            <Plus className="size-5" aria-hidden="true" /> Add set
          </button>
        </div>
        {populatedActivities.length > 1 && (
          <nav aria-label="Go to a set or transfer" className="flex flex-wrap gap-2">
            {populatedActivities.map(({ kind, id }) => {
              const { title, color, tint } = activityStyle(kind);
              return (
                <button key={kind} type="button" onClick={() => jumpTo(id)}
                  style={{ color, backgroundColor: tint }}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-lg font-bold cursor-pointer">
                  {title} <ArrowDown className="size-5" aria-hidden="true" />
                </button>
              );
            })}
          </nav>
        )}
      </div>
      {populatedActivities.length === 0 && !loadingSummary && !actionError && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 text-slate-600">
          No entries were saved for this date.
        </div>
      )}
      {populatedActivities.map(({ kind, rows, id }) => {
        const group = groups.find(group => group.label === kind);
        const { title, color, tint } = activityStyle(kind);
        const entries = [...new Map(rows.map(row => [row.submission.id, row.submission])).values()];
        return (
          <section key={kind} id={id} tabIndex={-1} aria-label={title}
            className="rounded-2xl border-2 bg-white shadow-sm" style={{ borderColor: color }}>
            <header className="sticky top-0 z-10 -m-0.5 mb-0 flex items-center justify-between gap-2 rounded-t-2xl px-4 py-2 text-white shadow-sm"
              style={{ backgroundColor: color }}>
              <div>
                <h3 className="text-2xl font-extrabold">{title}</h3>
                <p className="font-semibold">{formatDisplayDate(date)}</p>
              </div>
              <button type="button" onClick={() => jumpTo('day-entries')}
                className="inline-flex items-center gap-1 min-h-11 rounded-xl border border-white/60 px-3 font-bold cursor-pointer">
                <ArrowUp aria-hidden="true" className="size-5" /> Top
              </button>
            </header>
            {entries.map((submission, entryIndex) => {
              const entryRows = rows.filter(row => row.submission.id === submission.id);
              const entryLabel = entries.length > 1 ? `Entry ${entryIndex + 1}` : '';
              return (
                <article key={submission.id} className="last:rounded-b-2xl">
                  {entryLabel && (
                    <h4 className="px-4 py-2 text-lg font-bold" style={{ color, backgroundColor: tint }}>{entryLabel}</h4>
                  )}
                  <ul className="divide-y divide-slate-300">
                    {entryRows.map(row => {
                      const isEditing = editing?.submission.id === submission.id && editing.index === row.index && editing.kind === kind;
                      const { medicineName, uom } = row.item;
                      const context = `${medicineName} · ${title} ${entryLabel}`;
                      return (
                        <li key={row.index} className="scroll-mt-24 p-3 sm:px-4 space-y-2"
                          style={isEditing ? { backgroundColor: tint } : undefined}>
                          <div className="flex items-baseline justify-between gap-x-3 flex-wrap text-xl font-extrabold text-slate-950">
                            <span className="min-w-0 [overflow-wrap:anywhere]">{medicineName}</span>
                            {!isEditing && <span className="ml-auto tabular-nums whitespace-nowrap" style={{ color }}>
                              {formatQty(row.quantity)} {uom}
                            </span>}
                          </div>
                          {isEditing && (
                            <label className="flex flex-wrap items-center justify-between gap-2 text-lg font-bold">
                              Amount ({uom})
                              <input ref={editInput} aria-label={`Edit ${context} (${uom})`} type="number" inputMode="decimal"
                                min="0" step="0.001" value={draftQuantity(kind)} disabled={busy}
                                onChange={event => updateDraftQuantity(kind, event.target.value)}
                                className="scroll-mt-36 w-32 min-h-12 rounded-xl border-2 bg-white px-3 text-right text-xl tabular-nums"
                                style={{ borderColor: color }} />
                            </label>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-lg px-2 py-1 font-bold" style={{ color, backgroundColor: isEditing ? 'white' : tint }}>
                              {group ? group.label : title}
                            </span>
                            <div className="ml-auto flex flex-wrap gap-2">
                              {isEditing ? (
                                <>
                                  <button type="button" onClick={() => { setEditing(null); setDraft(null); }}
                                    disabled={busy} className="button-secondary">Cancel</button>
                                  <button type="button" onClick={() => void saveEdit()} disabled={busy}
                                    className="button-primary">
                                    {savingEdit && <Loader2 className="size-5 animate-spin" />}
                                    {savingEdit ? 'Saving…' : 'Save'}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button type="button" onClick={() => openEdit(row, kind)} disabled={busy}
                                    aria-label={`Edit ${context}`}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 text-emerald-900 px-3 min-h-11 font-bold cursor-pointer">
                                    <Pencil className="hidden min-[360px]:block size-4" aria-hidden="true" /> Edit
                                  </button>
                                  <button type="button" disabled={busy} aria-label={`Delete ${context}`}
                                    onClick={() => setPendingDelete({ submission, index: row.index, name: medicineName, kind })}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 text-red-800 px-3 min-h-11 font-bold cursor-pointer">
                                    <Trash2 className="hidden min-[360px]:block size-4" aria-hidden="true" /> Delete
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex justify-end border-t border-slate-300 bg-slate-50 p-3 rounded-b-2xl">
                    <button type="button" disabled={busy} onClick={() => group
                      ? setPendingDeleteGroup({ submission, group: group.label })
                      : setPendingDeleteEntry(submission)}
                      className="inline-flex items-center gap-2 rounded-xl border border-red-300 bg-white text-red-800 px-3 min-h-11 font-bold cursor-pointer">
                      <Trash2 className="size-5" aria-hidden="true" />
                      {entryLabel ? `Delete ${entryLabel} · ${title}` : group ? `Delete set ${kind}` : 'Delete entry'}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        );
      })}
    </section>

    {pendingDelete && <ConfirmCard title={`Delete ${pendingDelete.name}?`} message={`${activityStyle(pendingDelete.kind).title} · ${formatDisplayDate(date)}`} busy={deleting} onCancel={() => setPendingDelete(null)} onConfirm={() => void deleteItem()} confirmText={deleting ? 'Deleting…' : 'Delete'} />}
    {pendingDeleteGroup && <ConfirmCard title={`Delete ${pendingDeleteGroup.group}?`} message={`Remove all medicines for this set in this entry on ${formatDisplayDate(date)}? Other sets will stay the same.`} busy={deletingGroup} onCancel={() => setPendingDeleteGroup(null)} onConfirm={() => void deleteGroup()} confirmText={deletingGroup ? 'Deleting…' : 'Delete set'} />}
    {pendingDeleteEntry && <ConfirmCard title="Delete complete entry?" message="This removes all medicines in this godown or opening entry. Medicine names will stay safe." busy={deletingEntry} onCancel={() => setPendingDeleteEntry(null)} onConfirm={() => void deleteEntry()} confirmText={deletingEntry ? 'Deleting…' : 'Delete entry'} />}
  </div>;
}

function SummaryCard({ label, value }: { label: string; value: number }) { return <div className="bg-slate-50 border border-slate-200 rounded-xl p-3"><div className="text-sm text-slate-600 font-bold">{label}</div><div className="text-2xl font-extrabold mt-1">{formatQty(value)}</div></div>; }

function ConfirmCard({ title, message, busy, onCancel, onConfirm, confirmText }: { title: string; message: string; busy: boolean; onCancel: () => void; onConfirm: () => void; confirmText: string }) { return <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-5"><div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"><div className="flex justify-between gap-3"><h2 className="text-xl font-extrabold">{title}</h2><button type="button" aria-label="Close" onClick={onCancel} disabled={busy}><X /></button></div><p className="mt-3 text-slate-700">{message}</p><div className="mt-5 grid grid-cols-2 gap-3"><button type="button" onClick={onCancel} disabled={busy} className="min-h-[48px] rounded-xl bg-slate-100 font-bold">Cancel</button><button type="button" onClick={onConfirm} disabled={busy} className="min-h-[48px] rounded-xl bg-red-600 text-white font-bold inline-flex items-center justify-center gap-1">{busy && <Loader2 className="w-4 h-4 animate-spin" />}{confirmText}</button></div></div></div>; }
