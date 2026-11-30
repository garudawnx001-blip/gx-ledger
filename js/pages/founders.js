import { store, founderDues } from '../store.js';
import { icon, avatar, $, paintIcons } from '../ui.js';
import { esc, money, sum, fyRange, today, monthLabel, inRange, groupBy, fmtDate } from '../util.js';
import { txForm, settleDues, budgetForm } from '../forms.js';
import { monthly, monthsSoFar, byCategory, isPersonal, isRevenue, totals } from '../analytics.js';
import { barChart, donut, PALETTE } from '../charts.js';
import { exportSheets, rows } from '../export.js';
import { txTable, wireTx, kpi } from './shared.js';

const SPLIT_KEY = 'profitSplit';

export function foundersList(view) {
  const fy = store.conf.fy;
  const { from, to } = fyRange(fy);
  const t = today();
  const mFrom = t.slice(0, 8) + '01';
  const people = store.all('people');
  const all = store.all('transactions');
  const profit = totals({ from, to }).profit;
  const split = store.all('companies').find((c) => c.id === 'garudawnx')?.[SPLIT_KEY] || {};

  view.innerHTML = `
    <div class="grid g-2">
      ${people.map((p) => {
        const personal = all.filter((x) => isPersonal(x) && x.person === p.id);
        const month = sum(personal.filter((x) => inRange(x.date, mFrom, t)), (x) => x.amount);
        const fyAmt = sum(personal.filter((x) => inRange(x.date, from, to)), (x) => x.amount);
        const todayAmt = sum(personal.filter((x) => x.date === t), (x) => x.amount);
        const capital = sum(all.filter((x) => x.type === 'income' && x.category === 'Capital Introduced' && x.person === p.id), (x) => x.amount);
        const drawings = sum(all.filter((x) => x.type === 'expense' && x.category === 'Founder Drawings' && x.person === p.id), (x) => x.amount);
        const share = split[p.id] ?? (100 / people.length);
        return `<div class="card">
          <div class="hero">
            ${avatar(p, 58)}
            <div class="grow"><h2>${esc(p.name)}</h2><p class="muted">${esc(p.role || '')}</p></div>
            <a class="btn" href="#/founder/${esc(p.id)}">${icon('arrow-right')} Open</a>
          </div>
          <div class="stat-line">
            <div><small>Today</small><b>${money(todayAmt)}</b></div>
            <div><small>This month</small><b>${money(month)}</b></div>
            <div><small>FY ${esc(fy)}</small><b>${money(fyAmt)}</b></div>
          </div>
          <div class="stat-line">
            <div><small>Company owes back</small><b class="${founderDues(p.id) ? 'neg' : ''}">${money(founderDues(p.id))}</b></div>
            <div><small>Capital put in</small><b>${money(capital)}</b></div>
            <div><small>Drawings taken</small><b>${money(drawings)}</b></div>
            <div><small>Profit share (${Number(share).toFixed(0)}%)</small><b class="${profit < 0 ? 'neg' : 'pos'}">${money(profit * share / 100)}</b></div>
          </div>
          <div class="btn-row mt">
            <button class="btn primary" data-add="${esc(p.id)}">${icon('plus')} Add expense</button>
            <button class="btn" data-settle="${esc(p.id)}">${icon('undo-2')} Repay dues</button>
          </div>
        </div>`;
      }).join('')}
    </div>
    <div class="card mt">
      <div class="card-head"><h3>Personal spending by month</h3><span class="badge b-neutral">FY ${esc(fy)}</span></div>
      <div class="chart-box"><canvas id="fm"></canvas></div>
    </div>`;

  const ms = monthsSoFar(fy);
  barChart($('#fm', view), ms.map(monthLabel), people.map((p, i) => {
    const m = monthly(fy, { person: p.id });
    return { label: p.name, data: ms.map((k) => m.rows[m.months.indexOf(k)].personal), color: p.color || PALETTE[i] };
  }));
  view.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => txForm(null, { type: 'expense', scope: 'personal', person: b.dataset.add }));
  view.querySelectorAll('[data-settle]').forEach((b) => b.onclick = () => settleDues(b.dataset.settle));
  void isRevenue; void groupBy; void fmtDate;
  return { title: 'Founders', sub: 'Daily personal expenses, dues, capital & profit share' };
}

export function founderDetail(view, { id }) {
  const p = store.get('people', id);
  if (!p) { view.innerHTML = '<div class="card empty"><p>Founder not found.</p><a class="btn" href="#/founders">Back</a></div>'; return { title: 'Founder' }; }
  const fy = store.conf.fy;
  const { from, to } = fyRange(fy);
  const t = today();
  const all = store.all('transactions');
  const personal = all.filter((x) => isPersonal(x) && x.person === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const fyList = personal.filter((x) => inRange(x.date, from, to));
  const month = personal.filter((x) => x.date.startsWith(t.slice(0, 7)));
  const paidForCo = all.filter((x) => x.type === 'expense' && x.scope !== 'personal' && x.paidBy === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const related = all.filter((x) => x.person === p.id && x.scope !== 'personal').sort((a, b) => b.date.localeCompare(a.date));
  const daysInMonth = Number(t.slice(8, 10));
  const budgets = store.all('budgets').filter((b) => b.scope === 'personal' && b.person === p.id);

  const k = [
    kpi({ ic: 'calendar-days', label: 'Today', value: money(sum(personal.filter((x) => x.date === t), (x) => x.amount)), color: '#3b8dff' }),
    kpi({ ic: 'calendar', label: 'This month', sub: `avg ${money(sum(month, (x) => x.amount) / daysInMonth)}/day`, value: money(sum(month, (x) => x.amount)), color: '#ffb547' }),
    kpi({ ic: 'calendar-range', label: `FY ${fy}`, value: money(sum(fyList, (x) => x.amount)), color: '#8f73ff' }),
    kpi({ ic: 'hand-coins', label: 'Company owes back', value: money(founderDues(p.id)), color: '#ff5a6e' }),
  ];

  view.innerHTML = `
    <div class="card hero">
      ${avatar(p, 64)}
      <div class="grow"><h2>${esc(p.name)}</h2><p class="muted">${esc(p.role || '')} · ${personal.length} personal entries</p></div>
      <div class="btn-row">
        <button class="btn primary" id="add">${icon('plus')} Add daily expense</button>
        <button class="btn" id="settle">${icon('undo-2')} Repay dues</button>
        <button class="btn" id="budget">${icon('gauge')} Set budget</button>
        <button class="btn" id="xls">${icon('file-spreadsheet')} Excel</button>
      </div>
    </div>
    <div class="grid g-4 mt">${k.map((x) => x.html).join('')}</div>
    <div class="grid g-2-1 mt">
      <div class="card"><div class="card-head"><h3>Daily spending</h3><span class="badge b-neutral">Last 30 days</span></div><div class="chart-box sm"><canvas id="daily"></canvas></div></div>
      <div class="card"><div class="card-head"><h3>Where it goes</h3><span class="badge b-neutral">FY</span></div>
        <div class="donut-wrap"><div class="chart-box" style="width:170px;height:170px"><canvas id="cats"></canvas></div><div class="legend" id="catLegend"></div></div></div>
    </div>
    ${budgets.length ? `<div class="card mt"><div class="card-head"><h3>Monthly budgets</h3></div>${budgets.map((b) => {
      const spent = sum(month.filter((x) => !b.category || x.category === b.category), (x) => x.amount);
      const pc = b.amount ? Math.min(100, (spent / b.amount) * 100) : 0;
      return `<div class="row"><span class="grow"><b>${esc(b.category || 'All categories')}</b><small>${money(spent)} of ${money(b.amount)}</small><div class="progress ${pc >= 90 ? 'warn' : ''}" style="margin-top:6px"><span style="width:${pc}%"></span></div></span></div>`;
    }).join('')}</div>` : ''}
    <div class="tabs mt" id="tabs">
      <button class="on" data-t="personal">Personal expenses</button>
      <button data-t="company">Paid for company (${paidForCo.length})</button>
      <button data-t="related">Capital, drawings & other (${related.length})</button>
    </div>
    <div class="card" id="list"></div>`;

  const lists = { personal, company: paidForCo, related };
  const draw = (tab) => {
    $('#list', view).innerHTML = txTable(lists[tab], { empty: tab === 'personal' ? 'No personal expenses yet — tap "Add daily expense".' : 'Nothing here yet.' });
    paintIcons($('#list', view));
  };
  $('#tabs', view).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    view.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
    draw(b.dataset.t);
  };
  draw('personal');
  wireTx($('#list', view));

  // charts
  const days = Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 29 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const byDay = groupBy(personal, (x) => x.date);
  barChart($('#daily', view), days.map((d) => d.slice(8) + '/' + d.slice(5, 7)), [{ label: 'Spent', data: days.map((d) => sum(byDay[d] || [], (x) => x.amount)), color: p.color || '#1f7bff' }]);
  const cats = byCategory(fyList).slice(0, 7);
  donut($('#cats', view), cats.map((c) => c[0]), cats.length ? cats.map((c) => c[1]) : [1], cats.length ? PALETTE : ['#223566']);
  const tot = sum(cats, (c) => c[1]);
  $('#catLegend', view).innerHTML = cats.length ? cats.map((c, i) => `<div><i style="background:${PALETTE[i]}"></i><span>${esc(c[0])}</span><b>${tot ? ((c[1] / tot) * 100).toFixed(0) : 0}%</b></div>`).join('') : '<p class="muted">No spending yet</p>';

  $('#add', view).onclick = () => txForm(null, { type: 'expense', scope: 'personal', person: p.id });
  $('#settle', view).onclick = () => settleDues(p.id);
  $('#budget', view).onclick = () => budgetForm({ scope: 'personal', person: p.id });
  $('#xls', view).onclick = () => exportSheets(`${p.name} — Expenses`, {
    Personal: rows.transactions(personal), 'Paid for Company': rows.transactions(paidForCo), 'Capital & Drawings': rows.transactions(related),
  });
  void fmtDate;
  return { title: p.name, sub: `${p.role || 'Founder'} · personal expenses & dues` };
}
