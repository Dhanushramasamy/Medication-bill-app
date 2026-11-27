import {
  DEMO_INITIAL_STOCK_MAP,
  MASTER_MEDICINES,
  getMedicineUom,
} from '../data/medicines.ts';
import {
  buildSheetRows,
  formatLiveStockWhatsApp,
  formatSubmissionWhatsApp,
  getISTDateString,
  getISTTimestampString,
  roundQty,
  sumBatches,
} from '../lib/sheetSchema.ts';
import type {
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
}

function createInitialDemoLedger(): DemoLedgerState {
  const todayIST = getISTDateString(0);
  const yesterdayIST = getISTDateString(-1);

  const stocks = new Map<string, MedicineStockItem>();
  for (const med of MASTER_MEDICINES) {
    const base = DEMO_INITIAL_STOCK_MAP[med.name] ?? 20;
    stocks.set(med.name, {
      name: med.name,
      uom: med.uom,
      openingStock: base,
      fromGodown: 0,
      batchUsage: 0,
      closingStock: base,
      lastUpdated: yesterdayIST,
    });
  }

  const seedItemsToday: MedicineSubmissionItem[] = [
    {
      medicineName: 'Choline',
      uom: 'kg',
      expectedOpening: 185,
      openingOverride: null,
      effectiveOpening: 185,
      batches: { b1b3: 4.5, b2b5: 3.5, b4b6: 4, b8b9: 2.5, b7b10: 3, c1c2: 2.5 },
      totalBatchUsage: 20,
      fromGodown: 50,
      closingStock: 215,
    },
    {
      medicineName: 'Livin H',
      uom: 'lit',
      expectedOpening: 44,
      openingOverride: null,
      effectiveOpening: 44,
      batches: { b1b3: 1.5, b2b5: 1, b4b6: 1.5, b8b9: 1, b7b10: 1, c1c2: 0.5 },
      totalBatchUsage: 6.5,
      fromGodown: 20,
      closingStock: 57.5,
    },
    {
      medicineName: 'BMD',
      uom: 'kg',
      expectedOpening: 74.5,
      openingOverride: null,
      effectiveOpening: 74.5,
      batches: { b1b3: 2, b2b5: 2.5, b4b6: 2, b8b9: 1.5, b7b10: 2, c1c2: 1 },
      totalBatchUsage: 11,
      fromGodown: 0,
      closingStock: 63.5,
    },
    {
      medicineName: 'Rice Brain Oil',
      uom: 'lit',
      expectedOpening: 126,
      openingOverride: null,
      effectiveOpening: 126,
      batches: { b1b3: 5, b2b5: 4, b4b6: 5, b8b9: 3, b7b10: 4, c1c2: 3 },
      totalBatchUsage: 24,
      fromGodown: 40,
      closingStock: 142,
    },
  ];

  for (const item of seedItemsToday) {
    stocks.set(item.medicineName, {
      name: item.medicineName,
      uom: item.uom,
      openingStock: item.effectiveOpening,
      fromGodown: item.fromGodown,
      batchUsage: item.totalBatchUsage,
      closingStock: item.closingStock,
      lastUpdated: todayIST,
    });
  }

  const todaySub: SubmissionRecord = {
    id: 'sub-seed-today',
    timestampIST: `${todayIST} 07:45:12`,
    entryType: "Today's Entry",
    entryDate: todayIST,
    rowsAppended: 1,
    items: seedItemsToday,
    totalFromGodown: 110,
    totalBatchUsage: 61.5,
    whatsappText: '',
  };
  todaySub.whatsappText = formatSubmissionWhatsApp(todaySub);

  const seedItemsYesterday: MedicineSubmissionItem[] = [
    {
      medicineName: 'DLM',
      uom: 'kg',
      expectedOpening: 175,
      openingOverride: null,
      effectiveOpening: 175,
      batches: { b1b3: 2.5, b2b5: 2, b4b6: 2.5, b8b9: 2, b7b10: 2, c1c2: 1.5 },
      totalBatchUsage: 12.5,
      fromGodown: 0,
      closingStock: 162.5,
    },
    {
      medicineName: 'DCP',
      uom: 'kg',
      expectedOpening: 295,
      openingOverride: null,
      effectiveOpening: 295,
      batches: { b1b3: 5, b2b5: 5, b4b6: 4, b8b9: 4, b7b10: 4, c1c2: 3 },
      totalBatchUsage: 25,
      fromGodown: 50,
      closingStock: 320,
    },
  ];

  const yesterdaySub: SubmissionRecord = {
    id: 'sub-seed-yesterday',
    timestampIST: `${yesterdayIST} 17:18:40`,
    entryType: "Today's Entry",
    entryDate: yesterdayIST,
    rowsAppended: 1,
    items: seedItemsYesterday,
    totalFromGodown: 50,
    totalBatchUsage: 37.5,
    whatsappText: '',
  };
  yesterdaySub.whatsappText = formatSubmissionWhatsApp(yesterdaySub);

  return {
    reportDate: todayIST,
    stocks,
    recentSubmissions: [todaySub, yesterdaySub],
  };
}

const demoLedger: DemoLedgerState = createInitialDemoLedger();

function buildDemoSummaryResponse(): StockSummaryResponse {
  const stocks = Array.from(demoLedger.stocks.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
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
      totalFromGodown,
      totalBatchUsage,
      totalClosingStock,
      activeMedicineCount,
    },
    stocks,
    recentSubmissions: demoLedger.recentSubmissions,
    whatsappSummaryText: '',
  };

  response.whatsappSummaryText = formatLiveStockWhatsApp(response);
  return response;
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

      byName.set(key, {
        name: existing?.name ?? cleanName,
        uom,
        openingStock: roundQty(Number(raw.openingStock ?? raw.closingStock ?? 0) || 0),
        fromGodown: roundQty(Number(raw.fromGodown ?? 0) || 0),
        batchUsage: roundQty(Number(raw.batchUsage ?? 0) || 0),
        closingStock: roundQty(Number(raw.closingStock ?? 0) || 0),
        lastUpdated: typeof raw.lastUpdated === 'string' ? raw.lastUpdated : undefined,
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

export async function fetchStockSummary(): Promise<StockSummaryResponse> {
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
    whatsappSummaryText?: string;
  };

  if (data.ok === false) {
    throw new Error(data.error || 'Apps Script rejected stock request');
  }

  const stocks = mergeRemoteStocksWithMaster(data.stocks);
  const sumGodown = roundQty(stocks.reduce((acc, item) => acc + item.fromGodown, 0));
  const sumUsage = roundQty(stocks.reduce((acc, item) => acc + item.batchUsage, 0));
  const sumClosing = roundQty(stocks.reduce((acc, item) => acc + item.closingStock, 0));

  const totalFromGodown = roundQty(
    data.kpis?.totalFromGodown || sumGodown
  );
  const totalBatchUsage = roundQty(
    data.kpis?.totalBatchUsage || sumUsage
  );
  const totalClosingStock = roundQty(
    data.kpis?.totalClosingStock || sumClosing
  );

  const summary: StockSummaryResponse = {
    source: 'google_sheets',
    kpis: {
      reportDate: data.kpis?.reportDate || data.reportDate || getISTDateString(0),
      totalFromGodown,
      totalBatchUsage,
      totalClosingStock,
      activeMedicineCount: stocks.filter((s) => s.closingStock > 0).length,
    },
    stocks,
    recentSubmissions: Array.isArray(data.recentSubmissions)
      ? data.recentSubmissions
      : [],
    whatsappSummaryText: '',
  };

  summary.whatsappSummaryText =
    typeof data.whatsappSummaryText === 'string' && data.whatsappSummaryText.trim()
      ? data.whatsappSummaryText
      : formatLiveStockWhatsApp(summary);

  return summary;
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

    const openingOverride =
      item.openingOverride === null || item.openingOverride === undefined || item.openingOverride === ''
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
      },
      fromGodown: toNonNeg(item.fromGodown),
    };
  });

  return {
    entryType,
    entryDate,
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

  const computedItems: MedicineSubmissionItem[] = payload.items.map((item) => {
    const current = currentByName.get(item.medicineName.toLowerCase());
    const uom = current?.uom ?? getMedicineUom(item.medicineName);
    const expectedOpening = current?.closingStock ?? 0;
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

  const submission: SubmissionRecord = {
    id: `sub-${Date.now()}`,
    timestampIST,
    entryType: payload.entryType,
    entryDate: payload.entryDate,
    rowsAppended: sheetRows.length,
    items: computedItems,
    totalFromGodown,
    totalBatchUsage,
    whatsappText: '',
  };
  submission.whatsappText = formatSubmissionWhatsApp(submission);

  const { url, secret } = getAppsScriptConfig();

  if (!url) {
    demoLedger.reportDate = payload.entryDate;
    for (const item of computedItems) {
      const prev = demoLedger.stocks.get(item.medicineName);
      demoLedger.stocks.set(item.medicineName, {
        name: item.medicineName,
        uom: item.uom,
        openingStock: item.effectiveOpening,
        fromGodown: roundQty((prev?.fromGodown ?? 0) + item.fromGodown),
        batchUsage: roundQty((prev?.batchUsage ?? 0) + item.totalBatchUsage),
        closingStock: item.closingStock,
        lastUpdated: payload.entryDate,
      });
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
    whatsappSummaryText?: string;
  };

  if (remoteData.ok === false) {
    throw new Error(remoteData.error || 'Apps Script rejected submission');
  }

  let updatedStock: StockSummaryResponse;
  if (remoteData.stocks) {
    const mergedStocks = mergeRemoteStocksWithMaster(remoteData.stocks);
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
      reportDate:
        remoteData.kpis?.reportDate ||
        remoteData.reportDate ||
        payload.entryDate,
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

    const recentSubmissions = Array.isArray(remoteData.recentSubmissions)
      ? remoteData.recentSubmissions
      : [submission];

    updatedStock = {
      source: 'google_sheets',
      kpis,
      stocks: mergedStocks,
      recentSubmissions,
      whatsappSummaryText: '',
    };
    updatedStock.whatsappSummaryText =
      typeof remoteData.whatsappSummaryText === 'string' &&
      remoteData.whatsappSummaryText.trim()
        ? remoteData.whatsappSummaryText
        : formatLiveStockWhatsApp(updatedStock);
  } else {
    updatedStock = await fetchStockSummary();
  }

  return {
    ok: true,
    source: 'google_sheets',
    submission,
    sheetRows,
    updatedStock,
  };
}
