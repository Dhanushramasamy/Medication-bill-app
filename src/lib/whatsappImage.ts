import {
  BATCH_FIELDS,
  createEmptyBatchUsage,
  formatDisplayDate,
  formatQty,
  formatSignedGodown,
  roundQty,
  sumBatches,
} from './sheetSchema';
import type {
  BatchUsage,
  KpiSummary,
  MedicineStockItem,
  SubmissionRecord,
} from '../types/inventory';

export interface SummaryImageResult {
  blob: Blob;
  dataUrl: string;
  fileName: string;
  width: number;
  height: number;
}

interface LedgerRowData {
  name: string;
  uom: string;
  opening: number;
  batches: BatchUsage;
  totalUsage: number;
  fromGodown: number;
  closing: number;
}

interface ColumnSpec {
  id:
    | 'idx'
    | 'name'
    | 'unit'
    | 'opening'
    | 'b1b3'
    | 'b2b5'
    | 'b4b6'
    | 'b8b9'
    | 'b7b10'
    | 'c1c2'
    | 'g1g2'
    | 'totalUsage'
    | 'fromGodown'
    | 'closing';
  label: string;
  width: number;
  align: 'left' | 'center' | 'right';
}

const TABLE_COLUMNS: ReadonlyArray<ColumnSpec> = [
  { id: 'idx', label: '#', width: 44, align: 'center' },
  { id: 'name', label: 'Medicine Name', width: 250, align: 'left' },
  { id: 'unit', label: 'Unit', width: 54, align: 'center' },
  { id: 'opening', label: 'Opening(Mill)', width: 120, align: 'right' },
  { id: 'b1b3', label: 'B1&B3', width: 88, align: 'right' },
  { id: 'b2b5', label: 'B2&B5', width: 88, align: 'right' },
  { id: 'b4b6', label: 'B4&B6', width: 88, align: 'right' },
  { id: 'b8b9', label: 'B8&B9', width: 88, align: 'right' },
  { id: 'b7b10', label: 'B7&B10', width: 88, align: 'right' },
  { id: 'c1c2', label: 'C1&C2', width: 88, align: 'right' },
  { id: 'g1g2', label: 'G1&G2', width: 88, align: 'right' },
  { id: 'totalUsage', label: 'Total Usage', width: 124, align: 'right' },
  { id: 'fromGodown', label: 'From Godown', width: 130, align: 'right' },
  { id: 'closing', label: 'Closing(Mill)', width: 154, align: 'right' },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function formatCellZeroDash(val: number): string {
  const r = roundQty(val);
  return r === 0 ? '—' : formatQty(r);
}

export async function renderWhatsAppSummaryImage(params: {
  mode: 'post_submit' | 'live_summary';
  submission: SubmissionRecord | null;
  kpis: KpiSummary | null;
  stocks: MedicineStockItem[];
  reportDate: string;
}): Promise<SummaryImageResult> {
  const { mode, submission, kpis, stocks, reportDate } = params;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts if font loading fails
    }
  }

  const isPostSubmit = mode === 'post_submit' && submission !== null;

  const rows: LedgerRowData[] = isPostSubmit
    ? submission.items.map((item) => ({
        name: item.medicineName,
        uom: item.uom,
        opening: roundQty(item.effectiveOpening),
        batches: item.batches ?? createEmptyBatchUsage(),
        totalUsage: roundQty(item.totalBatchUsage),
        fromGodown: roundQty(item.fromGodown),
        closing: roundQty(item.closingStock),
      }))
    : stocks
        .filter(
          (s) =>
            s.openingStock !== 0 ||
            s.closingStock !== 0 ||
            s.fromGodown !== 0 ||
            s.batchUsage !== 0
        )
        .sort((a, b) => {
          if (b.closingStock !== a.closingStock) {
            return b.closingStock - a.closingStock;
          }
          return a.name.localeCompare(b.name);
        })
        .map((s) => {
          const batches = s.batches ?? createEmptyBatchUsage();
          const batchSum = sumBatches(batches);
          const totalUsage = roundQty(s.batchUsage > 0 ? s.batchUsage : batchSum);
          return {
            name: s.name,
            uom: s.uom,
            opening: roundQty(s.openingStock),
            batches,
            totalUsage,
            fromGodown: roundQty(s.fromGodown),
            closing: roundQty(s.closingStock),
          };
        });

  // Totals across all rendered rows
  const totalOpening = roundQty(rows.reduce((sum, r) => sum + r.opening, 0));
  const totalFromGodown = roundQty(
    rows.reduce((sum, r) => sum + r.fromGodown, 0)
  );
  const batchTotals: BatchUsage = {
    b1b3: roundQty(rows.reduce((sum, r) => sum + r.batches.b1b3, 0)),
    b2b5: roundQty(rows.reduce((sum, r) => sum + r.batches.b2b5, 0)),
    b4b6: roundQty(rows.reduce((sum, r) => sum + r.batches.b4b6, 0)),
    b8b9: roundQty(rows.reduce((sum, r) => sum + r.batches.b8b9, 0)),
    b7b10: roundQty(rows.reduce((sum, r) => sum + r.batches.b7b10, 0)),
    c1c2: roundQty(rows.reduce((sum, r) => sum + r.batches.c1c2, 0)),
    g1g2: roundQty(rows.reduce((sum, r) => sum + (r.batches.g1g2 || 0), 0)),
  };
  const totalBatchUsage = roundQty(
    rows.reduce((sum, r) => sum + r.totalUsage, 0)
  );
  const totalClosing = roundQty(rows.reduce((sum, r) => sum + r.closing, 0));

  const effectiveDate = isPostSubmit
    ? submission.entryDate
    : kpis?.reportDate || reportDate;
  const displayDate = formatDisplayDate(effectiveDate);

  // Canvas geometry (logical px, exported at 2x Retina DPR)
  const padX = 40;
  const tableW = TABLE_COLUMNS.reduce((acc, col) => acc + col.width, 0); // 1492
  const width = tableW + padX * 2; // 1572

  const headerH = 128;
  const kpiTopGap = 24;
  const kpiH = 96;
  const stripTopGap = 16;
  const stripH = 82;
  const tableTopGap = 22;
  const tableHeaderH = 48;
  const rowH = 42;
  const totalRowH = 48;
  const emptyH = 92;
  const footerH = 66;

  const bodyH = rows.length > 0 ? rows.length * rowH + totalRowH : emptyH;
  const tableTotalH = tableHeaderH + bodyH;
  const height =
    headerH +
    kpiTopGap +
    kpiH +
    stripTopGap +
    stripH +
    tableTopGap +
    tableTotalH +
    footerH;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas for report image.');
  }
  ctx.scale(dpr, dpr);

  const fontSans =
    '"Plus Jakarta Sans", "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const fontMono =
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

  // Canvas Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // 1. HEADER BANNER
  ctx.fillStyle = '#14532D';
  ctx.fillRect(0, 0, width, headerH);

  // Accent stripe along bottom of header
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(0, headerH - 4, width, 4);

  ctx.fillStyle = '#BBF7D0';
  ctx.font = `700 13px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    isPostSubmit
      ? `DAILY ENTRY LOG  ·  ${submission.entryType.toUpperCase()}`
      : 'DAILY INVENTORY LEDGER  ·  IST',
    padX,
    24
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 30px ${fontSans}`;
  ctx.fillText(
    'NSR POULTRY FARM — MEDICINE MILL DAILY REPORT',
    padX,
    48
  );

  const completedSuffix =
    isPostSubmit && submission.completedSets && submission.completedSets.length > 0
      ? `  ·  Grinding Complete: ${submission.completedSets.join(', ')}`
      : '';
  const subtitle = isPostSubmit
    ? `Logged ${submission.timestampIST} IST  ·  ${rows.length} ${
        rows.length === 1 ? 'Medicine' : 'Medicines'
      }${completedSuffix}`
    : `${rows.length} Active ${rows.length === 1 ? 'Medicine' : 'Medicines'} Recorded`;

  ctx.fillStyle = '#DCFCE7';
  ctx.font = `500 15px ${fontSans}`;
  ctx.fillText(subtitle, padX, 90);

  // Report Date Badge on top-right of header
  const dateBoxW = 248;
  const dateBoxH = 68;
  const dateBoxX = width - padX - dateBoxW;
  const dateBoxY = 28;
  drawRoundedRect(ctx, dateBoxX, dateBoxY, dateBoxW, dateBoxH, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(187, 247, 208, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#BBF7D0';
  ctx.font = `700 11px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('REPORT DATE', dateBoxX + dateBoxW - 18, dateBoxY + 13);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 22px ${fontMono}`;
  ctx.fillText(effectiveDate, dateBoxX + dateBoxW - 18, dateBoxY + 32);

  // 2. FOUR TOP KPI CARDS
  const kpiY = headerH + kpiTopGap;
  const kpiGap = 16;
  const kpiW = (tableW - kpiGap * 3) / 4;

  const kpiCards = [
    {
      label: 'OPENING STOCK (MILL)',
      value: formatQty(totalOpening),
      accent: '#334155',
      valueColor: '#0F172A',
      tint: '#FFFFFF',
      border: '#CBD5E1',
    },
    {
      label: 'FROM GODOWN (+)',
      value: formatSignedGodown(totalFromGodown),
      accent: totalFromGodown < 0 ? '#B45309' : '#15803D',
      valueColor: totalFromGodown < 0 ? '#B45309' : '#15803D',
      tint: totalFromGodown > 0 ? '#F0FDF4' : '#FFFFFF',
      border: totalFromGodown > 0 ? '#86EFAC' : '#CBD5E1',
    },
    {
      label: 'BATCH SET USAGE (-)',
      value: totalBatchUsage > 0 ? `-${formatQty(totalBatchUsage)}` : '0',
      accent: '#B45309',
      valueColor: totalBatchUsage > 0 ? '#92400E' : '#0F172A',
      tint: totalBatchUsage > 0 ? '#FFFBEB' : '#FFFFFF',
      border: totalBatchUsage > 0 ? '#FCD34D' : '#CBD5E1',
    },
    {
      label: 'CLOSING STOCK (MILL)',
      value: formatQty(totalClosing),
      accent: totalClosing < 0 ? '#DC2626' : '#14532D',
      valueColor: totalClosing < 0 ? '#991B1B' : '#14532D',
      tint: totalClosing < 0 ? '#FEF2F2' : '#FFFFFF',
      border: totalClosing < 0 ? '#FCA5A5' : '#CBD5E1',
    },
  ];

  kpiCards.forEach((card, i) => {
    const x = padX + i * (kpiW + kpiGap);
    drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 12);
    ctx.fillStyle = card.tint;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Left accent bar
    drawRoundedRect(ctx, x + 1, kpiY + 14, 4, kpiH - 28, 2);
    ctx.fillStyle = card.accent;
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.font = `700 12px ${fontSans}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(card.label, x + 20, kpiY + 16);

    ctx.fillStyle = card.valueColor;
    ctx.font = `800 30px ${fontMono}`;
    ctx.fillText(card.value, x + 20, kpiY + 42);
  });

  // 3. BATCH SET TOTALS STRIP (All 7 Connected Groups)
  const stripY = kpiY + kpiH + stripTopGap;
  drawRoundedRect(ctx, padX, stripY, tableW, stripH, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const stripLabelW = 204;
  ctx.save();
  drawRoundedRect(ctx, padX, stripY, tableW, stripH, 12);
  ctx.clip();
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(padX, stripY, stripLabelW, stripH);
  ctx.restore();

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX + stripLabelW, stripY);
  ctx.lineTo(padX + stripLabelW, stripY + stripH);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = `800 12px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BATCH SET TOTALS', padX + 20, stripY + stripH / 2 - 9);
  ctx.fillStyle = '#64748B';
  ctx.font = `500 12px ${fontSans}`;
  ctx.fillText('7 Connected Groups', padX + 20, stripY + stripH / 2 + 11);

  const batchCellW = (tableW - stripLabelW) / BATCH_FIELDS.length;
  BATCH_FIELDS.forEach((group, idx) => {
    const cx = padX + stripLabelW + idx * batchCellW;
    const val = batchTotals[group.key];

    if (idx > 0) {
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, stripY + 12);
      ctx.lineTo(cx, stripY + stripH - 12);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#64748B';
    ctx.font = `700 12px ${fontMono}`;
    ctx.fillText(group.label, cx + batchCellW / 2, stripY + 16);

    ctx.fillStyle = val > 0 ? '#92400E' : '#94A3B8';
    ctx.font = `${val > 0 ? '800' : '600'} 20px ${fontMono}`;
    ctx.fillText(
      val > 0 ? formatQty(val) : '0',
      cx + batchCellW / 2,
      stripY + 39
    );
  });

  // 4. COMPLETE DAILY LEDGER TABLE (13 Columns + TOTAL Row)
  const tableX = padX;
  const tableY = stripY + stripH + tableTopGap;

  // Compute column X offsets
  const colPositions: Array<ColumnSpec & { x: number }> = [];
  let runX = tableX;
  for (const col of TABLE_COLUMNS) {
    colPositions.push({ ...col, x: runX });
    runX += col.width;
  }

  ctx.save();
  drawRoundedRect(ctx, tableX, tableY, tableW, tableTotalH, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();

  // Table Header Row
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(tableX, tableY, tableW, tableHeaderH);

  const headerMidY = tableY + tableHeaderH / 2;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 12.5px ${fontSans}`;
  ctx.textBaseline = 'middle';

  for (const col of colPositions) {
    if (col.align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(col.label, col.x + col.width / 2, headerMidY);
    } else if (col.align === 'left') {
      ctx.textAlign = 'left';
      ctx.fillText(col.label, col.x + 12, headerMidY);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(col.label, col.x + col.width - 12, headerMidY);
    }
  }

  if (rows.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = `600 15px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `No active medicine entries recorded for ${displayDate}.`,
      tableX + tableW / 2,
      tableY + tableHeaderH + emptyH / 2
    );
  } else {
    rows.forEach((row, rowIdx) => {
      const ry = tableY + tableHeaderH + rowIdx * rowH;
      const midY = ry + rowH / 2;

      // Zebra stripe base
      if (rowIdx % 2 === 1) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(tableX, ry, tableW, rowH);
      }

      // Highlight specific cells before rendering text
      for (const col of colPositions) {
        if (col.id === 'totalUsage' && row.totalUsage > 0) {
          ctx.fillStyle = '#FEF3C7'; // Soft amber
          ctx.fillRect(col.x, ry, col.width, rowH);
        } else if (col.id === 'fromGodown' && row.fromGodown > 0) {
          ctx.fillStyle = '#DCFCE7'; // Soft green
          ctx.fillRect(col.x, ry, col.width, rowH);
        } else if (col.id === 'fromGodown' && row.fromGodown < 0) {
          ctx.fillStyle = '#FEF3C7'; // Soft amber for returns
          ctx.fillRect(col.x, ry, col.width, rowH);
        } else if (col.id === 'closing' && row.closing < 0) {
          ctx.fillStyle = '#FEE2E2'; // Soft red for negative closing
          ctx.fillRect(col.x, ry, col.width, rowH);
        }
      }

      // Row divider
      if (rowIdx > 0) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tableX, ry);
        ctx.lineTo(tableX + tableW, ry);
        ctx.stroke();
      }

      // Subtle vertical column separators
      ctx.strokeStyle = '#F1F5F9';
      ctx.lineWidth = 1;
      for (let c = 1; c < colPositions.length; c++) {
        const vx = colPositions[c].x;
        ctx.beginPath();
        ctx.moveTo(vx, ry);
        ctx.lineTo(vx, ry + rowH);
        ctx.stroke();
      }

      // Render cell text
      ctx.textBaseline = 'middle';
      for (const col of colPositions) {
        const rightX = col.x + col.width - 12;
        const centerX = col.x + col.width / 2;
        const leftX = col.x + 12;

        switch (col.id) {
          case 'idx':
            ctx.fillStyle = '#94A3B8';
            ctx.font = `600 12.5px ${fontMono}`;
            ctx.textAlign = 'center';
            ctx.fillText(String(rowIdx + 1).padStart(2, '0'), centerX, midY);
            break;

          case 'name':
            ctx.fillStyle = '#0F172A';
            ctx.font = `700 13.5px ${fontSans}`;
            ctx.textAlign = 'left';
            ctx.fillText(
              truncateText(ctx, row.name, col.width - 22),
              leftX,
              midY
            );
            break;

          case 'unit':
            ctx.fillStyle = '#475569';
            ctx.font = `600 12.5px ${fontMono}`;
            ctx.textAlign = 'center';
            ctx.fillText(row.uom, centerX, midY);
            break;

          case 'opening':
            ctx.fillStyle = '#334155';
            ctx.font = `600 13.5px ${fontMono}`;
            ctx.textAlign = 'right';
            ctx.fillText(formatQty(row.opening), rightX, midY);
            break;

          case 'b1b3':
          case 'b2b5':
          case 'b4b6':
          case 'b8b9':
          case 'b7b10':
          case 'c1c2':
          case 'g1g2': {
            const v = row.batches[col.id] || 0;
            ctx.fillStyle = v > 0 ? '#0F172A' : '#CBD5E1';
            ctx.font = `${v > 0 ? '700' : '500'} 13px ${fontMono}`;
            ctx.textAlign = 'right';
            ctx.fillText(formatCellZeroDash(v), rightX, midY);
            break;
          }

          case 'totalUsage':
            ctx.fillStyle = row.totalUsage > 0 ? '#92400E' : '#CBD5E1';
            ctx.font = `${row.totalUsage > 0 ? '800' : '500'} 13.5px ${fontMono}`;
            ctx.textAlign = 'right';
            ctx.fillText(
              row.totalUsage > 0 ? `-${formatQty(row.totalUsage)}` : '—',
              rightX,
              midY
            );
            break;

          case 'fromGodown':
            ctx.fillStyle =
              row.fromGodown > 0
                ? '#166534'
                : row.fromGodown < 0
                ? '#92400E'
                : '#CBD5E1';
            ctx.font = `${row.fromGodown !== 0 ? '800' : '500'} 13.5px ${fontMono}`;
            ctx.textAlign = 'right';
            ctx.fillText(
              row.fromGodown !== 0 ? formatSignedGodown(row.fromGodown) : '—',
              rightX,
              midY
            );
            break;

          case 'closing':
            ctx.fillStyle = row.closing < 0 ? '#991B1B' : '#0F172A';
            ctx.font = `800 14px ${fontMono}`;
            ctx.textAlign = 'right';
            ctx.fillText(`${formatQty(row.closing)} ${row.uom}`, rightX, midY);
            break;
        }
      }
    });

    // BOLD BOTTOM TOTAL ROW
    const totalY = tableY + tableHeaderH + rows.length * rowH;
    const totalMidY = totalY + totalRowH / 2;

    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(tableX, totalY, tableW, totalRowH);

    // Conditional highlights on Total row cells too
    for (const col of colPositions) {
      if (col.id === 'totalUsage' && totalBatchUsage > 0) {
        ctx.fillStyle = '#FDE68A';
        ctx.fillRect(col.x, totalY, col.width, totalRowH);
      } else if (col.id === 'fromGodown' && totalFromGodown > 0) {
        ctx.fillStyle = '#BBF7D0';
        ctx.fillRect(col.x, totalY, col.width, totalRowH);
      } else if (col.id === 'closing' && totalClosing < 0) {
        ctx.fillStyle = '#FECACA';
        ctx.fillRect(col.x, totalY, col.width, totalRowH);
      }
    }

    // Thick top border above TOTAL row
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tableX, totalY);
    ctx.lineTo(tableX + tableW, totalY);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    for (const col of colPositions) {
      const rightX = col.x + col.width - 12;
      const leftX = col.x + 12;

      switch (col.id) {
        case 'idx':
          break;
        case 'name':
          ctx.fillStyle = '#0F172A';
          ctx.font = `800 14px ${fontSans}`;
          ctx.textAlign = 'left';
          ctx.fillText('TOTAL', leftX, totalMidY);
          break;
        case 'unit':
          ctx.fillStyle = '#64748B';
          ctx.font = `700 11.5px ${fontMono}`;
          ctx.textAlign = 'center';
          ctx.fillText(`${rows.length}`, col.x + col.width / 2, totalMidY);
          break;
        case 'opening':
          ctx.fillStyle = '#0F172A';
          ctx.font = `800 14px ${fontMono}`;
          ctx.textAlign = 'right';
          ctx.fillText(formatQty(totalOpening), rightX, totalMidY);
          break;
        case 'b1b3':
        case 'b2b5':
        case 'b4b6':
        case 'b8b9':
        case 'b7b10':
        case 'c1c2':
        case 'g1g2': {
          const v = batchTotals[col.id] || 0;
          ctx.fillStyle = v > 0 ? '#0F172A' : '#64748B';
          ctx.font = `800 13.5px ${fontMono}`;
          ctx.textAlign = 'right';
          ctx.fillText(v > 0 ? formatQty(v) : '0', rightX, totalMidY);
          break;
        }
        case 'totalUsage':
          ctx.fillStyle = totalBatchUsage > 0 ? '#92400E' : '#475569';
          ctx.font = `800 14px ${fontMono}`;
          ctx.textAlign = 'right';
          ctx.fillText(
            totalBatchUsage > 0 ? `-${formatQty(totalBatchUsage)}` : '0',
            rightX,
            totalMidY
          );
          break;
        case 'fromGodown':
          ctx.fillStyle =
            totalFromGodown > 0
              ? '#166534'
              : totalFromGodown < 0
              ? '#92400E'
              : '#475569';
          ctx.font = `800 14px ${fontMono}`;
          ctx.textAlign = 'right';
          ctx.fillText(formatSignedGodown(totalFromGodown), rightX, totalMidY);
          break;
        case 'closing':
          ctx.fillStyle = totalClosing < 0 ? '#991B1B' : '#14532D';
          ctx.font = `800 15px ${fontMono}`;
          ctx.textAlign = 'right';
          ctx.fillText(formatQty(totalClosing), rightX, totalMidY);
          break;
      }
    }
  }

  ctx.restore();

  // 5. FOOTER
  const footerY = tableY + tableTotalH + footerH / 2;
  ctx.fillStyle = '#64748B';
  ctx.font = `600 13px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'NSR Poultry Farm — Medicine Mill Stock Tracker  ·  Legend: Green = From Godown (+)  ·  Amber = Total Usage  ·  Red = Negative Closing',
    padX,
    footerY
  );

  ctx.textAlign = 'right';
  ctx.font = `700 13px ${fontMono}`;
  ctx.fillStyle = '#14532D';
  ctx.fillText(
    `Report Date: ${effectiveDate} (${displayDate})`,
    width - padX,
    footerY
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to export report PNG.'));
      },
      'image/png',
      1.0
    );
  });

  const dataUrl = canvas.toDataURL('image/png');
  const dateSlug = effectiveDate.replace(/[^0-9-]/g, '') || 'report';
  const fileName = `NSR_Medicine_Mill_Report_${dateSlug}.png`;

  return { blob, dataUrl, fileName, width, height };
}
