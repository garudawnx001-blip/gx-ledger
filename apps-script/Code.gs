/**
 * GX Ledger — Google Sheets + Drive backend (free).
 *
 * Paste this into a new Apps Script project (script.google.com), set your
 * passcode below, then Deploy → New deployment → Web app:
 *   Execute as: Me   ·   Who has access: Anyone
 * Copy the Web app URL into the website's Settings → Cloud sync.
 *
 * The first request creates a Google Sheet called "GX Ledger — Database"
 * and a Drive folder "GX Ledger — Receipts & Files" in your Google Drive.
 */

// App key (must match js/config.js API_KEY on the website).
const PASSCODE = 'CHANGE-ME';

const SHEET_NAME = 'GX Ledger — Database';
const FOLDER_NAME = 'GX Ledger — Receipts & Files';

// Readable columns per tab (the full record is also kept in the last "json" column).
const COLUMNS = {
  companies: ['name', 'kind', 'niche', 'prefix', 'phone', 'email', 'gstin'],
  people: ['name', 'role'],
  accounts: ['name', 'type', 'company', 'opening'],
  categories: ['kind', 'name'],
  clients: ['name', 'company', 'phone', 'email', 'city'],
  projects: ['name', 'company', 'client', 'value', 'status', 'startDate', 'dueDate'],
  transactions: ['date', 'type', 'scope', 'company', 'person', 'category', 'description', 'amount', 'mode', 'account', 'toAccount', 'paidBy', 'reimbursed', 'project', 'receiptUrl'],
  invoices: ['number', 'docType', 'date', 'dueDate', 'company', 'client', 'total', 'paid', 'status'],
  bills: ['name', 'company', 'category', 'amount', 'frequency', 'nextDue', 'active'],
  budgets: ['company', 'person', 'category', 'amount', 'period'],
};

function doGet() {
  return json({ ok: true, app: 'GX Ledger API', hint: 'Use POST from the website.' });
}

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents || '{}');
    if (PASSCODE === 'CHANGE-ME') return json({ ok: false, error: 'Set the PASSCODE in Code.gs and redeploy.' });
    if (String(p.passcode) !== PASSCODE) return json({ ok: false, error: 'Wrong passcode' });

    switch (p.action) {
      case 'ping': return json({ ok: true, sheetUrl: db().getUrl() });
      case 'all': { safeBackup(); const data = readAll(); return json({ ok: true, data: data, deleted: readDeleted(data), sheetUrl: db().getUrl() }); }
      case 'batch': return json(withLock(() => { safeBackup(); p.ops.forEach(applyOp); return { ok: true, count: p.ops.length }; }));
      case 'upload': return json({ ok: true, url: saveFile(p.name, p.mime, p.data) });
      default: return json({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

// ------------------------------------------------------------------ storage
let _db = null;
function db() {
  if (_db) return _db;
  _db = openDb();
  return _db;
}
function openDb() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SHEET_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { /* recreate */ } }
  const ss = SpreadsheetApp.create(SHEET_NAME);
  props.setProperty('SHEET_ID', ss.getId());
  Object.keys(COLUMNS).forEach((name) => tab(ss, name));
  const first = ss.getSheetByName('Sheet1');
  if (first) ss.deleteSheet(first);
  buildDashboard(ss);
  ss.setActiveSheet(ss.getSheetByName('Dashboard'));
  return ss;
}

const TAB_TITLES = {
  companies: 'Companies', people: 'Founders', accounts: 'Bank & Cash', categories: 'Categories', clients: 'Clients',
  projects: 'Projects', transactions: 'Transactions', invoices: 'Invoices', bills: 'Recurring Bills', budgets: 'Budgets',
};
const TAB_COLORS = { transactions: '#1f7bff', invoices: '#d4a537', projects: '#8f73ff', clients: '#19d3e6', people: '#22d68a', bills: '#ff8a5c' };
const MONEY_COLS = ['amount', 'value', 'total', 'paid', 'opening'];
const DATE_COLS = ['date', 'dueDate', 'startDate', 'nextDue'];

const pretty = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace('Url', ' Link');

function tab(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    styleTab(sh, name);
  }
  return sh;
}

/** Make each data tab look professional: navy header, ₹ formats, banding, hidden tech columns. */
function styleTab(sh, name) {
  const cols = COLUMNS[name];
  const head = ['id', 'updatedAt'].concat(cols.map(pretty)).concat(['json']);
  const width = head.length;
  sh.getRange(1, 1, 1, width).setValues([head])
    .setFontWeight('bold').setFontFamily('Inter').setFontSize(10)
    .setBackground('#0b1631').setFontColor('#ffffff').setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, sh.getMaxRows(), width).setFontFamily('Inter').setFontSize(10);
  cols.forEach((c, i) => {
    const col = i + 3;
    const rng = sh.getRange(2, col, sh.getMaxRows() - 1, 1);
    if (MONEY_COLS.indexOf(c) >= 0) { rng.setNumberFormat('"₹"#,##,##0.00').setHorizontalAlignment('right'); sh.setColumnWidth(col, 120); }
    else if (DATE_COLS.indexOf(c) >= 0) { rng.setNumberFormat('dd mmm yyyy'); sh.setColumnWidth(col, 110); }
    else if (c === 'description' || c === 'name') sh.setColumnWidth(col, 240);
    else sh.setColumnWidth(col, 130);
  });
  sh.hideColumns(1, 2);           // id, updatedAt
  sh.hideColumns(width, 1);       // json (full record)
  try { sh.getRange(1, 1, sh.getMaxRows(), width).applyRowBanding(SpreadsheetApp.BandingTheme.BLUE, true, false); } catch (e) { /* already banded */ }
  try { sh.setTabColor(TAB_COLORS[name] || '#5b6b8f'); } catch (e) { /* ignore */ }

  if (name === 'transactions') {
    const typeCol = sh.getRange(2, 4, sh.getMaxRows() - 1, 1);
    const all = sh.getRange(2, 3, sh.getMaxRows() - 1, cols.length);
    const rules = [
      SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$D2="Revenue"').setFontColor('#0f8a5f').setRanges([sh.getRange(2, 12 - 2, sh.getMaxRows() - 1, 1)]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$D2="Expense"').setFontColor('#c0392b').setRanges([sh.getRange(2, 12 - 2, sh.getMaxRows() - 1, 1)]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Revenue').setBackground('#dff7ec').setFontColor('#0f8a5f').setBold(true).setRanges([typeCol]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Expense').setBackground('#fde5e8').setFontColor('#c0392b').setBold(true).setRanges([typeCol]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Transfer').setBackground('#e3edff').setFontColor('#1f5fd1').setBold(true).setRanges([typeCol]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Personal').setFontColor('#b7791f').setRanges([all]).build(),
    ];
    sh.setConditionalFormatRules(rules);
  }
  if (name === 'invoices') {
    const st = sh.getRange(2, 11, sh.getMaxRows() - 1, 1);
    sh.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('paid').setBackground('#dff7ec').setFontColor('#0f8a5f').setBold(true).setRanges([st]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('overdue').setBackground('#fde5e8').setFontColor('#c0392b').setBold(true).setRanges([st]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('partial').setBackground('#fff3dc').setFontColor('#b7791f').setBold(true).setRanges([st]).build(),
    ]);
  }
}

/** A live summary tab built from formulas over the Transactions tab. */
function buildDashboard(ss) {
  let sh = ss.getSheetByName('Dashboard');
  if (sh) return sh;
  sh = ss.insertSheet('Dashboard', 0);
  sh.setTabColor('#d4a537');
  sh.setHiddenGridlines(true);
  sh.getRange('A1:H200').setFontFamily('Inter').setFontSize(10).setFontColor('#0d1b3e');
  sh.setColumnWidth(1, 30); sh.setColumnWidths(2, 6, 150);

  const T = 'transactions';
  // transactions columns: C date, D type, E scope, F company, G person, H category, J amount
  const rev = `SUMIFS(${T}!J:J,${T}!D:D,"Revenue",${T}!H:H,"<>Capital Introduced"`;
  const exp = `SUMIFS(${T}!J:J,${T}!D:D,"Expense",${T}!E:E,"Company",${T}!H:H,"<>Founder Drawings",${T}!H:H,"<>Founder Reimbursement"`;

  sh.getRange('B2:G2').merge().setValue('GarudawnX — Group Financial Summary')
    .setFontSize(20).setFontWeight('bold').setFontColor('#0b1631');
  sh.getRange('B3:G3').merge().setFormula('="Live from GX Ledger · updated "&TEXT(NOW(),"dd mmm yyyy, h:mm AM/PM")').setFontColor('#5b6b8f');

  // KPI tiles
  const kpis = [['Total Revenue', `=${rev})`, '#1f7bff'], ['Company Expenses', `=${exp})`, '#e5533d'],
    ['Net Profit', '=C6-D6', '#0f8a5f'], ['Founders Personal', `=SUMIFS(${T}!J:J,${T}!E:E,"Personal")`, '#b7791f']];
  kpis.forEach(([label, f, color], i) => {
    const col = 3 + i;
    sh.getRange(5, col).setValue(label).setFontColor('#5b6b8f').setFontWeight('bold');
    sh.getRange(6, col).setFormula(f).setNumberFormat('"₹"#,##,##0').setFontSize(16).setFontWeight('bold').setFontColor(color);
    sh.getRange(5, col, 2, 1).setBackground('#f4f7fe').setBorder(true, true, true, true, false, false, '#dfe6f5', SpreadsheetApp.BorderStyle.SOLID);
  });
  sh.getRange('B6').setValue('All time').setFontColor('#5b6b8f');

  // company-wise
  sh.getRange('B9').setValue('Company-wise').setFontSize(13).setFontWeight('bold');
  sh.getRange('B10:F10').setValues([['Company', 'Revenue', 'Expenses', 'Profit', 'Margin']])
    .setBackground('#0b1631').setFontColor('#ffffff').setFontWeight('bold');
  sh.getRange('B11').setFormula('=FILTER(companies!C2:C,companies!C2:C<>"")');
  for (let r = 11; r <= 22; r++) {
    sh.getRange(r, 3).setFormula(`=IF(B${r}="","",${rev},${T}!F:F,B${r}))`);
    sh.getRange(r, 4).setFormula(`=IF(B${r}="","",${exp},${T}!F:F,B${r}))`);
    sh.getRange(r, 5).setFormula(`=IF(B${r}="","",C${r}-D${r})`);
    sh.getRange(r, 6).setFormula(`=IF(OR(B${r}="",C${r}=0),"",E${r}/C${r})`);
  }
  sh.getRange('C11:E22').setNumberFormat('"₹"#,##,##0');
  sh.getRange('F11:F22').setNumberFormat('0.0%');
  sh.getRange('B10:F22').applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);

  // last 12 months
  sh.getRange('B25').setValue('Last 12 months').setFontSize(13).setFontWeight('bold');
  sh.getRange('B26:E26').setValues([['Month', 'Revenue', 'Expenses', 'Profit']])
    .setBackground('#0b1631').setFontColor('#ffffff').setFontWeight('bold');
  for (let i = 0; i < 12; i++) {
    const r = 27 + i;
    sh.getRange(r, 2).setFormula(`=EOMONTH(TODAY(),${i - 12})+1`).setNumberFormat('mmm yyyy');
    sh.getRange(r, 3).setFormula(`=${rev},${T}!C:C,">="&B${r},${T}!C:C,"<="&EOMONTH(B${r},0))`);
    sh.getRange(r, 4).setFormula(`=${exp},${T}!C:C,">="&B${r},${T}!C:C,"<="&EOMONTH(B${r},0))`);
    sh.getRange(r, 5).setFormula(`=C${r}-D${r}`);
  }
  sh.getRange('C27:E38').setNumberFormat('"₹"#,##,##0');
  sh.getRange('B26:E38').applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  try {
    const chart = sh.newChart().asColumnChart().addRange(sh.getRange('B26:D38'))
      .setPosition(25, 7, 0, 0).setOption('title', 'Revenue vs Expenses')
      .setOption('colors', ['#1f7bff', '#e5533d']).setOption('width', 560).setOption('height', 300).build();
    sh.insertChart(chart);
  } catch (e) { /* charts optional */ }

  // founders
  sh.getRange('B41').setValue('Founders').setFontSize(13).setFontWeight('bold');
  sh.getRange('B42:E42').setValues([['Founder', 'Personal (all time)', 'Personal (this month)', 'Paid for company']])
    .setBackground('#0b1631').setFontColor('#ffffff').setFontWeight('bold');
  sh.getRange('B43').setFormula('=FILTER(people!C2:C,people!C2:C<>"")');
  for (let r = 43; r <= 46; r++) {
    sh.getRange(r, 3).setFormula(`=IF(B${r}="","",SUMIFS(${T}!J:J,${T}!E:E,"Personal",${T}!G:G,B${r}))`);
    sh.getRange(r, 4).setFormula(`=IF(B${r}="","",SUMIFS(${T}!J:J,${T}!E:E,"Personal",${T}!G:G,B${r},${T}!C:C,">="&EOMONTH(TODAY(),-1)+1))`);
    sh.getRange(r, 5).setFormula(`=IF(B${r}="","",SUMIFS(${T}!J:J,${T}!E:E,"Company",${T}!N:N,B${r}))`);
  }
  sh.getRange('C43:E46').setNumberFormat('"₹"#,##,##0');
  return sh;
}

function readAll() {
  const ss = db();
  const out = {};
  Object.keys(COLUMNS).forEach((name) => {
    const sh = tab(ss, name);
    const last = sh.getLastRow();
    if (last < 2) { out[name] = []; return; }
    const width = sh.getLastColumn();
    const rows = sh.getRange(2, 1, last - 1, width).getValues();
    out[name] = rows
      .map((r) => { try { return JSON.parse(r[width - 1]); } catch (e) { return null; } })
      .filter(Boolean);
  });
  return out;
}

function applyOp(op) {
  const ss = db();
  const sh = tab(ss, op.collection);
  const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map((r) => String(r[0])) : [];
  const id = op.op === 'delete' ? op.id : op.record.id;
  const idx = ids.indexOf(String(id));

  if (op.op === 'delete') {
    // never lose data: keep a copy of every deleted record in the "_deleted" tab
    let full = "";
    if (idx >= 0) {
      const w = sh.getLastColumn();
      full = sh.getRange(idx + 2, w).getValue();
      sh.deleteRow(idx + 2);
    }
    deletedTab(ss).appendRow([new Date(), op.collection, String(id), full]);
    return;
  }
  const rec = op.record;
  const view = op.view || {};
  const cols = COLUMNS[op.collection];
  const row = [rec.id, rec.updatedAt].concat(cols.map((c) => {
    const v = view[c] !== undefined && view[c] !== '' ? view[c] : rec[c];
    if (v === undefined || v === null || v === false) return v === false ? 'No' : '';
    if (v === true) return 'Yes';
    if (DATE_COLS.indexOf(c) >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const p = v.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    return typeof v === 'object' ? JSON.stringify(v) : v;
  })).concat([JSON.stringify(rec)]);
  if (idx >= 0) sh.getRange(idx + 2, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
}

function saveFile(name, mime, base64) {
  const props = PropertiesService.getScriptProperties();
  let folder;
  const fid = props.getProperty('FOLDER_ID');
  try { folder = fid ? DriveApp.getFolderById(fid) : null; } catch (e) { folder = null; }
  if (!folder) { folder = DriveApp.createFolder(FOLDER_NAME); props.setProperty('FOLDER_ID', folder.getId()); }
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime || 'application/octet-stream', name || 'file');
  const file = folder.createFile(blob);
  return file.getUrl();
}

// ------------------------------------------------------------------ safety
function deletedTab(ss) {
  let sh = ss.getSheetByName('_deleted');
  if (!sh) {
    sh = ss.insertSheet('_deleted');
    sh.getRange(1, 1, 1, 4).setValues([['Deleted at', 'Collection', 'Record id', 'Full record (copy back to restore)']])
      .setFontWeight('bold').setBackground('#5b6b8f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 160); sh.setColumnWidth(4, 600);
    sh.getRange('A2:A').setNumberFormat('dd mmm yyyy, h:mm am/pm');
    try { sh.setTabColor('#8a98b8'); } catch (e) { /* ignore */ }
  }
  return sh;
}

/** ids deleted per collection (so other devices remove them too) — excluding ids that came back. */
function readDeleted(data) {
  const sh = db().getSheetByName('_deleted');
  const out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  const live = {};
  Object.keys(data).forEach((c) => { live[c] = {}; data[c].forEach((r) => { live[c][r.id] = 1; }); });
  sh.getRange(2, 2, sh.getLastRow() - 1, 2).getValues().forEach((r) => {
    const c = r[0], id = String(r[1]);
    if (!c || !id || (live[c] && live[c][id])) return;
    (out[c] = out[c] || []).push(id);
  });
  return out;
}

/** Once a day: save a full copy of the database Sheet into the backups folder (keeps 60 days). */
function safeBackup() {
  try {
    const props = PropertiesService.getScriptProperties();
    const today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    if (props.getProperty('LAST_BACKUP') === today) return;
    props.setProperty('LAST_BACKUP', today);
    const ss = db();
    let folder = null;
    const bid = props.getProperty('BACKUP_FOLDER_ID');
    try { folder = bid ? DriveApp.getFolderById(bid) : null; } catch (e) { folder = null; }
    if (!folder) { folder = DriveApp.createFolder('GX Ledger — Daily Backups'); props.setProperty('BACKUP_FOLDER_ID', folder.getId()); }
    DriveApp.getFileById(ss.getId()).makeCopy('GX Ledger backup ' + today, folder);
    const files = [];
    const it = folder.getFiles();
    while (it.hasNext()) files.push(it.next());
    files.sort((a, b) => b.getDateCreated() - a.getDateCreated());
    files.slice(60).forEach((f) => f.setTrashed(true)); // moved to Drive trash, still recoverable for 30 days
  } catch (e) { /* a failed backup must never block saving */ }
}

// ------------------------------------------------------------------ helpers
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor to create the Sheet + folder and grant permissions. */
function setup() {
  const ss = db();
  deletedTab(ss);
  safeBackup();
  DriveApp.getRootFolder();
  Logger.log('Database sheet: ' + ss.getUrl());
}
