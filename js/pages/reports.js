import { store, founderDues } from '../store.js';
import { icon, $, logoImg } from '../ui.js';
import { esc, money, sum, fyRange, monthLabel, fyMonths } from '../util.js';
import { monthly, byCategory, totals, isCompanyExpense, isRevenue, isPersonal, receivables, cashTotal } from '../analytics.js';
import { barChart, PALETTE } from '../charts.js';
import { exportSheets, exportEverything, rows } from '../export.js';

export default function reports(view) {
  const fy = store.conf.fy;
  const { from, to } = fyRange(fy);
  const cos = store.all('companies');
  const months = fyMonths(fy);
  const g = monthly(fy);
  const all = totals({ from, to });
  const perCo = cos.map((c) => ({ c, ...totals({ from, to, company: c.id }) }));
  const expCats = byCategory(all.tx.filter(isCompanyExpense));
  const revCats = byCategory(all.tx.filter(isRevenue));
  const people = store.all('people');

  const plRows = months.map((m, i) => ({ m, ...g.rows[i] }));
  const pl = plRows.map((r) => ({ Month: monthLabel(r.m), Revenue: r.revenue, Expenses: r.expense, 'Net Profit': r.revenue - r.expense, 'Founders Personal': r.personal }));

  view.innerHTML = `
    <div class="toolbar">
      <span class="muted">Financial year ${esc(fy)} (${esc(from)} → ${esc(to)})</span><span class="spacer"></span>
      <button class="btn" id="pr">${icon('printer')} Print</button>
      <button class="btn" id="xpl">${icon('file-spreadsheet')} This report (Excel)</button>
      <button class="btn primary" id="xall">${icon('download')} Full workbook (Excel)</button>
    </div>
    <div class="grid g-4">
      ${[['Revenue', money(all.revenue), 'var(--green)'], ['Company expenses', money(all.expense), 'var(--red)'], ['Net profit', money(all.profit), all.profit < 0 ? 'var(--red)' : 'var(--blue-2)'],
        ['Cash & bank now', money(cashTotal()), 'var(--cyan)']].map(([l, v, c]) => `<div class="card" style="border-left:3px solid ${c}"><small class="muted">${l}</small><div style="font-size:22px;font-weight:800">${v}</div></div>`).join('')}
    </div>
    <div class="card mt"><div class="card-head"><h3>Monthly profit & loss</h3></div><div class="chart-box"><canvas id="pl"></canvas></div>
      <div class="table-wrap mt"><table class="tbl plain"><thead><tr><th>Month</th><th class="amt">Revenue</th><th class="amt">Expenses</th><th class="amt">Net profit</th><th class="amt">Founders' personal</th></tr></thead>
      <tbody>${plRows.map((r) => `<tr><td>${monthLabel(r.m)}</td><td class="amt">${money(r.revenue)}</td><td class="amt">${money(r.expense)}</td><td class="amt ${r.revenue - r.expense < 0 ? 'neg' : 'pos'}"><b>${money(r.revenue - r.expense)}</b></td><td class="amt">${money(r.personal)}</td></tr>`).join('')}
      <tr class="total-row"><td><b>Total</b></td><td class="amt"><b>${money(sum(plRows, (r) => r.revenue))}</b></td><td class="amt"><b>${money(sum(plRows, (r) => r.expense))}</b></td><td class="amt"><b>${money(sum(plRows, (r) => r.revenue - r.expense))}</b></td><td class="amt"><b>${money(sum(plRows, (r) => r.personal))}</b></td></tr></tbody></table></div>
    </div>
    <div class="card mt"><div class="card-head"><h3>Company-wise performance</h3></div>
      <div class="table-wrap"><table class="tbl plain"><thead><tr><th>Company</th><th class="amt">Revenue</th><th class="amt">Expenses</th><th class="amt">Profit</th><th class="amt">Margin</th><th class="amt">Share of revenue</th><th class="amt">To collect</th></tr></thead>
      <tbody>${perCo.map((x) => `<tr><td><span class="cell-main">${logoImg(x.c, 26)}<b>${esc(x.c.name)}</b></span></td><td class="amt">${money(x.revenue)}</td><td class="amt">${money(x.expense)}</td><td class="amt ${x.profit < 0 ? 'neg' : 'pos'}"><b>${money(x.profit)}</b></td><td class="amt">${x.revenue ? ((x.profit / x.revenue) * 100).toFixed(1) + '%' : '—'}</td><td class="amt">${all.revenue ? ((x.revenue / all.revenue) * 100).toFixed(1) + '%' : '—'}</td><td class="amt">${money(sum(receivables().filter((r) => r.inv.company === x.c.id), (r) => r.due))}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="grid g-2 mt">
      <div class="card"><div class="card-head"><h3>Expenses by category</h3></div><div class="chart-box" style="height:${Math.max(200, expCats.length * 30)}px"><canvas id="ec"></canvas></div></div>
      <div class="card"><div class="card-head"><h3>Revenue by source</h3></div><div class="chart-box" style="height:${Math.max(200, revCats.length * 30)}px"><canvas id="rc"></canvas></div></div>
    </div>
    <div class="card mt"><div class="card-head"><h3>Founders summary</h3></div>
      <div class="table-wrap"><table class="tbl plain"><thead><tr><th>Founder</th><th class="amt">Personal spend (FY)</th><th class="amt">Paid for company</th><th class="amt">Still owed back</th><th class="amt">Capital put in</th><th class="amt">Drawings</th></tr></thead>
      <tbody>${people.map((p) => {
        const tx = store.all('transactions').filter((t) => t.date >= from && t.date <= to);
        return `<tr><td><b>${esc(p.name)}</b></td><td class="amt">${money(sum(tx.filter((t) => isPersonal(t) && t.person === p.id), (t) => t.amount))}</td>
          <td class="amt">${money(sum(tx.filter((t) => t.type === 'expense' && t.scope !== 'personal' && t.paidBy === p.id), (t) => t.amount))}</td>
          <td class="amt">${money(founderDues(p.id))}</td>
          <td class="amt">${money(sum(tx.filter((t) => t.category === 'Capital Introduced' && t.person === p.id), (t) => t.amount))}</td>
          <td class="amt">${money(sum(tx.filter((t) => t.category === 'Founder Drawings' && t.person === p.id), (t) => t.amount))}</td></tr>`;
      }).join('')}</tbody></table></div>
    </div>`;

  barChart($('#pl', view), months.map(monthLabel), [
    { label: 'Revenue', data: g.rows.map((r) => r.revenue), color: '#1f7bff' },
    { label: 'Expenses', data: g.rows.map((r) => r.expense), color: '#ff8a5c' },
    { label: 'Profit', data: g.rows.map((r) => r.revenue - r.expense), color: '#22d68a' },
  ]);
  barChart($('#ec', view), expCats.map((c) => c[0]), [{ label: 'Spent', data: expCats.map((c) => c[1]), color: PALETTE[5] }], { horizontal: true });
  barChart($('#rc', view), revCats.map((c) => c[0]), [{ label: 'Revenue', data: revCats.map((c) => c[1]), color: PALETTE[2] }], { horizontal: true });

  $('#pr', view).onclick = () => window.print();
  $('#xall', view).onclick = () => exportEverything();
  $('#xpl', view).onclick = () => exportSheets(`GX Report FY ${fy}`, {
    'Monthly P&L': pl,
    'Company-wise': perCo.map((x) => ({ Company: x.c.name, Revenue: x.revenue, Expenses: x.expense, Profit: x.profit, 'Margin %': x.revenue ? +((x.profit / x.revenue) * 100).toFixed(1) : 0 })),
    'Expense categories': expCats.map(([k, v]) => ({ Category: k, Amount: v })),
    'Revenue sources': revCats.map(([k, v]) => ({ Source: k, Amount: v })),
    Founders: rows.founders(),
    Transactions: rows.transactions(all.tx),
  });
  return { title: 'Reports', sub: `Profit & loss, company-wise and founders · FY ${fy}` };
}
