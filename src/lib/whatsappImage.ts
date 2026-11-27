import { formatDisplayDate, formatQty } from './sheetSchema';
import type {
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

interface TableRowData {
  name: string;
  uom: string;
  opening: string;
  inQty: string;
  usedQty: string;
  closing: string;
  isLow: boolean;
}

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

export async function renderWhatsAppSummaryImage(params: {
  mode: 'post_submit' | 'live_summary';
  submission: SubmissionRecord | null;
  kpis: KpiSummary | null;
  stocks: MedicineStockItem[];
  reportDate: string;
}): Promise<SummaryImageResult> {
  const { mode, submission, kpis, stocks, reportDate } = params;

  const isPostSubmit = mode === 'post_submit' && submission !== null;

  const rows: TableRowData[] = isPostSubmit
    ? submission.items.map((item) => ({
        name: item.medicineName,
        uom: item.uom,
        opening: formatQty(item.effectiveOpening),
        inQty: item.fromGodown > 0 ? `+${formatQty(item.fromGodown)}` : '0',
        usedQty:
          item.totalBatchUsage > 0 ? `-${formatQty(item.totalBatchUsage)}` : '0',
        closing: `${formatQty(item.closingStock)} ${item.uom}`,
        isLow: item.closingStock > 0 && item.closingStock <= 10,
      }))
    : stocks
        .filter(
          (s) =>
            s.closingStock > 0 || s.fromGodown > 0 || s.batchUsage > 0
        )
        .sort((a, b) => b.closingStock - a.closingStock)
        .map((s) => ({
          name: s.name,
          uom: s.uom,
          opening: formatQty(s.openingStock),
          inQty: s.fromGodown > 0 ? `+${formatQty(s.fromGodown)}` : '0',
          usedQty: s.batchUsage > 0 ? `-${formatQty(s.batchUsage)}` : '0',
          closing: `${formatQty(s.closingStock)} ${s.uom}`,
          isLow: s.closingStock > 0 && s.closingStock <= 10,
        }));

  const width = 900;
  const padX = 40;
  const headerH = 128;
  const kpiSectionH = 114;
  const tableHeaderH = 44;
  const rowH = 42;
  const emptyH = 84;
  const footerH = 66;
  const tableContentH = rows.length > 0 ? rows.length * rowH : emptyH;
  const height = headerH + kpiSectionH + 16 + tableHeaderH + tableContentH + footerH + 24;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas for WhatsApp image.');
  }
  ctx.scale(dpr, dpr);

  const fontSans = '"Plus Jakarta Sans", "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const fontMono = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Header Banner
  ctx.fillStyle = '#14532D';
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#BBF7D0';
  ctx.font = `600 14px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    isPostSubmit
      ? `MEDICINE MILL ENTRY LOG  ·  ${submission.entryType.toUpperCase()}`
      : 'MEDICINE MILL LIVE STOCK SUMMARY',
    padX,
    24
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 30px ${fontSans}`;
  ctx.fillText('NSR Poultry Farm — Medicine Mill', padX, 48);

  const displayDate = formatDisplayDate(
    isPostSubmit ? submission.entryDate : kpis?.reportDate || reportDate
  );
  const subtitle = isPostSubmit
    ? `Date: ${displayDate}  ·  Logged ${submission.timestampIST} IST  ·  ${submission.rowsAppended} Sheet ${submission.rowsAppended === 1 ? 'Row' : 'Rows'}`
    : `Report Date: ${displayDate} (IST)  ·  ${rows.length} Active Medicines in Stock`;

  ctx.fillStyle = '#DCFCE7';
  ctx.font = `500 15px ${fontSans}`;
  ctx.fillText(subtitle, padX, 90);

  // KPI Strip (3 cards)
  const kpiY = headerH + 20;
  const kpiGap = 16;
  const kpiW = (width - padX * 2 - kpiGap * 2) / 3;
  const kpiH = 82;

  const kpiCards = isPostSubmit
    ? [
        {
          label: 'Total From Godown',
          value: `+${formatQty(submission.totalFromGodown)}`,
          color: '#15803D',
        },
        {
          label: 'Total Batch Usage',
          value: `-${formatQty(submission.totalBatchUsage)}`,
          color: '#0F172A',
        },
        {
          label: 'Items Logged',
          value: `${submission.items.length}`,
          color: '#0F172A',
        },
      ]
    : [
        {
          label: 'Total From Godown',
          value: `+${formatQty(kpis?.totalFromGodown ?? 0)}`,
          color: '#15803D',
        },
        {
          label: 'Total Batch Usage',
          value: `-${formatQty(kpis?.totalBatchUsage ?? 0)}`,
          color: '#0F172A',
        },
        {
          label: 'Total Closing Stock',
          value: formatQty(kpis?.totalClosingStock ?? 0),
          color: '#14532D',
        },
      ];

  kpiCards.forEach((card, i) => {
    const x = padX + i * (kpiW + kpiGap);
    drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = `600 13px ${fontSans}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(card.label, x + 18, kpiY + 14);

    ctx.fillStyle = card.color;
    ctx.font = `700 26px ${fontMono}`;
    ctx.fillText(card.value, x + 18, kpiY + 40);
  });

  // Table Container
  const tableX = padX;
  const tableY = headerH + kpiSectionH + 16;
  const tableW = width - padX * 2;
  const tableTotalH = tableHeaderH + tableContentH;

  ctx.save();
  drawRoundedRect(ctx, tableX, tableY, tableW, tableTotalH, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();

  // Table Header
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(tableX, tableY, tableW, tableHeaderH);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tableX, tableY + tableHeaderH);
  ctx.lineTo(tableX + tableW, tableY + tableHeaderH);
  ctx.stroke();

  const colIdx = tableX + 18;
  const colMed = tableX + 54;
  const colOpen = tableX + 465;
  const colIn = tableX + 575;
  const colUsed = tableX + 675;
  const colClose = tableX + tableW - 20;

  ctx.fillStyle = '#475569';
  ctx.font = `700 13px ${fontSans}`;
  ctx.textBaseline = 'middle';
  const headerMidY = tableY + tableHeaderH / 2;

  ctx.textAlign = 'left';
  ctx.fillText('#', colIdx, headerMidY);
  ctx.fillText('Medicine', colMed, headerMidY);

  ctx.textAlign = 'right';
  ctx.fillText('Opening', colOpen, headerMidY);
  ctx.fillText('Godown', colIn, headerMidY);
  ctx.fillText('Usage', colUsed, headerMidY);
  ctx.fillText('Closing Stock', colClose, headerMidY);

  if (rows.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = `500 15px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      'No active stock entries recorded yet.',
      tableX + tableW / 2,
      tableY + tableHeaderH + emptyH / 2
    );
  } else {
    rows.forEach((row, idx) => {
      const ry = tableY + tableHeaderH + idx * rowH;
      const midY = ry + rowH / 2;

      if (idx % 2 === 1) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(tableX, ry, tableW, rowH);
      }

      if (idx > 0) {
        ctx.strokeStyle = '#F1F5F9';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tableX, ry);
        ctx.lineTo(tableX + tableW, ry);
        ctx.stroke();
      }

      // Row number
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 13px ${fontMono}`;
      ctx.textAlign = 'left';
      ctx.fillText(String(idx + 1).padStart(2, '0'), colIdx, midY);

      // Medicine Name
      ctx.fillStyle = '#0F172A';
      ctx.font = `600 14px ${fontSans}`;
      ctx.fillText(truncateText(ctx, row.name, 310), colMed, midY);

      // Opening
      ctx.fillStyle = '#475569';
      ctx.font = `500 14px ${fontMono}`;
      ctx.textAlign = 'right';
      ctx.fillText(row.opening, colOpen, midY);

      // From Godown
      ctx.fillStyle = row.inQty !== '0' ? '#15803D' : '#94A3B8';
      ctx.font = `${row.inQty !== '0' ? '700' : '500'} 14px ${fontMono}`;
      ctx.fillText(row.inQty, colIn, midY);

      // Batch Usage
      ctx.fillStyle = row.usedQty !== '0' ? '#0F172A' : '#94A3B8';
      ctx.font = `${row.usedQty !== '0' ? '600' : '500'} 14px ${fontMono}`;
      ctx.fillText(row.usedQty, colUsed, midY);

      // Closing Stock
      ctx.fillStyle = row.isLow ? '#B45309' : '#0F172A';
      ctx.font = `700 14px ${fontMono}`;
      ctx.fillText(row.closing, colClose, midY);
    });
  }

  ctx.restore();

  // Footer
  const footerY = tableY + tableTotalH + 26;
  ctx.fillStyle = '#64748B';
  ctx.font = `500 13px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'NSR Poultry Farm — Medicine Mill Stock Tracker',
    padX,
    footerY
  );

  ctx.textAlign = 'right';
  ctx.font = `600 13px ${fontMono}`;
  ctx.fillStyle = '#14532D';
  const footerRight = isPostSubmit
    ? `Items: ${rows.length}  ·  ${displayDate}`
    : `Total Closing: ${formatQty(kpis?.totalClosingStock ?? 0)}  ·  ${displayDate}`;
  ctx.fillText(footerRight, width - padX, footerY);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to export summary PNG.'));
      },
      'image/png',
      1.0
    );
  });

  const dataUrl = canvas.toDataURL('image/png');
  const dateSlug = (isPostSubmit ? submission.entryDate : kpis?.reportDate || reportDate).replace(
    /[^0-9-]/g,
    ''
  );
  const fileName = `NSR-Medicine-Mill-${dateSlug || 'summary'}.png`;

  return { blob, dataUrl, fileName, width, height };
}
