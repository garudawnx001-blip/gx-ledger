import { store, invoiceTotals, invoicePaid, invoiceStatus, projectReceived, accountBalance } from '../store.js';
import { icon, logoImg, $, paintIcons, table, statusBadge, formModal, toast } from '../ui.js';
import { esc, money, moneyShort, sum, fyRange, today, monthLabel, fmtDate, fileToDataUrl, num } from '../util.js';
import { txForm, projectForm, clientForm } from '../forms.js';
import { totals, monthly, monthsSoFar, byCategory, isRevenue, isCompanyExpense, receivables, prevFy, pctChange } from '../analytics.js';
import { lineChart, donut, barChart, sparkline, PALETTE } from '../charts.js';
import { exportSheets, rows } from '../export.js';
import { TEMPLATES } from '../invoice.js';
import { txTable, wireTx, kpi } from './shared.js';

function span(fy) {
  const { from, to } = fyRange(fy);
  const t = today();
  return { from, to: t >= from && t <= to ? t : to };
}

export function companiesList(view) {
  const fy = store.conf.fy;
  const { from, to } = span(fy);
  const cos = store.all('companies');
  const ms = monthsSoFar(fy);
  view.innerHTML = `
    <div class="toolbar"><span class="spacer"></span><button class="btn primary" id="add">${icon('plus')} Add company / brand</button></div>
    <div class="grid g-2">${cos.map((c) => {
      const t = totals({ from, to, company: c.id });
      const recv = sum(receivables().filter((r) => r.inv.company === c.id), (r) => r.due);
      const proj = store.all('projects').filter((p) => p.company === c.id && p.status === 'active').length;
      return `<a class="card co-card" href="#/company/${esc(c.id)}" style="border-top:3px solid ${esc(c.color || '#1f7bff')}">
        <div class="co-top">${logoImg(c, 56)}<div><h4>${esc(c.name)} ${c.kind === 'parent' ? '<span class="badge b-amber">Parent</span>' : '<span class="badge b-neutral">Sub</span>'} ${c.active === false ? '<span class="badge b-red">Inactive</span>' : ''}</h4><small>${esc(c.tagline || '')}</small></div><span class="chev">${icon('chevron-right')}</span></div>
        <div class="co-nums">
          <div><b>${moneyShort(t.revenue)}</b><small>Revenue</small></div>
          <div><b>${moneyShort(t.expense)}</b><small>Expenses</small></div>
          <div><b class="${t.profit < 0 ? 'neg' : 'pos'}">${moneyShort(t.profit)}</b><small>Profit</small></div>
          <div><b>${moneyShort(recv)}</b><small>To collect</small></div>
          <div><b>${proj}</b><small>Active projects</small></div>
        </div>
        <canvas data-sp="${esc(c.id)}" width="560" height="44" style="width:100%;height:44px"></canvas>
      </a>`;
    }).join('')}</div>`;
  view.querySelectorAll('[data-sp]').forEach((cv) => {
    const m = monthly(fy, { company: cv.dataset.sp });
    const d = ms.map((k) => m.rows[m.months.indexOf(k)].revenue);
    cv.width = cv.clientWidth || 560;
    sparkline(cv, d.length > 1 ? d : [0, ...d], store.get('companies', cv.dataset.sp)?.color);
  });
  $('#add', view).onclick = () => companyForm();
  return { title: 'Companies', sub: 'GarudawnX and its sub-companies' };
}

export function companyDetail(view, { id, query }) {
  const c = store.get('companies', id);
  if (!c) { view.innerHTML = '<div class="card empty"><p>Company not found.</p><a class="btn" href="#/companies">Back</a></div>'; return { title: 'Company' }; }
  const fy = store.conf.fy;
  const { from, to } = span(fy);
  const t = totals({ from, to, company: c.id });
  const pf = fyRange(prevFy(fy));
  const isCur = today() >= fyRange(fy).from && today() <= fyRange(fy).to;
  const prev = totals({ from: pf.from, to: isCur ? String(parseInt(today().slice(0, 4), 10) - 1) + today().slice(4) : pf.to, company: c.id });
  const recv = receivables().filter((r) => r.inv.company === c.id);
  const invs = store.all('invoices').filter((i) => i.company === c.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const projects = store.all('projects').filter((p) => p.company === c.id);
  const clients = store.all('clients').filter((x) => x.company === c.id);
  const txs = store.all('transactions').filter((x) => x.company === c.id && x.scope !== 'personal').sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
  const accs = store.all('accounts').filter((a) => a.company === c.id);
  const ms = monthsSoFar(fy);
  const mo = monthly(fy, { company: c.id });
  const rev = ms.map((k) => mo.rows[mo.months.indexOf(k)].revenue);
  const exp = ms.map((k) => mo.rows[mo.months.indexOf(k)].expense);
  const margin = t.revenue ? (t.profit / t.revenue) * 100 : 0;
  const accent = c.color || '#1f7bff';
  const parent = store.get('companies', 'garudawnx');
  const tab = query.tab || 'overview';

  const k = [
    kpi({ ic: 'coins', label: 'Revenue', value: money(t.revenue), delta: pctChange(t.revenue, prev.revenue), spark: rev, color: accent }),
    kpi({ ic: 'receipt-text', label: 'Expenses', value: money(t.expense), delta: pctChange(t.expense, prev.expense), deltaGood: false, spark: exp, color: '#ff8a5c' }),
    kpi({ ic: 'trending-up', label: 'Net Profit', sub: `${margin.toFixed(1)}% margin`, value: `<span class="${t.profit < 0 ? 'neg' : ''}">${money(t.profit)}</span>`, color: '#22d68a' }),
    kpi({ ic: 'wallet', label: 'To Collect', sub: `${recv.length} unpaid invoice(s)`, value: money(sum(recv, (r) => r.due)), color: '#ffb547' }),
    kpi({ ic: 'kanban-square', label: 'Projects', sub: `${projects.filter((p) => p.status === 'active').length} active · ${clients.length} clients`, value: String(projects.length), color: '#8f73ff' }),
  ];

  view.innerHTML = `
    <div class="card co-hero" style="--accent:${esc(accent)}">
      <div class="co-hero-bg"></div>
      <div class="hero">
        ${logoImg(c, 84)}
        <div class="grow">
          <h2>${esc(c.name)}</h2>
          <p class="muted">${esc(c.tagline || '')}</p>
          <p class="tiny muted">${[c.phone, c.email, c.website, c.instagram ? '@' + c.instagram : ''].filter(Boolean).map(esc).join(' · ')}</p>
          ${c.kind !== 'parent' && parent ? `<p class="tiny" style="margin-top:6px;display:flex;align-items:center;gap:6px"><img src="${esc(parent.logo)}" width="18" height="18" style="border-radius:50%;background:#000"> A unit of <b style="color:var(--gold)">${esc(parent.name)}</b></p>` : ''}
        </div>
        <div class="btn-row">
          <button class="btn primary" data-q="income">${icon('plus')} Revenue</button>
          <button class="btn" data-q="expense">${icon('minus-circle')} Expense</button>
          <a class="btn" href="#/invoice/new?company=${esc(c.id)}">${icon('file-plus')} Invoice</a>
          <button class="btn" data-q="project">${icon('kanban-square')} Project</button>
          <button class="icon-btn" data-q="edit" aria-label="Edit company">${icon('pencil')}</button>
        </div>
      </div>
    </div>
    <div class="grid kpis mt">${k.map((x) => x.html).join('')}</div>
    <div class="tabs mt" id="tabs">
      ${[['overview', 'Overview'], ['transactions', `Transactions (${txs.length})`], ['invoices', `Invoices (${invs.length})`], ['projects', `Projects (${projects.length})`], ['clients', `Clients (${clients.length})`]]
        .map(([k2, l]) => `<button data-t="${k2}" class="${tab === k2 ? 'on' : ''}">${l}</button>`).join('')}
    </div>
    <div id="tabBody"></div>`;

  const body = $('#tabBody', view);
  const draw = (tb) => {
    if (tb === 'overview') {
      const cats = byCategory(t.tx.filter(isCompanyExpense)).slice(0, 6);
      const incomeCats = byCategory(t.tx.filter(isRevenue)).slice(0, 6);
      const top = topClients(c.id, from, to);
      body.innerHTML = `
        <div class="grid g-2-1">
          <div class="card"><div class="card-head"><h3>Revenue vs Expense</h3><span class="badge b-neutral">FY ${esc(fy)}</span></div><div class="chart-box"><canvas id="cLine"></canvas></div></div>
          <div class="card"><div class="card-head"><h3>Expenses by category</h3></div>
            <div class="donut-wrap"><div class="chart-box" style="width:170px;height:170px"><canvas id="cCat"></canvas><div class="donut-center"><b>${moneyShort(t.expense)}</b><small>spent</small></div></div>
            <div class="legend">${cats.map((x, i) => `<div><i style="background:${PALETTE[i]}"></i><span>${esc(x[0])}</span><b>${moneyShort(x[1])}</b></div>`).join('') || '<p class="muted">No expenses yet</p>'}</div></div></div>
        </div>
        <div class="grid g-3 mt">
          <div class="card"><div class="card-head"><h3>Recent transactions</h3><button class="btn sm" data-goto="transactions">View all</button></div><div id="recentTx">${txTable(txs.slice(0, 6), { compact: true, empty: 'No transactions yet for this company.' })}</div></div>
          <div class="card"><div class="card-head"><h3>Income streams</h3></div><div class="chart-box sm"><canvas id="cInc"></canvas></div></div>
          <div class="card"><div class="card-head"><h3>${nicheTitle(c.niche)}</h3></div>${nicheInsight(c, from, to)}</div>
        </div>
        <div class="grid g-2 mt">
          <div class="card"><div class="card-head"><h3>Top clients</h3></div>
            ${top.length ? `<div class="rows">${top.map((x) => `<div class="row"><span class="r-ic">${icon('user')}</span><span class="grow"><b>${esc(x.name)}</b><small>${x.count} payment(s)</small></span><b>${money(x.amount)}</b></div>`).join('')}</div>` : '<p class="muted">Revenue linked to clients/projects will show here.</p>'}
          </div>
          <div class="card"><div class="card-head"><h3>Unpaid invoices</h3><a class="btn sm" href="#/invoice/new?company=${esc(c.id)}">${icon('plus')} New</a></div>
            ${recv.length ? `<div class="rows">${recv.map((r) => `<a class="row link" href="#/invoice/${esc(r.inv.id)}"><span class="r-ic">${icon('file-text')}</span><span class="grow"><b>${esc(r.inv.number)} · ${esc(r.inv.client?.name || '')}</b><small>Due ${fmtDate(r.inv.dueDate)}</small></span>${statusBadge(r.status)}<b style="margin-left:10px">${money(r.due)}</b></a>`).join('')}</div>` : '<p class="muted">All invoices are paid 🎉</p>'}
            ${accs.length ? `<div class="card-head mt"><h3>Accounts</h3></div><div class="rows">${accs.map((a) => `<div class="row"><span class="r-ic">${icon(a.type === 'cash' ? 'banknote' : 'landmark')}</span><span class="grow"><b>${esc(a.name)}</b></span><b>${money(accountBalance(a.id))}</b></div>`).join('')}</div>` : ''}
          </div>
        </div>`;
      lineChart($('#cLine', view), ms.map(monthLabel), [{ label: 'Revenue', data: rev, color: accent, fill: true }, { label: 'Expenses', data: exp, color: '#8a9bc4' }]);
      donut($('#cCat', view), cats.map((x) => x[0]), cats.length ? cats.map((x) => x[1]) : [1], cats.length ? PALETTE : ['#223566']);
      barChart($('#cInc', view), incomeCats.map((x) => x[0]), [{ label: 'Revenue', data: incomeCats.map((x) => x[1]), color: accent }], { horizontal: true });
      wireTx($('#recentTx', view));
      body.querySelectorAll('[data-goto]').forEach((b) => b.onclick = () => switchTab(b.dataset.goto));
    }
    if (tb === 'transactions') {
      body.innerHTML = `<div class="card"><div class="card-head"><h3>All transactions</h3>
        <button class="btn sm" id="x">${icon('file-spreadsheet')} Excel</button></div><div id="txl">${txTable(txs, { empty: 'No transactions yet.' })}</div></div>`;
      wireTx($('#txl', view));
      $('#x', view).onclick = () => exportSheets(`${c.name} — Transactions`, { Transactions: rows.transactions(txs) });
    }
    if (tb === 'invoices') {
      body.innerHTML = `<div class="card"><div class="card-head"><h3>Invoices & quotations</h3><a class="btn sm primary" href="#/invoice/new?company=${esc(c.id)}">${icon('plus')} New</a><button class="btn sm" id="x">${icon('file-spreadsheet')} Excel</button></div>
        ${table([
          { label: 'Number', html: (i) => `<b>${esc(i.number)}</b><small class="muted" style="display:block">${esc(i.docType)}</small>`, mobile: 'title' },
          { label: 'Client', html: (i) => esc(i.client?.name || '—'), mobile: 'sub' },
          { label: 'Date', html: (i) => fmtDate(i.date), mobile: 'meta' },
          { label: 'Status', html: (i) => statusBadge(invoiceStatus(i)), mobile: 'badge' },
          { label: 'Total', html: (i) => `<b>${money(invoiceTotals(i).total)}</b>`, cls: 'amt', mobile: 'amount' },
          { label: 'Paid', html: (i) => money(invoicePaid(i.id)), cls: 'amt', mobile: 'meta' },
        ], invs, { empty: 'No invoices yet.', emptyIcon: 'file-text', rowAttr: (i) => `data-href="#/invoice/${esc(i.id)}"` })}</div>`;
      $('#x', view).onclick = () => exportSheets(`${c.name} — Invoices`, { Invoices: rows.invoices(invs) });
    }
    if (tb === 'projects') {
      body.innerHTML = `<div class="card"><div class="card-head"><h3>Projects</h3><button class="btn sm primary" id="np">${icon('plus')} New</button></div>
        ${table([
          { label: 'Project', html: (p) => `<b>${esc(p.name)}</b><small class="muted" style="display:block">${esc(store.get('clients', p.client)?.name || '')}</small>`, mobile: 'title' },
          { label: 'Status', html: (p) => statusBadge(p.status), mobile: 'badge' },
          { label: 'Value', html: (p) => money(p.value), cls: 'amt', mobile: 'amount' },
          { label: 'Received', html: (p) => { const r = projectReceived(p.id); const pc = num(p.value) ? Math.min(100, (r / num(p.value)) * 100) : 0; return `${money(r)}<div class="progress" style="margin-top:4px;min-width:90px"><span style="width:${pc}%"></span></div>`; }, mobile: 'sub' },
          { label: 'Deadline', html: (p) => fmtDate(p.dueDate), mobile: 'meta' },
        ], projects, { empty: 'No projects yet.', emptyIcon: 'kanban-square', rowAttr: (p) => `data-href="#/project/${esc(p.id)}"` })}</div>`;
      $('#np', view).onclick = () => projectForm(null, { company: c.id });
    }
    if (tb === 'clients') {
      body.innerHTML = `<div class="card"><div class="card-head"><h3>Clients</h3><button class="btn sm primary" id="nc">${icon('plus')} New</button></div>
        ${table([
          { label: 'Client', html: (x) => `<b>${esc(x.name)}</b>`, mobile: 'title' },
          { label: 'Phone', html: (x) => esc(x.phone || ''), mobile: 'sub' },
          { label: 'City', html: (x) => esc(x.city || ''), mobile: 'meta' },
          { label: 'Source', html: (x) => esc(x.source || ''), mobile: 'meta' },
        ], clients, { empty: 'No clients yet.', emptyIcon: 'contact', rowAttr: (x) => `data-href="#/client/${esc(x.id)}"` })}</div>`;
      $('#nc', view).onclick = () => clientForm(null, { company: c.id });
    }
    body.querySelectorAll('tr[data-href]').forEach((tr) => tr.onclick = () => { location.hash = tr.dataset.href; });
    paintIcons(body);
  };
  const switchTab = (tb) => {
    view.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === tb));
    history.replaceState(null, '', `#/company/${c.id}${tb === 'overview' ? '' : '?tab=' + tb}`);
    // destroy only overview charts when switching away is harmless; just redraw
    draw(tb);
  };
  $('#tabs', view).onclick = (e) => { const b = e.target.closest('button'); if (b) switchTab(b.dataset.t); };
  draw(tab);
  k.forEach((x) => x.spark && sparkline(document.getElementById(x.spark.id), x.spark.data.length > 1 ? x.spark.data : [0, ...x.spark.data], x.spark.color));

  view.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
    const q = b.dataset.q;
    if (q === 'income') txForm(null, { type: 'income', company: c.id, category: defaultIncomeCat(c.niche) });
    if (q === 'expense') txForm(null, { type: 'expense', scope: 'company', company: c.id });
    if (q === 'project') projectForm(null, { company: c.id });
    if (q === 'edit') companyForm(c);
  }));
  return { title: c.name, sub: `${c.kind === 'parent' ? 'Parent company' : 'Sub-company of GarudawnX'} · FY ${fy}` };
}

const defaultIncomeCat = (n) => ({ academy: 'Course Fees', properties: 'Brokerage / Commission', ventures: 'Venture / Partnership Share' }[n] || 'Project Payment');
const nicheTitle = (n) => ({ academy: 'Courses & students', properties: 'Property deals', ventures: 'Ventures', digital: 'Services sold' }[n] || 'Highlights');

function nicheInsight(c, from, to) {
  const invs = store.all('invoices').filter((i) => i.company === c.id && i.docType === 'invoice' && i.date >= from && i.date <= to);
  const key = { academy: 'course', properties: 'property', ventures: 'venture', digital: 'project' }[c.niche];
  const m = {};
  for (const i of invs) {
    const k = (key && i.fields?.[key]) || i.items?.[0]?.desc || 'Other';
    m[k] ||= { n: 0, amt: 0 };
    m[k].n++; m[k].amt += invoiceTotals(i).total;
  }
  const list = Object.entries(m).sort((a, b) => b[1].amt - a[1].amt).slice(0, 6);
  if (!list.length) return `<p class="muted">Create ${esc(TEMPLATES[c.niche]?.label || '').toLowerCase()} invoices to see ${nicheTitle(c.niche).toLowerCase()} here.</p>`;
  const unit = { academy: 'student invoice(s)', properties: 'deal(s)', ventures: 'invoice(s)' }[c.niche] || 'invoice(s)';
  return `<div class="rows">${list.map(([k, v]) => `<div class="row"><span class="grow"><b>${esc(k)}</b><small>${v.n} ${unit}</small></span><b>${money(v.amt)}</b></div>`).join('')}</div>`;
}

function topClients(companyId, from, to) {
  const m = {};
  for (const t of store.all('transactions')) {
    if (t.company !== companyId || !isRevenue(t) || t.date < from || t.date > to) continue;
    const inv = t.invoice && store.get('invoices', t.invoice);
    const proj = t.project && store.get('projects', t.project);
    const nm = inv?.client?.name || store.get('clients', proj?.client)?.name || t.clientName;
    if (!nm) continue;
    m[nm] ||= { name: nm, amount: 0, count: 0 };
    m[nm].amount += num(t.amount); m[nm].count++;
  }
  return Object.values(m).sort((a, b) => b.amount - a.amount).slice(0, 6);
}

// ---------------------------------------------------------------- company editor
export async function companyForm(c = null) {
  const isNew = !c;
  const v = c || { kind: 'sub', parent: 'garudawnx', niche: 'generic', color: '#1f7bff', active: true };
  const res = await formModal({
    title: isNew ? 'Add company / brand' : `Edit ${c.name}`, size: 'lg', values: v,
    fields: [
      { name: 'name', label: 'Display name', required: true },
      { name: 'legalName', label: 'Legal name (on invoices)' },
      { name: 'tagline', label: 'Tagline', span: 2 },
      { name: 'kind', label: 'Type', type: 'select', options: [{ value: 'parent', label: 'Parent company' }, { value: 'sub', label: 'Sub-company / brand' }] },
      { name: 'niche', label: 'Default invoice template', type: 'select', options: Object.entries(TEMPLATES).map(([k2, x]) => ({ value: k2, label: x.label })) },
      { name: 'prefix', label: 'Invoice number prefix', placeholder: 'GXA', help: 'e.g. GXA → GXA/2026-27/001' },
      { name: 'color', label: 'Brand colour', type: 'color' },
      { name: 'logoFile', label: 'Logo (upload to replace)', type: 'file', accept: 'image/*' },
      { name: 'signatureFile', label: 'Signature / stamp image', type: 'file', accept: 'image/*' },
      { name: 'phone', label: 'Phone' }, { name: 'email', label: 'Email', type: 'email' },
      { name: 'website', label: 'Website' }, { name: 'instagram', label: 'Instagram handle' },
      { name: 'address', label: 'Address', type: 'textarea', span: 2, rows: 2 },
      { name: 'gstin', label: 'GSTIN (leave empty if not registered)' }, { name: 'pan', label: 'PAN' },
      { name: 'bankName', label: 'Bank name' }, { name: 'accountName', label: 'Account holder name' },
      { name: 'accountNo', label: 'Account number' }, { name: 'ifsc', label: 'IFSC' },
      { name: 'branch', label: 'Branch' }, { name: 'upi', label: 'UPI ID (for QR on invoices)', placeholder: 'name@okhdfcbank' },
      { name: 'terms', label: 'Default terms on invoices', type: 'textarea', span: 2, rows: 3 },
      { name: 'active', label: 'Active', type: 'checkbox' },
    ],
  });
  if (!res) return;
  const { _files, logoFile, signatureFile, ...vals } = res;
  const rec = { ...(c || {}), ...vals };
  if (!rec.id) rec.id = (vals.name || 'company').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.random().toString(36).slice(2, 5);
  try {
    if (_files.logoFile) rec.logo = await fileToDataUrl(_files.logoFile, 240);
    if (_files.signatureFile) rec.signature = await fileToDataUrl(_files.signatureFile, 320);
  } catch { toast('Could not read the image', 'error'); }
  store.upsert('companies', rec);
  toast(isNew ? 'Company added' : 'Company updated');
}
