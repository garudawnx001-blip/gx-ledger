// Add / edit forms shared across pages.
import { store, accountBalance } from './store.js';
import { formModal, toast, confirmBox, $ } from './ui.js';
import { today, num, fileToBase64, addMonths, addDays, esc, money } from './util.js';

const opts = (list, { blank } = {}) => [
  ...(blank !== undefined ? [{ value: '', label: blank }] : []),
  ...list.map((x) => ({ value: x.id, label: x.name })),
];
const activeCompanies = () => store.all('companies').filter((c) => c.active !== false);
export const MODES = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque', 'Other'];

function catOptions(kind) {
  return store.all('categories').filter((c) => c.kind === kind).map((c) => c.name);
}

/** Add or edit a transaction. preset can pre-fill any field. */
export async function txForm(existing = null, preset = {}) {
  const t = existing || {
    type: 'expense', scope: 'company', date: today(), company: 'garudawnx', mode: 'UPI', paidBy: 'company',
    account: store.all('accounts')[0]?.id || '', person: store.conf.user || '', ...preset,
  };
  const people = store.all('people');
  const fields = [
    { name: 'type', label: 'Type', type: 'segment', span: 2, options: [
      { value: 'expense', label: 'Expense', icon: 'arrow-up-right' },
      { value: 'income', label: 'Revenue', icon: 'arrow-down-left' },
      { value: 'transfer', label: 'Transfer', icon: 'arrow-left-right' }] },
    { name: 'scope', label: 'Expense of', type: 'segment', span: 2, options: [
      { value: 'company', label: 'Company', icon: 'building-2' },
      { value: 'personal', label: 'Founder (personal)', icon: 'user' }],
      show: (v) => v.type === 'expense' },
    { name: 'amount', label: 'Amount', type: 'money', required: true, min: 0 },
    { name: 'date', label: 'Date', type: 'date', required: true },
    { name: 'company', label: 'Company', type: 'select', options: opts(activeCompanies()), show: (v) => v.type !== 'expense' || v.scope === 'company' },
    { name: 'person', label: 'Founder', type: 'select', options: opts(people, { blank: '— None —' }), show: (v) => v.type !== 'transfer' },
    { name: 'category', label: 'Category', type: 'select', options: [], show: (v) => v.type !== 'transfer' },
    { name: 'mode', label: 'Payment mode', type: 'select', options: MODES },
    { name: 'paidBy', label: 'Paid from', type: 'select', show: (v) => v.type === 'expense' && v.scope === 'company',
      options: [{ value: 'company', label: 'Company money (account)' }, ...people.map((p) => ({ value: p.id, label: `${p.name}'s own pocket (to reimburse)` }))] },
    { name: 'account', label: 'Account', type: 'select', options: opts(store.all('accounts'), { blank: '— Select —' }),
      show: (v) => v.type === 'income' || v.type === 'transfer' || (v.type === 'expense' && v.scope === 'company' && v.paidBy === 'company') },
    { name: 'toAccount', label: 'To account', type: 'select', options: opts(store.all('accounts'), { blank: '— Select —' }), show: (v) => v.type === 'transfer' },
    { name: 'reimbursed', label: 'Already reimbursed to the founder', type: 'checkbox', span: 2,
      show: (v) => v.type === 'expense' && v.scope === 'company' && v.paidBy && v.paidBy !== 'company' },
    { name: 'description', label: 'Description', span: 2, placeholder: 'e.g. Office rent for November' },
    { name: 'project', label: 'Project (optional)', type: 'select', options: opts(store.all('projects'), { blank: '— None —' }), show: (v) => v.type !== 'transfer' },
    { name: 'receipt', label: 'Receipt / bill photo', type: 'file', value: t.receiptUrl, show: (v) => v.type !== 'transfer' },
    { name: 'notes', label: 'Notes', type: 'textarea', span: 2, rows: 2 },
  ];

  const res = await formModal({
    title: existing ? 'Edit transaction' : 'Add transaction', fields, values: t, size: 'md',
    onOpen: (m) => {
      const form = m.$('form');
      const catSel = form.querySelector('[name=category]');
      const refresh = () => {
        const type = form.querySelector('[name=type]:checked')?.value;
        const scope = form.querySelector('[name=scope]:checked')?.value;
        const kind = type === 'income' ? 'income' : scope === 'personal' ? 'personal' : 'company';
        if (catSel.dataset.kind === kind) return;
        const cur = catSel.value || t.category;
        const list = catOptions(kind);
        catSel.innerHTML = list.map((n) => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
        catSel.dataset.kind = kind;
      };
      form.addEventListener('change', refresh);
      refresh();
    },
    validate: (v) => {
      if (!(num(v.amount) > 0)) return 'Enter an amount greater than 0';
      if (v.type === 'transfer' && (!v.account || !v.toAccount || v.account === v.toAccount)) return 'Choose two different accounts for a transfer';
      return '';
    },
  });
  if (!res) return null;
  const { _files, receipt, ...vals } = res;
  const rec = { ...(existing || {}), ...preset, ...vals, amount: num(vals.amount) };
  if (rec.type !== 'expense') rec.scope = 'company';
  if (rec.type === 'expense' && rec.scope === 'personal') { rec.company = ''; rec.paidBy = rec.person || ''; rec.account = ''; }
  if (!(rec.type === 'expense' && rec.scope === 'company' && rec.paidBy !== 'company')) rec.reimbursed = false;
  if (rec.type === 'transfer') { rec.category = 'Transfer'; }
  if (rec.type === 'expense' && rec.scope === 'personal' && !rec.person) { toast('Pick which founder this personal expense belongs to', 'warn'); return null; }
  if (_files?.receipt) {
    try {
      toast('Uploading receipt to Google Drive…', 'ok', 1500);
      rec.receiptUrl = await store.uploadFile(_files.receipt, await fileToBase64(_files.receipt));
    } catch (e) { toast(e.message, 'warn', 4500); }
  }
  const saved = store.upsert('transactions', rec);
  // refresh the linked invoice row so the Sheet shows the new paid amount / status
  const linked = saved.invoice && store.get('invoices', saved.invoice);
  if (linked) store.upsert('invoices', linked);
  toast(existing ? 'Transaction updated' : 'Transaction added');
  return saved;
}

export async function deleteRecord(collection, id, label = 'this record') {
  if (!(await confirmBox(`Delete ${label}? This can't be undone.`))) return false;
  store.remove(collection, id);
  toast('Deleted');
  return true;
}

export async function projectForm(p = null, preset = {}) {
  const v = p || { status: 'active', company: 'garudawnx', startDate: today(), ...preset };
  const res = await formModal({
    title: p ? 'Edit project' : 'New project', values: v,
    fields: [
      { name: 'name', label: 'Project name', required: true, span: 2 },
      { name: 'company', label: 'Company', type: 'select', options: opts(activeCompanies()) },
      { name: 'client', label: 'Client', type: 'select', options: opts(store.all('clients'), { blank: '— None —' }) },
      { name: 'value', label: 'Project value', type: 'money' },
      { name: 'status', label: 'Status', type: 'select', options: [
        { value: 'lead', label: 'Lead / Proposal' }, { value: 'active', label: 'Active' }, { value: 'on-hold', label: 'On hold' },
        { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }] },
      { name: 'startDate', label: 'Start date', type: 'date' },
      { name: 'dueDate', label: 'Deadline', type: 'date' },
      { name: 'owner', label: 'Handled by', type: 'select', options: opts(store.all('people'), { blank: '— Both —' }) },
      { name: 'type', label: 'Type / service', placeholder: 'Website, App, Ads, Course batch, Plot sale…' },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ],
  });
  if (!res) return null;
  const { _files, ...vals } = res;
  const r = store.upsert('projects', { ...(p || {}), ...vals, value: num(vals.value) });
  toast(p ? 'Project updated' : 'Project created');
  return r;
}

export const clientFields = () => [
  { name: 'name', label: 'Client name', required: true },
  { name: 'contactPerson', label: 'Contact person' },
  { name: 'phone', label: 'Phone / WhatsApp', type: 'tel' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'company', label: 'Belongs to', type: 'select', options: opts(activeCompanies()) },
  { name: 'city', label: 'City' },
  { name: 'address', label: 'Address', type: 'textarea', span: 2, rows: 2 },
  { name: 'gstin', label: 'GSTIN (if any)' },
  { name: 'source', label: 'Lead source', list: ['Instagram', 'Referral', 'Google', 'Walk-in', 'Cold call', 'Email', 'WhatsApp'] },
  { name: 'notes', label: 'Notes', type: 'textarea', span: 2, rows: 2 },
];
export async function clientForm(c = null, preset = {}) {
  const res = await formModal({ title: c ? 'Edit client' : 'New client', fields: clientFields(), values: c || { company: 'garudawnx', ...preset } });
  if (!res) return null;
  const { _files, ...vals } = res;
  const r = store.upsert('clients', { ...(c || {}), ...vals });
  toast(c ? 'Client updated' : 'Client added');
  return r;
}

export async function accountForm(a = null) {
  const res = await formModal({
    title: a ? 'Edit account' : 'New bank / cash account', values: a || { type: 'bank', company: 'garudawnx', opening: 0 },
    fields: [
      { name: 'name', label: 'Account name', required: true, span: 2, placeholder: 'e.g. HDFC Current A/c' },
      { name: 'type', label: 'Type', type: 'select', options: [{ value: 'bank', label: 'Bank' }, { value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI / Wallet' }, { value: 'card', label: 'Credit card' }] },
      { name: 'company', label: 'Company', type: 'select', options: opts(activeCompanies()) },
      { name: 'opening', label: 'Opening balance', type: 'money', help: 'Balance on the day you start using GX Ledger' },
      { name: 'openingDate', label: 'As of date', type: 'date' },
      { name: 'number', label: 'A/c number (last 4)', placeholder: 'XXXX1234' },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 2, rows: 2 },
    ],
  });
  if (!res) return null;
  const { _files, ...vals } = res;
  const r = store.upsert('accounts', { ...(a || {}), ...vals, opening: num(vals.opening) });
  toast('Account saved');
  return r;
}

export async function billForm(b = null) {
  const res = await formModal({
    title: b ? 'Edit recurring bill' : 'New recurring bill',
    values: b || { company: 'garudawnx', frequency: 'monthly', nextDue: today(), active: true, category: 'Rent', remindDays: 3 },
    fields: [
      { name: 'name', label: 'Bill name', required: true, span: 2, placeholder: 'e.g. Office rent' },
      { name: 'company', label: 'Company', type: 'select', options: opts(activeCompanies()) },
      { name: 'category', label: 'Category', type: 'select', options: catOptions('company') },
      { name: 'amount', label: 'Usual amount', type: 'money', help: 'You can change it each time you pay' },
      { name: 'frequency', label: 'Repeats', type: 'select', options: [
        { value: 'monthly', label: 'Every month' }, { value: 'quarterly', label: 'Every 3 months' }, { value: 'half-yearly', label: 'Every 6 months' },
        { value: 'yearly', label: 'Every year' }, { value: 'weekly', label: 'Every week' }] },
      { name: 'nextDue', label: 'Next due date', type: 'date', required: true },
      { name: 'remindDays', label: 'Remind days before', type: 'number' },
      { name: 'payee', label: 'Paid to', placeholder: 'Landlord / BESCOM / ACT…' },
      { name: 'account', label: 'Usually paid from', type: 'select', options: opts(store.all('accounts'), { blank: '— Select —' }) },
      { name: 'active', label: 'Active', type: 'checkbox' },
    ],
  });
  if (!res) return null;
  const { _files, ...vals } = res;
  const r = store.upsert('bills', { ...(b || {}), ...vals, amount: num(vals.amount) });
  toast('Bill saved');
  return r;
}

const nextDate = (d, f) => (f === 'weekly' ? addDays(d, 7) : addMonths(d, { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 }[f] || 1));

/** Record a bill payment as an expense and roll the due date forward. */
export async function payBill(b) {
  const tx = await txForm(null, {
    type: 'expense', scope: 'company', company: b.company, category: b.category, amount: b.amount || '',
    description: `${b.name}${b.payee ? ' — ' + b.payee : ''}`, account: b.account || store.all('accounts')[0]?.id || '', bill: b.id, date: today(),
  });
  if (!tx) return null;
  store.upsert('bills', { ...b, nextDue: nextDate(b.nextDue || today(), b.frequency), lastPaid: tx.date, lastAmount: tx.amount });
  return tx;
}

export async function budgetForm(b = null) {
  const res = await formModal({
    title: b ? 'Edit budget' : 'New monthly budget', values: b || { scope: 'company', company: 'garudawnx', period: 'monthly' },
    fields: [
      { name: 'scope', label: 'Budget for', type: 'segment', span: 2, options: [{ value: 'company', label: 'Company' }, { value: 'personal', label: 'Founder' }] },
      { name: 'company', label: 'Company', type: 'select', options: opts(activeCompanies()), show: (v) => v.scope === 'company' },
      { name: 'person', label: 'Founder', type: 'select', options: opts(store.all('people')), show: (v) => v.scope === 'personal' },
      { name: 'category', label: 'Category', type: 'select', options: [{ value: '', label: 'All categories' },
        ...[...new Set([...catOptions('company'), ...catOptions('personal')])].map((n) => ({ value: n, label: n }))] },
      { name: 'amount', label: 'Monthly limit', type: 'money', required: true },
    ],
  });
  if (!res) return null;
  const { _files, ...vals } = res;
  if (vals.scope === 'company') vals.person = ''; else vals.company = '';
  const r = store.upsert('budgets', { ...(b || {}), ...vals, period: 'monthly', amount: num(vals.amount) });
  toast('Budget saved');
  return r;
}

/** Mark founder-paid expenses as reimbursed by recording the repayment. */
export async function settleDues(personId) {
  const due = store.all('transactions').filter((t) => t.type === 'expense' && t.scope === 'company' && t.paidBy === personId && !t.reimbursed);
  const total = due.reduce((a, t) => a + num(t.amount), 0);
  const p = store.get('people', personId);
  if (!total) { toast(`Nothing pending for ${p?.name}`); return; }
  const res = await formModal({
    title: `Repay ${p?.name}`, okText: 'Mark as repaid',
    extra: `<p class="muted" style="margin-top:12px">${due.length} expense(s) totalling <b>${money(total)}</b> were paid from ${esc(p?.name)}'s own pocket. Repaying them will deduct the amount from the chosen company account.</p>`,
    values: { account: store.all('accounts')[0]?.id || '', date: today() },
    fields: [
      { name: 'account', label: 'Repay from account', type: 'select', options: opts(store.all('accounts')) },
      { name: 'date', label: 'Date', type: 'date' },
    ],
  });
  if (!res) return;
  for (const t of due) store.upsert('transactions', { ...t, reimbursed: true, reimbursedOn: res.date });
  // the original expenses were not deducted from any account; deduct the repayment now
  store.upsert('transactions', {
    type: 'expense', scope: 'company', company: due[0].company || 'garudawnx', category: 'Founder Reimbursement', amount: total,
    date: res.date, account: res.account, paidBy: 'company', person: personId, isReimbursement: true,
    description: `Reimbursed ${p?.name} for ${due.length} company expense(s)`,
  });
  toast(`${p?.name} repaid ${money(total)}`);
}

export function balanceText(accId) { return money(accountBalance(accId)); }
export { opts, catOptions, $ };
