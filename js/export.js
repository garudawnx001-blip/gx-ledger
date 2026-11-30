// Excel (.xlsx) export/import using SheetJS.
import { store, invoiceTotals, invoicePaid, invoiceStatus, accountBalance, projectReceived, projectSpent, founderDues } from './store.js';
import { today, num } from './util.js';
import { toast } from './ui.js';

const ready = () => {
  if (!window.XLSX) { toast('Excel engine still loading — try again in a second.', 'warn'); return false; }
  return true;
};
const name = (c, id) => store.get(c, id)?.name || '';

/** rows: array of plain objects (keys become headers). */
function sheetFrom(rows) {
  const X = window.XLSX;
  const ws = X.utils.json_to_sheet(rows.length ? rows : [{ Note: 'No records' }]);
  const keys = Object.keys(rows[0] || { Note: '' });
  ws['!cols'] = keys.map((k) => ({ wch: Math.min(48, Math.max(k.length + 2, ...rows.slice(0, 300).map((r) => String(r[k] ?? '').length + 2))) }));
  ws['!autofilter'] = { ref: ws['!ref'] };
  // ₹ number format for money-like columns
  const range = X.utils.decode_range(ws['!ref']);
  keys.forEach((k, ci) => {
    if (!/amount|total|paid|balance|value|received|spent|profit|revenue|expense|opening|budget|due|income|net/i.test(k)) return;
    for (let r = 1; r <= range.e.r; r++) {
      const cell = ws[X.utils.encode_cell({ r, c: ci })];
      if (cell && typeof cell.v === 'number') cell.z = '"₹"#,##,##0.00';
    }
  });
  return ws;
}

export function exportSheets(fileName, sheets) {
  if (!ready()) return;
  const X = window.XLSX;
  const wb = X.utils.book_new();
  for (const [title, rows] of Object.entries(sheets)) X.utils.book_append_sheet(wb, sheetFrom(rows), title.slice(0, 31));
  X.writeFile(wb, `${fileName} (${today()}).xlsx`);
  toast('Excel downloaded');
}

// ---------- row mappers (shared by page exports and the full workbook)
export const rows = {
  transactions: (list) => list.map((t) => ({
    Date: t.date, Type: t.type === 'income' ? 'Revenue' : t.type === 'expense' ? 'Expense' : 'Transfer',
    Scope: t.scope === 'personal' ? 'Personal' : 'Company', Company: name('companies', t.company), Founder: name('people', t.person),
    Category: t.category || '', Description: t.description || '', Amount: num(t.amount), Mode: t.mode || '',
    Account: name('accounts', t.account), 'To Account': name('accounts', t.toAccount),
    'Paid By': t.paidBy && t.paidBy !== 'company' ? name('people', t.paidBy) : 'Company',
    Reimbursed: t.paidBy && t.paidBy !== 'company' ? (t.reimbursed ? 'Yes' : 'No') : '',
    Project: name('projects', t.project), Invoice: store.get('invoices', t.invoice)?.number || '',
    Receipt: t.receiptUrl || '', Notes: t.notes || '', 'Added By': name('people', t.createdBy),
  })),
  invoices: (list) => list.map((i) => {
    const tt = invoiceTotals(i), paid = invoicePaid(i.id);
    return {
      Number: i.number, Type: i.docType, Date: i.date, 'Due Date': i.dueDate || '', Company: name('companies', i.company),
      Client: i.client?.name || '', Phone: i.client?.phone || '', 'Sub-total': tt.sub, Discount: tt.discount, Tax: tt.tax,
      Total: tt.total, Paid: paid, Balance: Math.max(0, tt.total - paid), Status: invoiceStatus(i),
    };
  }),
  projects: (list) => list.map((p) => {
    const rec = projectReceived(p.id), sp = projectSpent(p.id);
    return { Project: p.name, Company: name('companies', p.company), Client: name('clients', p.client), Status: p.status,
      Start: p.startDate || '', Due: p.dueDate || '', Value: num(p.value), Received: rec, 'Balance Due': Math.max(0, num(p.value) - rec),
      Spent: sp, Profit: rec - sp, Notes: p.notes || '' };
  }),
  clients: (list) => list.map((c) => ({ Name: c.name, Company: name('companies', c.company), Phone: c.phone || '', Email: c.email || '',
    City: c.city || '', Address: c.address || '', GSTIN: c.gstin || '', Notes: c.notes || '' })),
  accounts: (list) => list.map((a) => ({ Account: a.name, Type: a.type, Company: name('companies', a.company), Opening: num(a.opening), Balance: accountBalance(a.id) })),
  bills: (list) => list.map((b) => ({ Bill: b.name, Company: name('companies', b.company), Category: b.category, Amount: num(b.amount), Frequency: b.frequency, 'Next Due': b.nextDue, Active: b.active ? 'Yes' : 'No' })),
  founders: () => store.all('people').map((p) => {
    const tx = store.all('transactions');
    const personal = tx.filter((t) => t.type === 'expense' && t.scope === 'personal' && t.person === p.id);
    return {
      Founder: p.name, Role: p.role,
      'Personal Expenses': personal.reduce((a, t) => a + num(t.amount), 0),
      'Paid for Company (owed back)': founderDues(p.id),
      'Capital Introduced': tx.filter((t) => t.type === 'income' && t.category === 'Capital Introduced' && t.person === p.id).reduce((a, t) => a + num(t.amount), 0),
      Drawings: tx.filter((t) => t.type === 'expense' && t.category === 'Founder Drawings' && t.person === p.id).reduce((a, t) => a + num(t.amount), 0),
    };
  }),
};

export function exportEverything() {
  exportSheets('GX Ledger — Full Export', {
    Transactions: rows.transactions(store.all('transactions')),
    Invoices: rows.invoices(store.all('invoices')),
    Projects: rows.projects(store.all('projects')),
    Clients: rows.clients(store.all('clients')),
    'Bank & Cash': rows.accounts(store.all('accounts')),
    Bills: rows.bills(store.all('bills')),
    Founders: rows.founders(),
  });
}

/** Import transactions from an .xlsx/.csv with headers like the export. */
export async function importTransactions(file) {
  if (!ready()) return 0;
  const X = window.XLSX;
  const wb = X.read(await file.arrayBuffer(), { cellDates: true });
  const data = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  const find = (c, label) => store.all(c).find((x) => (x.name || '').toLowerCase() === String(label).trim().toLowerCase())?.id || '';
  let n = 0;
  for (const r of data) {
    const g = (k) => r[k] ?? r[k.toLowerCase()] ?? '';
    const amount = num(g('Amount'));
    if (!amount) continue;
    let date = g('Date');
    if (date instanceof Date) date = date.toISOString().slice(0, 10);
    const typeRaw = String(g('Type')).toLowerCase();
    const type = /rev|inc|credit/.test(typeRaw) ? 'income' : /trans/.test(typeRaw) ? 'transfer' : 'expense';
    store.upsert('transactions', {
      date: String(date || today()).slice(0, 10), type,
      scope: /pers/i.test(g('Scope')) ? 'personal' : 'company',
      company: find('companies', g('Company')) || 'garudawnx', person: find('people', g('Founder')),
      category: g('Category') || (type === 'income' ? 'Other Income' : 'Miscellaneous'), description: g('Description'),
      amount, mode: g('Mode'), account: find('accounts', g('Account')), notes: g('Notes'), paidBy: 'company',
    });
    n++;
  }
  return n;
}
