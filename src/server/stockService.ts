import {
  CONFIRMED_OPENING_STOCK_2026_11_28,
  DEMO_INITIAL_STOCK_MAP,
  MASTER_MEDICINES,
  getMedicineUom,
} from '../data/medicines.ts';
import {
  VALID_BATCH_GROUPS,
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
  const known = new Set(rows.map((row) => row.name.toLowerCase()));
  const missing = MASTER_MEDICINES.filter((medicine) => !known.has(medicine.name.toLowerCase()));
  if (missing.length) {
    const seed = await fetch(`${url}/rest/v1/medicines`, { method: 'POST', headers: { ...supabaseHeaders(key, true), Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(missing.map((medicine) => ({ name: medicine.name, uom: medicine.uom, is_active: true }))) });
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
  const body = JSON.stringify({ name: name.trim(), uom, is_active: true });
  const upsert = await fetch(`${url}/rest/v1/medicines?on_conflict=name`, { method: 'POST', headers: { ...supabaseHeaders(key, true), Prefer: 'resolution=merge-duplicates,return=minimal' }, body });
  if (!upsert.ok) throw new Error(`Medicine save failed with HTTP ${upsert.status}`);
  if (oldName.trim().toLowerCase() !== name.trim().toLowerCase()) {
    const deactivate = await fetch(`${url}/rest/v1/medicines?name=eq.${encodeURIComponent(oldName)}`, { method: 'PATCH', headers: supabaseHeaders(key, true), body: JSON.stringify({ is_active: false }) });
    if (!deactivate.ok) throw new Error(`Old medicine update failed with HTTP ${deactivate.status}`);
  }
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

function buildSupabaseSummary(records: SubmissionRecord[], selectedDate?: string): StockSummaryResponse {
  const byName = new Map<string, MedicineStockItem>();
  for (const med of MASTER_MEDICINES) byName.set(med.name.toLowerCase(), { name: med.name, uom: med.uom, openingStock: 0, fromGodown: 0, batches: createEmptyBatchUsage(), batchUsage: 0, closingStock: 0 });
  const completedSetsByDate: Record<string, BatchGroupLabel[]> = {};
  for (const record of [...records].reverse()) {
    if (record.completedSets?.length) completedSetsByDate[record.entryDate] = Array.from(new Set([...(completedSetsByDate[record.entryDate] ?? []), ...record.completedSets]));
    for (const item of record.items) {
      const previous = byName.get(item.medicineName.toLowerCase()) ?? { name: item.medicineName, uom: item.uom, openingStock: 0, fromGodown: 0, batches: createEmptyBatchUsage(), batchUsage: 0, closingStock: 0 };
      const sameDate = previous.lastUpdated === record.entryDate;
      byName.set(item.medicineName.toLowerCase(), { ...previous, name: item.medicineName, uom: item.uom, openingStock: sameDate ? previous.openingStock : item.effectiveOpening, fromGodown: roundQty((sameDate ? previous.fromGodown : 0) + item.fromGodown), batches: sameDate ? addBatchUsage(previous.batches ?? createEmptyBatchUsage(), item.batches) : item.batches, batchUsage: roundQty((sameDate ? previous.batchUsage : 0) + item.totalBatchUsage), closingStock: item.closingStock, lastUpdated: record.entryDate });
    }
  }
  const stocks = Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
  const total = (field: 'openingStock' | 'fromGodown' | 'batchUsage' | 'closingStock') => roundQty(stocks.reduce((sum, item) => sum + item[field], 0));
  const summary: StockSummaryResponse = { source: 'supabase', kpis: { reportDate: selectedDate ?? records[0]?.entryDate ?? getISTDateString(0), totalOpeningStock: total('openingStock'), totalFromGodown: total('fromGodown'), totalBatchUsage: total('batchUsage'), totalClosingStock: total('closingStock'), activeMedicineCount: stocks.filter((item) => item.closingStock > 0).length }, stocks, recentSubmissions: records.slice(0, 50), completedSetsByDate, whatsappSummaryText: '' };
  summary.whatsappSummaryText = formatLiveStockWhatsApp(summary);
  return summary;
}

async function fetchSupabaseSummary(reportDateFilter?: string): Promise<StockSummaryResponse> {
  const { url, key } = getSupabaseConfig();
  const res = await fetch(`${url}/rest/v1/inventory_entries?select=*&order=created_at.desc`, { headers: supabaseHeaders(key) });
  if (!res.ok) throw new Error(`Supabase read failed with HTTP ${res.status}`);
  const rows = (await res.json()) as Array<{ id: string; entry_date: string; entry_type: EntryType; created_at: string; completed_sets: BatchGroupLabel[]; transfer_direction?: 'in' | 'out'; items: MedicineSubmissionItem[] }>;
  const records: SubmissionRecord[] = rows.map((row) => ({ id: row.id, timestampIST: row.created_at, entryType: row.entry_type, entryDate: row.entry_date, rowsAppended: 1, completedSets: row.completed_sets ?? [], transferDirection: row.transfer_direction, items: (row.items ?? []).map((item) => ({ ...item, uom: getMedicineUom(item.medicineName) })), totalFromGodown: roundQty((row.items ?? []).reduce((sum, item) => sum + item.fromGodown, 0)), totalBatchUsage: roundQty((row.items ?? []).reduce((sum, item) => sum + item.totalBatchUsage, 0)), whatsappText: '' }));
  for (const record of records) record.whatsappText = formatSubmissionWhatsApp(record);
  const summary = buildSupabaseSummary(reportDateFilter ? records.filter((record) => record.entryDate === reportDateFilter) : records, reportDateFilter);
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
  return fetchSupabaseSummary();
}

export async function deleteInventoryGroup(entryId: string, group: BatchGroupLabel): Promise<StockSummaryResponse> {
  if (!/^[0-9a-f-]{36}$/i.test(entryId) || !VALID_BATCH_GROUPS.has(group)) throw new Error('Invalid batch group entry.');
  const groupKey: keyof BatchUsage = ({
    'B1&B3': 'b1b3', 'B2&B5': 'b2b5', 'B4&B6': 'b4b6', 'B8&B9': 'b8b9',
    'B7&B10': 'b7b10', 'C1&C2': 'c1c2', 'G1&G2': 'g1g2',
  } as Record<BatchGroupLabel, keyof BatchUsage>)[group];
  const supabase = getSupabaseConfig();
  if (!supabase.url || !supabase.key) throw new Error('Delete is available only with the database connection.');
  const read = await fetch(`${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(entryId)}&select=id,items,completed_sets`, { headers: supabaseHeaders(supabase.key) });
  if (!read.ok) throw new Error(`Batch group read failed with HTTP ${read.status}`);
  const rows = (await read.json()) as Array<{ id: string; items: MedicineSubmissionItem[]; completed_sets?: BatchGroupLabel[] }>;
  const row = rows[0];
  if (!row) throw new Error('Batch group entry was not found.');

  const items = row.items.map((item) => {
    const batches = { ...item.batches, [groupKey]: 0 };
    const totalBatchUsage = sumBatches(batches);
    return { ...item, batches, totalBatchUsage, closingStock: roundQty(item.effectiveOpening + item.fromGodown - totalBatchUsage) };
  }).filter((item) => item.openingOverride !== null || item.fromGodown !== 0 || item.totalBatchUsage !== 0);
  const completedSets = (row.completed_sets ?? []).filter((value) => value !== group);
  if (items.length === 0 && completedSets.length === 0) return deleteInventoryEntry(entryId);
  const update = await fetch(`${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(entryId)}`, { method: 'PATCH', headers: supabaseHeaders(supabase.key, true), body: JSON.stringify({ items, completed_sets: completedSets }) });
  if (!update.ok) throw new Error(`Batch group delete failed with HTTP ${update.status}`);
  return fetchSupabaseSummary();
}

export async function deleteInventoryGroupItem(entryId: string, group: BatchGroupLabel, itemIndex: number): Promise<StockSummaryResponse> {
  if (!/^[0-9a-f-]{36}$/i.test(entryId) || !VALID_BATCH_GROUPS.has(group) || !Number.isInteger(itemIndex) || itemIndex < 0) throw new Error('Invalid batch group medicine.');
  const groupKey: keyof BatchUsage = ({
    'B1&B3': 'b1b3', 'B2&B5': 'b2b5', 'B4&B6': 'b4b6', 'B8&B9': 'b8b9',
    'B7&B10': 'b7b10', 'C1&C2': 'c1c2', 'G1&G2': 'g1g2',
  } as Record<BatchGroupLabel, keyof BatchUsage>)[group];
  const supabase = getSupabaseConfig();
  if (!supabase.url || !supabase.key) throw new Error('Delete is available only with the database connection.');
  const read = await fetch(`${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(entryId)}&select=id,items,completed_sets`, { headers: supabaseHeaders(supabase.key) });
  if (!read.ok) throw new Error(`Batch medicine read failed with HTTP ${read.status}`);
  const rows = (await read.json()) as Array<{ id: string; items: MedicineSubmissionItem[]; completed_sets?: BatchGroupLabel[] }>;
  const row = rows[0];
  if (!row || itemIndex >= row.items.length) throw new Error('Batch medicine was not found.');
  const items = row.items.map((item, index) => {
    if (index !== itemIndex) return item;
    const batches = { ...item.batches, [groupKey]: 0 };
    const totalBatchUsage = sumBatches(batches);
    return { ...item, batches, totalBatchUsage, closingStock: roundQty(item.effectiveOpening + item.fromGodown - totalBatchUsage) };
  }).filter((item) => item.openingOverride !== null || item.fromGodown !== 0 || item.totalBatchUsage !== 0);
  const completedSets = row.completed_sets ?? [];
  if (items.length === 0 && completedSets.length === 0) return deleteInventoryEntry(entryId);
  const update = await fetch(`${supabase.url}/rest/v1/inventory_entries?id=eq.${encodeURIComponent(entryId)}`, { method: 'PATCH', headers: supabaseHeaders(supabase.key, true), body: JSON.stringify({ items }) });
  if (!update.ok) throw new Error(`Batch medicine delete failed with HTTP ${update.status}`);
  return fetchSupabaseSummary();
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

  const completedSets = normalizeBatchGroupList(raw.completedSets);
  const markGrindingComplete = Boolean(
    raw.markGrindingComplete && completedSets.length > 0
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

  const currentSummary = await fetchStockSummary();
  const currentByName = new Map(
    currentSummary.stocks.map((s) => [s.name.toLowerCase(), s])
  );
  const runningClosingByName = new Map<string, number>(
    currentSummary.stocks.map((s) => [s.name.toLowerCase(), s.closingStock])
  );

  const computedItems: MedicineSubmissionItem[] = payload.items.map((item) => {
    const key = item.medicineName.toLowerCase();
    const current = currentByName.get(key);
    const uom = current?.uom ?? getMedicineUom(item.medicineName);
    const expectedOpening = runningClosingByName.get(key) ?? 0;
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

    runningClosingByName.set(key, closingStock);

    return {
      medicineName: current?.name ?? item.medicineName,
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

  const supabase = getSupabaseConfig();
  if (supabase.url && supabase.key) {
    const catalogResponse = await fetch(`${supabase.url}/rest/v1/medicines?select=id,name&is_active=eq.true`, { headers: supabaseHeaders(supabase.key) });
    if (!catalogResponse.ok) throw new Error(`Medicine catalog read failed with HTTP ${catalogResponse.status}`);
    const catalog = (await catalogResponse.json()) as Array<{ id: string; name: string }>;
    const catalogByName = new Map(catalog.map((medicine) => [medicine.name.toLowerCase(), medicine.id]));
    for (const item of computedItems) item.medicineId = catalogByName.get(item.medicineName.toLowerCase());
    if (computedItems.some((item) => !item.medicineId)) throw new Error('A medicine is not linked to the database catalog. Refresh the medicine list and try again.');
    const editTarget = payload.editId && /^[0-9a-f-]{36}$/i.test(payload.editId) ? payload.editId : '';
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
    const entryId = editTarget || savedRows[0]?.id;
    if (entryId) {
      await fetch(`${supabase.url}/rest/v1/inventory_entry_items?entry_id=eq.${encodeURIComponent(entryId)}`, { method: 'DELETE', headers: supabaseHeaders(supabase.key) });
      const itemRows = computedItems.map((item) => ({ entry_id: entryId, medicine_id: item.medicineId, uom: item.uom, opening_override: item.openingOverride, effective_opening: item.effectiveOpening, from_godown: item.fromGodown, b1b3: item.batches.b1b3, b2b5: item.batches.b2b5, b4b6: item.batches.b4b6, b8b9: item.batches.b8b9, b7b10: item.batches.b7b10, c1c2: item.batches.c1c2, g1g2: item.batches.g1g2, closing_stock: item.closingStock }));
      const itemResponse = await fetch(`${supabase.url}/rest/v1/inventory_entry_items`, { method: 'POST', headers: supabaseHeaders(supabase.key, true), body: JSON.stringify(itemRows) });
      if (!itemResponse.ok) throw new Error(`Inventory item link failed with HTTP ${itemResponse.status}`);
    }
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
