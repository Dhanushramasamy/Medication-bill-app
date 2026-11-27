export type EntryType =
  | "Today's Entry"
  | 'Missed / Past Date Entry'
  | 'Opening Stock';

export type Uom = 'kg' | 'lit';

export type BatchKey =
  | 'b1b3'
  | 'b2b5'
  | 'b4b6'
  | 'b8b9'
  | 'b7b10'
  | 'c1c2';

export interface BatchUsage {
  b1b3: number;
  b2b5: number;
  b4b6: number;
  b8b9: number;
  b7b10: number;
  c1c2: number;
}

export interface MedicineMaster {
  name: string;
  uom: Uom;
}

export interface MedicineStockItem {
  name: string;
  uom: Uom;
  openingStock: number;
  fromGodown: number;
  batchUsage: number;
  closingStock: number;
  lastUpdated?: string;
}

export interface KpiSummary {
  reportDate: string;
  totalFromGodown: number;
  totalBatchUsage: number;
  totalClosingStock: number;
  activeMedicineCount: number;
}

export interface MedicineEntryDraft {
  id: string;
  medicineName: string;
  overrideOpeningEnabled: boolean;
  overrideOpeningValue: string;
  batches: Record<BatchKey, string>;
  fromGodown: string;
  confirmRemove: boolean;
}

export interface MedicineSubmissionItem {
  medicineName: string;
  uom: Uom;
  expectedOpening: number;
  openingOverride: number | null;
  effectiveOpening: number;
  batches: BatchUsage;
  totalBatchUsage: number;
  fromGodown: number;
  closingStock: number;
}

export interface SubmissionRecord {
  id: string;
  timestampIST: string;
  entryType: EntryType;
  entryDate: string;
  rowsAppended: number;
  items: MedicineSubmissionItem[];
  totalFromGodown: number;
  totalBatchUsage: number;
  whatsappText: string;
}

export interface StockSummaryResponse {
  source: 'google_sheets' | 'demo_ledger';
  kpis: KpiSummary;
  stocks: MedicineStockItem[];
  recentSubmissions: SubmissionRecord[];
  whatsappSummaryText: string;
}

export interface SubmitPayload {
  entryType: EntryType;
  entryDate: string;
  items: Array<{
    medicineName: string;
    openingOverride: number | null;
    batches: BatchUsage;
    fromGodown: number;
  }>;
}

export interface SubmitResponse {
  ok: boolean;
  source: 'google_sheets' | 'demo_ledger';
  submission: SubmissionRecord;
  sheetRows: Array<Array<string | number>>;
  updatedStock: StockSummaryResponse;
}
