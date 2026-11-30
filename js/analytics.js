// Business definitions used by every report, so numbers always agree.
import { store, invoiceTotals, invoicePaid, invoiceStatus, accountBalance } from './store.js';
import { num, sum, fyRange, fyMonths, monthKey, inRange, today } from './util.js';

/** Real revenue — excludes money founders put in as capital. */
export const isRevenue = (t) => t.type === 'income' && t.category !== 'Capital Introduced';
/** Real company operating expense — excludes reimbursement repayments (already counted) and founder drawings. */
export const isCompanyExpense = (t) => t.type === 'expense' && t.scope !== 'personal' && !t.isReimbursement
  && t.category !== 'Founder Drawings' && t.category !== 'Founder Reimbursement';
export const isPersonal = (t) => t.type === 'expense' && t.scope === 'personal';

export function period(fy = store.conf.fy) { return fyRange(fy); }

export function txIn(from, to, filter = () => true) {
  return store.all('transactions').filter((t) => inRange(t.date, from, to) && filter(t));
}

export function totals({ from, to, company } = {}) {
  const tx = txIn(from, to, (t) => !company || t.company === company);
  const revenue = sum(tx.filter(isRevenue), (t) => t.amount);
  const expense = sum(tx.filter(isCompanyExpense), (t) => t.amount);
  return { revenue, expense, profit: revenue - expense, tx };
}

export function monthly(fy, { company, person, personal = false } = {}) {
  const months = fyMonths(fy);
  const map = Object.fromEntries(months.map((m) => [m, { revenue: 0, expense: 0, personal: 0 }]));
  for (const t of store.all('transactions')) {
    const m = map[monthKey(t.date)];
    if (!m) continue;
    if (company && t.company !== company) continue;
    if (person && t.person !== person) continue;
    if (isRevenue(t)) m.revenue += num(t.amount);
    if (isCompanyExpense(t)) m.expense += num(t.amount);
    if (isPersonal(t)) m.personal += num(t.amount);
  }
  return { months, rows: months.map((k) => map[k]) };
}

/** Months up to the current one inside the FY (avoid plotting the future). */
export function monthsSoFar(fy) {
  const ms = fyMonths(fy), cur = today().slice(0, 7);
  const upto = ms.filter((m) => m <= cur);
  return upto.length ? upto : ms;
}

export function byCategory(list) {
  const m = {};
  for (const t of list) m[t.category || 'Uncategorised'] = (m[t.category || 'Uncategorised'] || 0) + num(t.amount);
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

export function receivables() {
  return store.all('invoices').filter((i) => i.docType === 'invoice' && !['draft', 'cancelled'].includes(i.status))
    .map((i) => ({ inv: i, due: Math.max(0, invoiceTotals(i).total - invoicePaid(i.id)), status: invoiceStatus(i) }))
    .filter((x) => x.due > 0.5);
}

export function cashTotal() { return sum(store.all('accounts'), (a) => accountBalance(a.id)); }

export function pctChange(cur, prev) {
  if (!prev) return null; // no comparable data last year
  return ((cur - prev) / Math.abs(prev)) * 100;
}

/** Previous FY of the same span, for growth deltas. */
export function prevFy(fy) { const y = parseInt(fy, 10) - 1; return `${y}-${String(y + 1).slice(2)}`; }

export function alerts() {
  const out = [];
  const t = today();
  for (const r of receivables()) {
    if (r.status === 'overdue') out.push({ kind: 'overdue', icon: 'alert-circle', text: `${r.inv.number} · ${r.inv.client?.name || ''} is overdue`, sub: `Balance ₹${Math.round(r.due).toLocaleString('en-IN')}`, href: `#/invoice/${r.inv.id}` });
  }
  for (const b of store.all('bills')) {
    if (!b.active || !b.nextDue) continue;
    const days = Math.round((new Date(b.nextDue) - new Date(t)) / 86400000);
    if (days <= num(b.remindDays ?? 3)) out.push({ kind: days < 0 ? 'overdue' : 'bill', icon: 'receipt', text: `${b.name} ${days < 0 ? `was due ${-days} day(s) ago` : days === 0 ? 'is due today' : `due in ${days} day(s)`}`, sub: b.amount ? `₹${num(b.amount).toLocaleString('en-IN')}` : '', href: '#/bills' });
  }
  // budgets over limit this month
  const mk = t.slice(0, 7);
  for (const b of store.all('budgets')) {
    const spent = sum(store.all('transactions').filter((x) => x.type === 'expense' && monthKey(x.date) === mk
      && (b.scope === 'personal' ? x.scope === 'personal' && x.person === b.person : x.scope !== 'personal' && x.company === b.company && !x.isReimbursement)
      && (!b.category || x.category === b.category)), (x) => x.amount);
    if (num(b.amount) && spent > num(b.amount)) out.push({ kind: 'budget', icon: 'gauge', text: `Budget crossed: ${b.category || 'All'} (${store.get(b.scope === 'personal' ? 'people' : 'companies', b.scope === 'personal' ? b.person : b.company)?.name || ''})`, sub: `₹${Math.round(spent).toLocaleString('en-IN')} of ₹${num(b.amount).toLocaleString('en-IN')}`, href: '#/budgets' });
  }
  return out;
}
