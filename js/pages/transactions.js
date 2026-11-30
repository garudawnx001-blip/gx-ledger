import { store } from '../store.js';
import { icon, $, paintIcons, toast } from '../ui.js';
import { esc, money, sum, inRange, debounce } from '../util.js';
import { txForm } from '../forms.js';
import { exportSheets, rows, importTransactions } from '../export.js';
import { isRevenue, isCompanyExpense, isPersonal } from '../analytics.js';
import { txTable, wireTx, periodOptions, periodRange } from './shared.js';

const state = { q: '', period: 'fy', type: '', scope: '', company: '', person: '', category: '', from: '', to: '', limit: 100 };

export default function transactions(view, { query }) {
  if (query.q !== undefined) state.q = query.q;
  if (query.company) state.company = query.company;
  if (query.type) state.type = query.type;
  const fy = store.conf.fy;
  const cats = [...new Set(store.all('categories').map((c) => c.name))].sort();

  view.innerHTML = `
    <div class="toolbar">
      <input type="search" id="q" placeholder="Search description, category, notes, amount…" value="${esc(state.q)}">
      <select id="period">${periodOptions(fy)}</select>
      <input type="date" id="from" value="${esc(state.from)}" hidden aria-label="From">
      <input type="date" id="to" value="${esc(state.to)}" hidden aria-label="To">
      <select id="type"><option value="">All types</option><option value="income">Revenue</option><option value="expense">Expenses</option><option value="transfer">Transfers</option></select>
      <select id="scope"><option value="">Company + personal</option><option value="company">Company only</option><option value="personal">Founders' personal</option></select>
      <select id="company"><option value="">All companies</option>${store.all('companies').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
      <select id="person"><option value="">All founders</option>${store.all('people').map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>
      <select id="category"><option value="">All categories</option>${cats.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
      <span class="spacer"></span>
      <button class="btn" id="imp">${icon('upload')} Import</button>
      <button class="btn" id="xls">${icon('file-spreadsheet')} Excel</button>
      <button class="btn primary" id="add">${icon('plus')} Add</button>
      <input type="file" id="impFile" accept=".xlsx,.xls,.csv" hidden>
    </div>
    <div class="grid g-4" id="sums"></div>
    <div class="card mt" id="list"></div>`;

  for (const k of ['period', 'type', 'scope', 'company', 'person', 'category']) $('#' + k, view).value = state[k];

  const filtered = () => {
    const { from, to } = periodRange(state.period, fy, state.from, state.to);
    const q = state.q.toLowerCase();
    const nm = (c, id) => store.get(c, id)?.name || '';
    return store.all('transactions').filter((t) => inRange(t.date, from, to)
      && (!state.type || t.type === state.type)
      && (!state.scope || (state.scope === 'personal' ? t.scope === 'personal' : t.scope !== 'personal'))
      && (!state.company || t.company === state.company)
      && (!state.person || t.person === state.person || t.paidBy === state.person)
      && (!state.category || t.category === state.category)
      && (!q || [t.description, t.category, t.notes, t.mode, String(t.amount), nm('companies', t.company), nm('people', t.person), nm('projects', t.project)].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
  };

  const draw = () => {
    $('#from', view).hidden = $('#to', view).hidden = state.period !== 'custom';
    const list = filtered();
    const rev = sum(list.filter(isRevenue), (t) => t.amount);
    const exp = sum(list.filter(isCompanyExpense), (t) => t.amount);
    const per = sum(list.filter(isPersonal), (t) => t.amount);
    $('#sums', view).innerHTML = [
      ['arrow-down-left', 'Revenue', money(rev), 'var(--green)'],
      ['arrow-up-right', 'Company expenses', money(exp), 'var(--red)'],
      ['user', 'Founders\' personal', money(per), 'var(--amber)'],
      ['scale', 'Net (revenue − company exp.)', money(rev - exp), 'var(--blue-2)'],
    ].map(([ic, l, v, c]) => `<div class="card kpi" style="min-height:0"><span class="k-ic" style="color:${c};background:color-mix(in srgb, ${c} 14%, transparent)">${icon(ic)}</span><div class="k-body"><div class="k-label">${l}</div><div class="k-val" style="font-size:20px">${v}</div></div></div>`).join('');
    const shown = list.slice(0, state.limit);
    $('#list', view).innerHTML = `<div class="card-head"><h3>${list.length} transaction(s)</h3></div>${txTable(shown, { empty: 'No transactions match these filters.' })}
      ${list.length > shown.length ? `<div style="text-align:center;margin-top:14px"><button class="btn" id="more">Show more (${list.length - shown.length} left)</button></div>` : ''}`;
    $('#more', view)?.addEventListener('click', () => { state.limit += 200; draw(); });
    paintIcons(view);
  };

  view.addEventListener('change', (e) => {
    const id = e.target.id;
    if (id in state) { state[id] = e.target.value; state.limit = 100; draw(); }
  });
  $('#q', view).addEventListener('input', debounce((e) => { state.q = e.target.value; state.limit = 100; draw(); }, 200));
  $('#add', view).onclick = () => txForm(null, state.scope === 'personal' ? { type: 'expense', scope: 'personal', person: state.person || store.conf.user } : state.company ? { company: state.company } : {});
  $('#xls', view).onclick = () => exportSheets('Transactions', { Transactions: rows.transactions(filtered()) });
  $('#imp', view).onclick = () => $('#impFile', view).click();
  $('#impFile', view).onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { const n = await importTransactions(f); toast(`Imported ${n} transaction(s)`); }
    catch (err) { toast('Import failed: ' + err.message, 'error'); }
    e.target.value = '';
  };
  wireTx($('#list', view));
  draw();
  return { title: 'Transactions', sub: 'Every rupee in and out — company and founders' };
}
