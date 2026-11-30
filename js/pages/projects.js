import { store, projectReceived, projectSpent, invoiceTotals, invoicePaid, invoiceStatus } from '../store.js';
import { icon, $, $$, paintIcons, table, statusBadge, logoImg, avatar } from '../ui.js';
import { esc, money, sum, fmtDate, num, today, daysBetween, debounce } from '../util.js';
import { projectForm, clientForm, txForm, deleteRecord } from '../forms.js';
import { exportSheets, rows } from '../export.js';
import { txTable, wireTx } from './shared.js';

const STATUSES = [['lead', 'Leads'], ['active', 'Active'], ['on-hold', 'On hold'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];
const pst = { company: '', status: '', q: '', view: 'board' };

export function projectsList(view) {
  view.innerHTML = `
    <div class="toolbar">
      <input type="search" id="q" placeholder="Search projects…" value="${esc(pst.q)}">
      <select id="company"><option value="">All companies</option>${store.all('companies').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
      <div class="chips" id="mode"><button class="chip ${pst.view === 'board' ? 'on' : ''}" data-v="board">${icon('columns-3')} Board</button><button class="chip ${pst.view === 'list' ? 'on' : ''}" data-v="list">${icon('list')} List</button></div>
      <span class="spacer"></span>
      <button class="btn" id="xls">${icon('file-spreadsheet')} Excel</button>
      <button class="btn primary" id="add">${icon('plus')} New project</button>
    </div>
    <div id="body"></div>`;
  $('#company', view).value = pst.company;
  const list = () => store.all('projects').filter((p) => (!pst.company || p.company === pst.company)
    && (!pst.q || [p.name, p.type, p.notes, store.get('clients', p.client)?.name].join(' ').toLowerCase().includes(pst.q.toLowerCase())));
  const card = (p) => {
    const rec = projectReceived(p.id), val = num(p.value), pc = val ? Math.min(100, (rec / val) * 100) : 0;
    const co = store.get('companies', p.company);
    const late = p.dueDate && p.dueDate < today() && p.status === 'active';
    return `<a class="card co-card proj" href="#/project/${esc(p.id)}" style="padding:14px">
      <div class="co-top">${logoImg(co, 28)}<div style="min-width:0"><h4 style="font-size:14.5px">${esc(p.name)}</h4><small>${esc(store.get('clients', p.client)?.name || p.type || '')}</small></div></div>
      <div style="display:flex;justify-content:space-between;font-size:12.5px"><span class="muted">${money(rec)} of ${money(val)}</span><b>${pc.toFixed(0)}%</b></div>
      <div class="progress"><span style="width:${pc}%"></span></div>
      ${p.dueDate ? `<small class="${late ? 'neg' : 'muted'}">${icon('calendar', 'tiny')} ${late ? 'Overdue · ' : ''}${fmtDate(p.dueDate)}</small>` : ''}
    </a>`;
  };
  const draw = () => {
    const l = list();
    if (pst.view === 'board') {
      $('#body', view).innerHTML = `<div class="board">${STATUSES.map(([k, label]) => {
        const items = l.filter((p) => (p.status || 'active') === k);
        return `<div class="board-col"><div class="board-head">${statusBadge(k)}<span class="muted">${items.length} · ${money(sum(items, (p) => p.value))}</span></div>${items.map(card).join('') || '<p class="muted tiny" style="padding:8px">Nothing here</p>'}</div>`;
      }).join('')}</div>`;
    } else {
      $('#body', view).innerHTML = `<div class="card">${table([
        { label: 'Project', html: (p) => `<span class="cell-main">${logoImg(store.get('companies', p.company), 28)}<span><b>${esc(p.name)}</b><small>${esc(store.get('clients', p.client)?.name || '')}</small></span></span>`, mobile: 'title' },
        { label: 'Status', html: (p) => statusBadge(p.status), mobile: 'badge' },
        { label: 'Value', html: (p) => money(p.value), cls: 'amt', mobile: 'amount' },
        { label: 'Received', html: (p) => money(projectReceived(p.id)), cls: 'amt', mobile: 'meta' },
        { label: 'Spent', html: (p) => money(projectSpent(p.id)), cls: 'amt', mobile: 'meta' },
        { label: 'Deadline', html: (p) => fmtDate(p.dueDate), mobile: 'meta' },
      ], l, { empty: 'No projects yet.', emptyIcon: 'kanban-square', rowAttr: (p) => `data-href="#/project/${esc(p.id)}"` })}</div>`;
      $$('tr[data-href]', view).forEach((tr) => tr.onclick = () => { location.hash = tr.dataset.href; });
    }
    paintIcons($('#body', view));
  };
  $('#q', view).addEventListener('input', debounce((e) => { pst.q = e.target.value; draw(); }, 200));
  $('#company', view).onchange = (e) => { pst.company = e.target.value; draw(); };
  $('#mode', view).onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; pst.view = b.dataset.v; $$('#mode .chip', view).forEach((x) => x.classList.toggle('on', x === b)); draw(); };
  $('#add', view).onclick = () => projectForm(null, pst.company ? { company: pst.company } : {});
  $('#xls', view).onclick = () => exportSheets('Projects', { Projects: rows.projects(list()) });
  draw();
  return { title: 'Projects', sub: 'Track project value, payments received and spend' };
}

export function projectDetail(view, { id }) {
  const p = store.get('projects', id);
  if (!p) { view.innerHTML = '<div class="card empty"><p>Project not found.</p><a class="btn" href="#/projects">Back</a></div>'; return { title: 'Project' }; }
  const co = store.get('companies', p.company);
  const cl = store.get('clients', p.client);
  const rec = projectReceived(p.id), spent = projectSpent(p.id), val = num(p.value);
  const txs = store.all('transactions').filter((t) => t.project === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const invs = store.all('invoices').filter((i) => i.project === p.id);
  const left = p.dueDate ? daysBetween(today(), p.dueDate) : null;
  view.innerHTML = `
    <div class="card hero">
      ${logoImg(co, 60)}
      <div class="grow"><h2>${esc(p.name)}</h2><p class="muted">${esc(co?.name || '')}${cl ? ' · ' + esc(cl.name) : ''}${p.type ? ' · ' + esc(p.type) : ''}</p>
        <p style="margin-top:6px">${statusBadge(p.status)} ${left !== null && p.status === 'active' ? `<span class="badge ${left < 0 ? 'b-red' : 'b-neutral'}">${left < 0 ? `${-left} days late` : `${left} days left`}</span>` : ''}</p></div>
      <div class="btn-row">
        <button class="btn primary" data-a="pay">${icon('plus')} Payment received</button>
        <button class="btn" data-a="exp">${icon('minus-circle')} Project expense</button>
        <a class="btn" href="#/invoice/new?project=${esc(p.id)}">${icon('file-plus')} Invoice</a>
        <button class="icon-btn" data-a="edit" aria-label="Edit">${icon('pencil')}</button>
        <button class="icon-btn" data-a="del" aria-label="Delete">${icon('trash-2')}</button>
      </div>
    </div>
    <div class="grid g-4 mt">
      ${[['Project value', money(val), 'briefcase', '#3b8dff'], ['Received', money(rec), 'check-circle-2', '#22d68a'], ['Balance to collect', money(Math.max(0, val - rec)), 'hourglass', '#ffb547'], ['Profit so far', money(rec - spent), 'trending-up', rec - spent < 0 ? '#ff5a6e' : '#19d3e6']]
        .map(([l, v, ic, c]) => `<div class="card kpi" style="min-height:0"><span class="k-ic" style="color:${c};background:color-mix(in srgb, ${c} 14%, transparent)">${icon(ic)}</span><div class="k-body"><div class="k-label">${l}</div><div class="k-val" style="font-size:20px">${v}</div></div></div>`).join('')}
    </div>
    <div class="card mt"><div class="card-head"><h3>Payment progress</h3><b>${val ? ((rec / val) * 100).toFixed(0) : 0}%</b></div><div class="progress" style="height:12px"><span style="width:${val ? Math.min(100, (rec / val) * 100) : 0}%"></span></div>
      ${p.notes ? `<p class="muted mt">${esc(p.notes)}</p>` : ''}
      <p class="tiny muted mt">Started ${fmtDate(p.startDate) || '—'} · Deadline ${fmtDate(p.dueDate) || '—'}${p.owner ? ' · Handled by ' + esc(store.get('people', p.owner)?.name || '') : ''}</p></div>
    <div class="grid g-2-1 mt">
      <div class="card"><div class="card-head"><h3>Money in & out</h3></div><div id="tx">${txTable(txs, { empty: 'Payments and expenses linked to this project appear here.' })}</div></div>
      <div class="card"><div class="card-head"><h3>Invoices</h3></div>
        ${invs.length ? `<div class="rows">${invs.map((i) => `<a class="row link" href="#/invoice/${esc(i.id)}"><span class="r-ic">${icon('file-text')}</span><span class="grow"><b>${esc(i.number)}</b><small>${fmtDate(i.date)} · paid ${money(invoicePaid(i.id))}</small></span>${statusBadge(invoiceStatus(i))}<b style="margin-left:8px">${money(invoiceTotals(i).total)}</b></a>`).join('')}</div>` : '<p class="muted">No invoices yet.</p>'}
      </div>
    </div>`;
  wireTx($('#tx', view));
  view.querySelector('.hero').addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'pay') txForm(null, { type: 'income', company: p.company, project: p.id, category: 'Project Payment', description: `Payment — ${p.name}`, amount: Math.max(0, val - rec) || '' });
    if (a === 'exp') txForm(null, { type: 'expense', scope: 'company', company: p.company, project: p.id, description: `${p.name} — ` });
    if (a === 'edit') projectForm(p);
    if (a === 'del' && await deleteRecord('projects', p.id, `project "${p.name}"`)) location.hash = '#/projects';
  });
  return { title: p.name, sub: 'Project' };
}

// ====================================================================== clients
const cst = { q: '', company: '' };
export function clientsList(view) {
  view.innerHTML = `
    <div class="toolbar">
      <input type="search" id="q" placeholder="Search name, phone, city…" value="${esc(cst.q)}">
      <select id="company"><option value="">All companies</option>${store.all('companies').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
      <span class="spacer"></span>
      <button class="btn" id="xls">${icon('file-spreadsheet')} Excel</button>
      <button class="btn primary" id="add">${icon('user-plus')} New client</button>
    </div>
    <div class="card" id="body"></div>`;
  $('#company', view).value = cst.company;
  const billed = (c) => sum(store.all('invoices').filter((i) => i.clientId === c.id && i.docType === 'invoice'), (i) => invoiceTotals(i).total);
  const list = () => store.all('clients').filter((c) => (!cst.company || c.company === cst.company)
    && (!cst.q || [c.name, c.phone, c.email, c.city].join(' ').toLowerCase().includes(cst.q.toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name));
  const draw = () => {
    $('#body', view).innerHTML = table([
      { label: 'Client', html: (c) => `<span class="cell-main">${avatar({ name: c.name, color: store.get('companies', c.company)?.color }, 32)}<span><b>${esc(c.name)}</b><small>${esc(c.contactPerson || '')}</small></span></span>`, mobile: 'title' },
      { label: 'Phone', html: (c) => (c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ''), mobile: 'sub' },
      { label: 'Company', html: (c) => esc(store.get('companies', c.company)?.name || ''), mobile: 'meta' },
      { label: 'City', html: (c) => esc(c.city || ''), mobile: 'meta' },
      { label: 'Billed', html: (c) => money(billed(c)), cls: 'amt', mobile: 'amount' },
    ], list(), { empty: 'No clients yet.', emptyIcon: 'contact', rowAttr: (c) => `data-href="#/client/${esc(c.id)}"` });
    $$('tr[data-href]', view).forEach((tr) => tr.onclick = (e) => { if (!e.target.closest('a')) location.hash = tr.dataset.href; });
    paintIcons(view);
  };
  $('#q', view).addEventListener('input', debounce((e) => { cst.q = e.target.value; draw(); }, 200));
  $('#company', view).onchange = (e) => { cst.company = e.target.value; draw(); };
  $('#add', view).onclick = () => clientForm(null, cst.company ? { company: cst.company } : {});
  $('#xls', view).onclick = () => exportSheets('Clients', { Clients: rows.clients(list()) });
  draw();
  return { title: 'Clients', sub: 'Everyone you bill, across all companies' };
}

export function clientDetail(view, { id }) {
  const c = store.get('clients', id);
  if (!c) { view.innerHTML = '<div class="card empty"><p>Client not found.</p><a class="btn" href="#/clients">Back</a></div>'; return { title: 'Client' }; }
  const invs = store.all('invoices').filter((i) => i.clientId === c.id || (!i.clientId && i.client?.name === c.name));
  const projects = store.all('projects').filter((p) => p.client === c.id);
  const billed = sum(invs.filter((i) => i.docType === 'invoice'), (i) => invoiceTotals(i).total);
  const paid = sum(invs.filter((i) => i.docType === 'invoice'), (i) => invoicePaid(i.id));
  const wa = String(c.phone || '').replace(/\D/g, '');
  view.innerHTML = `
    <div class="card hero">
      ${avatar({ name: c.name, color: store.get('companies', c.company)?.color }, 60)}
      <div class="grow"><h2>${esc(c.name)}</h2><p class="muted">${[c.contactPerson, c.phone, c.email, c.city].filter(Boolean).map(esc).join(' · ')}</p>
        ${c.address ? `<p class="tiny muted">${esc(c.address)}</p>` : ''}</div>
      <div class="btn-row">
        ${wa ? `<a class="btn" href="https://wa.me/${wa.length === 10 ? '91' + wa : wa}" target="_blank" rel="noopener">${icon('message-circle')} WhatsApp</a>` : ''}
        <a class="btn primary" href="#/invoice/new?company=${esc(c.company || 'garudawnx')}">${icon('file-plus')} Invoice</a>
        <button class="icon-btn" id="edit" aria-label="Edit">${icon('pencil')}</button>
        <button class="icon-btn" id="del" aria-label="Delete">${icon('trash-2')}</button>
      </div>
    </div>
    <div class="grid g-4 mt">${[['Billed', money(billed)], ['Paid', money(paid)], ['Outstanding', money(billed - paid)], ['Projects', projects.length]].map(([l, v]) => `<div class="card"><small class="muted">${l}</small><div style="font-size:20px;font-weight:800">${v}</div></div>`).join('')}</div>
    <div class="grid g-2 mt">
      <div class="card"><div class="card-head"><h3>Invoices</h3></div>${invs.length ? `<div class="rows">${invs.map((i) => `<a class="row link" href="#/invoice/${esc(i.id)}"><span class="r-ic">${icon('file-text')}</span><span class="grow"><b>${esc(i.number)}</b><small>${fmtDate(i.date)}</small></span>${statusBadge(invoiceStatus(i))}<b style="margin-left:8px">${money(invoiceTotals(i).total)}</b></a>`).join('')}</div>` : '<p class="muted">No invoices yet.</p>'}</div>
      <div class="card"><div class="card-head"><h3>Projects</h3><button class="btn sm" id="np">${icon('plus')} New</button></div>${projects.length ? `<div class="rows">${projects.map((p) => `<a class="row link" href="#/project/${esc(p.id)}"><span class="r-ic">${icon('kanban-square')}</span><span class="grow"><b>${esc(p.name)}</b><small>${money(projectReceived(p.id))} of ${money(p.value)}</small></span>${statusBadge(p.status)}</a>`).join('')}</div>` : '<p class="muted">No projects yet.</p>'}
        ${c.notes ? `<p class="muted mt">${esc(c.notes)}</p>` : ''}</div>
    </div>`;
  $('#edit', view).onclick = () => clientForm(c);
  $('#del', view).onclick = async () => { if (await deleteRecord('clients', c.id, `client "${c.name}"`)) location.hash = '#/clients'; };
  $('#np', view).onclick = () => projectForm(null, { client: c.id, company: c.company });
  return { title: c.name, sub: 'Client' };
}
