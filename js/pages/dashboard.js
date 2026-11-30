import { store, accountBalance } from '../store.js';
import { icon, logoImg, avatar, $ } from '../ui.js';
import { esc, money, moneyShort, monthLabel, today, num, sum, fyRange, fmtDate } from '../util.js';
import { lineChart, donut, sparkline, PALETTE } from '../charts.js';
import { totals, monthly, monthsSoFar, prevFy, pctChange, receivables, cashTotal, isRevenue, isCompanyExpense, isPersonal, txIn, alerts } from '../analytics.js';
import { txForm } from '../forms.js';
import { kpi, txTable, wireTx } from './shared.js';
import { founderDues } from '../store.js';

export default function dashboard(view) {
  const fy = store.conf.fy;
  const me = store.get('people', store.conf.user);
  const { from, to } = fyRange(fy);
  const t = today();
  const isCurrent = t >= from && t <= to;
  const upto = isCurrent ? t : to;

  const cur = totals({ from, to: upto });
  // same span of the previous FY for growth %
  const pf = fyRange(prevFy(fy));
  const prevUpto = isCurrent ? String(parseInt(t.slice(0, 4), 10) - 1) + t.slice(4) : pf.to;
  const prev = totals({ from: pf.from, to: prevUpto });

  const mo = monthly(fy);
  const ms = monthsSoFar(fy);
  const idx = ms.map((m) => mo.months.indexOf(m));
  const revSeries = idx.map((i) => mo.rows[i].revenue);
  const expSeries = idx.map((i) => mo.rows[i].expense);
  const profitSeries = idx.map((i) => mo.rows[i].revenue - mo.rows[i].expense);

  const recv = receivables();
  const toCollect = sum(recv, (r) => r.due);
  const cash = cashTotal();

  const k = [
    kpi({ ic: 'coins', label: 'Total Revenue', value: money(cur.revenue), delta: pctChange(cur.revenue, prev.revenue), spark: revSeries, color: '#3b8dff' }),
    kpi({ ic: 'receipt-text', label: 'Total Expenses', value: money(cur.expense), delta: pctChange(cur.expense, prev.expense), deltaGood: false, spark: expSeries, color: '#ff8a5c' }),
    kpi({ ic: 'trending-up', label: 'Net Profit', value: `<span class="${cur.profit < 0 ? 'neg' : ''}">${money(cur.profit)}</span>`, delta: pctChange(cur.profit, prev.profit), spark: profitSeries, color: '#22d68a' }),
    kpi({ ic: 'landmark', label: 'Bank & Cash', sub: `${store.all('accounts').length} account(s)`, value: money(cash), color: '#19d3e6' }),
    kpi({ ic: 'wallet', label: 'To Collect', sub: `${recv.length} unpaid invoice(s)`, value: money(toCollect), color: '#ffb547' }),
  ];

  // revenue by company
  const companies = store.all('companies').filter((c) => c.active !== false);
  const byCo = companies.map((c, i) => ({ c, rev: sum(cur.tx.filter((x) => isRevenue(x) && x.company === c.id), (x) => x.amount), color: c.color || PALETTE[i] }));
  const revTotal = sum(byCo, (x) => x.rev);

  // this month cash flow
  const mFrom = t.slice(0, 8) + '01';
  const opening = sum(store.all('accounts'), (a) => accountBalance(a.id, prevDay(mFrom)));
  const mTx = txIn(mFrom, t);
  const inflow = sum(mTx.filter((x) => x.type === 'income'), (x) => x.amount);
  const outflow = sum(mTx.filter((x) => x.type === 'expense' && (x.paidBy || 'company') === 'company' && x.scope !== 'personal'), (x) => x.amount);
  const closing = opening + inflow - outflow;

  const recent = [...store.all('transactions')].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))).slice(0, 6);
  const people = store.all('people');
  const al = alerts();

  view.innerHTML = `
    <div class="grid kpis">${k.map((x) => x.html).join('')}</div>

    <div class="grid g-3 mt">
      <div class="card">
        <div class="card-head"><h3>Group Revenue vs Expense</h3><span class="badge b-neutral">FY ${esc(fy)}</span></div>
        <div class="chart-box"><canvas id="cRevExp"></canvas></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Revenue by Company</h3></div>
        <div class="donut-wrap">
          <div class="chart-box"><canvas id="cByCo"></canvas><div class="donut-center"><b>${moneyShort(revTotal)}</b><small>Total Revenue</small></div></div>
          <div class="legend">${byCo.map((x) => `<div><i style="background:${esc(x.color)}"></i><span>${esc(x.c.name)}</span><b>${revTotal ? ((x.rev / revTotal) * 100).toFixed(1) : '0.0'}%</b></div>`).join('')}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Quick Actions</h3></div>
        <div class="qa">
          <button class="btn primary" data-q="income">${icon('plus')} Add Revenue</button>
          <button class="btn" data-q="expense">${icon('minus-circle')} Add Expense</button>
          <button class="btn" data-q="personal">${icon('user')} My Daily Expense</button>
          <button class="btn" data-q="transfer">${icon('arrow-left-right')} Transfer Funds</button>
          <a class="btn" href="#/invoice/new">${icon('file-plus')} Create Invoice</a>
          <a class="btn" href="#/reports">${icon('bar-chart-3')} Generate Report</a>
        </div>
      </div>
    </div>

    <h2 class="section-title">${icon('layout-grid')} Our Companies</h2>
    <div class="grid g-4">
      ${companies.map((c) => {
        const ct = totals({ from, to: upto, company: c.id });
        const margin = ct.revenue ? (ct.profit / ct.revenue) * 100 : 0;
        return `<a class="card co-card" href="#/company/${esc(c.id)}">
          <div class="co-top">${logoImg(c, 46)}<div><h4>${esc(c.name)}</h4><small>${esc(c.tagline || '')}</small></div><span class="chev">${icon('chevron-right')}</span></div>
          <div class="co-nums">
            <div><b>${moneyShort(ct.revenue)}</b><small>Revenue</small></div>
            <div><b class="${ct.profit < 0 ? 'neg' : 'pos'}">${moneyShort(ct.profit)}</b><small>Profit (${margin.toFixed(1)}%)</small></div>
            <canvas class="spark-wrap" data-spark="${esc(c.id)}" width="90" height="34"></canvas>
          </div>
        </a>`;
      }).join('')}
    </div>

    <div class="grid g-3 mt">
      <div class="card">
        <div class="card-head"><h3>Recent Transactions</h3><a href="#/transactions" class="tiny">View all ${icon('arrow-right', 'tiny')}</a></div>
        <div id="recent">${txTable(recent, { compact: true, empty: 'Add your first revenue or expense to see it here.' })}</div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Cash Flow</h3><span class="badge b-neutral">This month</span></div>
        <div class="rows">
          <div class="row"><span class="r-ic">${icon('wallet')}</span><span class="grow"><b>Opening Balance</b></span><b>${money(opening)}</b></div>
          <div class="row"><span class="r-ic" style="color:var(--green)">${icon('plus')}</span><span class="grow"><b>Total Inflow</b><small>Revenue received</small></span><b class="pos">+ ${money(inflow)}</b></div>
          <div class="row"><span class="r-ic" style="color:var(--red)">${icon('minus')}</span><span class="grow"><b>Total Outflow</b><small>Paid from company accounts</small></span><b class="neg">− ${money(outflow)}</b></div>
          <div class="row cash-close"><span class="r-ic" style="background:var(--blue);color:#fff">${icon('equal')}</span><span class="grow"><b>Closing Balance</b></span><b style="font-size:18px">${money(closing)}</b></div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h3>This Month</h3></div>
        <div class="rows">
          <a class="row link" href="#/transactions"><span class="r-ic" style="color:var(--green)">${icon('check-circle-2')}</span><span class="grow"><b>Transactions</b></span><b>${mTx.length}</b>${icon('chevron-right')}</a>
          <a class="row link" href="#/companies"><span class="r-ic">${icon('building-2')}</span><span class="grow"><b>Active Companies</b></span><b>${companies.length}</b>${icon('chevron-right')}</a>
          <a class="row link" href="#/accounts"><span class="r-ic">${icon('landmark')}</span><span class="grow"><b>Bank & Cash Accounts</b></span><b>${store.all('accounts').length}</b>${icon('chevron-right')}</a>
          <a class="row link" href="#/invoices"><span class="r-ic" style="color:var(--amber)">${icon('file-clock')}</span><span class="grow"><b>Unpaid Invoices</b></span><b>${recv.length}</b>${icon('chevron-right')}</a>
          <a class="row link" href="#/bills"><span class="r-ic" style="color:var(--red)">${icon('bell')}</span><span class="grow"><b>Alerts</b></span><b>${al.length}</b>${icon('chevron-right')}</a>
        </div>
      </div>
    </div>

    <h2 class="section-title">${icon('users')} Founders</h2>
    <div class="grid g-2">
      ${people.map((p) => {
        const mine = mTx.filter((x) => isPersonal(x) && x.person === p.id);
        const fyMine = cur.tx.filter((x) => isPersonal(x) && x.person === p.id);
        const dues = founderDues(p.id);
        return `<a class="card co-card" href="#/founder/${esc(p.id)}">
          <div class="co-top">${avatar(p, 46)}<div><h4>${esc(p.name)}</h4><small>${esc(p.role || '')}</small></div><span class="chev">${icon('chevron-right')}</span></div>
          <div class="co-nums">
            <div><b>${money(sum(mine, (x) => x.amount))}</b><small>Personal · this month</small></div>
            <div><b>${money(sum(fyMine, (x) => x.amount))}</b><small>Personal · FY</small></div>
            <div><b class="${dues ? 'neg' : ''}">${money(dues)}</b><small>Company owes back</small></div>
          </div>
        </a>`;
      }).join('')}
    </div>`;

  // charts
  lineChart($('#cRevExp', view), ms.map(monthLabel), [
    { label: 'Revenue', data: revSeries, color: '#1f7bff', fill: true },
    { label: 'Expenses', data: expSeries, color: '#8a9bc4' },
  ]);
  donut($('#cByCo', view), byCo.map((x) => x.c.name), revTotal ? byCo.map((x) => x.rev) : [1], revTotal ? byCo.map((x) => x.color) : ['#223566']);
  k.forEach((x) => x.spark && sparkline(document.getElementById(x.spark.id), x.spark.data.length > 1 ? x.spark.data : [0, ...x.spark.data], x.spark.color));
  view.querySelectorAll('[data-spark]').forEach((cv) => {
    const m = monthly(fy, { company: cv.dataset.spark });
    const d = idx.map((i) => m.rows[i].revenue);
    sparkline(cv, d.length > 1 ? d : [0, ...d], store.get('companies', cv.dataset.spark)?.color || '#1f7bff');
  });

  view.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
    const q = b.dataset.q;
    if (q === 'income') txForm(null, { type: 'income', category: 'Project Payment' });
    if (q === 'expense') txForm(null, { type: 'expense', scope: 'company' });
    if (q === 'personal') txForm(null, { type: 'expense', scope: 'personal', person: store.conf.user });
    if (q === 'transfer') txForm(null, { type: 'transfer' });
  }));
  wireTx($('#recent', view));

  void num; void isCompanyExpense; void fmtDate;
  return { title: `Welcome back, ${me?.name?.split(' ').slice(-2).join(' ') || ''} 👋`, sub: `GarudawnX Financial Command Center · FY ${fy}` };
}

function prevDay(s) {
  const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
