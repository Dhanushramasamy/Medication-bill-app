import type {
  BatchKey,
  BatchUsage,
  EntryType,
  StockSummaryResponse,
  SubmissionRecord,
  SubmitPayload,
} from '../types/inventory.ts';

export const BATCH_FIELDS: ReadonlyArray<{ key: BatchKey; label: string }> = [
  { key: 'b1b3', label: 'B1&B3' },
  { key: 'b2b5', label: 'B2&B5' },
  { key: 'b4b6', label: 'B4&B6' },
  { key: 'b8b9', label: 'B8&B9' },
  { key: 'b7b10', label: 'B7&B10' },
  { key: 'c1c2', label: 'C1&C2' },
];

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
    batches.b1b3 +
      batches.b2b5 +
      batches.b4b6 +
      batches.b8b9 +
      batches.b7b10 +
      batches.c1c2
  );
}

export function formatQty(val: number): string {
  const rounded = roundQty(val);
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(3).replace(/\.?0+$/, '');
}

/**
 * Chunks unlimited medicines into ceil(N / 5) exact 52-column rows (Cols A..AZ)
 * matching the NSR Poultry Farm `Form Responses` Google Sheet schema.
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
          roundQty(item.fromGodown || 0)
        );
        if (slot < 4) {
          row.push(slot < chunk.length - 1 ? 'Yes' : 'No');
        }
      } else {
        row.push('', '', '', '', '', '', '', '', '');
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
  const lines: string[] = [
    '*NSR POULTRY FARM — MEDICINE MILL*',
    `Date: ${formatDisplayDate(record.entryDate)} (${record.entryType})`,
    `Logged: ${record.timestampIST} IST`,
    '--------------------------------',
  ];

  record.items.forEach((item, idx) => {
    const batchParts = BATCH_FIELDS.filter((f) => item.batches[f.key] > 0).map(
      (f) => `${f.label}: ${formatQty(item.batches[f.key])}`
    );
    lines.push(
      `${idx + 1}. *${item.medicineName}* (${item.uom})`,
      `   Open: ${formatQty(item.effectiveOpening)} | In: +${formatQty(item.fromGodown)} | Used: -${formatQty(item.totalBatchUsage)} | *Close: ${formatQty(item.closingStock)} ${item.uom}*`
    );
    if (batchParts.length > 0) {
      lines.push(`   Batches: ${batchParts.join(', ')}`);
    }
  });

  lines.push(
    '--------------------------------',
    `Total From Godown: *+${formatQty(record.totalFromGodown)}*`,
    `Total Batch Usage: *-${formatQty(record.totalBatchUsage)}*`,
    `Items Logged: ${record.items.length} (${record.rowsAppended} sheet ${record.rowsAppended === 1 ? 'row' : 'rows'})`
  );

  return lines.join('\n');
}

export function formatLiveStockWhatsApp(summary: StockSummaryResponse): string {
  const movedToday = summary.stocks.filter(
    (s) => s.fromGodown > 0 || s.batchUsage > 0
  );
  const lowStock = summary.stocks
    .filter((s) => s.closingStock > 0 && s.closingStock <= 10)
    .sort((a, b) => a.closingStock - b.closingStock)
    .slice(0, 8);

  const lines: string[] = [
    '*NSR POULTRY FARM — MEDICINE MILL SUMMARY*',
    `Report Date: ${formatDisplayDate(summary.kpis.reportDate)}`,
    '--------------------------------',
    `From Godown: *+${formatQty(summary.kpis.totalFromGodown)}*`,
    `Total Batch Usage: *-${formatQty(summary.kpis.totalBatchUsage)}*`,
    `Total Closing Stock: *${formatQty(summary.kpis.totalClosingStock)}*`,
  ];

  if (movedToday.length > 0) {
    lines.push('', '*Today\'s Movements:*');
    movedToday.forEach((item) => {
      lines.push(
        `• ${item.name}: In +${formatQty(item.fromGodown)} | Used -${formatQty(item.batchUsage)} | Close *${formatQty(item.closingStock)} ${item.uom}*`
      );
    });
  }

  if (lowStock.length > 0) {
    lines.push('', '*Low Stock Watch (<= 10):*');
    lowStock.forEach((item) => {
      lines.push(`• ${item.name}: *${formatQty(item.closingStock)} ${item.uom}*`);
    });
  }

  return lines.join('\n');
}
