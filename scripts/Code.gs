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
 */

var FORM_RESPONSES_NAMES = ['Form Responses', 'Form Responses 1'];
var DAILY_LOG_NAMES = ['Daily Log', 'Daily Stock Log', 'DailyLog'];
var WHATSAPP_SUMMARY_NAMES = ['WhatsApp Summary', 'Summary', 'Stock Summary'];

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
  // Handle DD/MM/YYYY or DD-MM-YYYY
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

/**
 * Scans the first 25 rows of a sheet to locate the table header row
 * even when there are title banners or KPI summary blocks above the table.
 */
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
      return {
        headerRow: r,
        colDate: colDate,
        colMed: colMed,
        colUom: colUom,
        colOpen: colOpen,
        colGodown: colGodown,
        colUsage: colUsage,
        colClose: colClose
      };
    }
  }
  return null;
}

/**
 * Extracts medicine stock rows from a table sheet (`Daily Log` or `WhatsApp Summary`),
 * keeping the latest entry per medicine.
 */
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

    var openVal = cols.colOpen >= 0 ? num_(row[cols.colOpen]) : 0;
    var godownVal = cols.colGodown >= 0 ? num_(row[cols.colGodown]) : 0;
    var usageVal = cols.colUsage >= 0 ? num_(row[cols.colUsage]) : 0;
    var hasClose = cols.colClose >= 0 && hasNumericValue_(row[cols.colClose]);
    var closeVal = hasClose
      ? num_(row[cols.colClose])
      : Math.round((openVal + godownVal - usageVal) * 1000) / 1000;

    // Keep latest date row for each medicine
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
      batchUsage: usageVal,
      closingStock: closeVal,
      lastUpdated: rowDate
    };
  }

  return latestDate;
}

/**
 * Reads `Form Responses` (52-column schema) to build real Recent Submissions
 * and optionally derive stock balances if Daily Log / Summary returned empty.
 */
function readFormResponses_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) {
    return { submissions: [], derivedStocks: {} };
  }

  var values = sheet.getDataRange().getValues();
  var grouped = {};
  var groupOrder = [];
  var runningClosing = {};

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var rawTs = row[0];
    var entryType = String(row[1] || "Today's Entry").trim() || "Today's Entry";
    var entryDate = row[2] ? formatDateIST_(row[2]) : formatDateIST_(rawTs);
    var tsIST = formatTimestampIST_(rawTs);

    // Check if row has at least one medicine
    var hasAnyMed = false;
    var slotStarts = [3, 13, 23, 33, 43];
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
        c1c2: num_(row[base + 7])
      };
      var totalBatchUsage = Math.round(
        (batches.b1b3 + batches.b2b5 + batches.b4b6 + batches.b8b9 + batches.b7b10 + batches.c1c2) * 1000
      ) / 1000;
      var fromGodown = num_(row[base + 8]);
      var closingStock = Math.round((effectiveOpening + fromGodown - totalBatchUsage) * 1000) / 1000;
      var uom = getUom_(medName, '');

      runningClosing[medKey] = {
        name: medName,
        uom: uom,
        openingStock: effectiveOpening,
        fromGodown: fromGodown,
        batchUsage: totalBatchUsage,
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

  // Build newest-first recent submissions (max 20)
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
        '   Open: ' + it.effectiveOpening + ' | In: +' + it.fromGodown + ' | Used: -' + it.totalBatchUsage + ' | *Close: ' + it.closingStock + ' ' + it.uom + '*'
      );
    }
    lines.push(
      '--------------------------------',
      'Total From Godown: *+' + sub.totalFromGodown + '*',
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

/**
 * Reads latest stock closing balances, KPI totals, and recent submissions.
 */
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

  // 1. Scan WhatsApp Summary for KPI key-value cells AND any summary table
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

  // 2. Read Daily Log (overrides/updates with latest date per medicine)
  if (dailySheet) {
    reportDate = readStocksFromTable_(dailySheet, stockMap, reportDate);
  }

  // 3. Read Form Responses for Recent Submissions + fallback stock derivation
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

  // Compute aggregate KPIs from stocks if summary cells weren't populated
  if (stocks.length > 0) {
    var sumGodown = num_(stocks.reduce(function (acc, s) { return acc + s.fromGodown; }, 0));
    var sumUsage = num_(stocks.reduce(function (acc, s) { return acc + s.batchUsage; }, 0));
    var sumClose = num_(stocks.reduce(function (acc, s) { return acc + s.closingStock; }, 0));
    if (totalFromGodown === 0 && sumGodown > 0) totalFromGodown = sumGodown;
    if (totalBatchUsage === 0 && sumUsage > 0) totalBatchUsage = sumUsage;
    if (totalClosingStock === 0 && sumClose > 0) totalClosingStock = sumClose;
  }

  return {
    ok: true,
    reportDate: reportDate,
    kpis: {
      reportDate: reportDate,
      totalFromGodown: totalFromGodown,
      totalBatchUsage: totalBatchUsage,
      totalClosingStock: totalClosingStock
    },
    stocks: stocks,
    recentSubmissions: formParsed.submissions,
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

    // Pad or normalize every row to exact 52 columns (A..AZ)
    var normalized = rows.map(function (r) {
      var out = Array.isArray(r) ? r.slice(0, 52) : [];
      while (out.length < 52) out.push('');
      return out;
    });

    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, normalized.length, 52).setValues(normalized);
    SpreadsheetApp.flush();

    var refreshed = buildStockPayload_();
    refreshed.rowsAppended = normalized.length;
    return jsonResponse_(refreshed);
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}
