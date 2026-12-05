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
  | 'c1c2'
  | 'g1g2';

export type BatchGroupLabel =
  | 'B1&B3'
  | 'B2&B5'
  | 'B4&B6'
  | 'B8&B9'
  | 'B7&B10'
  | 'C1&C2'
  | 'G1&G2';

export interface BatchUsage {
  b1b3: number;
  b2b5: number;
  b4b6: number;
  b8b9: number;
  b7b10: number;
  c1c2: number;
  g1g2: number;
}

export interface MedicineMaster {
  name: string;
  uom: Uom;
}

export interface MedicineStockItem {
  id?: string;
  name: string;
  uom: Uom;
  openingStock: number;
  fromGodown: number;
  batches?: BatchUsage;
  batchUsage: number;
  closingStock: number;
  lastUpdated?: string;
}

export interface KpiSummary {
  reportDate: string;
  totalOpeningStock?: number;
  totalFromGodown: number;
  totalBatchUsage: number;
  totalClosingStock: number;
  activeMedicineCount: number;
}

export interface MedicineSubmissionItem {
  medicineId?: string;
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
  completedSets?: BatchGroupLabel[];
  transferDirection?: 'in' | 'out';
  items: MedicineSubmissionItem[];
  totalFromGodown: number;
  totalBatchUsage: number;
  whatsappText: string;
  /** Present for entries read from the Google Sheet. */
  sourceRow?: number;
}

export interface StockSummaryResponse {
  source: 'google_sheets' | 'demo_ledger' | 'supabase';
  kpis: KpiSummary;
  stocks: MedicineStockItem[];
  recentSubmissions: SubmissionRecord[];
  completedSetsByDate: Record<string, BatchGroupLabel[]>;
  whatsappSummaryText: string;
}

export interface SubmitPayload {
  entryType: EntryType;
  entryDate: string;
  completedSets?: BatchGroupLabel[];
  markGrindingComplete?: boolean;
  transferDirection?: 'in' | 'out';
  items: Array<{
    medicineName: string;
    openingOverride: number | null;
    batches: BatchUsage;
    fromGodown: number;
  }>;
  editId?: string;
}

export interface SubmitResponse {
  ok: boolean;
  source: 'google_sheets' | 'demo_ledger' | 'supabase';
  submission: SubmissionRecord;
  sheetRows: Array<Array<string | number>>;
  updatedStock: StockSummaryResponse;
}
