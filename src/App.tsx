import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw, LockKeyhole, Pill, Truck } from 'lucide-react';
import { getMedicineUom, MASTER_MEDICINES } from './data/medicines';
import {
  BATCH_FIELDS,
  createEmptyBatchUsage,
  getBatchGroupByLabel,
  getISTDateString,
  parseDecimalInput,
} from './lib/sheetSchema';
import type {
  BatchGroupLabel,
  BatchKey,
  EntryType,
  MedicineStockItem,
  StockSummaryResponse,
  SubmissionRecord,
  SubmitPayload,
  SubmitResponse,
} from './types/inventory';
import { WizardShell } from './components/WizardShell';
import { Step1Home, type WizardFlowId } from './components/Step1Home';
import {
  FlowASetWizard,
  type SetMedicineLine,
} from './components/FlowASetWizard';
import {
  FlowBMedicineWizard,
  type MedicineWizardEntry,
} from './components/FlowBMedicineWizard';
import {
  FlowCGodownWizard,
  type GodownDirection,
  type GodownTransferLine,
} from './components/FlowCGodownWizard';
import { WizardSuccessScreen } from './components/WizardSuccessScreen';
import { WhatsAppModal } from './components/WhatsAppModal';
import { PreviousDataPage } from './components/PreviousDataPage';
import { MedicineManagementPage } from './components/MedicineManagementPage';
import { MaterialsPage } from './components/MaterialsPage';
import { BackToSections } from './components/SharedFlowUI';

let idSeq = 1;
function nextId(prefix: string): string {
  idSeq += 1;
  return `${prefix}-${idSeq}-${Date.now()}`;
}

function createEmptySetLine(): SetMedicineLine {
  return { id: nextId('setline'), medicineName: '', quantities: {} };
}

function createEmptyMedEntry(): MedicineWizardEntry {
  return {
    id: nextId('medentry'),
    medicineName: '',
    overrideEnabled: false,
    overrideValue: '',
    batches: {
      b1b3: '',
      b2b5: '',
      b4b6: '',
      b8b9: '',
      b7b10: '',
      c1c2: '',
      g1g2: '',
    },
  };
}

function createEmptyGodownLine(): GodownTransferLine {
  return { id: nextId('gline'), medicineName: '', quantity: '' };
}

const FALLBACK_STOCKS: MedicineStockItem[] = MASTER_MEDICINES.map((m) => ({
  name: m.name,
  uom: m.uom,
  openingStock: 0,
  fromGodown: 0,
  batchUsage: 0,
  closingStock: 0,
}));

export default function App() {
  const [stockData, setStockData] = useState<StockSummaryResponse | null>(null);
  const [databaseMedicines, setDatabaseMedicines] = useState<Array<{ name: string; uom: 'kg' | 'lit' }>>([]);
  const [loadingStock, setLoadingStock] = useState(true);
  const [refreshingStock, setRefreshingStock] = useState(false);
  const [dataRevision, setDataRevision] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [customMedicineNames, setCustomMedicineNames] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('nsr-custom-medicines') ?? '[]'); } catch { return []; }
  });
  const [customMedicineUnits, setCustomMedicineUnits] = useState<Record<string, 'kg' | 'lit'>>(() => { try { return JSON.parse(localStorage.getItem('nsr-custom-medicine-units') ?? '{}'); } catch { return {}; } });
  const [deletedMedicineNames, setDeletedMedicineNames] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('nsr-deleted-medicines') ?? '[]'); } catch { return []; } });

  // Wizard Navigation State
  const [flow, setFlow] = useState<WizardFlowId | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [accessGranted, setAccessGranted] = useState(false);
  const [accessPassword, setAccessPassword] = useState('');
  const [accessError, setAccessError] = useState('');
  const [section, setSection] = useState<'choose' | 'medication' | 'materials'>('choose');

  // Step 1 Date State
  const [entryType, setEntryType] = useState<EntryType>("Today's Entry");
  const [entryDate, setEntryDate] = useState<string>(() => getISTDateString(0));

  // Flow A State (Log by Connected Batch Groups)
  const [selectedGroups, setSelectedGroups] = useState<BatchGroupLabel[]>([]);
  const [setLines, setSetLines] = useState<SetMedicineLine[]>(() => [
    createEmptySetLine(),
  ]);
  const [markGrindingComplete, setMarkGrindingComplete] = useState(true);

  // Flow B State (Log by Medicine)
  const [queuedMedEntries, setQueuedMedEntries] = useState<
    MedicineWizardEntry[]
  >([]);
  const [currentMedEntry, setCurrentMedEntry] = useState<MedicineWizardEntry>(
    () => createEmptyMedEntry()
  );

  // Flow C State (Godown Stock Transfer)
  const [godownDirection, setGodownDirection] =
    useState<GodownDirection | null>(null);
  const [godownLines, setGodownLines] = useState<GodownTransferLine[]>(() => [
    createEmptyGodownLine(),
  ]);

  // Submission & Success State
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastSubmission, setLastSubmission] =
    useState<SubmissionRecord | null>(null);
  // Used only when the current entry flow pre-fills an existing medicine.
  const [editingSubmission, setEditingSubmission] = useState<SubmissionRecord | null>(null);
  const [showPreviousData, setShowPreviousData] = useState(false);

  // WhatsApp Summary / Share Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'post_submit' | 'live_summary'>(
    'live_summary'
  );
  const [modalSubmission, setModalSubmission] =
    useState<SubmissionRecord | null>(null);

  const loadStock = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshingStock(true);
    } else {
      setLoadingStock(true);
    }
    setLoadError(null);

    try {
      const res = await fetch('/api/stock', { cache: 'no-store' });
      const data = (await res.json()) as StockSummaryResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setStockData(data);
      setDataRevision((value) => value + 1);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load current stock from backend.'
      );
    } finally {
      setLoadingStock(false);
      setRefreshingStock(false);
    }
  }, []);

  useEffect(() => {
    void loadStock(false);
  }, [loadStock]);

  const loadMedicines = useCallback(async () => {
    const response = await fetch('/api/medicines', { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to load medicine list.');
      const data = await response.json() as { medicines: Array<{ name: string; uom: 'kg' | 'lit' }> };
      setDatabaseMedicines(data.medicines);
  }, []);

  const refreshAllData = useCallback(async () => {
    await Promise.all([loadStock(true), loadMedicines()]);
  }, [loadMedicines, loadStock]);

  useEffect(() => {
    void loadMedicines().catch(() => { /* The local list remains available until the database table is created. */ });
  }, [loadMedicines]);

  const stocks = useMemo(() => {
    const base = (stockData?.stocks ?? FALLBACK_STOCKS).filter((item) => !deletedMedicineNames.some((name) => name.toLowerCase() === item.name.toLowerCase())).map((item) => ({ ...item, uom: customMedicineUnits[item.name] ?? item.uom }));
    const known = new Set(base.map((item) => item.name.toLowerCase()));
    const catalogItems = databaseMedicines
      .filter((medicine) => !deletedMedicineNames.some((deleted) => deleted.toLowerCase() === medicine.name.toLowerCase()))
      .filter((medicine) => !known.has(medicine.name.toLowerCase()))
      .map((medicine) => ({ name: medicine.name, uom: medicine.uom, openingStock: 0, fromGodown: 0, batchUsage: 0, closingStock: 0 }));
    const customItems = customMedicineNames
      .filter((name) => !deletedMedicineNames.some((deleted) => deleted.toLowerCase() === name.toLowerCase()))
      .filter((name) => !known.has(name.toLowerCase()) && !catalogItems.some((item) => item.name.toLowerCase() === name.toLowerCase()))
      .map((name) => ({ name, uom: customMedicineUnits[name] ?? getMedicineUom(name), openingStock: 0, fromGodown: 0, batchUsage: 0, closingStock: 0 }));
    return [...base, ...catalogItems, ...customItems];
  }, [stockData, databaseMedicines, customMedicineNames, customMedicineUnits, deletedMedicineNames]);

  const stockByName = useMemo(() => {
    const map = new Map<string, MedicineStockItem>();
    for (const s of stocks) {
      map.set(s.name.toLowerCase(), s);
    }
    return map;
  }, [stocks]);

  const completedSetsForDate: BatchGroupLabel[] = useMemo(() => {
    return stockData?.completedSetsByDate?.[entryDate] ?? [];
  }, [stockData, entryDate]);

  function resetToHome() {
    setFlow(null);
    setStep(1);
    setSubmitError(null);
    setSelectedGroups([]);
    setSetLines([createEmptySetLine()]);
    setMarkGrindingComplete(true);
    setQueuedMedEntries([]);
    setCurrentMedEntry(createEmptyMedEntry());
    setGodownDirection(null);
    setGodownLines([createEmptyGodownLine()]);
    setEditingSubmission(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleChangeDateMode(mode: 'today' | 'past') {
    if (mode === 'today') {
      setEntryType("Today's Entry");
      setEntryDate(getISTDateString(0));
    } else {
      setEntryType('Missed / Past Date Entry');
      setEntryDate(getISTDateString(-1));
    }
  }

  function hasDraftValues() {
    return setLines.some((line) => line.medicineName.trim() || Object.values(line.quantities).some(Boolean)) ||
      queuedMedEntries.some((entry) => entry.medicineName.trim() || Object.values(entry.batches).some(Boolean)) ||
      currentMedEntry.medicineName.trim() !== '' || Object.values(currentMedEntry.batches).some(Boolean) ||
      godownLines.some((line) => line.medicineName.trim() || line.quantity.trim());
  }

  function handleChangeEntryDate(nextDate: string) {
    if (!nextDate || nextDate === entryDate) return;
    if (hasDraftValues() && !window.confirm(`You have entered values for ${entryDate}. Change the entry date? Unsaved values will be cleared.`)) return;
    setEntryDate(nextDate);
    setEntryType(nextDate === getISTDateString(0) ? "Today's Entry" : 'Missed / Past Date Entry');
    if (hasDraftValues()) resetToHome();
  }

  function handleSelectFlow(nextFlow: WizardFlowId) {
    setSubmitError(null);
    setFlow(nextFlow);
    // Medicine management is a page, not a wizard step.
    setStep(nextFlow === 'manageMedicines' || nextFlow === 'materials' ? 1 : 2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDeleteEntry(submission: SubmissionRecord) {
    if (!window.confirm('Delete this complete entry?')) return;
    const res = await fetch(`/api/entries/${submission.id}`, { method: 'DELETE' });
    const data = await res.json() as { ok?: boolean; error?: string; updatedStock?: StockSummaryResponse };
    if (!res.ok || !data.ok || !data.updatedStock) { const message = data.error || 'Could not delete entry.'; setSubmitError(message); throw new Error(message); }
    try {
      await refreshAllData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Entry deleted, but the screen could not refresh.');
      throw err;
    }
  }

  async function handleDeleteItem(submission: SubmissionRecord, itemIndex: number) {
    if (!window.confirm('Delete this medicine?')) return;
    const res = await fetch(`/api/entries/${submission.id}/items/${itemIndex}`, { method: 'DELETE' });
    const data = await res.json() as { ok?: boolean; error?: string; updatedStock?: StockSummaryResponse };
    if (!res.ok || !data.ok || !data.updatedStock) { const message = data.error || 'Could not delete medicine.'; setSubmitError(message); throw new Error(message); }
    try {
      await refreshAllData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Medicine deleted, but the screen could not refresh.');
      throw err;
    }
  }

  async function handleDeleteGroup(submission: SubmissionRecord, group: BatchGroupLabel) {
    const res = await fetch(`/api/entries/${submission.id}/groups/${encodeURIComponent(group)}`, { method: 'DELETE' });
    const data = await res.json() as { ok?: boolean; error?: string; updatedStock?: StockSummaryResponse };
    if (!res.ok || !data.ok || !data.updatedStock) { const message = data.error || 'Could not delete this batch group.'; setSubmitError(message); throw new Error(message); }
    try {
      await refreshAllData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Batch group deleted, but the screen could not refresh.');
      throw err;
    }
  }

  async function handleDeleteGroupItem(submission: SubmissionRecord, group: BatchGroupLabel, itemIndex: number) {
    const res = await fetch(`/api/entries/${submission.id}/groups/${encodeURIComponent(group)}/items/${itemIndex}`, { method: 'DELETE' });
    const data = await res.json() as { ok?: boolean; error?: string; updatedStock?: StockSummaryResponse };
    if (!res.ok || !data.ok || !data.updatedStock) { const message = data.error || 'Could not delete this set medicine.'; setSubmitError(message); throw new Error(message); }
    try {
      await refreshAllData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Medicine deleted, but the screen could not refresh.');
      throw err;
    }
  }

  function handleMoveSubmission(submission: SubmissionRecord, date: string) {
    if (!window.confirm(`Move this entry to ${date}?`)) return;
    void submitPayload({ entryType: submission.entryType, entryDate: date, completedSets: submission.completedSets, transferDirection: submission.transferDirection, items: submission.items.map((item) => ({ medicineName: item.medicineName, openingOverride: item.openingOverride, batches: item.batches, fromGodown: item.fromGodown })), editId: submission.id });
  }

  async function handleSavePreviousEdit(submission: SubmissionRecord, items: SubmissionRecord['items']) {
    setSubmitError(null);
    const res = await fetch('/api/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entryType: submission.entryType, entryDate: submission.entryDate, completedSets: submission.completedSets, transferDirection: submission.transferDirection, editId: submission.id, items: items.map((item) => ({ medicineName: item.medicineName, openingOverride: item.openingOverride, batches: item.batches, fromGodown: item.fromGodown })) }) });
    const data = await res.json() as SubmitResponse & { error?: string };
    if (!res.ok || !data.ok) { const message = data.error || 'Could not save changes.'; setSubmitError(message); throw new Error(message); }
    try {
      await refreshAllData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Changes saved, but the screen could not refresh.');
      throw err;
    }
  }

  function handleToggleGroup(group: BatchGroupLabel) {
    setSubmitError(null);
    setSelectedGroups((prev) => {
      if (prev.includes(group)) {
        return prev.filter((g) => g !== group);
      }
      const next = new Set([...prev, group]);
      return BATCH_FIELDS.map((f) => f.label).filter((lbl) => next.has(lbl));
    });
  }

  function handleSelectAllGroups() {
    setSubmitError(null);
    setSelectedGroups(BATCH_FIELDS.map((f) => f.label));
  }

  function handleClearGroups() {
    setSubmitError(null);
    setSelectedGroups([]);
  }

  function handleBack() {
    setSubmitError(null);
    if (step === 2) {
      resetToHome();
    } else if (step === 3) {
      setStep(2);
    } else if (step === 4) {
      if (
        flow === 'medicine' &&
        !currentMedEntry.medicineName &&
        queuedMedEntries.length > 0
      ) {
        const last = queuedMedEntries[queuedMedEntries.length - 1];
        setQueuedMedEntries((prev) => prev.slice(0, -1));
        setCurrentMedEntry(last);
      }
      setStep(3);
    } else if (step === 5) {
      resetToHome();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submitPayload(payload: SubmitPayload) {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as SubmitResponse & { error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Submit failed (${res.status})`);
      }

      await refreshAllData();
      setLastSubmission(data.submission);
      setStep(5);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not save entry. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleSaveFlowA() {
    if (selectedGroups.length === 0) return;

    const effectiveDate = entryDate;

    const orderedGroups = BATCH_FIELDS.map((f) => f.label).filter((lbl) =>
      selectedGroups.includes(lbl)
    );

    const payload: SubmitPayload = {
      entryType,
      entryDate: effectiveDate,
      completedSets: orderedGroups,
      markGrindingComplete,
      items: setLines.map((line) => {
        const batches = createEmptyBatchUsage();
        for (const label of orderedGroups) {
          const def = getBatchGroupByLabel(label);
          batches[def.key] = parseDecimalInput(line.quantities[def.key] ?? '');
        }
        return {
          medicineName: line.medicineName.trim(),
          openingOverride: null,
          batches,
          fromGodown: 0,
        };
      }),
    };

    void submitPayload(payload);
  }

  function handleSaveFlowB() {
    const allEntries =
      currentMedEntry.medicineName &&
      !queuedMedEntries.some((q) => q.id === currentMedEntry.id)
        ? [...queuedMedEntries, currentMedEntry]
        : queuedMedEntries;

    if (allEntries.length === 0) return;

    const effectiveDate = entryDate;

    const payload: SubmitPayload = {
      entryType,
      entryDate: effectiveDate,
      items: allEntries.map((entry) => ({
        medicineName: entry.medicineName.trim(),
        openingOverride:
          entry.overrideEnabled && entry.overrideValue.trim() !== ''
            ? parseDecimalInput(entry.overrideValue)
            : null,
        batches: {
          b1b3: parseDecimalInput(entry.batches.b1b3),
          b2b5: parseDecimalInput(entry.batches.b2b5),
          b4b6: parseDecimalInput(entry.batches.b4b6),
          b8b9: parseDecimalInput(entry.batches.b8b9),
          b7b10: parseDecimalInput(entry.batches.b7b10),
          c1c2: parseDecimalInput(entry.batches.c1c2),
          g1g2: parseDecimalInput(entry.batches.g1g2),
        },
        fromGodown: 0,
      })),
      editId: editingSubmission?.id,
    };

    void submitPayload(payload);
  }

  function handleSaveFlowC() {
    if (!godownDirection) return;
    const sign = godownDirection === 'in' ? 1 : -1;
    const effectiveDate = entryDate;

    const payload: SubmitPayload = {
      entryType,
      entryDate: effectiveDate,
      transferDirection: godownDirection,
      items: godownLines.map((line) => ({
        medicineName: line.medicineName.trim(),
        openingOverride: null,
        batches: createEmptyBatchUsage(),
        fromGodown: sign * parseDecimalInput(line.quantity),
      })),
    };

    void submitPayload(payload);
  }

  const flowTitle =
    flow === 'set'
      ? 'By Batch Group'
      : flow === 'medicine'
      ? 'By Medicine'
      : flow === 'godown'
      ? 'Godown Transfer'
      : undefined;

  const loadSummaryForDate = useCallback(async (date: string): Promise<StockSummaryResponse> => {
    const response = await fetch(`/api/summary?date=${encodeURIComponent(date)}`, { cache: 'no-store' });
    const data = await response.json() as StockSummaryResponse & { error?: string };
    if (!response.ok) throw new Error(data.error || 'Could not load report for this date.');
    return data;
  }, []);

  if (!accessGranted) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center p-5"><div className="w-full max-w-xl bg-white rounded-3xl border border-slate-200 p-7 shadow-sm space-y-5"><div className="w-16 h-16 rounded-2xl bg-green-50 flex items-center justify-center"><LockKeyhole className="w-8 h-8 text-[#15803D]" /></div><div><h1 className="text-3xl font-extrabold text-slate-950">NSR Poultry Farm</h1><p className="text-lg text-slate-600 mt-1">Enter the password to open the app.</p></div><input autoFocus type="password" value={accessPassword} onChange={e => setAccessPassword(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { if (accessPassword === 'raja123') { setAccessGranted(true); setAccessError(''); } else setAccessError('Wrong password. Try again.'); } }} placeholder="Password" className="input" />{accessError && <p className="text-red-700 font-bold">{accessError}</p>}<button type="button" onClick={() => { if (accessPassword === 'raja123') { setAccessGranted(true); setAccessError(''); } else setAccessError('Wrong password. Try again.'); }} className="button-primary w-full">Open app</button></div></div>;
  }

  if (section === 'choose') {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center p-5"><div className="w-full max-w-2xl space-y-6"><div className="text-center"><h1 className="text-4xl font-extrabold text-slate-950">What do you want to open?</h1><p className="text-lg text-slate-600 mt-2">Choose one section.</p></div><div className="grid gap-4 sm:grid-cols-2"><button type="button" onClick={() => setSection('medication')} className="min-h-[180px] rounded-3xl border border-slate-200 bg-white p-6 text-left hover:border-[#15803D] cursor-pointer"><div className="w-14 h-14 rounded-2xl bg-green-50 flex items-center justify-center mb-5"><Pill className="w-8 h-8 text-[#15803D]" /></div><h2 className="text-2xl font-extrabold">Medication tracking</h2><p className="text-base text-slate-600 mt-2">Track medicine stock and daily use.</p></button><button type="button" onClick={() => setSection('materials')} className="min-h-[180px] rounded-3xl border border-slate-200 bg-white p-6 text-left hover:border-[#15803D] cursor-pointer"><div className="w-14 h-14 rounded-2xl bg-green-50 flex items-center justify-center mb-5"><Truck className="w-8 h-8 text-[#15803D]" /></div><h2 className="text-2xl font-extrabold">Materials tracking</h2><p className="text-base text-slate-600 mt-2">Track lorry loads and grinding materials.</p></button></div></div></div>;
  }

  if (section === 'materials') return (
    <WizardShell
      title="NSR Mill Materials"
      step={1}
      totalSteps={4}
      canGoBack={false}
      onBack={() => setSection('choose')}
      onHome={() => setSection('choose')}
      showShare={false}
    >
      <MaterialsPage onBack={() => setSection('choose')} />
    </WizardShell>
  );

  return (
    <>
      <WizardShell
        step={step === 5 ? 0 : step}
        totalSteps={4}
        flowTitle={step >= 2 && step <= 4 ? flowTitle : undefined}
        canGoBack={step >= 2 && step <= 4}
        onBack={handleBack}
        onHome={resetToHome}
        onOpenWhatsAppSummary={() => {
          setModalSubmission(null);
          setModalMode('live_summary');
          setModalOpen(true);
        }}
        // The home page already has one clear date selector. Show the compact
        // confirmation banner only after the user opens an entry flow.
        entryDate={flow ? entryDate : undefined}
        onChangeEntryDate={flow ? handleChangeEntryDate : undefined}
      >
        {loadError && (
          <div
            role="alert"
            className="mb-5 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-900"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle
                className="w-4 h-4 text-red-600 shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadStock(true)}
              className="min-h-[36px] px-3 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {step === 1 && showPreviousData && !flow && (
          <PreviousDataPage
            submissions={stockData?.recentSubmissions ?? []}
            date={entryDate}
            onDateChange={setEntryDate}
            onBack={() => setShowPreviousData(false)}
            onSaveEdit={handleSavePreviousEdit}
            onDeleteItem={handleDeleteItem}
            onDeleteGroup={handleDeleteGroup}
            onDeleteGroupItem={handleDeleteGroupItem}
            onDeleteEntry={handleDeleteEntry}
            onAddSet={() => { setShowPreviousData(false); handleSelectFlow('set'); }}
            refreshKey={dataRevision}
          />
        )}

        {flow === 'manageMedicines' && step === 1 && <MedicineManagementPage medicines={databaseMedicines} onBack={resetToHome} onRefresh={refreshAllData} />}

        {flow === 'materials' && step === 1 && <MaterialsPage onBack={resetToHome} />}

        {step === 1 && !showPreviousData && !flow && (
          <div className="space-y-6">
            <BackToSections onClick={() => setSection('choose')} />
            <Step1Home
              entryType={entryType}
              entryDate={entryDate}
              kpis={stockData?.kpis ?? null}
              loadingStock={loadingStock}
              refreshingStock={refreshingStock}
              completedSetsCount={completedSetsForDate.length}
              onChangeDateMode={handleChangeDateMode}
              onChangeEntryDate={setEntryDate}
              onRefreshStock={() => void loadStock(true)}
              onSelectFlow={handleSelectFlow}
              onOpenPreviousData={() => setShowPreviousData(true)}
            />
          </div>
        )}

        {flow === 'set' && (step === 2 || step === 3 || step === 4) && (
          <FlowASetWizard
            step={step}
            entryDate={entryDate}
            selectedGroups={selectedGroups}
            completedSetsForDate={completedSetsForDate}
            lines={setLines}
            markComplete={markGrindingComplete}
            stocks={stocks}
            stockByName={stockByName}
            submitting={submitting}
            submitError={submitError}
            onToggleGroup={handleToggleGroup}
            onSelectAllGroups={handleSelectAllGroups}
            onClearGroups={handleClearGroups}
            onUpdateLineMedicine={(id, medicineName) => {
              setSubmitError(null);
              setSetLines((prev) =>
                prev.map((l) => (l.id === id ? { ...l, medicineName } : l))
              );
            }}
            onUpdateLineQuantity={(id, key, value) => {
              setSubmitError(null);
              setSetLines((prev) =>
                prev.map((l) =>
                  l.id === id
                    ? { ...l, quantities: { ...l.quantities, [key]: value } }
                    : l
                )
              );
            }}
            onAddLine={() =>
              setSetLines((prev) => [...prev, createEmptySetLine()])
            }
            onRemoveLine={(id) =>
              setSetLines((prev) => {
                const next = prev.filter((l) => l.id !== id);
                return next.length > 0 ? next : [createEmptySetLine()];
              })
            }
            onToggleMarkComplete={setMarkGrindingComplete}
            onNext={() => {
              setSubmitError(null);
              setStep((prev) => (prev === 2 ? 3 : 4));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onConfirmSave={handleSaveFlowA}
          />
        )}

        {flow === 'medicine' && (step === 2 || step === 3 || step === 4) && (
          <FlowBMedicineWizard
            step={step}
            entryDate={entryDate}
            queuedEntries={queuedMedEntries}
            currentEntry={currentMedEntry}
            stocks={stocks}
            stockByName={stockByName}
            submitting={submitting}
            submitError={submitError}
            onSelectMedicine={(medicineName) => {
              const selectedDate = entryType === "Today's Entry" ? getISTDateString(0) : entryDate;
              const existing = stockData?.recentSubmissions
                ?.filter((submission) => submission.entryDate === selectedDate)
                .flatMap((submission) => submission.items.map((item, itemIndex) => ({ submission, item, itemIndex })))
                .find(({ item }) => item.medicineName.toLowerCase() === medicineName.toLowerCase());
              if (!existing) {
                setEditingSubmission(null);
                setCurrentMedEntry((prev) => ({ ...prev, medicineName }));
                return;
              }
              const batches = createEmptyBatchUsage();
              for (const key of Object.keys(batches) as BatchKey[]) batches[key] = Number(existing.item.batches?.[key] ?? 0) || 0;
              setEditingSubmission(existing.submission);
              setQueuedMedEntries([]);
              setCurrentMedEntry({
                id: nextId('existing'),
                medicineName: existing.item.medicineName,
                overrideEnabled: existing.item.openingOverride !== null,
                overrideValue: existing.item.openingOverride === null ? '' : String(existing.item.openingOverride),
                batches: Object.fromEntries(Object.entries(batches).map(([key, value]) => [key, value ? String(value) : ''])) as MedicineWizardEntry['batches'],
              });
            }}
            onUpdateCurrent={(patch) => {
              setSubmitError(null);
              setCurrentMedEntry((prev) => ({ ...prev, ...patch }));
            }}
            onUpdateCurrentBatch={(key: BatchKey, value: string) => {
              setSubmitError(null);
              setCurrentMedEntry((prev) => ({
                ...prev,
                batches: { ...prev.batches, [key]: value },
              }));
            }}
            onQueueAndAddAnother={() => {
              setQueuedMedEntries((prev) => [...prev, currentMedEntry]);
              setCurrentMedEntry(createEmptyMedEntry());
              setStep(2);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRemoveQueued={(id) => {
              if (currentMedEntry.id === id) {
                setCurrentMedEntry(createEmptyMedEntry());
              } else {
                setQueuedMedEntries((prev) => prev.filter((q) => q.id !== id));
              }
            }}
            onEditQueued={(id) => {
              const selected = [
                ...queuedMedEntries,
                ...(currentMedEntry.medicineName ? [currentMedEntry] : []),
              ].find((entry) => entry.id === id);
              if (!selected) return;
              setQueuedMedEntries((prev) => prev.filter((entry) => entry.id !== id));
              setCurrentMedEntry(selected);
              setStep(3);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoToReviewWithQueued={() => {
              setCurrentMedEntry(createEmptyMedEntry());
              setStep(4);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNext={() => {
              setSubmitError(null);
              setStep((prev) => (prev === 2 ? 3 : 4));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onConfirmSave={handleSaveFlowB}
          />
        )}

        {flow === 'godown' && (step === 2 || step === 3 || step === 4) && (
          <FlowCGodownWizard
            step={step}
            entryDate={entryDate}
            direction={godownDirection}
            lines={godownLines}
            stocks={stocks}
            stockByName={stockByName}
            submitting={submitting}
            submitError={submitError}
            onSelectDirection={setGodownDirection}
            onUpdateLine={(id, patch) => {
              setSubmitError(null);
              setGodownLines((prev) =>
                prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
              );
            }}
            onAddLine={() =>
              setGodownLines((prev) => [...prev, createEmptyGodownLine()])
            }
            onRemoveLine={(id) =>
              setGodownLines((prev) => {
                const next = prev.filter((l) => l.id !== id);
                return next.length > 0 ? next : [createEmptyGodownLine()];
              })
            }
            onNext={() => {
              setSubmitError(null);
              setStep((prev) => (prev === 2 ? 3 : 4));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onConfirmSave={handleSaveFlowC}
          />
        )}

        {step === 5 && lastSubmission && (
          <WizardSuccessScreen
            submission={lastSubmission}
            onOpenWhatsApp={() => {
              setModalSubmission(lastSubmission);
              setModalMode('post_submit');
              setModalOpen(true);
            }}
            onBackHome={resetToHome}
          />
        )}
      </WizardShell>

      <WhatsAppModal
        open={modalOpen}
        mode={modalMode}
        submission={modalSubmission}
        kpis={stockData?.kpis ?? null}
        stocks={stocks}
        liveSummaryText={stockData?.whatsappSummaryText ?? ''}
        reportDate={stockData?.kpis.reportDate ?? getISTDateString(0)}
        onLoadSummary={loadSummaryForDate}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
