import {
  CONFIRMED_OPENING_STOCK_2026_11_28,
  DEMO_INITIAL_STOCK_MAP,
  MASTER_MEDICINES,
  getMedicineUom,
} from '../data/medicines.ts';
import {
  VALID_BATCH_GROUPS,
  BATCH_FIELDS,
  buildSheetRows,
  createEmptyBatchUsage,
  formatLiveStockWhatsApp,
  formatSubmissionWhatsApp,
  getISTDateString,
  getISTTimestampString,
  roundQty,
  sumBatches,
} from '../lib/sheetSchema.ts';
import type {
  BatchGroupLabel,
  BatchUsage,
  EntryType,
  MedicineStockItem,
  MedicineSubmissionItem,
  StockSummaryResponse,
  SubmissionRecord,
  SubmitPayload,
  SubmitResponse,
} from '../types/inventory.ts';

interface DemoLedgerState {
  reportDate: string;
  stocks: Map<string, MedicineStockItem>;
  recentSubmissions: SubmissionRecord[];
  completedSetsByDate: Record<string, BatchGroupLabel[]>;
}

function createInitialDemoLedger(): DemoLedgerState {
  const openingDate = '2026-11-28';

  const stocks = new Map<string, MedicineStockItem>();
  for (const med of MASTER_MEDICINES) {
    const base = DEMO_INITIAL_STOCK_MAP[med.name] ?? 0;
    stocks.set(med.name, {
      name: med.name,
      uom: med.uom,
      openingStock: base,
      fromGodown: 0,
      batches: createEmptyBatchUsage(),
      batchUsage: 0,
      closingStock: base,
      lastUpdated: base > 0 ? openingDate : undefined,
    });
  }

  const openingItems: MedicineSubmissionItem[] =
    CONFIRMED_OPENING_STOCK_2026_11_28.map((item) => ({
      medicineName: item.name,
      uom: item.uom,
      expectedOpening: 0,
      openingOverride: item.openingStock,
      effectiveOpening: item.openingStock,
      batches: createEmptyBatchUsage(),
      totalBatchUsage: 0,
      fromGodown: 0,
      closingStock: item.openingStock,
    }));

  const openingSub: SubmissionRecord = {
    id: 'sub-opening-2026-11-28',
    timestampIST: '2026-11-28 00:00:00',
    entryType: 'Opening Stock',
    entryDate: openingDate,
    rowsAppended: Math.ceil(openingItems.length / 5),
    items: openingItems,
    totalFromGodown: 0,
    totalBatchUsage: 0,
    whatsappText: '',
  };
  openingSub.whatsappText = formatSubmissionWhatsApp(openingSub);

  return {
    reportDate: openingDate,
    stocks,
    recentSubmissions: [openingSub],
    completedSetsByDate: {},
  };
}

const demoLedger: DemoLedgerState = createInitialDemoLedger();

function normalizeBatchGroupList(raw: unknown): BatchGroupLabel[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((v) => String(v || '').trim().toUpperCase() as BatchGroupLabel)
        .filter((v) => VALID_BATCH_GROUPS.has(v))
    )
  );
}

function sanitizeCompletedSetsMap(
  raw: unknown
): Record<string, BatchGroupLabel[]> {
  const out: Record<string, BatchGroupLabel[]> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [dateKey, list] of Object.entries(raw as Record<string, unknown>)) {
    const clean = normalizeBatchGroupList(list);
    if (clean.length > 0) {
      out[dateKey] = clean;
    }
  }
  return out;
}

function recordCompletedSets(
  map: Record<string, BatchGroupLabel[]>,
  date: string,
  groups: BatchGroupLabel[]
): Record<string, BatchGroupLabel[]> {
  if (groups.length === 0) return { ...map };
  const merged = Array.from(new Set([...(map[date] ?? []), ...groups]));
  return {
    ...map,
    [date]: merged,
  };
}

function buildDemoSummaryResponse(): StockSummaryResponse {
  const stocks = Array.from(demoLedger.stocks.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const totalOpeningStock = roundQty(
    stocks.reduce((acc, s) => acc + s.openingStock, 0)
  );
  const totalFromGodown = roundQty(
    stocks.reduce((acc, s) => acc + s.fromGodown, 0)
  );
  const totalBatchUsage = roundQty(
    stocks.reduce((acc, s) => acc + s.batchUsage, 0)
  );
  const totalClosingStock = roundQty(
    stocks.reduce((acc, s) => acc + s.closingStock, 0)
  );
  const activeMedicineCount = stocks.filter((s) => s.closingStock > 0).length;

  const response: StockSummaryResponse = {
    source: 'demo_ledger',
    kpis: {
      reportDate: demoLedger.reportDate,
      totalOpeningStock,
      totalFromGodown,
      totalBatchUsage,
      totalClosingStock,
      activeMedicineCount,
    },
    stocks,
    recentSubmissions: demoLedger.recentSubmissions,
    completedSetsByDate: { ...demoLedger.completedSetsByDate },
    whatsappSummaryText: '',
  };

  response.whatsappSummaryText = formatLiveStockWhatsApp(response);
  return response;
}

function normalizeBatches(raw: unknown): BatchUsage {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    b1b3: roundQty(Number(b.b1b3 ?? 0) || 0),
    b2b5: roundQty(Number(b.b2b5 ?? 0) || 0),
    b4b6: roundQty(Number(b.b4b6 ?? 0) || 0),
    b8b9: roundQty(Number(b.b8b9 ?? 0) || 0),
    b7b10: roundQty(Number(b.b7b10 ?? 0) || 0),
    c1c2: roundQty(Number(b.c1c2 ?? 0) || 0),
    g1g2: roundQty(Number(b.g1g2 ?? 0) || 0),
  };
}

function addBatchUsage(a: BatchUsage, b: BatchUsage): BatchUsage {
  return {
    b1b3: roundQty(a.b1b3 + b.b1b3),
    b2b5: roundQty(a.b2b5 + b.b2b5),
    b4b6: roundQty(a.b4b6 + b.b4b6),
    b8b9: roundQty(a.b8b9 + b.b8b9),
    b7b10: roundQty(a.b7b10 + b.b7b10),
    c1c2: roundQty(a.c1c2 + b.c1c2),
    g1g2: roundQty(a.g1g2 + b.g1g2),
  };
}

function enrichStocksWithSubmissionBatches(
  stocks: MedicineStockItem[],
  recentSubmissions: SubmissionRecord[],
  reportDate: string
): MedicineStockItem[] {
  const hasRemoteBatches = stocks.some(
    (s) => s.batches && sumBatches(s.batches) > 0
  );
  if (hasRemoteBatches || recentSubmissions.length === 0) {
    return stocks;
  }

  const byMed = new Map<string, BatchUsage>();
  for (const sub of recentSubmissions) {
    if (sub.entryDate !== reportDate) continue;
    for (const item of sub.items || []) {
      const key = item.medicineName.trim().toLowerCase();
      const prev = byMed.get(key) ?? createEmptyBatchUsage();
      byMed.set(key, addBatchUsage(prev, normalizeBatches(item.batches)));
    }
  }

  if (byMed.size === 0) return stocks;

  return stocks.map((s) => {
    const agg = byMed.get(s.name.toLowerCase());
    if (!agg) return s;
    const aggSum = sumBatches(agg);
    return {
      ...s,
      batches: agg,
      batchUsage: s.batchUsage > 0 ? s.batchUsage : aggSum,
    };
  });
}

function mergeRemoteStocksWithMaster(
  remoteStocks: Array<Partial<MedicineStockItem>> | undefined
): MedicineStockItem[] {
  const byName = new Map<string, MedicineStockItem>();

  for (const med of MASTER_MEDICINES) {
    byName.set(med.name.toLowerCase(), {
      name: med.name,
      uom: med.uom,
      openingStock: 0,
      fromGodown: 0,
      batches: createEmptyBatchUsage(),
      batchUsage: 0,
      closingStock: 0,
    });
  }

  if (Array.isArray(remoteStocks)) {
    for (const raw of remoteStocks) {
      if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) continue;
      const cleanName = raw.name.trim();
      const key = cleanName.toLowerCase();
      const existing = byName.get(key);
      const uom =
        raw.uom === 'lit' || raw.uom === 'kg'
          ? raw.uom
          : existing?.uom ?? getMedicineUom(cleanName);
      const batches = normalizeBatches(raw.batches);
      const batchSum = sumBatches(batches);
      const rawUsage = roundQty(Number(raw.batchUsage ?? 0) || 0);

      byName.set(key, {
        name: existing?.name ?? cleanName,
        uom,
        openingStock: roundQty(
          Number(raw.openingStock ?? raw.closingStock ?? 0) || 0
        ),
        fromGodown: roundQty(Number(raw.fromGodown ?? 0) || 0),
        batches,
        batchUsage: rawUsage > 0 ? rawUsage : batchSum,
        closingStock: roundQty(Number(raw.closingStock ?? 0) || 0),
        lastUpdated:
          typeof raw.lastUpdated === 'string' ? raw.lastUpdated : undefined,
      });
    }
  }

  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function getAppsScriptConfig() {
  const url = (process.env.APPS_SCRIPT_WEBHOOK_URL || '').trim();
  const secret = (process.env.APPS_SCRIPT_SECRET || '').trim();
  return { url, secret };
}

function getSupabaseConfig() {
  return {
    url: (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/$/, ''),
    key: (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim(),
  };
}

function supabaseHeaders(key: string, json = false) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...(json ? { 'Content-Type': 'application/json', Prefer: 'return=representation' } : {}),
  };
}

export interface MedicineCatalogRecord { id?: string; name: string; uom: 'kg' | 'lit'; is_active: boolean; }

export async function fetchMedicineCatalog(): Promise<MedicineCatalogRecord[]> {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) throw new Error('Medicine management needs the database connection.');
  const res = await fetch(`${url}/rest/v1/medicines?select=id,name,uom,is_active&order=name.asc`, { headers: supabaseHeaders(key) });
  if (!res.ok) throw new Error(`Medicine read failed with HTTP ${res.status}`);
  const rows = (await res.json()) as MedicineCatalogRecord[];
  // Seed only an empty catalog. A renamed default must not reappear on refresh.
  if (!rows.length) {
    const seed = await fetch(`${url}/rest/v1/medicines`, { method: 'POST', headers: { ...supabaseHeaders(key, true), Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(MASTER_MEDICINES.map((medicine) => ({ name: medicine.name, uom: medicine.uom, is_active: true }))) });
    if (!seed.ok) throw new Error(`Medicine catalog seed failed with HTTP ${seed.status}`);
    const refreshed = await fetch(`${url}/rest/v1/medicines?select=id,name,uom,is_active&order=name.asc`, { headers: supabaseHeaders(key) });
    if (!refreshed.ok) throw new Error(`Medicine catalog refresh failed with HTTP ${refreshed.status}`);
    return ((await refreshed.json()) as MedicineCatalogRecord[]).filter((row) => row.is_active);
  }
  return rows.filter((row) => row.is_active);
}

export async function saveMedicine(oldName: string, name: string, uom: 'kg' | 'lit'): Promise<MedicineCatalogRecord[]> {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) throw new Error('Medicine management needs the database connection.');
  if (!name.trim()) throw new Error('Medicine name is required.');
  const catalog = await fetchMedicineCatalog();
  const previous = oldName.trim() ? catalog.find(m => m.name === oldName.trim()) : undefined;
  if (oldName.trim() && !previous?.id) throw new Error('Medicine changed. Please refresh the list.');
  if (catalog.some(m => m.id !== previous?.id && m.name.toLowerCase() === name.trim().toLowerCase())) {
    throw new Error('This medicine is already in the list.');
  }
  // A rename must retain the ID used in stock entries. Re-adding an archived name restores it.
  const endpoint = previous ? 'id=eq.' + encodeURIComponent(previous.id!) + '&is_active=eq.true' : 'on_conflict=name';
  const result = await fetch(`${url}/rest/v1/medicines?${endpoint}`, {
    method: previous ? 'PATCH' : 'POST',
    headers: { ...supabaseHeaders(key, true), Prefer: previous ? 'return=representation' : 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ name: name.trim(), uom, is_active: true }),
  });
  if (!result.ok || !(await result.json()).length) throw new Error('Could not save this medicine. Check its name and try again.');
  return fetchMedicineCatalog();
}

export async function deleteMedicine(id: string): Promise<MedicineCatalogRecord[]> {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) throw new Error('Medicine management needs the database connection.');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid medicine id.');
  const res = await fetch(`${url}/rest/v1/medicines?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: supabaseHeaders(key, true), body: JSON.stringify({ is_active: false }) });
  if (!res.ok) throw new Error(`Medicine delete failed with HTTP ${res.status}`);
  return fetchMedicineCatalog();
}

interface InventoryRow {
  id: string;
  entry_date: string;
  entry_type: EntryType;
  created_at: string;
  completed_sets?: BatchGroupLabel[];
  transfer_direction?: 'in' | 'out';
  items: MedicineSubmissionItem[];
}

async function fetchSupabaseSummary(selectedDate?: string): Promise<StockSummaryResponse> {
  const { url, key } = getSupabaseConfig();
  // Read all movements up to the requested day, including late submissions.
  // Page by a stable order so the database row limit cannot cut off opening stock.
  const query = new URLSearchParams({ select: '*', order: 'entry_date.desc,created_at.desc,id.desc' });
  if (selectedDate) query.set('entry_date', 'lte.' + selectedDate);
  const rows: InventoryRow[] = [];
  const pageSize = 500;
  while (true) {
    const res = await fetch(`${url}/rest/v1/inventory_entries?${query}&limit=${pageSize}&offset=${rows.length}`, {
      headers: supabaseHeaders(key),
    });
    if (!res.ok) throw new Error(`Supabase read failed with HTTP ${res.status}`);
    const page = await res.json() as InventoryRow[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return buildSupabaseSummary(rows, selectedDate);
}

function buildSupabaseSummary(rows: InventoryRow[], selectedDate?: string): StockSummaryResponse {
  // A saved closing amount is a snapshot. Recompute it from the original movements
  // so backdated receipts, edits and removals flow through every subsequent day.
  const chronological = rows.reverse().filter(row => !selectedDate || row.entry_date <= selectedDate);
  chronological.sort((a, b) => a.entry_date.localeCompare(b.entry_date)
    || Number(b.entry_type === 'Opening Stock') - Number(a.entry_type === 'Opening Stock'));
  const reportDate = selectedDate ?? chronological.at(-1)?.entry_date ?? getISTDateString(0);
  const idsByName = new Map<string, string>();
  for (const row of chronological) {
    for (const item of row.items ?? []) {
      if (item.medicineId) idsByName.set(item.medicineName.toLowerCase(), item.medicineId);
    }
  }

  const balances = new Map<string, MedicineStockItem>();
  const completedSetsByDate: Record<string, BatchGroupLabel[]> = {};
  const recentSubmissions: SubmissionRecord[] = [];
  for (const [index, row] of chronological.entries()) {
    const today = row.entry_date === reportDate;
    if ((!selectedDate || today) && row.completed_sets?.length) {
      const done = completedSetsByDate[row.entry_date] ?? [];
      completedSetsByDate[row.entry_date] = [...new Set([...done, ...row.completed_sets])];
    }
    const items = (row.items ?? []).map(saved => {
      const name = saved.medicineName.toLowerCase();
      const id = saved.medicineId ?? idsByName.get(name);
      const key = id ?? name;
      const previous = balances.get(key);
      const batches = normalizeBatches(saved.batches);
      const totalBatchUsage = sumBatches(batches);
      const expectedOpening = previous?.closingStock ?? 0;
      const effectiveOpening = saved.openingOverride ?? expectedOpening;
      const fromGodown = saved.fromGodown ?? 0;
      const closingStock = roundQty(effectiveOpening + fromGodown - totalBatchUsage);
      const uom = saved.uom ?? getMedicineUom(saved.medicineName);

      // Earlier days contribute only their remaining stock. No old transfers or
      // set usage should appear as new activity on the selected date.
      const started = previous?.lastUpdated === reportDate;
      const dailyBatches = today
        ? addBatchUsage(previous?.batches ?? createEmptyBatchUsage(), batches)
        : createEmptyBatchUsage();
      balances.set(key, {
        id, name: saved.medicineName, uom, lastUpdated: row.entry_date,
        openingStock: today ? (started ? previous.openingStock : effectiveOpening) : closingStock,
        fromGodown: today ? roundQty((previous?.fromGodown ?? 0) + fromGodown) : 0,
        batches: dailyBatches, batchUsage: sumBatches(dailyBatches), closingStock,
      });
      return { ...saved, uom, batches, expectedOpening, effectiveOpening, fromGodown, totalBatchUsage, closingStock };
    });

    if (selectedDate ? !today : index < chronological.length - 50) continue;
    const record: SubmissionRecord = {
      id: row.id, timestampIST: row.created_at, entryType: row.entry_type,
      entryDate: row.entry_date, completedSets: row.completed_sets ?? [],
      transferDirection: row.transfer_direction, rowsAppended: 1, items,
      totalFromGodown: roundQty(items.reduce((sum, i) => sum + i.fromGodown, 0)),
      totalBatchUsage: roundQty(items.reduce((sum, i) => sum + i.totalBatchUsage, 0)),
      whatsappText: '',
    };
    record.whatsappText = formatSubmissionWhatsApp(record);
    recentSubmissions.push(record);
  }

  const stocks = [...balances.values()].sort((a, b) => a.name.localeCompare(b.name));
  const total = (field: 'openingStock' | 'fromGodown' | 'batchUsage' | 'closingStock') =>
    roundQty(stocks.reduce((sum, item) => sum + item[field], 0));
  const summary: StockSummaryResponse = {
    source: 'supabase', stocks, recentSubmissions: recentSubmissions.reverse(), completedSetsByDate,
    kpis: {
      reportDate, totalOpeningStock: total('openingStock'), totalFromGodown: total('fromGodown'),
      totalBatchUsage: total('batchUsage'), totalClosingStock: total('closingStock'),
      activeMedicineCount: stocks.filter(item => item.closingStock > 0).length,
    },
    whatsappSummaryText: '',
  };
  summary.whatsappSummaryText = formatLiveStockWhatsApp(summary);
  return summary;
}

export async function fetchStockSummaryForDate(reportDate: string): Promise<StockSummaryResponse> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) throw new Error('Invalid report date.');
  const supabase = getSupabaseConfig();
  if (supabase.url && supabase.key) return fetchSupabaseSummary(reportDate);
  const summary = await fetchStockSummary();
  return { ...summary, kpis: { ...summary.kpis, reportDate } };
}

export async function fetchStockSummary(): Promise<StockSummaryResponse> {
  const supabase = getSupabaseConfig();
  if (supabase.url && supabase.key) return fetchSupabaseSummary();
  const { url, secret } = getAppsScriptConfig();

  if (!url) {
    return buildDemoSummaryResponse();
  }

  const endpoint = new URL(url);
  if (secret) {
    endpoint.searchParams.set('secret', secret);
  }

  const res = await fetch(endpoint.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Google Sheet bridge returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    reportDate?: string;
    kpis?: Partial<StockSummaryResponse['kpis']>;
    stocks?: Array<Partial<MedicineStockItem>>;
    recentSubmissions?: SubmissionRecord[];
    completedSetsByDate?: Record<string, BatchGroupLabel[]>;
    whatsappSummaryText?: string;
  };

  if (data.ok === false) {
    throw new Error(data.error || 'Apps Script rejected stock request');
  }

  const reportDate =
    data.kpis?.reportDate || data.reportDate || getISTDateString(0);
  const recentSubmissions = Array.isArray(data.recentSubmissions)
    ? data.recentSubmissions
    : [];
  const stocks = enrichStocksWithSubmissionBatches(
    mergeRemoteStocksWithMaster(data.stocks),
    recentSubmissions,
    reportDate
  );

  const sumOpening = roundQty(
    stocks.reduce((acc, item) => acc + item.openingStock, 0)
  );
  const sumGodown = roundQty(
    stocks.reduce((acc, item) => acc + item.fromGodown, 0)
  );
  const sumUsage = roundQty(
    stocks.reduce((acc, item) => acc + item.batchUsage, 0)
  );
  const sumClosing = roundQty(
    stocks.reduce((acc, item) => acc + item.closingStock, 0)
  );

  const totalOpeningStock = roundQty(
    data.kpis?.totalOpeningStock || sumOpening
  );
  const totalFromGodown = roundQty(data.kpis?.totalFromGodown || sumGodown);
  const totalBatchUsage = roundQty(data.kpis?.totalBatchUsage || sumUsage);
  const totalClosingStock = roundQty(
    data.kpis?.totalClosingStock || sumClosing
  );

  const summary: StockSummaryResponse = {
    source: 'google_sheets',
    kpis: {
      reportDate,
      totalOpeningStock,
      totalFromGodown,
      totalBatchUsage,
      totalClosingStock,
      activeMedicineCount: stocks.filter((s) => s.closingStock > 0).length,
    },
    stocks,
    recentSubmissions,
    completedSetsByDate: sanitizeCompletedSetsMap(data.completedSetsByDate),
    whatsappSummaryText: '',
  };

  summary.whatsappSummaryText =
    typeof data.whatsappSummaryText === 'string' &&
    data.whatsappSummaryText.trim()
      ? data.whatsappSummaryText
      : formatLiveStockWhatsApp(summary);

  return summary;
}

export async function deleteInventoryEntry(id: string): Promise<StockSummaryResponse> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid entry id.');
  const supabase = getSupabaseConfig();
  if (!supabase.url || !supabase.key) throw new Error('Delete is available only with the database connection.');
  const res = await fetch(`${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: supabaseHeaders(supabase.key, true) });
  if (!res.ok) throw new Error(`Delete failed with HTTP ${res.status}`);
  return fetchSupabaseSummary();
}

export async function deleteInventoryItem(entryId: string, itemIndex: number): Promise<StockSummaryResponse> {
  if (!/^[0-9a-f-]{36}$/i.test(entryId) || !Number.isInteger(itemIndex) || itemIndex < 0) throw new Error('Invalid medicine entry.');
  const supabase = getSupabaseConfig();
  if (!supabase.url || !supabase.key) throw new Error('Delete is available only with the database connection.');
  const read = await fetch(`${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(entryId)}&select=id,items`, { headers: supabaseHeaders(supabase.key) });
  if (!read.ok) throw new Error(`Medicine entry read failed with HTTP ${read.status}`);
  const rows = (await read.json()) as Array<{ id: string; items: MedicineSubmissionItem[] }>;
  const row = rows[0];
  if (!row || itemIndex >= row.items.length) throw new Error('Medicine entry was not found.');
  const items = row.items.filter((_, index) => index !== itemIndex);
  if (items.length === 0) return deleteInventoryEntry(entryId);
  const update = await fetch(`${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(entryId)}`, { method: 'PATCH', headers: supabaseHeaders(supabase.key, true), body: JSON.stringify({ items }) });
  if (!update.ok) throw new Error(`Medicine entry delete failed with HTTP ${update.status}`);
  const removedId = row.items[itemIndex].medicineId;
  if (removedId) await removeMedicineLinks(entryId, [removedId]);
  return fetchSupabaseSummary();
}

export function deleteInventoryGroup(entryId: string, group: BatchGroupLabel) {
  return clearGroupUsage(entryId, group);
}

export async function deleteInventoryGroupItem(entryId: string, group: BatchGroupLabel, itemIndex: number) {
  if (!Number.isSafeInteger(itemIndex) || itemIndex < 0) throw new Error('Invalid medicine entry.');
  return clearGroupUsage(entryId, group, itemIndex);
}

async function clearGroupUsage(entryId: string, group: BatchGroupLabel, itemIndex?: number): Promise<StockSummaryResponse> {
  const field = BATCH_FIELDS.find(candidate => candidate.label === group);
  if (!/^[0-9a-f-]{36}$/i.test(entryId) || !field) throw new Error('Invalid batch group entry.');
  const { url, key } = getSupabaseConfig();
  if (!url || !key) throw new Error('Delete is available only with the database connection.');
  const endpoint = `${url}/rest/v1/inventory_entries?id=eq.${entryId}`;
  const read = await fetch(endpoint + '&select=id,items,completed_sets', { headers: supabaseHeaders(key) });
  if (!read.ok) throw new Error('Could not load this set. Please try again.');
  const [row] = await read.json() as Array<{ items: MedicineSubmissionItem[]; completed_sets?: BatchGroupLabel[] }>;
  const applies = (item: MedicineSubmissionItem, index: number) =>
    (itemIndex === undefined || index === itemIndex) && item.batches[field.key] > 0;
  if (!row || !row.items.some(applies)) throw new Error('This entry has changed. Refresh this day and check again.');

  const removed: string[] = [];
  const changed: MedicineSubmissionItem[] = [];
  const items = row.items.flatMap((item, index) => {
    if (!applies(item, index)) return [item];
    const batches = { ...item.batches, [field.key]: 0 };
    const totalBatchUsage = sumBatches(batches);
    if (item.openingOverride == null && !item.fromGodown && !totalBatchUsage) {
      if (item.medicineId) removed.push(item.medicineId);
      return [];
    }
    const updated = { ...item, batches, totalBatchUsage, closingStock: roundQty(item.effectiveOpening + item.fromGodown - totalBatchUsage) };
    if (item.medicineId) changed.push(updated);
    return [updated];
  });
  const completedSets = (row.completed_sets ?? []).filter(label =>
    label !== group || items.some(item => item.batches[field.key] > 0));
  // The foreign key cascades the linked medicines when the whole entry is empty.
  if (!items.length && !completedSets.length) return deleteInventoryEntry(entryId);

  const update = await fetch(endpoint, {
    method: 'PATCH', headers: supabaseHeaders(key, true),
    body: JSON.stringify({ items, completed_sets: completedSets }),
  });
  if (!update.ok) throw new Error('Could not delete this set. Please try again.');
  // For shared entries, only change the affected medicine links.
  if (removed.length) await removeMedicineLinks(entryId, removed);
  if (changed.length) await saveMedicineLinks(entryId, changed);
  return fetchSupabaseSummary();
}

async function removeMedicineLinks(entryId: string, ids: string[]) {
  const { url, key } = getSupabaseConfig();
  const links = `${url}/rest/v1/inventory_entry_items`;
  const result = await fetch(`${links}?entry_id=eq.${entryId}&medicine_id=in.(${encodeURIComponent(ids.join(','))})`,
    { method: 'DELETE', headers: supabaseHeaders(key) });
  if (!result.ok) throw new Error('Entry changed, but medicine links could not be updated. Refresh this day.');
}

async function saveMedicineLinks(entryId: string, items: MedicineSubmissionItem[]) {
  const { url, key } = getSupabaseConfig();
  const result = await fetch(`${url}/rest/v1/inventory_entry_items?on_conflict=entry_id,medicine_id`, {
    method: 'POST', headers: { ...supabaseHeaders(key, true), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(items.map(item => inventoryItemRow(entryId, item))),
  });
  if (!result.ok) throw new Error('Entry saved, but medicine links could not be updated. Refresh this day.');
}

function inventoryItemRow(entryId: string, item: MedicineSubmissionItem) {
  return {
    entry_id: entryId, medicine_id: item.medicineId, uom: item.uom,
    opening_override: item.openingOverride, effective_opening: item.effectiveOpening,
    from_godown: item.fromGodown, ...item.batches, closing_stock: item.closingStock,
  };
}

const VALID_ENTRY_TYPES = new Set<EntryType>([
  "Today's Entry",
  'Missed / Past Date Entry',
  'Opening Stock',
]);

export function validateSubmitPayload(body: unknown): SubmitPayload {
  if (!body || typeof body !== 'object') {
    throw new Error('Request payload must be a JSON object.');
  }

  const raw = body as Record<string, unknown>;
  const entryType = raw.entryType as EntryType;
  if (!VALID_ENTRY_TYPES.has(entryType)) {
    throw new Error('Invalid entryType.');
  }

  const entryDate =
    typeof raw.entryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.entryDate)
      ? raw.entryDate
      : getISTDateString(0);

  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    throw new Error('At least one medicine item is required.');
  }

  if (raw.editId != null && (typeof raw.editId !== 'string' || !/^[0-9a-f-]{36}$/i.test(raw.editId))) {
    throw new Error('Invalid entry to edit.');
  }
  const completedSets = normalizeBatchGroupList(raw.completedSets);
  const markGrindingComplete = Boolean(
    (raw.markGrindingComplete ?? !!raw.editId) && completedSets.length > 0
  );

  const transferDirection =
    raw.transferDirection === 'in' || raw.transferDirection === 'out'
      ? raw.transferDirection
      : undefined;

  const sanitizedItems: SubmitPayload['items'] = raw.items.map((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error(`Invalid medicine entry at position ${idx + 1}.`);
    }
    const item = entry as Record<string, unknown>;
    const medicineName =
      typeof item.medicineName === 'string' ? item.medicineName.trim() : '';
    if (!medicineName) {
      throw new Error(`Medicine name is required on card ${idx + 1}.`);
    }

    const rawBatches = (item.batches || {}) as Record<string, unknown>;
    const toNonNeg = (v: unknown) => {
      const n = Number(v ?? 0);
      if (!Number.isFinite(n) || n < 0) {
        throw new Error(`Negative or invalid numeric input on ${medicineName}.`);
      }
      return roundQty(n);
    };
    const toSignedFinite = (v: unknown) => {
      const n = Number(v ?? 0);
      if (!Number.isFinite(n)) {
        throw new Error(`Invalid godown quantity on ${medicineName}.`);
      }
      return roundQty(n);
    };

    const openingOverride =
      item.openingOverride === null ||
      item.openingOverride === undefined ||
      item.openingOverride === ''
        ? null
        : toNonNeg(item.openingOverride);

    return {
      medicineName,
      openingOverride,
      batches: {
        b1b3: toNonNeg(rawBatches.b1b3),
        b2b5: toNonNeg(rawBatches.b2b5),
        b4b6: toNonNeg(rawBatches.b4b6),
        b8b9: toNonNeg(rawBatches.b8b9),
        b7b10: toNonNeg(rawBatches.b7b10),
        c1c2: toNonNeg(rawBatches.c1c2),
        g1g2: toNonNeg(rawBatches.g1g2),
      },
      fromGodown: toSignedFinite(item.fromGodown),
    };
  });

  return {
    entryType,
    entryDate,
    completedSets: completedSets.length > 0 ? completedSets : undefined,
    markGrindingComplete,
    transferDirection,
    editId: typeof raw.editId === 'string' ? raw.editId : undefined,
    items: sanitizedItems,
  };
}

export async function submitInventoryEntries(
  rawBody: unknown
): Promise<SubmitResponse> {
  const payload = validateSubmitPayload(rawBody);
  const timestampIST = getISTTimestampString();
  const sheetRows = buildSheetRows(payload, timestampIST);

  const supabase = getSupabaseConfig();
  const connected = !!(supabase.url && supabase.key);
  const [currentSummary, catalog] = await Promise.all([
    connected ? fetchSupabaseSummary(payload.entryDate) : fetchStockSummary(),
    connected ? fetchMedicineCatalog() : [],
  ]);
  const original = payload.editId ? currentSummary.recentSubmissions.find(s => s.id === payload.editId) : undefined;
  if (connected && payload.editId && !original) throw new Error('Invalid entry. Refresh this day and try again.');
  const catalogByName = new Map(catalog.map(m => [m.name.toLowerCase(), m]));
  const seen = new Set<string>();
  const computedItems: MedicineSubmissionItem[] = payload.items.map((item) => {
    const key = item.medicineName.toLowerCase();
    const prior = original?.items.find(i => i.medicineName.toLowerCase() === key);
    const medicine = catalogByName.get(key);
    const medicineId = prior?.medicineId ?? medicine?.id;
    if (connected && !medicineId) throw new Error('Invalid medicine. Refresh the medicine list and try again.');
    if (seen.has(medicineId ?? key)) throw new Error('Invalid duplicate medicine. Enter each medicine once.');
    seen.add(medicineId ?? key);
    const current = currentSummary.stocks.find(s => medicineId && s.id ? s.id === medicineId : s.name.toLowerCase() === key);
    const uom = prior?.uom ?? medicine?.uom ?? current?.uom ?? getMedicineUom(item.medicineName);
    // An edit replaces the original movement. Its closing stock already includes that movement.
    const expectedOpening = prior?.expectedOpening ?? current?.closingStock ?? 0;
    const effectiveOpening =
      item.openingOverride !== null ? item.openingOverride : expectedOpening;
    const totalBatchUsage = sumBatches(item.batches);
    const closingStock = roundQty(
      effectiveOpening + item.fromGodown - totalBatchUsage
    );

    if (closingStock < 0) {
      throw new Error(
        `Closing stock cannot be negative for ${item.medicineName} (${closingStock} ${uom}).`
      );
    }

    return {
      medicineId,
      medicineName: prior?.medicineName ?? medicine?.name ?? item.medicineName,
      uom,
      expectedOpening,
      openingOverride: item.openingOverride,
      effectiveOpening,
      batches: item.batches,
      totalBatchUsage,
      fromGodown: item.fromGodown,
      closingStock,
    };
  });

  const totalFromGodown = roundQty(
    computedItems.reduce((sum, i) => sum + i.fromGodown, 0)
  );
  const totalBatchUsage = roundQty(
    computedItems.reduce((sum, i) => sum + i.totalBatchUsage, 0)
  );

  const markedGroups =
    payload.markGrindingComplete && payload.completedSets
      ? payload.completedSets
      : undefined;

  const submission: SubmissionRecord = {
    id: `sub-${Date.now()}`,
    timestampIST,
    entryType: payload.entryType,
    entryDate: payload.entryDate,
    rowsAppended: sheetRows.length,
    completedSets: markedGroups,
    transferDirection: payload.transferDirection,
    items: computedItems,
    totalFromGodown,
    totalBatchUsage,
    whatsappText: '',
  };
  submission.whatsappText = formatSubmissionWhatsApp(submission);

  if (connected) {
    const editTarget = payload.editId;
    const endpoint = editTarget
      ? `${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(editTarget)}`
      : `${supabase.url}/rest/v1/inventory_entries`;
    const res = await fetch(endpoint, {
      method: editTarget ? 'PATCH' : 'POST',
      headers: supabaseHeaders(supabase.key, true),
      body: JSON.stringify({
        entry_date: payload.entryDate,
        entry_type: payload.entryType,
        completed_sets: markedGroups ?? [],
        transfer_direction: payload.transferDirection ?? null,
        items: computedItems,
      }),
    });
    if (!res.ok) throw new Error(`Supabase save failed with HTTP ${res.status}`);
    const savedRows = (await res.json()) as Array<{ id: string }>;
    const entryId = savedRows[0]?.id;
    if (!entryId) throw new Error('Entry changed. Refresh this day and try again.');
    submission.id = entryId;
    if (original) {
      const removed = original.items.flatMap(item => item.medicineId && !seen.has(item.medicineId) ? [item.medicineId] : []);
      if (removed.length) await removeMedicineLinks(entryId, removed);
    }
    await saveMedicineLinks(entryId, computedItems);
    const updatedStock = await fetchSupabaseSummary();
    return { ok: true, source: 'supabase', submission, sheetRows, updatedStock };
  }

  const { url, secret } = getAppsScriptConfig();

  if (!url) {
    demoLedger.reportDate = payload.entryDate;
    for (const item of computedItems) {
      const prev = demoLedger.stocks.get(item.medicineName);
      const sameDay = prev?.lastUpdated === payload.entryDate;
      const prevBatches =
        sameDay && prev?.batches ? prev.batches : createEmptyBatchUsage();
      const nextBatches = addBatchUsage(prevBatches, item.batches);

      demoLedger.stocks.set(item.medicineName, {
        name: item.medicineName,
        uom: item.uom,
        openingStock: sameDay ? prev?.openingStock ?? item.effectiveOpening : item.effectiveOpening,
        fromGodown: roundQty((sameDay ? prev?.fromGodown ?? 0 : 0) + item.fromGodown),
        batches: nextBatches,
        batchUsage: sumBatches(nextBatches),
        closingStock: item.closingStock,
        lastUpdated: payload.entryDate,
      });
    }
    if (markedGroups && markedGroups.length > 0) {
      demoLedger.completedSetsByDate = recordCompletedSets(
        demoLedger.completedSetsByDate,
        payload.entryDate,
        markedGroups
      );
    }
    demoLedger.recentSubmissions = [
      submission,
      ...demoLedger.recentSubmissions,
    ].slice(0, 25);

    return {
      ok: true,
      source: 'demo_ledger',
      submission,
      sheetRows,
      updatedStock: buildDemoSummaryResponse(),
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      secret,
      entryType: payload.entryType,
      entryDate: payload.entryDate,
      timestampIST,
      completedSets: markedGroups ?? [],
      markGrindingComplete: Boolean(markedGroups && markedGroups.length > 0),
      editId: payload.editId,
      rows: sheetRows,
    }),
  });

  if (!res.ok) {
    throw new Error(`Google Sheet bridge POST failed with HTTP ${res.status}`);
  }

  const remoteData = (await res.json()) as {
    ok?: boolean;
    error?: string;
    reportDate?: string;
    kpis?: Partial<StockSummaryResponse['kpis']>;
    stocks?: Array<Partial<MedicineStockItem>>;
    recentSubmissions?: SubmissionRecord[];
    completedSetsByDate?: Record<string, BatchGroupLabel[]>;
    whatsappSummaryText?: string;
  };

  if (remoteData.ok === false) {
    throw new Error(remoteData.error || 'Apps Script rejected submission');
  }

  let updatedStock: StockSummaryResponse;
  if (remoteData.stocks) {
    const reportDate =
      remoteData.kpis?.reportDate ||
      remoteData.reportDate ||
      payload.entryDate;
    const recentSubmissions = Array.isArray(remoteData.recentSubmissions)
      ? remoteData.recentSubmissions
      : [submission];
    const mergedStocks = enrichStocksWithSubmissionBatches(
      mergeRemoteStocksWithMaster(remoteData.stocks),
      recentSubmissions,
      reportDate
    );
    const sumOpening = roundQty(
      mergedStocks.reduce((acc, s) => acc + s.openingStock, 0)
    );
    const sumGodown = roundQty(
      mergedStocks.reduce((acc, s) => acc + s.fromGodown, 0)
    );
    const sumUsage = roundQty(
      mergedStocks.reduce((acc, s) => acc + s.batchUsage, 0)
    );
    const sumClosing = roundQty(
      mergedStocks.reduce((acc, s) => acc + s.closingStock, 0)
    );

    const kpis = {
      reportDate,
      totalOpeningStock: roundQty(
        remoteData.kpis?.totalOpeningStock || sumOpening
      ),
      totalFromGodown: roundQty(
        remoteData.kpis?.totalFromGodown || sumGodown || totalFromGodown
      ),
      totalBatchUsage: roundQty(
        remoteData.kpis?.totalBatchUsage || sumUsage || totalBatchUsage
      ),
      totalClosingStock: roundQty(
        remoteData.kpis?.totalClosingStock || sumClosing
      ),
      activeMedicineCount: mergedStocks.filter((s) => s.closingStock > 0).length,
    };

    let completedSetsByDate = sanitizeCompletedSetsMap(
      remoteData.completedSetsByDate
    );
    if (markedGroups && markedGroups.length > 0) {
      completedSetsByDate = recordCompletedSets(
        completedSetsByDate,
        payload.entryDate,
        markedGroups
      );
    }

    updatedStock = {
      source: 'google_sheets',
      kpis,
      stocks: mergedStocks,
      recentSubmissions,
      completedSetsByDate,
      whatsappSummaryText: '',
    };
    updatedStock.whatsappSummaryText =
      typeof remoteData.whatsappSummaryText === 'string' &&
      remoteData.whatsappSummaryText.trim()
        ? remoteData.whatsappSummaryText
        : formatLiveStockWhatsApp(updatedStock);
  } else {
    updatedStock = await fetchStockSummary();
    if (markedGroups && markedGroups.length > 0) {
      updatedStock.completedSetsByDate = recordCompletedSets(
        updatedStock.completedSetsByDate,
        payload.entryDate,
        markedGroups
      );
    }
  }

  return {
    ok: true,
    source: 'google_sheets',
    submission,
    sheetRows,
    updatedStock,
  };
}
