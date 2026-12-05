import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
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
import { PreviousDataView } from './components/PreviousDataView';
import { AddMedicinePage } from './components/AddMedicinePage';
import { ManageMedicinesPage } from './components/ManageMedicinesPage';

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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [customMedicineNames, setCustomMedicineNames] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('nsr-custom-medicines') ?? '[]'); } catch { return []; }
  });
  const [customMedicineUnits, setCustomMedicineUnits] = useState<Record<string, 'kg' | 'lit'>>(() => { try { return JSON.parse(localStorage.getItem('nsr-custom-medicine-units') ?? '{}'); } catch { return {}; } });
  const [deletedMedicineNames, setDeletedMedicineNames] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('nsr-deleted-medicines') ?? '[]'); } catch { return []; } });

  // Wizard Navigation State
  const [flow, setFlow] = useState<WizardFlowId | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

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

  useEffect(() => {
    void fetch('/api/medicines').then(async (response) => {
      if (!response.ok) throw new Error('Unable to load medicine list.');
      const data = await response.json() as { medicines: Array<{ name: string; uom: 'kg' | 'lit' }> };
      setDatabaseMedicines(data.medicines);
    }).catch(() => { /* The local list remains available until the database table is created. */ });
  }, []);

  const stocks = useMemo(() => {
    const base = (stockData?.stocks ?? FALLBACK_STOCKS).filter((item) => !deletedMedicineNames.some((name) => name.toLowerCase() === item.name.toLowerCase())).map((item) => ({ ...item, uom: customMedicineUnits[item.name] ?? item.uom }));
    const known = new Set(base.map((item) => item.name.toLowerCase()));
    return [...base, ...customMedicineNames.filter((name) => !deletedMedicineNames.some((deleted) => deleted.toLowerCase() === name.toLowerCase())).filter((name) => !known.has(name.toLowerCase())).map((name) => ({ name, uom: customMedicineUnits[name] ?? getMedicineUom(name), openingStock: 0, fromGodown: 0, batchUsage: 0, closingStock: 0 }))];
  }, [stockData, customMedicineNames, customMedicineUnits, deletedMedicineNames]);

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
    setShowPreviousData(false);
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

  function handleSelectFlow(nextFlow: WizardFlowId) {
    setSubmitError(null);
    setFlow(nextFlow);
    // Medicine management is a page, not a wizard step.
    setStep(nextFlow === 'manageMedicines' || nextFlow === 'addMedicine' ? 1 : 2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleEditSubmission(submission: SubmissionRecord) {
    setShowPreviousData(false);
    setEditingSubmission(submission);
    setEntryType(submission.entryType);
    setEntryDate(submission.entryDate);
    setFlow('medicine');
    const entries = submission.items.map((item) => {
      const batches = createEmptyBatchUsage();
      for (const key of Object.keys(batches) as BatchKey[]) {
        batches[key] = Number(item.batches?.[key] ?? 0) || 0;
      }
      return {
        id: nextId('edit'),
        medicineName: item.medicineName,
        overrideEnabled: item.openingOverride !== null,
        overrideValue:
          item.openingOverride === null ? '' : String(item.openingOverride),
        batches: Object.fromEntries(
          Object.entries(batches).map(([key, value]) => [key, value ? String(value) : ''])
        ) as MedicineWizardEntry['batches'],
      };
    });
    setQueuedMedEntries(entries.slice(0, -1));
    setCurrentMedEntry(entries[entries.length - 1] ?? createEmptyMedEntry());
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

      setStockData(data.updatedStock);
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

  async function handleDeleteEntry(submission: SubmissionRecord) {
    setSubmitError(null);
    try {
      const res = await fetch(`/api/entries/${submission.id}`, { method: 'DELETE' });
      const data = await res.json() as { ok?: boolean; error?: string; updatedStock?: StockSummaryResponse };
      if (!res.ok || !data.ok || !data.updatedStock) throw new Error(data.error || 'Could not delete entry.');
      setStockData(data.updatedStock);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not delete entry.');
    }
  }

  async function handleDeleteItem(submission: SubmissionRecord, itemIndex: number) {
    setSubmitError(null);
    try {
      const res = await fetch(`/api/entries/${submission.id}/items/${itemIndex}`, { method: 'DELETE' });
      const data = await res.json() as { ok?: boolean; error?: string; updatedStock?: StockSummaryResponse };
      if (!res.ok || !data.ok || !data.updatedStock) throw new Error(data.error || 'Could not delete medicine entry.');
      setStockData(data.updatedStock);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not delete medicine entry.');
    }
  }

  function handleSaveFlowA() {
    if (selectedGroups.length === 0) return;

    const effectiveDate =
      entryType === "Today's Entry" ? getISTDateString(0) : entryDate;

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

    const effectiveDate =
      entryType === "Today's Entry" ? getISTDateString(0) : entryDate;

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
    const effectiveDate =
      entryType === "Today's Entry" ? getISTDateString(0) : entryDate;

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

  function handleSaveInlineEdit(
    submission: SubmissionRecord,
    itemIndex: number,
    editedItem: SubmissionRecord['items'][number]
  ) {
    const items = submission.items.map((item, index) =>
      index === itemIndex
        ? {
            medicineName: editedItem.medicineName,
            openingOverride: editedItem.openingOverride,
            batches: editedItem.batches,
            fromGodown: editedItem.fromGodown,
          }
        : {
            medicineName: item.medicineName,
            openingOverride: item.openingOverride,
            batches: item.batches,
            fromGodown: item.fromGodown,
          }
    );
    void submitPayload({
      entryType: submission.entryType,
      entryDate: submission.entryDate,
      items,
      editId: submission.id,
    });
  }

  const loadSummaryForDate = useCallback(async (date: string): Promise<StockSummaryResponse> => {
    const response = await fetch(`/api/summary?date=${encodeURIComponent(date)}`, { cache: 'no-store' });
    const data = await response.json() as StockSummaryResponse & { error?: string };
    if (!response.ok) throw new Error(data.error || 'Could not load report for this date.');
    return data;
  }, []);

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

        {step === 1 && showPreviousData && (
          <PreviousDataView submissions={stockData?.recentSubmissions ?? []} onBack={() => setShowPreviousData(false)} onEdit={handleEditSubmission} onSaveInline={handleSaveInlineEdit} onDeleteEntry={handleDeleteEntry} onDeleteItem={handleDeleteItem} />
        )}

        {step === 1 && !showPreviousData && !flow && (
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
        )}

        {flow === 'addMedicine' && step === 1 && (
          <AddMedicinePage onBack={resetToHome} onManage={() => { setFlow('manageMedicines'); setStep(1); }} onSave={(name, uom) => {
            if (stocks.some((item) => item.name.toLowerCase() === name.toLowerCase())) { setSubmitError(`${name} is already in the medicine list.`); return; }
            const nextNames = [...customMedicineNames, name]; const nextUnits = { ...customMedicineUnits, [name]: uom };
            setCustomMedicineNames(nextNames); setCustomMedicineUnits(nextUnits);
            localStorage.setItem('nsr-custom-medicines', JSON.stringify(nextNames)); localStorage.setItem('nsr-custom-medicine-units', JSON.stringify(nextUnits));
            resetToHome();
          }} />
        )}

        {flow === 'manageMedicines' && step === 1 && <ManageMedicinesPage medicines={(databaseMedicines.length ? databaseMedicines.map((medicine) => ({ ...medicine, openingStock: 0, fromGodown: 0, batchUsage: 0, closingStock: 0 })) : [...stocks, ...MASTER_MEDICINES.filter((m) => !deletedMedicineNames.some((deleted) => deleted.toLowerCase() === m.name.toLowerCase()) && !stocks.some((s) => s.name.toLowerCase() === m.name.toLowerCase())).map((m) => ({ name: m.name, uom: customMedicineUnits[m.name] ?? m.uom, openingStock: 0, fromGodown: 0, batchUsage: 0, closingStock: 0 }))])} customNames={customMedicineNames} onBack={resetToHome} onSave={async (oldName, name, uom) => { const response = await fetch('/api/medicines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oldName, name, uom }) }); if (!response.ok) { setSubmitError('Could not save medicine. Please try again.'); return; } const data = await response.json() as { medicines: Array<{ id?: string; name: string; uom: 'kg' | 'lit' }> }; setDatabaseMedicines(data.medicines); }} onDelete={async (id) => { if (!id) { setSubmitError('This medicine has no database ID. Refresh the page and try again.'); return; } const response = await fetch(`/api/medicines/${encodeURIComponent(id)}`, { method: 'DELETE' }); if (!response.ok) { setSubmitError('Could not delete medicine. Please try again.'); return; } const data = await response.json() as { medicines: Array<{ id?: string; name: string; uom: 'kg' | 'lit' }> }; setDatabaseMedicines(data.medicines); }} />}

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
            onAddNewMedicine={() => { setFlow('addMedicine'); setStep(1); }}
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
