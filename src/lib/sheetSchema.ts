import type {
  BatchGroupLabel,
  BatchKey,
  BatchUsage,
  EntryType,
  StockSummaryResponse,
  SubmissionRecord,
  SubmitPayload,
} from '../types/inventory.ts';

export interface BatchGroupDefinition {
  key: BatchKey;
  label: BatchGroupLabel;
}

/**
 * The 7 fixed connected poultry batch set groups.
 * Never split into standalone individual sets.
 */
export const BATCH_FIELDS: ReadonlyArray<BatchGroupDefinition> = [
  { key: 'b1b3', label: 'B1&B3' },
  { key: 'b2b5', label: 'B2&B5' },
  { key: 'b4b6', label: 'B4&B6' },
  { key: 'b8b9', label: 'B8&B9' },
  { key: 'b7b10', label: 'B7&B10' },
  { key: 'c1c2', label: 'C1&C2' },
  { key: 'g1g2', label: 'G1&G2' },
];

export const VALID_BATCH_GROUPS = new Set<BatchGroupLabel>(
  BATCH_FIELDS.map((g) => g.label)
);

export function getBatchGroupByLabel(
  label: BatchGroupLabel
): BatchGroupDefinition {
  return BATCH_FIELDS.find((g) => g.label === label) ?? BATCH_FIELDS[0];
}

export function createEmptyBatchUsage(): BatchUsage {
  return {
    b1b3: 0,
    b2b5: 0,
    b4b6: 0,
    b8b9: 0,
    b7b10: 0,
    c1c2: 0,
    g1g2: 0,
  };
}

export const SHEET_HEADERS: string[] = (() => {
  const headers = ['Timestamp', 'Entry Type', 'Missed Date'];
  for (let i = 1; i <= 5; i++) {
    headers.push(
      `Medicine (${i})`,
      `Opening(Mill) (${i}) - Optional`,
      `B1&B3 (${i})`,
      `B2&B5 (${i})`,
      `B4&B6 (${i})`,
      `B8&B9 (${i})`,
      `B7&B10 (${i})`,
      `C1&C2 (${i})`,
      `G1&G2 (${i})`,
      `From Godown (${i})`
    );
    if (i < 5) {
      headers.push(`Add another medicine? (${i})`);
    }
  }
  return headers;
})();

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getISTDateParts(date: Date = new Date(), offsetDays = 0) {
  const shifted = new Date(
    date.getTime() + IST_OFFSET_MS + offsetDays * 24 * 60 * 60 * 1000
  );
  return {
    year: shifted.getUTCFullYear(),
    month: pad2(shifted.getUTCMonth() + 1),
    day: pad2(shifted.getUTCDate()),
    hours: pad2(shifted.getUTCHours()),
    minutes: pad2(shifted.getUTCMinutes()),
    seconds: pad2(shifted.getUTCSeconds()),
  };
}

export function getISTDateString(offsetDays = 0, date: Date = new Date()): string {
  const p = getISTDateParts(date, offsetDays);
  return `${p.year}-${p.month}-${p.day}`;
}

export function getISTTimestampString(date: Date = new Date()): string {
  const p = getISTDateParts(date, 0);
  return `${p.year}-${p.month}-${p.day} ${p.hours}:${p.minutes}:${p.seconds}`;
}

export function formatDisplayDate(yyyyMmDd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd;
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function roundQty(val: number): number {
  return Math.round((val + Number.EPSILON) * 1000) / 1000;
}

export function parseDecimalInput(raw: string): number {
  const cleaned = raw.trim();
  if (cleaned === '' || cleaned === '.') return 0;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return roundQty(parsed);
}

export function sanitizeDecimalString(raw: string): string {
  const stripped = raw.replace(/[^0-9.]/g, '');
  const parts = stripped.split('.');
  if (parts.length <= 1) return stripped;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 3)}`;
}

export function sumBatches(batches: BatchUsage): number {
  return roundQty(
    (batches.b1b3 || 0) +
      (batches.b2b5 || 0) +
      (batches.b4b6 || 0) +
      (batches.b8b9 || 0) +
      (batches.b7b10 || 0) +
      (batches.c1c2 || 0) +
      (batches.g1g2 || 0)
  );
}

export function formatQty(val: number): string {
  const rounded = roundQty(val);
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(3).replace(/\.?0+$/, '');
}

export function formatSignedGodown(val: number): string {
  const rounded = roundQty(val);
  if (rounded > 0) return `+${formatQty(rounded)}`;
  if (rounded < 0) return `-${formatQty(Math.abs(rounded))}`;
  return '0';
}

/**
 * Chunks unlimited medicines into ceil(N / 5) exact 57-column rows (Cols A..BE)
 * matching the NSR Poultry Farm `Form Responses` Google Sheet schema (with G1&G2).
 */
export function buildSheetRows(
  payload: {
    entryType: EntryType;
    entryDate: string;
    items: SubmitPayload['items'];
  },
  timestampIST: string = getISTTimestampString()
): Array<Array<string | number>> {
  const rows: Array<Array<string | number>> = [];
  const total = payload.items.length;

  for (let start = 0; start < total; start += 5) {
    const chunk = payload.items.slice(start, start + 5);
    const row: Array<string | number> = [
      timestampIST,
      payload.entryType,
      payload.entryDate,
    ];

    for (let slot = 0; slot < 5; slot++) {
      const item = chunk[slot];
      if (item) {
        row.push(
          item.medicineName,
          item.openingOverride !== null ? roundQty(item.openingOverride) : '',
          roundQty(item.batches.b1b3 || 0),
          roundQty(item.batches.b2b5 || 0),
          roundQty(item.batches.b4b6 || 0),
          roundQty(item.batches.b8b9 || 0),
          roundQty(item.batches.b7b10 || 0),
          roundQty(item.batches.c1c2 || 0),
          roundQty(item.batches.g1g2 || 0),
          roundQty(item.fromGodown || 0)
        );
        if (slot < 4) {
          row.push(slot < chunk.length - 1 ? 'Yes' : 'No');
        }
      } else {
        row.push('', '', '', '', '', '', '', '', '', '');
        if (slot < 4) {
          row.push('');
        }
      }
    }

    rows.push(row);
  }

  return rows;
}

export function formatSubmissionWhatsApp(record: SubmissionRecord): string {
  const headerExtra =
    record.completedSets && record.completedSets.length > 0
      ? ` | ${record.completedSets.join(', ')} Grinding Complete`
      : record.transferDirection === 'in'
      ? ' | Godown -> Mill (+)'
      : record.transferDirection === 'out'
      ? ' | Mill -> Godown (-)'
      : '';

  const lines: string[] = [
    '*NSR POULTRY FARM — MEDICINE MILL*',
    `Date: ${formatDisplayDate(record.entryDate)} (${record.entryType}${headerExtra})`,
    `Logged: ${record.timestampIST} IST`,
    '--------------------------------',
  ];

  record.items.forEach((item, idx) => {
    const batchParts = BATCH_FIELDS.filter((f) => item.batches[f.key] > 0).map(
      (f) => `${f.label}: ${formatQty(item.batches[f.key])}`
    );
    const godownPart =
      item.fromGodown > 0
        ? `In: +${formatQty(item.fromGodown)}`
        : item.fromGodown < 0
        ? `Return: -${formatQty(Math.abs(item.fromGodown))}`
        : `Godown: 0`;

    lines.push(
      `${idx + 1}. *${item.medicineName}* (${item.uom})`,
      `   Open: ${formatQty(item.effectiveOpening)} | ${godownPart} | Used: -${formatQty(item.totalBatchUsage)} | *Close: ${formatQty(item.closingStock)} ${item.uom}*`
    );
    if (batchParts.length > 0) {
      lines.push(`   Groups: ${batchParts.join(', ')}`);
    }
  });

  lines.push(
    '--------------------------------',
    `Godown Net: *${formatSignedGodown(record.totalFromGodown)}*`,
    `Total Batch Usage: *-${formatQty(record.totalBatchUsage)}*`,
    `Items Logged: ${record.items.length}`
  );

  return lines.join('\n');
}

export function formatLiveStockWhatsApp(summary: StockSummaryResponse): string {
  const activeStock = summary.stocks
    .filter((s) => s.closingStock > 0 || s.fromGodown !== 0 || s.batchUsage > 0)
    .sort((a, b) => b.closingStock - a.closingStock);

  const completedToday =
    summary.completedSetsByDate?.[summary.kpis.reportDate] ?? [];

  const lines: string[] = [
    '*NSR POULTRY FARM — MEDICINE MILL SUMMARY*',
    `Report Date: ${formatDisplayDate(summary.kpis.reportDate)}`,
    '--------------------------------',
    `Godown Net: *${formatSignedGodown(summary.kpis.totalFromGodown)}*`,
    `Total Batch Usage: *-${formatQty(summary.kpis.totalBatchUsage)}*`,
    `Total Closing Stock: *${formatQty(summary.kpis.totalClosingStock)}*`,
  ];

  if (completedToday.length > 0) {
    lines.push(`Grinding Complete: ${completedToday.join(', ')}`);
  }

  if (activeStock.length > 0) {
    lines.push('', '*Current Mill Closing Stock:*');
    activeStock.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.name}: *${formatQty(item.closingStock)} ${item.uom}*`
      );
    });
  }

  return lines.join('\n');
}
