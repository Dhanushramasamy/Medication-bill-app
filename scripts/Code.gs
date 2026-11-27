/**
 * NSR Poultry Farm — Medicine Mill Stock Tracker
 * Google Apps Script Web App Bridge (Code.gs)
 *
 * SETUP INSTRUCTIONS:
 * 1. Open your Google Sheet containing `Form Responses`, `Daily Log`, and `WhatsApp Summary`.
 * 2. Go to Extensions -> Apps Script.
 * 3. Paste this entire file into Code.gs.
 * 4. Go to Project Settings -> Script Properties and add:
 *      Property: APPS_SCRIPT_SECRET
 *      Value:    <a strong random secret string>
 * 5. Click Deploy -> New deployment -> Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Copy the deployed Web App URL into your deployment environment variables:
 *      APPS_SCRIPT_WEBHOOK_URL="https://script.google.com/macros/s/.../exec"
 *      APPS_SCRIPT_SECRET="<same secret string>"
 */

var SHEET_FORM_RESPONSES = 'Form Responses';
var SHEET_DAILY_LOG = 'Daily Log';
var SHEET_WHATSAPP_SUMMARY = 'WhatsApp Summary';

function getConfiguredSecret_() {
  return PropertiesService.getScriptProperties().getProperty('APPS_SCRIPT_SECRET') || '';
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatDateIST_(value) {
  if (!value) {
    return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  }
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, 'Asia/Kolkata', 'yyyy-MM-dd');
  }
  return String(value).trim();
}

function num_(v) {
  var n = Number(v);
  return isNaN(n) ? 0 : Math.round(n * 1000) / 1000;
}

/**
 * Reads latest stock closing balances and KPI totals from `WhatsApp Summary`
 * and `Daily Log` tabs.
 */
function buildStockPayload_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var summarySheet = ss.getSheetByName(SHEET_WHATSAPP_SUMMARY);
  var dailySheet = ss.getSheetByName(SHEET_DAILY_LOG);

  var stockMap = {};
  var reportDate = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  var totalFromGodown = 0;
  var totalBatchUsage = 0;
  var totalClosingStock = 0;

  // Prefer Daily Log for latest per-medicine closing balances
  if (dailySheet && dailySheet.getLastRow() > 1) {
    var values = dailySheet.getDataRange().getValues();
    var headers = values[0].map(function (h) {
      return String(h).trim().toLowerCase();
    });

    var colDate = headers.findIndex(function (h) { return h.indexOf('date') !== -1; });
    var colMed = headers.findIndex(function (h) { return h.indexOf('medicine') !== -1; });
    var colUom = headers.findIndex(function (h) { return h.indexOf('uom') !== -1 || h.indexOf('unit') !== -1; });
    var colOpen = headers.findIndex(function (h) { return h.indexOf('opening') !== -1; });
    var colGodown = headers.findIndex(function (h) { return h.indexOf('godown') !== -1; });
    var colUsage = headers.findIndex(function (h) { return h.indexOf('usage') !== -1 || h.indexOf('total batch') !== -1; });
    var colClose = headers.findIndex(function (h) { return h.indexOf('closing') !== -1; });

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var medName = colMed >= 0 ? String(row[colMed] || '').trim() : '';
      if (!medName) continue;

      var rowDate = colDate >= 0 ? formatDateIST_(row[colDate]) : reportDate;
      if (rowDate > reportDate) reportDate = rowDate;

      var uomRaw = colUom >= 0 ? String(row[colUom] || '').trim().toLowerCase() : '';
      var uom = uomRaw === 'lit' || medName === 'Livin H' || medName === 'Rice Brain Oil' ? 'lit' : 'kg';

      stockMap[medName] = {
        name: medName,
        uom: uom,
        openingStock: colOpen >= 0 ? num_(row[colOpen]) : 0,
        fromGodown: colGodown >= 0 ? num_(row[colGodown]) : 0,
        batchUsage: colUsage >= 0 ? num_(row[colUsage]) : 0,
        closingStock: colClose >= 0 ? num_(row[colClose]) : 0,
        lastUpdated: rowDate
      };
    }
  }

  // Optionally read precomputed WhatsApp Summary KPIs or text if present
  var whatsappSummaryText = '';
  if (summarySheet && summarySheet.getLastRow() > 0) {
    var sValues = summarySheet.getDataRange().getValues();
    for (var i = 0; i < sValues.length; i++) {
      var label = String(sValues[i][0] || '').trim().toLowerCase();
      var val = sValues[i][1];
      if (label.indexOf('report date') !== -1 && val) {
        reportDate = formatDateIST_(val);
      } else if (label.indexOf('total from godown') !== -1) {
        totalFromGodown = num_(val);
      } else if (label.indexOf('total batch usage') !== -1) {
        totalBatchUsage = num_(val);
      } else if (label.indexOf('total closing') !== -1) {
        totalClosingStock = num_(val);
      } else if (label.indexOf('whatsapp message') !== -1 && val) {
        whatsappSummaryText = String(val);
      }
    }
  }

  var stocks = Object.keys(stockMap).map(function (k) { return stockMap[k]; });

  if (totalClosingStock === 0 && stocks.length > 0) {
    totalFromGodown = num_(stocks.reduce(function (acc, s) { return acc + s.fromGodown; }, 0));
    totalBatchUsage = num_(stocks.reduce(function (acc, s) { return acc + s.batchUsage; }, 0));
    totalClosingStock = num_(stocks.reduce(function (acc, s) { return acc + s.closingStock; }, 0));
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
    var sheet = ss.getSheetByName(SHEET_FORM_RESPONSES);
    if (!sheet) {
      return jsonResponse_({ ok: false, error: 'Sheet "' + SHEET_FORM_RESPONSES + '" not found.' });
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
