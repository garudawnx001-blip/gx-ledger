// Data store: local-first cache in the browser, synced to the founders'
// Google Sheet through the Apps Script web app (see apps-script/Code.gs).

import { uid, today, num, sum } from './util.js';

const LS_DATA = 'gxl.data.v1';
const LS_CONF = 'gxl.conf.v1';
const LS_QUEUE = 'gxl.queue.v1';

export const COLLECTIONS = ['companies', 'people', 'accounts', 'categories', 'clients', 'projects',
  'transactions', 'invoices', 'bills', 'budgets'];

// ---------------------------------------------------------------- defaults
const BASE = 'assets/logos/';
export function defaultData() {
  const t = new Date().toISOString();
  const co = (id, o) => ({ id, updatedAt: t, active: true, ...o });
  const companies = [
    co('garudawnx', {
      name: 'GarudawnX', legalName: 'GarudawnX', short: 'GX', kind: 'parent',
      tagline: 'One stop solution for everything', niche: 'digital', color: '#d4a537',
      logo: BASE + 'garudawnx.png', prefix: 'GX', instagram: 'garudawnx',
      email: 'contact@garudawnx.com', phone: '+91 74118 29410', website: 'garudawnx.com',
      address: 'Bengaluru, Karnataka', gstin: '', pan: '', taxDefault: 0,
    }),
    co('gx-academy', {
      name: 'GX Academy', legalName: 'GX Academy', short: 'GXA', kind: 'sub', parent: 'garudawnx',
      tagline: 'Skill training & courses', niche: 'academy', color: '#2f80ed',
      logo: BASE + 'gx-academy.png', prefix: 'GXA', instagram: 'gx_academy_',
      email: 'contact@garudawnx.com', phone: '+91 74118 29410', website: 'garudawnx.com/academy',
      address: 'Bengaluru, Karnataka', taxDefault: 0,
    }),
    co('gx-group', {
      name: 'The GX Group', legalName: 'The GX Group', short: 'TGXG', kind: 'sub', parent: 'garudawnx',
      tagline: 'Build | Launch | Scale', niche: 'ventures', color: '#7c5cff',
      logo: BASE + 'gx-group.png', prefix: 'TGXG', instagram: 'thegxgroup',
      email: 'contact@garudawnx.com', phone: '+91 74118 29410', website: '',
      address: 'Bengaluru, Karnataka', taxDefault: 0,
    }),
    co('gx-properties', {
      name: 'GX Properties', legalName: 'GX Properties', short: 'GXP', kind: 'sub', parent: 'garudawnx',
      tagline: 'Sites, agricultural & commercial properties', niche: 'properties', color: '#16c79a',
      logo: BASE + 'gx-properties.png', prefix: 'GXP', instagram: 'gx_properties',
      email: 'contact@garudawnx.com', phone: '+91 77602 87733', website: '',
      address: 'Bengaluru, Karnataka', taxDefault: 0,
    }),
  ];
  const people = [
    { id: 'buven', name: 'J C Buven Kumaar', role: 'Founder', color: '#d4a537', updatedAt: t },
    { id: 'teja', name: 'Teja Char', role: 'Co-Founder', color: '#2f80ed', updatedAt: t },
  ];
  const accounts = [
    { id: 'acc-bank', name: 'Company Bank Account', type: 'bank', company: 'garudawnx', opening: 0, updatedAt: t },
    { id: 'acc-cash', name: 'Office Cash', type: 'cash', company: 'garudawnx', opening: 0, updatedAt: t },
    { id: 'acc-upi', name: 'Company UPI', type: 'upi', company: 'garudawnx', opening: 0, updatedAt: t },
  ];
  const slug = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const cat = (kind, name, icon) => ({ id: `cat-${kind}-${slug(name)}`, kind, name, icon, updatedAt: t });
  const categories = [
    ...[['Rent', 'home'], ['Electricity (Current Bill)', 'zap'], ['Internet & Phone', 'wifi'], ['Water', 'droplet'],
      ['Salaries & Freelancers', 'users'], ['Software & Subscriptions', 'app-window'], ['Hosting & Domains', 'server'],
      ['Marketing & Ads', 'megaphone'], ['Travel & Fuel', 'car'], ['Office Supplies', 'paperclip'],
      ['Equipment', 'monitor'], ['Repairs & Maintenance', 'wrench'], ['Professional Fees', 'briefcase'],
      ['Taxes & Govt Fees', 'landmark'], ['Bank Charges', 'banknote'], ['Food & Refreshments', 'coffee'],
      ['Property Expenses', 'building-2'], ['Commission Paid', 'percent'], ['Founder Drawings', 'hand-coins'], ['Founder Reimbursement', 'undo-2'],
      ['Miscellaneous', 'more-horizontal']]
      .map(([n, i]) => cat('company', n, i)),
    ...[['Food & Dining', 'utensils'], ['Fuel', 'fuel'], ['Travel', 'plane'], ['Mobile & Recharge', 'smartphone'],
      ['Shopping', 'shopping-bag'], ['Health', 'heart-pulse'], ['Household Bills', 'receipt'], ['Entertainment', 'clapperboard'],
      ['Family', 'heart'], ['Education', 'graduation-cap'], ['EMI & Loans', 'credit-card'], ['Personal Misc', 'more-horizontal']]
      .map(([n, i]) => cat('personal', n, i)),
    ...[['Project Payment', 'briefcase'], ['Course Fees', 'graduation-cap'], ['Brokerage / Commission', 'percent'],
      ['Property Sale', 'building'], ['Retainer', 'repeat'], ['Venture / Partnership Share', 'rocket'],
      ['Consulting', 'message-square'], ['Capital Introduced', 'piggy-bank'], ['Other Income', 'plus-circle']]
      .map(([n, i]) => cat('income', n, i)),
  ];
  const bills = [
    { id: 'bill-office-rent', name: 'Office Rent', company: 'garudawnx', category: 'Rent', amount: 0, frequency: 'monthly', nextDue: today().slice(0, 8) + '05', active: true, updatedAt: t },
    { id: 'bill-electricity', name: 'Electricity (Current Bill)', company: 'garudawnx', category: 'Electricity (Current Bill)', amount: 0, frequency: 'monthly', nextDue: today().slice(0, 8) + '10', active: true, updatedAt: t },
    { id: 'bill-internet', name: 'Internet', company: 'garudawnx', category: 'Internet & Phone', amount: 0, frequency: 'monthly', nextDue: today().slice(0, 8) + '15', active: true, updatedAt: t },
  ];
  return {
    companies, people, accounts, categories, bills,
    clients: [], projects: [], transactions: [], invoices: [], budgets: [],
  };
}

// ---------------------------------------------------------------- store
const listeners = new Set();

export const store = {
  data: null,
  conf: { apiUrl: '', passcode: '', user: '', theme: 'dark', lastSync: null, fy: '' },
  sync: { state: 'local', message: 'Saved on this device', pending: 0 },

  init() {
    try { this.conf = { ...this.conf, ...JSON.parse(localStorage.getItem(LS_CONF) || '{}') }; } catch { /* keep defaults */ }
    let d = null;
    try { d = JSON.parse(localStorage.getItem(LS_DATA) || 'null'); } catch { d = null; }
    this.data = d || defaultData();
    for (const c of COLLECTIONS) this.data[c] ||= [];
    this.sync.pending = this.queue().length;
    if (!d) this.persist();
  },

  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(what) { listeners.forEach((fn) => fn(what)); },

  persist() {
    try { localStorage.setItem(LS_DATA, JSON.stringify(this.data)); }
    catch (e) { console.warn('Local save failed', e); }
  },
  saveConf() {
    const c = { ...this.conf };
    if (!c.remember) delete c.passcode; // only remembered devices keep the passcode
    localStorage.setItem(LS_CONF, JSON.stringify(c));
  },

  // ---------- read
  all(c) { return this.data[c] || []; },
  get(c, id) { return this.all(c).find((x) => x.id === id); },

  // ---------- write
  upsert(c, rec) {
    const r = { ...rec, id: rec.id || uid(c.slice(0, 2) + '-'), updatedAt: new Date().toISOString() };
    if (!r.createdAt) r.createdAt = r.updatedAt;
    if (!r.createdBy && this.conf.user) r.createdBy = this.conf.user;
    const list = this.all(c);
    const i = list.findIndex((x) => x.id === r.id);
    if (i >= 0) list[i] = r; else list.unshift(r);
    this.persist();
    this.enqueue({ op: 'upsert', collection: c, record: r });
    this.emit(c);
    return r;
  },
  remove(c, id) {
    this.data[c] = this.all(c).filter((x) => x.id !== id);
    this.persist();
    this.enqueue({ op: 'delete', collection: c, id });
    this.emit(c);
  },

  // ---------- sync queue
  queue() { try { return JSON.parse(localStorage.getItem(LS_QUEUE) || '[]'); } catch { return []; } },
  setQueue(q) { localStorage.setItem(LS_QUEUE, JSON.stringify(q)); this.sync.pending = q.length; },
  enqueue(item) {
    if (!this.conf.apiUrl) return;
    const q = this.queue();
    // keep only the latest op per record
    const key = item.collection + ':' + (item.record?.id || item.id);
    const next = q.filter((x) => x.collection + ':' + (x.record?.id || x.id) !== key);
    next.push(item);
    this.setQueue(next);
    this.scheduleFlush();
  },
  _flushTimer: null,
  scheduleFlush(ms = 600) {
    clearTimeout(this._flushTimer);
    this._flushTimer = setTimeout(() => this.flush(), ms);
  },
  setSync(state, message) { this.sync.state = state; this.sync.message = message; this.emit('sync'); },

  async api(payload) {
    const res = await fetch(this.conf.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // avoids CORS preflight
      body: JSON.stringify({ ...payload, passcode: this.conf.passcode }),
      redirect: 'follow',
    });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'Request failed');
    return j;
  },

  _flushing: false,
  async flush() {
    if (!this.conf.apiUrl || !this.conf.passcode || this._flushing) return;
    const q = this.queue();
    if (!q.length) return;
    if (!navigator.onLine) { this.setSync('offline', `Offline · ${q.length} change(s) waiting`); return; }
    this._flushing = true;
    this.setSync('syncing', `Saving ${q.length} change(s) to Google Sheets…`);
    try {
      const ops = q.map((x) => (x.op === 'upsert'
        ? { op: 'upsert', collection: x.collection, record: x.record, view: viewFor(x.collection, x.record) }
        : x));
      await this.api({ action: 'batch', ops });
      // only drop what we sent; new edits made meanwhile stay queued
      const sent = new Set(q.map((x) => JSON.stringify(x)));
      this.setQueue(this.queue().filter((x) => !sent.has(JSON.stringify(x))));
      this.conf.lastSync = new Date().toISOString(); this.saveConf();
      this.setSync('synced', 'All changes saved to Google Sheets');
    } catch (e) {
      this.setSync('error', 'Sync failed: ' + e.message + ' — will retry');
      this.scheduleFlush(15000);
    } finally {
      this._flushing = false;
      if (this.queue().length) this.scheduleFlush(800);
    }
  },

  /** Pull everything from the Sheet and merge (newest updatedAt wins). */
  async pull({ silent = false } = {}) {
    if (!this.conf.apiUrl || !this.conf.passcode) return false;
    if (!silent) this.setSync('syncing', 'Loading from Google Sheets…');
    try {
      const j = await this.api({ action: 'all' });
      if (!j.data || typeof j.data !== 'object') throw new Error('Unexpected reply from Google Sheets');
      const pendingKeys = new Set(this.queue().map((x) => x.collection + ':' + (x.record?.id || x.id)));
      const deleted = j.deleted || {};
      let changed = false;
      const remoteHasData = COLLECTIONS.some((c) => (j.data[c] || []).length);
      if (!remoteHasData) {
        // fresh sheet: push the whole local dataset up once
        for (const c of COLLECTIONS) for (const r of this.all(c)) this.enqueue({ op: 'upsert', collection: c, record: r });
        await this.flush();
        return true;
      }
      // A device that has never synced (new phone, cleared browser) takes the Sheet as-is,
      // so its blank starter data never duplicates or overrides the real data.
      const firstSync = !this.conf.lastSync;
      for (const c of COLLECTIONS) {
        const remote = j.data[c] || [];
        const gone = new Set(deleted[c] || []);
        if (firstSync) {
          const keep = this.all(c).filter((r) => pendingKeys.has(c + ':' + r.id));
          const ids = new Set(keep.map((r) => r.id));
          this.data[c] = [...keep, ...remote.filter((r) => !ids.has(r.id))];
          changed = true;
          continue;
        }
        const map = new Map(this.all(c).map((r) => [r.id, r]));
        const remoteIds = new Set();
        for (const r of remote) {
          remoteIds.add(r.id);
          if (pendingKeys.has(c + ':' + r.id)) continue;
          const l = map.get(r.id);
          if (!l || (r.updatedAt || '') > (l.updatedAt || '')) { map.set(r.id, r); changed = true; }
        }
        for (const [id, rec] of [...map.entries()]) {
          if (remoteIds.has(id) || pendingKeys.has(c + ':' + id)) continue;
          if (gone.has(id)) { map.delete(id); changed = true; } // deleted on another device
          else this.enqueue({ op: 'upsert', collection: c, record: rec }); // missing in the Sheet → re-save it, never drop it
        }
        this.data[c] = [...map.values()];
      }
      if (changed) { this.persist(); this.emit('*'); }
      this.conf.lastSync = new Date().toISOString(); this.saveConf();
      this.setSync('synced', 'Up to date with Google Sheets');
      await this.flush();
      return true;
    } catch (e) {
      this.setSync('error', 'Could not reach Google Sheets: ' + e.message);
      return false;
    }
  },

  async uploadFile(file, base64) {
    if (!this.conf.apiUrl) throw new Error('Connect Google Sheets & Drive in Settings to upload files.');
    const j = await this.api({ action: 'upload', name: file.name, mime: file.type, data: base64 });
    return j.url;
  },

  replaceAll(data) {
    this.data = { ...defaultData(), ...data };
    for (const c of COLLECTIONS) this.data[c] ||= [];
    this.persist();
    for (const c of COLLECTIONS) for (const r of this.all(c)) this.enqueue({ op: 'upsert', collection: c, record: r });
    this.emit('*');
  },
};

// Human-readable column values sent along with each record so the
// Google Sheet is easy to read (names instead of ids).
function viewFor(c, r) {
  const name = (col, id) => store.get(col, id)?.name || id || '';
  switch (c) {
    case 'transactions':
      return {
        type: r.type === 'income' ? 'Revenue' : r.type === 'expense' ? 'Expense' : 'Transfer',
        scope: r.scope === 'personal' ? 'Personal' : 'Company',
        reimbursed: r.paidBy && r.paidBy !== 'company' && r.scope !== 'personal' ? (r.reimbursed ? 'Yes' : 'No') : '',
        company: name('companies', r.company), person: name('people', r.person),
        paidBy: r.paidBy === 'company' || !r.paidBy ? 'Company' : name('people', r.paidBy),
        account: name('accounts', r.account), project: name('projects', r.project),
        toAccount: name('accounts', r.toAccount),
      };
    case 'invoices':
      return { company: name('companies', r.company), client: r.client?.name || '', total: invoiceTotals(r).total, paid: invoicePaid(r.id), status: invoiceStatus(r),
        docType: { invoice: 'Invoice', proforma: 'Proforma', quotation: 'Quotation', receipt: 'Receipt' }[r.docType] || r.docType };
    case 'projects': return { company: name('companies', r.company), client: name('clients', r.client) };
    case 'clients': case 'accounts': case 'bills': case 'budgets':
      return { company: name('companies', r.company), person: name('people', r.person) };
    default: return {};
  }
}

// ---------------------------------------------------------------- domain math
export function invoiceTotals(inv) {
  const items = inv.items || [];
  let sub = 0, tax = 0;
  for (const it of items) {
    const line = num(it.qty || 0) * num(it.rate || 0);
    sub += line;
    if (inv.showTax) tax += line * num(it.tax) / 100;
  }
  const discount = inv.discountType === 'percent' ? sub * num(inv.discount) / 100 : num(inv.discount);
  if (inv.showTax && discount && sub) tax = tax * (1 - discount / sub);
  const extra = (inv.charges || []).reduce((a, x) => a + num(x.amount), 0);
  let total = sub - discount + tax + extra;
  let roundOff = 0;
  if (inv.roundOff) { roundOff = Math.round(total) - total; total = Math.round(total); }
  return { sub, discount, tax, extra, roundOff, total };
}

export function invoicePaid(id) {
  return sum(store.all('transactions').filter((t) => t.invoice === id && t.type === 'income'), (t) => t.amount);
}

export function invoiceStatus(inv) {
  if (inv.status === 'cancelled' || inv.status === 'draft') return inv.status;
  if (inv.docType === 'quotation' || inv.docType === 'proforma') return inv.status || 'sent';
  const total = invoiceTotals(inv).total, paid = invoicePaid(inv.id);
  if (total > 0 && paid >= total - 0.5) return 'paid';
  if (paid > 0) return 'partial';
  if (inv.dueDate && inv.dueDate < today()) return 'overdue';
  return 'due';
}

export function accountBalance(accId, upto) {
  const acc = store.get('accounts', accId);
  let bal = num(acc?.opening);
  for (const t of store.all('transactions')) {
    if (upto && t.date > upto) continue;
    if (t.type === 'income' && t.account === accId) bal += num(t.amount);
    else if (t.type === 'expense' && t.account === accId && (t.paidBy || 'company') === 'company') bal -= num(t.amount);
    else if (t.type === 'transfer') {
      if (t.account === accId) bal -= num(t.amount);
      if (t.toAccount === accId) bal += num(t.amount);
    }
  }
  return bal;
}

export function projectReceived(pid) {
  return sum(store.all('transactions').filter((t) => t.project === pid && t.type === 'income'), (t) => t.amount);
}
export function projectSpent(pid) {
  return sum(store.all('transactions').filter((t) => t.project === pid && t.type === 'expense'), (t) => t.amount);
}

/** Money a founder spent from their own pocket on company work, not yet repaid. */
export function founderDues(pid) {
  return sum(store.all('transactions').filter((t) => t.type === 'expense' && t.scope === 'company' && t.paidBy === pid && !t.reimbursed), (t) => t.amount);
}

export function nextInvoiceNumber(companyId, docType = 'invoice', date = today()) {
  const co = store.get('companies', companyId);
  const pre = (co?.prefix || 'INV') + (docType === 'quotation' ? '-Q' : docType === 'proforma' ? '-PI' : docType === 'receipt' ? '-R' : '');
  const fy = (() => { const d = new Date(date); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; })();
  const head = `${pre}/${fy}/`;
  const used = store.all('invoices').map((i) => i.number || '').filter((n) => n.startsWith(head))
    .map((n) => parseInt(n.slice(head.length), 10)).filter(Number.isFinite);
  return head + String((used.length ? Math.max(...used) : 0) + 1).padStart(3, '0');
}
