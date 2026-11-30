// Helpers shared by several pages.
import { store } from '../store.js';
import { icon, table, statusBadge, logoImg, avatar, paintIcons } from '../ui.js';
import { esc, money, fmtDate, fyRange } from '../util.js';
import { txForm, deleteRecord } from '../forms.js';

export const name = (c, id) => store.get(c, id)?.name || '';

export function signedAmount(t) {
  const cls = t.type === 'income' ? 'pos' : t.type === 'expense' ? 'neg' : '';
  const sign = t.type === 'income' ? '+ ' : t.type === 'expense' ? '− ' : '';
  return `<b class="${cls}">${sign}${money(t.amount)}</b>`;
}

export function txWho(t) {
  if (t.scope === 'personal') {
    const p = store.get('people', t.person);
    return `<span class="cell-main">${avatar(p, 26)}<span>${esc(p?.name || 'Founder')}<small>Personal</small></span></span>`;
  }
  if (t.type === 'transfer') return `<span class="cell-main"><span class="r-ic" style="width:26px;height:26px">${icon('arrow-left-right')}</span><span>Transfer</span></span>`;
  const co = store.get('companies', t.company);
  return `<span class="cell-main">${logoImg(co, 26)}<span>${esc(co?.name || '—')}</span></span>`;
}

/** Transaction table with edit/delete actions. */
export function txTable(list, { compact = false, empty = 'No transactions yet.' } = {}) {
  if (compact) {
    const who = (t) => (t.scope === 'personal' ? name('people', t.person) : t.type === 'transfer' ? 'Transfer' : name('companies', t.company));
    return table([
      { label: 'Date', html: (t) => `<span class="nowrap">${fmtDate(t.date)}</span>`, mobile: 'sub' },
      { label: 'Description', html: (t) => `<span class="cell-main">${t.scope === 'personal' ? avatar(store.get('people', t.person), 28) : t.type === 'transfer' ? `<span class="r-ic" style="width:28px;height:28px">${icon('arrow-left-right')}</span>` : logoImg(store.get('companies', t.company), 28)}
        <span style="min-width:0"><b>${esc(t.description || t.category || '—')}</b><small>${esc(who(t))}${t.category && t.type !== 'transfer' ? ' · ' + esc(t.category) : ''}</small></span></span>`, mobile: 'title' },
      { label: 'Type', html: (t) => statusBadge(t.type), mobile: 'hide' },
      { label: 'Amount', html: signedAmount, cls: 'amt', mobile: 'amount' },
    ], list, { empty, emptyIcon: 'receipt', rowAttr: (t) => `data-tx="${esc(t.id)}"` });
  }
  const cols = [
    { label: 'Date', html: (t) => `<span class="nowrap">${fmtDate(t.date)}</span>`, mobile: 'sub' },
    { label: compact ? 'Company' : 'Company / Founder', html: txWho, mobile: 'meta' },
    { label: 'Description', html: (t) => {
      const extra = [];
      if (t.paidBy && t.paidBy !== 'company' && t.scope !== 'personal') extra.push(`paid by ${esc(name('people', t.paidBy))}${t.reimbursed ? ' · repaid' : ' · to repay'}`);
      if (t.type === 'transfer') extra.push(`${esc(name('accounts', t.account))} → ${esc(name('accounts', t.toAccount))}`);
      return `<b>${esc(t.description || t.category || '—')}</b>${t.receiptUrl ? ` <a href="${esc(t.receiptUrl)}" target="_blank" rel="noopener" title="Receipt">${icon('paperclip', 'tiny')}</a>` : ''}`
        + `<small class="muted" style="display:block">${esc(t.category || '')}${extra.length ? ' · ' + extra.join(' · ') : ''}</small>`;
    }, mobile: 'title' },
    ...(compact ? [] : [{ label: 'Mode', html: (t) => esc(t.mode || ''), mobile: 'hide' }]),
    { label: 'Type', html: (t) => statusBadge(t.type), mobile: 'hide' },
    { label: 'Amount', html: signedAmount, cls: 'amt', mobile: 'amount' },
    ...(compact ? [] : [{ label: '', cls: 'actions', mobile: 'hide', html: (t) => `<span class="btn-row" style="justify-content:flex-end">
      <button class="icon-btn sm" data-edit="${esc(t.id)}" aria-label="Edit">${icon('pencil')}</button>
      <button class="icon-btn sm" data-del="${esc(t.id)}" aria-label="Delete">${icon('trash-2')}</button></span>` }]),
  ];
  return table(cols, list, { empty, emptyIcon: 'receipt', rowAttr: (t) => `data-tx="${esc(t.id)}"` });
}

/** Wire edit/delete + tap-to-edit on a container holding txTable output. */
export function wireTx(root) {
  root.addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (e.target.closest('a')) return;
    if (del) { const t = store.get('transactions', del.dataset.del); if (t) await deleteRecord('transactions', t.id, `"${t.description || t.category}" (${money(t.amount)})`); return; }
    const id = ed?.dataset.edit || e.target.closest('tr[data-tx]')?.dataset.tx;
    if (id) { const t = store.get('transactions', id); if (t) await txForm(t); }
  });
}

/** Filter bar state for transaction lists. */
export function periodOptions(fy) {
  const r = fyRange(fy);
  return `<option value="fy">FY ${esc(fy)}</option><option value="month">This month</option><option value="last-month">Last month</option>
    <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="all">All time</option><option value="custom">Custom…</option>`
    .replace(/data-from/g, r.from);
}
export function periodRange(kind, fy, from, to) {
  const d = new Date();
  const iso = (x) => x.toISOString().slice(0, 10);
  const local = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  switch (kind) {
    case 'month': return { from: local(new Date(d.getFullYear(), d.getMonth(), 1)), to: local(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
    case 'last-month': return { from: local(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: local(new Date(d.getFullYear(), d.getMonth(), 0)) };
    case '7': case '30': { const s = new Date(); s.setDate(s.getDate() - Number(kind) + 1); return { from: local(s), to: local(d) }; }
    case 'all': return { from: '', to: '' };
    case 'custom': return { from: from || '', to: to || '' };
    default: return fyRange(fy);
  }
  void iso;
}

export function kpi({ ic, label, value, sub = '', delta = null, deltaGood = true, color = 'var(--blue-2)', spark = null, sparkColor }) {
  const id = spark ? 'sp' + Math.random().toString(36).slice(2, 8) : '';
  const up = delta !== null && delta >= 0;
  const good = up === deltaGood;
  return {
    html: `<div class="card kpi">
      <span class="k-ic" style="color:${color};background:color-mix(in srgb, ${color} 14%, transparent)">${icon(ic)}</span>
      <div class="k-body">
        <div class="k-label">${esc(label)}</div>
        ${sub ? `<div class="k-sub">${esc(sub)}</div>` : ''}
        <div class="k-val">${value}</div>
        ${delta !== null ? `<div class="k-delta" style="color:${good ? 'var(--green)' : 'var(--red)'}">${up ? '↑' : '↓'} ${Math.abs(delta).toFixed(1)}% <span class="muted" style="font-weight:400">vs last FY</span></div>` : ''}
      </div>
      ${spark ? `<canvas class="spark" id="${id}" width="92" height="34"></canvas>` : ''}
    </div>`,
    spark: spark ? { id, data: spark, color: sparkColor || color } : null,
  };
}

export { paintIcons };
