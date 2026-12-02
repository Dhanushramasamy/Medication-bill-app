/**
 * NSR Poultry Farm — Medicine Mill Stock Tracker
 * Google Apps Script Web App Bridge (Code.gs)
 *
 * SETUP / UPDATE INSTRUCTIONS:
 * 1. Open your Google Sheet containing `Form Responses`, `Daily Log`, and `WhatsApp Summary`.
 * 2. Go to Extensions -> Apps Script, replace Code.gs with this file, and Save.
 * 3. Ensure Script Property `APPS_SCRIPT_SECRET` is set under Project Settings -> Script Properties.
 * 4. Click Deploy -> Manage deployments -> Edit (pencil icon) -> Version: "New version" -> Deploy.
 *    (Updating the existing deployment keeps your exact same APPS_SCRIPT_WEBHOOK_URL!)
 *
 * CONNECTED BATCH GROUPS (7 Fixed Groups Only):
 *   B1&B3, B2&B5, B4&B6, B8&B9, B7&B10, C1&C2, G1&G2
 * A lightweight `Set Status` tab is auto-created on the first "Mark Grinding Complete" save
 * to store per-day connected group completion without duplicating rows.
 *
 * FORM RESPONSES SCHEMA (57 Columns, A..BE):
 *   Col A..C: Timestamp, Entry Type, Missed Date
 *   Slots 1..4 (11 cols each): Medicine, Opening(Mill), B1&B3, B2&B5, B4&B6, B8&B9, B7&B10, C1&C2, G1&G2, From Godown, Add another medicine?
 *   Slot 5 (10 cols):          Medicine, Opening(Mill), B1&B3, B2&B5, B4&B6, B8&B9, B7&B10, C1&C2, G1&G2, From Godown
 */

var FORM_RESPONSES_NAMES = ['Form Responses', 'Form Responses 1'];
var DAILY_LOG_NAMES = ['Daily Log', 'Daily Stock Log', 'DailyLog'];
var WHATSAPP_SUMMARY_NAMES = ['WhatsApp Summary', 'Summary', 'Stock Summary'];
var SET_STATUS_SHEET_NAME = 'Set Status';
var SET_WISE_LOG_SHEET_NAME = 'Set-Wise Usage Log';

var VALID_BATCH_GROUPS = {
  'B1&B3': true,
  'B2&B5': true,
  'B4&B6': true,
  'B8&B9': true,
  'B7&B10': true,
  'C1&C2': true,
  'G1&G2': true
};

var LIQUID_MEDICINES = {
  'livin h': true,
  'rice brain oil': true
};

function getConfiguredSecret_() {
  return PropertiesService.getScriptProperties().getProperty('APPS_SCRIPT_SECRET') || '';
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function findSheet_(ss, candidateNames) {
  var sheets = ss.getSheets();
  for (var c = 0; c < candidateNames.length; c++) {
    var target = candidateNames[c].toLowerCase().trim();
    for (var i = 0; i < sheets.length; i++) {
      if (sheets[i].getName().toLowerCase().trim() === target) {
        return sheets[i];
      }
    }
  }
  return null;
}

/** Adds easy-to-read one-medicine rows for each batch group and stock movement. */
function syncSetWiseLog_(ss, rows) {
  var sheet = findSheet_(ss, [SET_WISE_LOG_SHEET_NAME]);
  if (!sheet) sheet = ss.insertSheet(SET_WISE_LOG_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Date', 'Type', 'Medicine', 'Batch Group', 'Quantity', 'UOM', 'Timestamp IST']);
  }
  var groups = ['B1&B3', 'B2&B5', 'B4&B6', 'B8&B9', 'B7&B10', 'C1&C2', 'G1&G2'];
  var starts = [3, 14, 25, 36, 47];
  var out = [];
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    var date = formatDateIST_(row[2]);
    var type = String(row[1] || '');
    var timestamp = String(row[0] || '');
    for (var s = 0; s < starts.length; s++) {
      var base = starts[s];
      var medicine = String(row[base] || '').trim();
      if (!medicine) continue;
      var uom = getUom_(medicine, '');
      var opening = num_(row[base + 1]);
      if (hasNumericValue_(row[base + 1])) out.push([date, type, medicine, 'Opening Stock', opening, uom, timestamp]);
      for (var g = 0; g < groups.length; g++) {
        var qty = num_(row[base + 2 + g]);
        if (qty !== 0) out.push([date, type, medicine, groups[g], qty, uom, timestamp]);
      }
      var godown = num_(row[base + 9]);
      if (godown !== 0) out.push([date, type, medicine, 'From Godown', godown, uom, timestamp]);
    }
  }
  if (out.length > 0) sheet.getRange(sheet.getLastRow() + 1, 1, out.length, out[0].length).setValues(out);
}

function formatDateIST_(value) {
  if (!value) {
    return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  }
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, 'Asia/Kolkata', 'yyyy-MM-dd');
  }
  var str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  var dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return dmy[3] + '-' + ('0' + dmy[2]).slice(-2) + '-' + ('0' + dmy[1]).slice(-2);
  }
  var parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, 'Asia/Kolkata', 'yyyy-MM-dd');
  }
  return str;
}

function formatTimestampIST_(value) {
  if (!value) {
    return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
  }
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
  }
  return String(value).trim();
}

function num_(v) {
  if (typeof v === 'number') {
    return isNaN(v) ? 0 : Math.round(v * 1000) / 1000;
  }
  if (v === null || v === undefined || v === '') return 0;
  var cleaned = String(v).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  if (!cleaned) return 0;
  var n = parseFloat(cleaned[0]);
  return isNaN(n) ? 0 : Math.round(n * 1000) / 1000;
}

function hasNumericValue_(v) {
  if (typeof v === 'number') return !isNaN(v);
  if (v === null || v === undefined) return false;
  var str = String(v).trim();
  if (!str) return false;
  return /-?\d+(\.\d+)?/.test(str.replace(/,/g, ''));
}

function getUom_(medName, rawUom) {
  var u = String(rawUom || '').trim().toLowerCase();
  if (u === 'lit' || u === 'l' || u === 'ltr' || u === 'litre' || u === 'liter') {
    return 'lit';
  }
  if (u === 'kg' || u === 'kgs') return 'kg';
  return LIQUID_MEDICINES[String(medName || '').trim().toLowerCase()] ? 'lit' : 'kg';
}

function isSummaryRowName_(name) {
  var lower = name.toLowerCase().trim();
  return (
    !lower ||
    lower === 'total' ||
    lower === 'grand total' ||
    lower === 'subtotal' ||
    lower.indexOf('total ') === 0 ||
    lower === 'medicine' ||
    lower === 'medicine name'
  );
}

function findTableHeader_(values) {
  var maxScan = Math.min(values.length, 25);
  for (var r = 0; r < maxScan; r++) {
    var headers = values[r].map(function (h) {
      return String(h || '').trim().toLowerCase();
    });

    var colMed = headers.findIndex(function (h) {
      return h === 'medicine' || h === 'medicine name' || h === 'item' || h.indexOf('medicine') !== -1;
    });
    if (colMed < 0) continue;

    var colClose = headers.findIndex(function (h) {
      return h.indexOf('closing') !== -1 || h.indexOf('balance') !== -1 || h === 'stock' || h.indexOf('current stock') !== -1;
    });
    var colOpen = headers.findIndex(function (h) {
      return h.indexOf('opening') !== -1 || h === 'open';
    });
    var colGodown = headers.findIndex(function (h) {
      return h.indexOf('godown') !== -1 || h.indexOf('received') !== -1 || h.indexOf('inward') !== -1;
    });
    var colUsage = headers.findIndex(function (h) {
      return h.indexOf('total batch') !== -1 || h.indexOf('batch usage') !== -1 || h.indexOf('total usage') !== -1 || h.indexOf('usage') !== -1 || h.indexOf('used') !== -1 || h.indexOf('consumed') !== -1;
    });

    if (colClose >= 0 || colOpen >= 0 || colGodown >= 0 || colUsage >= 0) {
      var colDate = headers.findIndex(function (h) {
        return h === 'date' || h.indexOf('date') !== -1;
      });
      var colUom = headers.findIndex(function (h) {
        return h === 'uom' || h.indexOf('uom') !== -1 || h === 'unit' || h.indexOf('unit') !== -1;
      });
      var findBatchCol = function (token) {
        return headers.findIndex(function (h) {
          return h.replace(/\s+/g, '') === token || h.replace(/\s+/g, '').indexOf(token) === 0;
        });
      };
      return {
        headerRow: r,
        colDate: colDate,
        colMed: colMed,
        colUom: colUom,
        colOpen: colOpen,
        colGodown: colGodown,
        colUsage: colUsage,
        colClose: colClose,
        colB1B3: findBatchCol('b1&b3'),
        colB2B5: findBatchCol('b2&b5'),
        colB4B6: findBatchCol('b4&b6'),
        colB8B9: findBatchCol('b8&b9'),
        colB7B10: findBatchCol('b7&b10'),
        colC1C2: findBatchCol('c1&c2'),
        colG1G2: findBatchCol('g1&g2')
      };
    }
  }
  return null;
}

function readStocksFromTable_(sheet, stockMap, defaultDate) {
  if (!sheet || sheet.getLastRow() < 2) return defaultDate;
  var values = sheet.getDataRange().getValues();
  var cols = findTableHeader_(values);
  if (!cols) return defaultDate;

  var latestDate = defaultDate;

  for (var r = cols.headerRow + 1; r < values.length; r++) {
    var row = values[r];
    var medName = String(row[cols.colMed] || '').trim();
    if (isSummaryRowName_(medName)) continue;

    var rowDate = cols.colDate >= 0 && row[cols.colDate]
      ? formatDateIST_(row[cols.colDate])
      : defaultDate;

    var batches = {
      b1b3: cols.colB1B3 >= 0 ? num_(row[cols.colB1B3]) : 0,
      b2b5: cols.colB2B5 >= 0 ? num_(row[cols.colB2B5]) : 0,
      b4b6: cols.colB4B6 >= 0 ? num_(row[cols.colB4B6]) : 0,
      b8b9: cols.colB8B9 >= 0 ? num_(row[cols.colB8B9]) : 0,
      b7b10: cols.colB7B10 >= 0 ? num_(row[cols.colB7B10]) : 0,
      c1c2: cols.colC1C2 >= 0 ? num_(row[cols.colC1C2]) : 0,
      g1g2: cols.colG1G2 >= 0 ? num_(row[cols.colG1G2]) : 0
    };
    var batchSum = num_(
      batches.b1b3 +
        batches.b2b5 +
        batches.b4b6 +
        batches.b8b9 +
        batches.b7b10 +
        batches.c1c2 +
        batches.g1g2
    );

    var openVal = cols.colOpen >= 0 ? num_(row[cols.colOpen]) : 0;
    var godownVal = cols.colGodown >= 0 ? num_(row[cols.colGodown]) : 0;
    var usageVal = cols.colUsage >= 0 ? num_(row[cols.colUsage]) : batchSum;
    if (usageVal === 0 && batchSum > 0) usageVal = batchSum;
    var hasClose = cols.colClose >= 0 && hasNumericValue_(row[cols.colClose]);
    var closeVal = hasClose
      ? num_(row[cols.colClose])
      : Math.round((openVal + godownVal - usageVal) * 1000) / 1000;

    var key = medName.toLowerCase();
    var existing = stockMap[key];
    if (existing && existing.lastUpdated && rowDate < existing.lastUpdated) {
      continue;
    }

    if (rowDate && (!latestDate || rowDate > latestDate)) {
      latestDate = rowDate;
    }

    stockMap[key] = {
      name: medName,
      uom: getUom_(medName, cols.colUom >= 0 ? row[cols.colUom] : ''),
      openingStock: openVal,
      fromGodown: godownVal,
      batches: batches,
      batchUsage: usageVal,
      closingStock: closeVal,
      lastUpdated: rowDate
    };
  }

  return latestDate;
}

/**
 * Reads per-date grinding completion badges for the 7 connected batch groups
 * (`B1&B3`, `B2&B5`, `B4&B6`, `B8&B9`, `B7&B10`, `C1&C2`, `G1&G2`) from `Set Status`.
 */
function readCompletedSetsByDate_(ss) {
  var sheet = findSheet_(ss, [SET_STATUS_SHEET_NAME]);
  var map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;

  var values = sheet.getDataRange().getValues();
  for (var r = 1; r < values.length; r++) {
    var dateStr = values[r][0] ? formatDateIST_(values[r][0]) : '';
    var groupId = String(values[r][1] || '').trim().toUpperCase();
    var status = String(values[r][2] || 'Yes').trim().toLowerCase();
    if (!dateStr || !VALID_BATCH_GROUPS[groupId]) continue;
    if (status === 'no' || status === 'false') continue;

    if (!map[dateStr]) map[dateStr] = [];
    if (map[dateStr].indexOf(groupId) === -1) {
      map[dateStr].push(groupId);
    }
  }
  return map;
}

/**
 * Persists grinding-complete markers for one or more connected batch groups
 * without duplicating existing `(Date, Batch Group)` rows.
 */
function saveCompletedSets_(ss, entryDate, groupList, timestampIST) {
  if (!entryDate || !Array.isArray(groupList) || groupList.length === 0) return;

  var cleanGroups = [];
  for (var i = 0; i < groupList.length; i++) {
    var g = String(groupList[i] || '').trim().toUpperCase();
    if (VALID_BATCH_GROUPS[g] && cleanGroups.indexOf(g) === -1) {
      cleanGroups.push(g);
    }
  }
  if (cleanGroups.length === 0) return;

  var sheet = findSheet_(ss, [SET_STATUS_SHEET_NAME]);
  if (!sheet) {
    sheet = ss.insertSheet(SET_STATUS_SHEET_NAME);
    sheet.appendRow(['Date', 'Batch Group', 'Completed', 'Timestamp IST']);
  }

  var values = sheet.getDataRange().getValues();
  for (var k = 0; k < cleanGroups.length; k++) {
    var targetGroup = cleanGroups[k];
    var foundRow = -1;
    for (var r = 1; r < values.length; r++) {
      var existingDate = values[r][0] ? formatDateIST_(values[r][0]) : '';
      var existingGroup = String(values[r][1] || '').trim().toUpperCase();
      if (existingDate === entryDate && existingGroup === targetGroup) {
        foundRow = r + 1;
        break;
      }
    }
    if (foundRow > 0) {
      sheet.getRange(foundRow, 3, 1, 2).setValues([['Yes', timestampIST]]);
    } else {
      sheet.appendRow([entryDate, targetGroup, 'Yes', timestampIST]);
    }
  }
}

function readFormResponses_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) {
    return { submissions: [], derivedStocks: {} };
  }

  var values = sheet.getDataRange().getValues();
  var headerRow = values[0] || [];
  // Do not use the number of columns here. Older sheets can contain empty
  // extra columns, which would shift medicine 2, 3, 4 and 5 and read "Yes"
  // as a medicine name. The real G1&G2 header is the reliable check.
  var hasG1G2Schema = headerRow.some(function (h) {
    return String(h || '').toLowerCase().replace(/\s+/g, '').indexOf('g1&g2') !== -1;
  });
  var slotStarts = hasG1G2Schema ? [3, 14, 25, 36, 47] : [3, 13, 23, 33, 43];

  var grouped = {};
  var groupOrder = [];
  var runningClosing = {};

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var rawTs = row[0];
    var entryType = String(row[1] || "Today's Entry").trim() || "Today's Entry";
    var entryDate = row[2] ? formatDateIST_(row[2]) : formatDateIST_(rawTs);
    var tsIST = formatTimestampIST_(rawTs);

    var hasAnyMed = false;
    for (var sCheck = 0; sCheck < slotStarts.length; sCheck++) {
      if (String(row[slotStarts[sCheck]] || '').trim()) {
        hasAnyMed = true;
        break;
      }
    }
    if (!hasAnyMed) continue;

    var groupKey = tsIST + '|' + entryType + '|' + entryDate;
    if (!grouped[groupKey]) {
      grouped[groupKey] = {
        id: 'sheet-' + r + '-' + groupOrder.length,
        sourceRow: r + 1,
        timestampIST: tsIST,
        entryType: entryType,
        entryDate: entryDate,
        rowsAppended: 0,
        items: [],
        totalFromGodown: 0,
        totalBatchUsage: 0,
        whatsappText: ''
      };
      groupOrder.push(groupKey);
    }

    var rec = grouped[groupKey];
    rec.rowsAppended += 1;

    for (var s = 0; s < slotStarts.length; s++) {
      var base = slotStarts[s];
      var medName = String(row[base] || '').trim();
      if (!medName) continue;

      var medKey = medName.toLowerCase();
      var prevClose = runningClosing[medKey] ? runningClosing[medKey].closingStock : 0;
      var hasOverride = hasNumericValue_(row[base + 1]);
      var openingOverride = hasOverride ? num_(row[base + 1]) : null;
      var effectiveOpening = hasOverride ? openingOverride : prevClose;

      var batches = {
        b1b3: num_(row[base + 2]),
        b2b5: num_(row[base + 3]),
        b4b6: num_(row[base + 4]),
        b8b9: num_(row[base + 5]),
        b7b10: num_(row[base + 6]),
        c1c2: num_(row[base + 7]),
        g1g2: hasG1G2Schema ? num_(row[base + 8]) : 0
      };
      var totalBatchUsage = Math.round(
        (batches.b1b3 +
          batches.b2b5 +
          batches.b4b6 +
          batches.b8b9 +
          batches.b7b10 +
          batches.c1c2 +
          batches.g1g2) * 1000
      ) / 1000;
      var fromGodown = hasG1G2Schema ? num_(row[base + 9]) : num_(row[base + 8]);
      var closingStock = Math.round((effectiveOpening + fromGodown - totalBatchUsage) * 1000) / 1000;
      var uom = getUom_(medName, '');

      var prevEntry = runningClosing[medKey];
      var sameDate = prevEntry && prevEntry.lastUpdated === entryDate;
      var combinedBatches = {
        b1b3: num_((sameDate && prevEntry.batches ? prevEntry.batches.b1b3 : 0) + batches.b1b3),
        b2b5: num_((sameDate && prevEntry.batches ? prevEntry.batches.b2b5 : 0) + batches.b2b5),
        b4b6: num_((sameDate && prevEntry.batches ? prevEntry.batches.b4b6 : 0) + batches.b4b6),
        b8b9: num_((sameDate && prevEntry.batches ? prevEntry.batches.b8b9 : 0) + batches.b8b9),
        b7b10: num_((sameDate && prevEntry.batches ? prevEntry.batches.b7b10 : 0) + batches.b7b10),
        c1c2: num_((sameDate && prevEntry.batches ? prevEntry.batches.c1c2 : 0) + batches.c1c2),
        g1g2: num_((sameDate && prevEntry.batches ? prevEntry.batches.g1g2 : 0) + batches.g1g2)
      };

      runningClosing[medKey] = {
        name: medName,
        uom: uom,
        openingStock: sameDate ? prevEntry.openingStock : effectiveOpening,
        fromGodown: num_((sameDate ? prevEntry.fromGodown : 0) + fromGodown),
        batches: combinedBatches,
        batchUsage: num_((sameDate ? prevEntry.batchUsage : 0) + totalBatchUsage),
        closingStock: closingStock,
        lastUpdated: entryDate
      };

      rec.items.push({
        medicineName: medName,
        uom: uom,
        expectedOpening: prevClose,
        openingOverride: openingOverride,
        effectiveOpening: effectiveOpening,
        batches: batches,
        totalBatchUsage: totalBatchUsage,
        fromGodown: fromGodown,
        closingStock: closingStock
      });

      rec.totalFromGodown = Math.round((rec.totalFromGodown + fromGodown) * 1000) / 1000;
      rec.totalBatchUsage = Math.round((rec.totalBatchUsage + totalBatchUsage) * 1000) / 1000;
    }
  }

  var submissions = [];
  for (var i = groupOrder.length - 1; i >= 0 && submissions.length < 20; i--) {
    var sub = grouped[groupOrder[i]];
    var lines = [
      '*NSR POULTRY FARM — MEDICINE MILL*',
      'Date: ' + sub.entryDate + ' (' + sub.entryType + ')',
      'Logged: ' + sub.timestampIST + ' IST',
      '--------------------------------'
    ];
    for (var j = 0; j < sub.items.length; j++) {
      var it = sub.items[j];
      lines.push(
        (j + 1) + '. *' + it.medicineName + '* (' + it.uom + ')',
        '   Open: ' + it.effectiveOpening + ' | Godown: ' + (it.fromGodown >= 0 ? '+' + it.fromGodown : it.fromGodown) + ' | Used: -' + it.totalBatchUsage + ' | *Close: ' + it.closingStock + ' ' + it.uom + '*'
      );
    }
    lines.push(
      '--------------------------------',
      'Godown Net: *' + (sub.totalFromGodown >= 0 ? '+' + sub.totalFromGodown : sub.totalFromGodown) + '*',
      'Total Batch Usage: *-' + sub.totalBatchUsage + '*'
    );
    sub.whatsappText = lines.join('\n');
    submissions.push(sub);
  }

  return {
    submissions: submissions,
    derivedStocks: runningClosing
  };
}

function buildStockPayload_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var summarySheet = findSheet_(ss, WHATSAPP_SUMMARY_NAMES);
  var dailySheet = findSheet_(ss, DAILY_LOG_NAMES);
  var formSheet = findSheet_(ss, FORM_RESPONSES_NAMES);

  var stockMap = {};
  var reportDate = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  var totalFromGodown = 0;
  var totalBatchUsage = 0;
  var totalClosingStock = 0;
  var whatsappSummaryText = '';

  if (summarySheet && summarySheet.getLastRow() > 0) {
    var sValues = summarySheet.getDataRange().getValues();
    var scanRows = Math.min(sValues.length, 25);
    for (var r = 0; r < scanRows; r++) {
      for (var c = 0; c < sValues[r].length; c++) {
        var cell = String(sValues[r][c] || '').trim().toLowerCase();
        if (!cell) continue;
        var rightVal = c + 1 < sValues[r].length ? sValues[r][c + 1] : '';
        var belowVal = r + 1 < sValues.length ? sValues[r + 1][c] : '';
        var val = (rightVal !== '' && rightVal !== null && rightVal !== undefined) ? rightVal : belowVal;

        if ((cell === 'report date' || cell.indexOf('report date') !== -1) && val) {
          reportDate = formatDateIST_(val);
        } else if (cell.indexOf('total from godown') !== -1 && hasNumericValue_(val)) {
          totalFromGodown = num_(val);
        } else if (cell.indexOf('total batch usage') !== -1 && hasNumericValue_(val)) {
          totalBatchUsage = num_(val);
        } else if (cell.indexOf('total closing') !== -1 && hasNumericValue_(val)) {
          totalClosingStock = num_(val);
        } else if ((cell.indexOf('whatsapp message') !== -1 || cell.indexOf('whatsapp summary') !== -1) && val && String(val).length > 30) {
          whatsappSummaryText = String(val);
        }
      }
    }
    reportDate = readStocksFromTable_(summarySheet, stockMap, reportDate);
  }

  if (dailySheet) {
    reportDate = readStocksFromTable_(dailySheet, stockMap, reportDate);
  }

  var formParsed = readFormResponses_(formSheet);
  var stockKeys = Object.keys(stockMap);
  var hasNonZeroFromSheets = stockKeys.some(function (k) {
    var s = stockMap[k];
    return s.closingStock !== 0 || s.openingStock !== 0 || s.fromGodown !== 0 || s.batchUsage !== 0;
  });

  if (!hasNonZeroFromSheets) {
    var derivedKeys = Object.keys(formParsed.derivedStocks);
    for (var d = 0; d < derivedKeys.length; d++) {
      var dk = derivedKeys[d];
      stockMap[dk] = formParsed.derivedStocks[dk];
      if (stockMap[dk].lastUpdated && stockMap[dk].lastUpdated > reportDate) {
        reportDate = stockMap[dk].lastUpdated;
      }
    }
  }

  var stocks = Object.keys(stockMap).map(function (k) { return stockMap[k]; });

  var totalOpeningStock = 0;
  if (stocks.length > 0) {
    totalOpeningStock = num_(stocks.reduce(function (acc, s) { return acc + s.openingStock; }, 0));
    var sumGodown = num_(stocks.reduce(function (acc, s) { return acc + s.fromGodown; }, 0));
    var sumUsage = num_(stocks.reduce(function (acc, s) { return acc + s.batchUsage; }, 0));
    var sumClose = num_(stocks.reduce(function (acc, s) { return acc + s.closingStock; }, 0));
    if (totalFromGodown === 0 && sumGodown !== 0) totalFromGodown = sumGodown;
    if (totalBatchUsage === 0 && sumUsage > 0) totalBatchUsage = sumUsage;
    if (totalClosingStock === 0 && sumClose > 0) totalClosingStock = sumClose;
  }

  var completedSetsByDate = readCompletedSetsByDate_(ss);

  return {
    ok: true,
    reportDate: reportDate,
    kpis: {
      reportDate: reportDate,
      totalOpeningStock: totalOpeningStock,
      totalFromGodown: totalFromGodown,
      totalBatchUsage: totalBatchUsage,
      totalClosingStock: totalClosingStock
    },
    stocks: stocks,
    recentSubmissions: formParsed.submissions,
    completedSetsByDate: completedSetsByDate,
    whatsappSummaryText: whatsappSummaryText
  };
}

function doGet(e) {
  try {
    var expectedSecret = getConfiguredSecret_();
    var providedSecret = (e && e.parameter && e.parameter.secret) ? String(e.parameter.secret) : '';
    if (expectedSecret && providedSecret !== expectedSecret) {
      return jsonResponse_({ ok: false, error: 'Unauthorized secret.' });
    }
    return jsonResponse_(buildStockPayload_());
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expectedSecret = getConfiguredSecret_();
    if (expectedSecret && String(body.secret || '') !== expectedSecret) {
      return jsonResponse_({ ok: false, error: 'Unauthorized secret.' });
    }

    var rows = body.rows;
    if (!Array.isArray(rows) || rows.length === 0) {
      return jsonResponse_({ ok: false, error: 'No rows provided.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = findSheet_(ss, FORM_RESPONSES_NAMES);
    if (!sheet) {
      return jsonResponse_({ ok: false, error: 'Sheet "Form Responses" not found.' });
    }

    var headerRow = sheet.getLastRow() >= 1
      ? sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0]
      : [];
    var sheetHasG1G2 = sheet.getLastRow() === 0 || headerRow.some(function (h) {
      return String(h || '').toLowerCase().replace(/\s+/g, '').indexOf('g1&g2') !== -1;
    });

    var colCount = sheetHasG1G2 ? 57 : 52;
    var g1g2Indices = [11, 22, 33, 44, 55];

    var normalized = [];
    for (var ri = 0; ri < rows.length; ri++) {
      var rawRow = Array.isArray(rows[ri]) ? rows[ri].slice() : [];
      if (sheetHasG1G2) {
        var out57 = rawRow.slice(0, 57);
        while (out57.length < 57) out57.push('');
        normalized.push(out57);
      } else if (rawRow.length >= 57) {
        for (var gi = 0; gi < g1g2Indices.length; gi++) {
          if (num_(rawRow[g1g2Indices[gi]]) > 0) {
            return jsonResponse_({
              ok: false,
              error:
                'Your "Form Responses" sheet does not have G1&G2 (1)-(5) columns yet. Insert G1&G2 after C1&C2 in each of the 5 medicine slots before logging G1&G2 usage.'
            });
          }
        }
        var out52 = rawRow.slice(0, 3);
        var starts57 = [3, 14, 25, 36, 47];
        for (var si = 0; si < starts57.length; si++) {
          var b = starts57[si];
          out52.push(
            rawRow[b],
            rawRow[b + 1],
            rawRow[b + 2],
            rawRow[b + 3],
            rawRow[b + 4],
            rawRow[b + 5],
            rawRow[b + 6],
            rawRow[b + 7],
            rawRow[b + 9]
          );
          if (si < 4) {
            out52.push(rawRow[b + 10]);
          }
        }
        while (out52.length < 52) out52.push('');
        normalized.push(out52);
      } else {
        var legacy = rawRow.slice(0, 52);
        while (legacy.length < 52) legacy.push('');
        normalized.push(legacy);
      }
    }

    var startRow = sheet.getLastRow() + 1;
    var editId = String(body.editId || '');
    var editRow = 0;
    if (editId.indexOf('sheet-') === 0) {
      var editParts = editId.split('-');
      editRow = Number(editParts[1]) || 0;
    }
    if (editRow > 1 && editRow <= sheet.getLastRow()) {
      var oldValues = sheet.getDataRange().getValues();
      var oldTs = String(oldValues[editRow - 1][0] || '');
      var oldType = String(oldValues[editRow - 1][1] || '');
      var oldDate = String(oldValues[editRow - 1][2] || '');
      var matchingRows = [];
      for (var mr = 1; mr < oldValues.length; mr++) {
        if (String(oldValues[mr][0] || '') === oldTs && String(oldValues[mr][1] || '') === oldType && String(oldValues[mr][2] || '') === oldDate) matchingRows.push(mr + 1);
      }
      for (var wr = 0; wr < normalized.length && wr < matchingRows.length; wr++) sheet.getRange(matchingRows[wr], 1, 1, colCount).setValues([normalized[wr]]);
      if (normalized.length > matchingRows.length) sheet.getRange(sheet.getLastRow() + 1, 1, normalized.length - matchingRows.length, colCount).setValues(normalized.slice(matchingRows.length));
      if (matchingRows.length > normalized.length) for (var dr = matchingRows.length - 1; dr >= normalized.length; dr--) sheet.deleteRow(matchingRows[dr]);
    } else {
      sheet.getRange(startRow, 1, normalized.length, colCount).setValues(normalized);
    }

    if (body.markGrindingComplete && Array.isArray(body.completedSets) && body.completedSets.length > 0) {
      var ts = body.timestampIST || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
      var entryDate = body.entryDate || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
      saveCompletedSets_(ss, entryDate, body.completedSets, ts);
    }

    syncSetWiseLog_(ss, normalized);

    SpreadsheetApp.flush();

    var refreshed = buildStockPayload_();
    refreshed.rowsAppended = normalized.length;
    return jsonResponse_(refreshed);
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}
