import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { MASTER_MEDICINES } from './data/medicines';
import {
  getISTDateString,
  parseDecimalInput,
} from './lib/sheetSchema';
import type {
  BatchKey,
  EntryType,
  MedicineEntryDraft,
  MedicineStockItem,
  StockSummaryResponse,
  SubmissionRecord,
  SubmitPayload,
  SubmitResponse,
} from './types/inventory';
import { Header, type ActiveTab } from './components/Header';
import { KpiStrip } from './components/KpiStrip';
import { DailyEntryView } from './components/DailyEntryView';
import { CurrentStockView } from './components/CurrentStockView';
import { RecentSubmissionsView } from './components/RecentSubmissionsView';
import { WhatsAppModal } from './components/WhatsAppModal';

let draftSeq = 1;

function createEmptyDraft(medicineName = ''): MedicineEntryDraft {
  draftSeq += 1;
  return {
    id: `draft-${draftSeq}-${Date.now()}`,
    medicineName,
    overrideOpeningEnabled: false,
    overrideOpeningValue: '',
    batches: {
      b1b3: '',
      b2b5: '',
      b4b6: '',
      b8b9: '',
      b7b10: '',
      c1c2: '',
    },
    fromGodown: '',
    confirmRemove: false,
  };
}

function draftHasUserValues(draft: MedicineEntryDraft): boolean {
  if (draft.medicineName.trim() !== '') return true;
  if (draft.fromGodown.trim() !== '') return true;
  if (draft.overrideOpeningValue.trim() !== '') return true;
  return Object.values(draft.batches).some((v) => v.trim() !== '');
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
  const [activeTab, setActiveTab] = useState<ActiveTab>('entry');
  const [stockData, setStockData] = useState<StockSummaryResponse | null>(null);
  const [loadingStock, setLoadingStock] = useState(true);
  const [refreshingStock, setRefreshingStock] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [entryType, setEntryType] = useState<EntryType>("Today's Entry");
  const [entryDate, setEntryDate] = useState<string>(() => getISTDateString(0));
  const [drafts, setDrafts] = useState<MedicineEntryDraft[]>(() => [
    createEmptyDraft(),
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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

  const stocks = stockData?.stocks ?? FALLBACK_STOCKS;

  const stockByName = useMemo(() => {
    const map = new Map<string, MedicineStockItem>();
    for (const s of stocks) {
      map.set(s.name.toLowerCase(), s);
    }
    return map;
  }, [stocks]);

  function handleChangeEntryType(nextType: EntryType) {
    setEntryType(nextType);
    if (nextType === "Today's Entry") {
      setEntryDate(getISTDateString(0));
    } else if (nextType === 'Missed / Past Date Entry') {
      setEntryDate(getISTDateString(-1));
    }
  }

  function handleAddCard() {
    setDrafts((prev) => [...prev, createEmptyDraft()]);
  }

  function handleUpdateCard(id: string, patch: Partial<MedicineEntryDraft>) {
    setSubmitError(null);
    setDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  }

  function handleUpdateBatch(id: string, key: BatchKey, value: string) {
    setSubmitError(null);
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, batches: { ...d.batches, [key]: value } } : d
      )
    );
  }

  function handleRequestRemoveCard(id: string) {
    setDrafts((prev) => {
      if (prev.length <= 1) return prev;
      const target = prev.find((d) => d.id === id);
      if (!target) return prev;
      if (!draftHasUserValues(target)) {
        return prev.filter((d) => d.id !== id);
      }
      return prev.map((d) =>
        d.id === id ? { ...d, confirmRemove: true } : d
      );
    });
  }

  function handleConfirmRemoveCard(id: string) {
    setDrafts((prev) => {
      const next = prev.filter((d) => d.id !== id);
      return next.length > 0 ? next : [createEmptyDraft()];
    });
  }

  function handleCancelRemoveCard(id: string) {
    setDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, confirmRemove: false } : d))
    );
  }

  function handleQuickLogMedicine(medicineName: string) {
    setDrafts((prev) => {
      const alreadyExists = prev.some(
        (d) => d.medicineName.toLowerCase() === medicineName.toLowerCase()
      );
      if (alreadyExists) return prev;

      const firstEmptyIdx = prev.findIndex((d) => !draftHasUserValues(d));
      if (firstEmptyIdx >= 0) {
        return prev.map((d, idx) =>
          idx === firstEmptyIdx ? { ...d, medicineName } : d
        );
      }
      return [...prev, createEmptyDraft(medicineName)];
    });
    setActiveTab('entry');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit() {
    setSubmitError(null);
    setSubmitting(true);

    try {
      const payload: SubmitPayload = {
        entryType,
        entryDate:
          entryType === "Today's Entry" ? getISTDateString(0) : entryDate,
        items: drafts.map((draft) => ({
          medicineName: draft.medicineName.trim(),
          openingOverride:
            draft.overrideOpeningEnabled &&
            draft.overrideOpeningValue.trim() !== ''
              ? parseDecimalInput(draft.overrideOpeningValue)
              : null,
          batches: {
            b1b3: parseDecimalInput(draft.batches.b1b3),
            b2b5: parseDecimalInput(draft.batches.b2b5),
            b4b6: parseDecimalInput(draft.batches.b4b6),
            b8b9: parseDecimalInput(draft.batches.b8b9),
            b7b10: parseDecimalInput(draft.batches.b7b10),
            c1c2: parseDecimalInput(draft.batches.c1c2),
          },
          fromGodown: parseDecimalInput(draft.fromGodown),
        })),
      };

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
      setDrafts([createEmptyDraft()]);
      setModalSubmission(data.submission);
      setModalMode('post_submit');
      setModalOpen(true);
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

  function handleOpenLiveSummary() {
    setModalSubmission(null);
    setModalMode('live_summary');
    setModalOpen(true);
  }

  function handleShareSubmission(record: SubmissionRecord) {
    setModalSubmission(record);
    setModalMode('post_submit');
    setModalOpen(true);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenWhatsAppSummary={handleOpenLiveSummary}
        submissionCount={stockData?.recentSubmissions.length ?? 0}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {loadError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-900"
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

        <KpiStrip
          kpis={stockData?.kpis ?? null}
          loading={loadingStock}
          refreshing={refreshingStock}
          onRefresh={() => void loadStock(true)}
        />

        {activeTab === 'entry' && (
          <DailyEntryView
            entryType={entryType}
            entryDate={entryDate}
            drafts={drafts}
            stocks={stocks}
            stockByName={stockByName}
            submitting={submitting}
            submitError={submitError}
            onChangeEntryType={handleChangeEntryType}
            onChangeEntryDate={setEntryDate}
            onAddCard={handleAddCard}
            onUpdateCard={handleUpdateCard}
            onUpdateBatch={handleUpdateBatch}
            onRequestRemoveCard={handleRequestRemoveCard}
            onConfirmRemoveCard={handleConfirmRemoveCard}
            onCancelRemoveCard={handleCancelRemoveCard}
            onSubmit={() => void handleSubmit()}
          />
        )}

        {activeTab === 'stock' && (
          <CurrentStockView
            stocks={stocks}
            loading={loadingStock}
            onQuickLogMedicine={handleQuickLogMedicine}
          />
        )}

        {activeTab === 'history' && (
          <RecentSubmissionsView
            submissions={stockData?.recentSubmissions ?? []}
            onShareSubmission={handleShareSubmission}
            onStartNewEntry={() => setActiveTab('entry')}
          />
        )}
      </main>

      <WhatsAppModal
        open={modalOpen}
        mode={modalMode}
        submission={modalSubmission}
        kpis={stockData?.kpis ?? null}
        stocks={stocks}
        liveSummaryText={stockData?.whatsappSummaryText ?? ''}
        reportDate={stockData?.kpis.reportDate ?? getISTDateString(0)}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
