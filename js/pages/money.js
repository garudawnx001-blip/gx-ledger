import { store, accountBalance } from '../store.js';
import { icon, $, paintIcons, table, statusBadge, logoImg, toast } from '../ui.js';
import { esc, money, sum, fmtDate, num, today, daysBetween, monthKey } from '../util.js';
import { accountForm, billForm, payBill, budgetForm, txForm, deleteRecord } from '../forms.js';
import { exportSheets, rows } from '../export.js';
import { cashTotal } from '../analytics.js';
import { txTable, wireTx } from './shared.js';

const TYPE_IC = { bank: 'landmark', cash: 'banknote', upi: 'smartphone', card: 'credit-card' };

export function accounts(view) {
  const accs = store.all('accounts');
  view.innerHTML = `
    <div class="card hero">
      <span class="k-ic" style="width:56px;height:56px;border-radius:14px;display:grid;place-items:center;background:rgba(25,211,230,.12);color:var(--cyan)">${icon('landmark')}</span>
      <div class="grow"><small class="muted">Total across all accounts</small><h2 style="font-size:30px">${money(cashTotal())}</h2></div>
      <div class="btn-row">
        <button class="btn" id="tr">${icon('arrow-left-right')} Transfer</button>
        <button class="btn" id="xls">${icon('file-spreadsheet')} Excel</button>
        <button class="btn primary" id="add">${icon('plus')} Add account</button>
      </div>
    </div>
    <div class="grid g-auto mt">${accs.map((a) => {
      const bal = accountBalance(a.id);
      const co = store.get('companies', a.company);
      return `<div class="card acc-card" data-id="${esc(a.id)}">
        <div class="co-top"><span class="r-ic" style="width:42px;height:42px">${icon(TYPE_IC[a.type] || 'wallet')}</span>
          <div style="min-width:0"><h4>${esc(a.name)}</h4><small>${esc((a.type || '').toUpperCase())}${a.number ? ' · ' + esc(a.number) : ''}</small></div>
          <span style="margin-left:auto">${logoImg(co, 26)}</span></div>
        <div style="font-size:24px;font-weight:800;margin:14px 0 4px" class="${bal < 0 ? 'neg' : ''}">${money(bal)}</div>
        <small class="muted">Opening ${money(a.opening)}</small>
        <div class="btn-row mt"><button class="btn sm" data-view="${esc(a.id)}">${icon('list')} Statement</button><button class="btn sm" data-edit="${esc(a.id)}">${icon('pencil')} Edit</button><button class="icon-btn sm" data-del="${esc(a.id)}" aria-label="Delete">${icon('trash-2')}</button></div>
      </div>`;
    }).join('') || '<div class="card empty"><p>Add your bank, cash and UPI accounts to track balances.</p></div>'}</div>
    <div class="card mt" id="stmt" hidden></div>`;

  view.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.edit) accountForm(store.get('accounts', b.dataset.edit));
    if (b.dataset.del) {
      const used = store.all('transactions').some((t) => t.account === b.dataset.del || t.toAccount === b.dataset.del);
      if (used) return toast('This account has transactions — edit it instead of deleting.', 'warn', 4000);
      deleteRecord('accounts', b.dataset.del, 'this account');
    }
    if (b.dataset.view) {
      const a = store.get('accounts', b.dataset.view);
      const list = store.all('transactions').filter((t) => t.account === a.id || t.toAccount === a.id).sort((x, y) => y.date.localeCompare(x.date));
      const s = $('#stmt', view);
      s.hidden = false;
      s.innerHTML = `<div class="card-head"><h3>${esc(a.name)} — statement</h3><b>${money(accountBalance(a.id))}</b><button class="btn sm" id="sx">${icon('file-spreadsheet')} Excel</button></div><div id="stl">${txTable(list, { empty: 'No entries in this account yet.' })}</div>`;
      wireTx($('#stl', s));
      $('#sx', s).onclick = () => exportSheets(`${a.name} statement`, { Statement: rows.transactions(list) });
      paintIcons(s);
      s.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  $('#add', view).onclick = () => accountForm();
  $('#tr', view).onclick = () => txForm(null, { type: 'transfer' });
  $('#xls', view).onclick = () => exportSheets('Bank & Cash', { Accounts: rows.accounts(accs) });
  return { title: 'Bank & Cash', sub: 'Live balances of every account' };
}

export function bills(view) {
  const list = store.all('bills').sort((a, b) => (a.nextDue || '9').localeCompare(b.nextDue || '9'));
  const t = today();
  const monthly = sum(list.filter((b) => b.active), (b) => num(b.amount) * ({ weekly: 4.33, monthly: 1, quarterly: 1 / 3, 'half-yearly': 1 / 6, yearly: 1 / 12 }[b.frequency] || 1));
  const paidThisMonth = sum(store.all('transactions').filter((x) => x.bill && monthKey(x.date) === t.slice(0, 7)), (x) => x.amount);
  view.innerHTML = `
    <div class="grid g-4">
      ${[['repeat', 'Active bills', list.filter((b) => b.active).length, 'var(--blue-2)'], ['calendar-clock', 'Approx. per month', money(monthly), 'var(--amber)'],
        ['check-circle-2', 'Paid this month', money(paidThisMonth), 'var(--green)'], ['alert-circle', 'Overdue', list.filter((b) => b.active && b.nextDue < t).length, 'var(--red)']]
        .map(([ic, l, v, c]) => `<div class="card kpi" style="min-height:0"><span class="k-ic" style="color:${c};background:color-mix(in srgb, ${c} 14%, transparent)">${icon(ic)}</span><div class="k-body"><div class="k-label">${l}</div><div class="k-val" style="font-size:20px">${v}</div></div></div>`).join('')}
    </div>
    <div class="card mt">
      <div class="card-head"><h3>Rent, current bill & other recurring payments</h3><button class="btn sm" id="xls">${icon('file-spreadsheet')} Excel</button><button class="btn sm primary" id="add">${icon('plus')} New bill</button></div>
      ${table([
        { label: 'Bill', html: (b) => `<span class="cell-main">${logoImg(store.get('companies', b.company), 28)}<span><b>${esc(b.name)}</b><small>${esc(b.category || '')}${b.payee ? ' · ' + esc(b.payee) : ''}</small></span></span>`, mobile: 'title' },
        { label: 'Repeats', html: (b) => esc(b.frequency || ''), mobile: 'meta' },
        { label: 'Next due', html: (b) => { if (!b.active) return statusBadge('on-hold'); const d = daysBetween(t, b.nextDue); return `${fmtDate(b.nextDue)} <span class="badge ${d < 0 ? 'b-red' : d <= 3 ? 'b-amber' : 'b-neutral'}">${d < 0 ? `${-d}d late` : d === 0 ? 'today' : `in ${d}d`}</span>`; }, mobile: 'sub' },
        { label: 'Last paid', html: (b) => (b.lastPaid ? `${fmtDate(b.lastPaid)} · ${money(b.lastAmount)}` : '—'), mobile: 'meta' },
        { label: 'Amount', html: (b) => `<b>${b.amount ? money(b.amount) : '—'}</b>`, cls: 'amt', mobile: 'amount' },
        { label: '', cls: 'actions', mobile: 'hide', html: (b) => `<span class="btn-row" style="justify-content:flex-end">${b.active ? `<button class="btn sm primary" data-pay="${esc(b.id)}">${icon('check')} Mark paid</button>` : ''}<button class="icon-btn sm" data-edit="${esc(b.id)}" aria-label="Edit">${icon('pencil')}</button><button class="icon-btn sm" data-del="${esc(b.id)}" aria-label="Delete">${icon('trash-2')}</button></span>` },
      ], list, { empty: 'Add rent, electricity, internet and other repeating bills.', emptyIcon: 'receipt' })}
    </div>`;
  view.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pay) payBill(store.get('bills', b.dataset.pay));
    if (b.dataset.edit) billForm(store.get('bills', b.dataset.edit));
    if (b.dataset.del) deleteRecord('bills', b.dataset.del, 'this bill');
  });
  // phone: actions column is hidden, so tap a row to pay/edit
  view.querySelectorAll('.tbl tbody tr').forEach((tr, i) => tr.addEventListener('click', (e) => {
    if (e.target.closest('button') || window.innerWidth > 900) return;
    billForm(list[i]);
  }));
  $('#add', view).onclick = () => billForm();
  $('#xls', view).onclick = () => exportSheets('Recurring Bills', { Bills: rows.bills(list) });
  return { title: 'Recurring Bills', sub: 'Never miss rent, current bill or subscriptions' };
}

export function budgets(view) {
  const t = today();
  const mk = t.slice(0, 7);
  const list = store.all('budgets');
  const spentFor = (b) => sum(store.all('transactions').filter((x) => x.type === 'expense' && monthKey(x.date) === mk
    && (b.scope === 'personal' ? x.scope === 'personal' && x.person === b.person : x.scope !== 'personal' && x.company === b.company && !x.isReimbursement)
    && (!b.category || x.category === b.category)), (x) => x.amount);
  const dayPct = (Number(t.slice(8, 10)) / new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)), 0).getDate()) * 100;
  view.innerHTML = `
    <div class="toolbar"><span class="muted">Monthly limits for ${new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' })} · ${dayPct.toFixed(0)}% of the month gone</span><span class="spacer"></span><button class="btn primary" id="add">${icon('plus')} New budget</button></div>
    <div class="grid g-auto">${list.map((b) => {
      const spent = spentFor(b), lim = num(b.amount), pc = lim ? (spent / lim) * 100 : 0;
      const owner = b.scope === 'personal' ? store.get('people', b.person)?.name : store.get('companies', b.company)?.name;
      return `<div class="card">
        <div class="card-head"><h3 style="font-size:15px">${esc(b.category || 'All categories')}</h3><button class="icon-btn sm" data-edit="${esc(b.id)}" aria-label="Edit">${icon('pencil')}</button><button class="icon-btn sm" data-del="${esc(b.id)}" aria-label="Delete">${icon('trash-2')}</button></div>
        <small class="muted">${esc(owner || '')} · ${b.scope === 'personal' ? 'Personal' : 'Company'}</small>
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin:10px 0 6px"><b style="font-size:20px" class="${pc > 100 ? 'neg' : ''}">${money(spent)}</b><span class="muted">of ${money(lim)}</span></div>
        <div class="progress ${pc >= 90 ? 'warn' : ''}"><span style="width:${Math.min(100, pc)}%"></span></div>
        <small class="${pc > 100 ? 'neg' : pc > dayPct ? '' : 'pos'}" style="display:block;margin-top:8px">${pc > 100 ? `Over by ${money(spent - lim)}` : `${money(lim - spent)} left · ${pc.toFixed(0)}% used`}</small>
      </div>`;
    }).join('') || '<div class="card empty"><p>Set monthly limits for company or personal spending — you\'ll get an alert when one is crossed.</p></div>'}</div>`;
  view.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.edit) budgetForm(store.get('budgets', b.dataset.edit));
    if (b.dataset.del) deleteRecord('budgets', b.dataset.del, 'this budget');
  });
  $('#add', view).onclick = () => budgetForm();
  return { title: 'Budgets', sub: 'Monthly spending limits with alerts' };
}
