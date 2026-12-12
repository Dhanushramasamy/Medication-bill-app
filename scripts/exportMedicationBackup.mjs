import fs from 'node:fs/promises';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const response = await fetch('http://localhost:3000/api/export/medication');
const payload = await response.json();
if (!response.ok) throw new Error(payload.error || 'Could not read medication entries.');

const entries = payload.entries ?? [];
const byDate = new Map();
for (const entry of entries) {
  const date = entry.entry_date;
  if (!byDate.has(date)) byDate.set(date, []);
  for (const item of entry.items ?? []) byDate.get(date).push({ entry, item });
}

const workbook = Workbook.create();
const dates = [...byDate.keys()].sort();
for (const date of dates) {
  const sheet = workbook.worksheets.add(date);
  const headers = ['Entry ID', 'Saved time', 'Entry type', 'Batch sets', 'Transfer', 'Medicine', 'Unit', 'Opening', 'From Godown', 'B1&B3', 'B2&B5', 'B4&B6', 'B8&B9', 'B7&B10', 'C1&C2', 'G1&G2', 'Total usage', 'Closing'];
  const rows = [headers];
  for (const { entry, item } of byDate.get(date)) {
    rows.push([
      entry.id, entry.created_at, entry.entry_type, (entry.completed_sets ?? []).join(', '), entry.transfer_direction ?? '', item.medicineName ?? '', item.uom ?? '', item.effectiveOpening ?? item.openingOverride ?? 0, item.fromGodown ?? 0,
      item.batches?.b1b3 ?? 0, item.batches?.b2b5 ?? 0, item.batches?.b4b6 ?? 0, item.batches?.b8b9 ?? 0, item.batches?.b7b10 ?? 0, item.batches?.c1c2 ?? 0, item.batches?.g1g2 ?? 0, item.totalBatchUsage ?? 0, item.closingStock ?? 0,
    ]);
  }
  sheet.getRangeByIndexes(0, 0, rows.length, headers.length).values = rows;
  sheet.getRange('A1:R1').format.fill = '#15803D';
  sheet.getRange('A1:R1').format.font = { bold: true, color: '#FFFFFF' };
  sheet.getRange(`A1:R${rows.length}`).format.font.name = 'Arial';
  sheet.getRange(`A1:R${rows.length}`).format.font.size = 10;
  sheet.getRange('A1:R1').format.font.size = 11;
  sheet.freezePanes.freezeRows(1);
  sheet.getRange(`A1:R${rows.length}`).format.autofitColumns();
}
if (!dates.length) workbook.worksheets.add('No entries');

const outputDir = '/Users/dhanushramasamy/Documents/Personal_files/projects/Medication-bill-app/backups';
await fs.mkdir(outputDir, { recursive: true });
const outputPath = `${outputDir}/medication-stock-backup-${new Date().toISOString().slice(0, 10)}.xlsx`;
const file = await SpreadsheetFile.exportXlsx(workbook);
await file.save(outputPath);
console.log(JSON.stringify({ outputPath, dates, entryCount: entries.length, lineCount: [...byDate.values()].reduce((sum, lines) => sum + lines.length, 0) }));
