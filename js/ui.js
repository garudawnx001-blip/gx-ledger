// UI kit: icons, modal, drawer forms, toasts, confirm, tables.
import { esc } from './util.js';

export const icon = (name, cls = '') => `<i data-lucide="${name}" class="ic ${cls}"></i>`;
export function paintIcons(root = document) {
  if (window.lucide) window.lucide.createIcons({ attrs: { 'stroke-width': 1.8 }, nameAttr: 'data-lucide', root });
}

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------------------------------------------------------------- toast
export function toast(msg, type = 'ok', ms = 2800) {
  const root = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `${icon(type === 'error' ? 'alert-circle' : type === 'warn' ? 'alert-triangle' : 'check-circle-2')}<span>${esc(msg)}</span>`;
  root.appendChild(el);
  paintIcons(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, ms);
}

// ---------------------------------------------------------------- modal
let modalStack = 0;
export function modal({ title, body, footer = '', size = 'md', onOpen, onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `
    <div class="modal modal-${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <h3>${esc(title)}</h3>
        <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>`;
  document.body.appendChild(wrap);
  modalStack++;
  document.body.classList.add('no-scroll');
  paintIcons(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => {
    wrap.classList.remove('open');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => {
      wrap.remove();
      if (--modalStack <= 0) { modalStack = 0; document.body.classList.remove('no-scroll'); }
    }, 200);
    onClose && onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  const api = { el: wrap, close, $: (s) => wrap.querySelector(s), $$: (s) => [...wrap.querySelectorAll(s)] };
  onOpen && onOpen(api);
  const first = wrap.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea');
  if (first && window.matchMedia('(pointer:fine)').matches) setTimeout(() => first.focus(), 60);
  return api;
}

export function confirmBox(message, { okText = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title: 'Please confirm', size: 'sm',
      body: `<p class="muted">${esc(message)}</p>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(okText)}</button>`,
      onClose: () => { if (!done) resolve(false); },
    });
    m.$('[data-ok]').addEventListener('click', () => { done = true; resolve(true); m.close(); });
  });
}

// ---------------------------------------------------------------- forms
/**
 * fields: [{ name, label, type, options:[{value,label}], required, step, placeholder, span, help, value, show:(vals)=>bool }]
 */
export function formHtml(fields, values = {}) {
  return `<div class="form-grid">${fields.map((f) => fieldHtml(f, values[f.name] ?? f.value ?? '')).join('')}</div>`;
}

function fieldHtml(f, v) {
  const id = 'f_' + f.name;
  const req = f.required ? 'required' : '';
  const span = f.span === 2 ? 'span-2' : '';
  let input;
  switch (f.type) {
    case 'select':
      input = `<select id="${id}" name="${f.name}" ${req}>${(f.options || []).map((o) => {
        const ov = typeof o === 'object' ? o.value : o, ol = typeof o === 'object' ? o.label : o;
        return `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`;
      }).join('')}</select>`;
      break;
    case 'textarea':
      input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}" ${req}>${esc(v)}</textarea>`;
      break;
    case 'checkbox':
      return `<label class="check ${span}" data-field="${f.name}"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> <span>${esc(f.label)}</span></label>`;
    case 'segment':
      input = `<div class="segment" role="radiogroup">${f.options.map((o) => `
        <label><input type="radio" name="${f.name}" value="${esc(o.value)}" ${String(o.value) === String(v) ? 'checked' : ''}><span>${o.icon ? icon(o.icon) : ''}${esc(o.label)}</span></label>`).join('')}</div>`;
      break;
    case 'file':
      input = `<input id="${id}" type="file" name="${f.name}" accept="${f.accept || 'image/*,application/pdf'}">${v ? `<a class="file-link" href="${esc(v)}" target="_blank" rel="noopener">${icon('paperclip')} View current file</a>` : ''}`;
      break;
    case 'money':
      input = `<div class="money-input"><span>₹</span><input id="${id}" type="number" inputmode="decimal" step="0.01" min="${f.min ?? ''}" name="${f.name}" value="${esc(v)}" placeholder="0" ${req}></div>`;
      break;
    default:
      input = `<input id="${id}" type="${f.type || 'text'}" name="${f.name}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.list ? `list="${id}_list"` : ''} ${req}>`
        + (f.list ? `<datalist id="${id}_list">${f.list.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : '');
  }
  return `<div class="field ${span}" data-field="${f.name}">
    <label for="${id}">${esc(f.label)}${f.required ? ' <b class="req">*</b>' : ''}</label>
    ${input}
    ${f.help ? `<small class="muted">${esc(f.help)}</small>` : ''}
  </div>`;
}

export function readForm(root) {
  const out = {};
  root.querySelectorAll('input,select,textarea').forEach((el) => {
    if (!el.name || el.type === 'file') return;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else if (el.type === 'number') out[el.name] = el.value === '' ? '' : parseFloat(el.value);
    else out[el.name] = el.value.trim();
  });
  return out;
}

/** Hide/show fields based on current values (fields[].show). */
export function wireConditional(root, fields) {
  const apply = () => {
    const vals = readForm(root);
    for (const f of fields) {
      if (!f.show) continue;
      const el = root.querySelector(`[data-field="${f.name}"]`);
      if (el) el.hidden = !f.show(vals);
    }
  };
  root.addEventListener('change', apply);
  root.addEventListener('input', apply);
  apply();
}

/** Simple form modal; resolves with values or null. */
export function formModal({ title, fields, values = {}, okText = 'Save', size = 'md', extra = '', onOpen, validate }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title, size,
      body: `<form novalidate>${formHtml(fields, values)}${extra}</form>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>${icon('check')} ${esc(okText)}</button>`,
      onClose: () => { if (!done) resolve(null); },
      onOpen: (api) => {
        wireConditional(api.$('form'), fields);
        onOpen && onOpen(api);
      },
    });
    const submit = async (e) => {
      e && e.preventDefault();
      const form = m.$('form');
      const vals = readForm(form);
      for (const f of fields) {
        const el = form.querySelector(`[data-field="${f.name}"]`);
        if (f.required && !(el && el.hidden) && (vals[f.name] === '' || vals[f.name] === undefined)) {
          toast(`${f.label} is required`, 'warn');
          form.querySelector(`[name="${f.name}"]`)?.focus();
          return;
        }
      }
      const files = {};
      form.querySelectorAll('input[type=file]').forEach((el) => { if (el.files[0]) files[el.name] = el.files[0]; });
      if (validate) { const err = validate(vals); if (err) { toast(err, 'warn'); return; } }
      done = true;
      resolve({ ...vals, _files: files });
      m.close();
    };
    m.$('[data-ok]').addEventListener('click', submit);
    m.$('form').addEventListener('submit', submit);
  });
}

// ---------------------------------------------------------------- table
/**
 * cols: [{ label, html:(row)=>string, cls, sort:(row)=>value, mobile:'title'|'sub'|'amount'|'meta'|'hide' }]
 * Renders a table on desktop and stacked cards on phones (CSS-driven).
 */
export function table(cols, rows, { empty = 'Nothing here yet.', rowAttr = () => '', emptyIcon = 'inbox' } = {}) {
  if (!rows.length) return `<div class="empty">${icon(emptyIcon)}<p>${esc(empty)}</p></div>`;
  return `<div class="table-wrap"><table class="tbl">
    <thead><tr>${cols.map((c) => `<th class="${c.cls || ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr ${rowAttr(r)}>${cols.map((c) => `<td class="${c.cls || ''} m-${c.mobile || 'meta'}" data-label="${esc(c.label)}">${c.html(r)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

export const badge = (text, kind = 'neutral') => `<span class="badge b-${kind}">${esc(text)}</span>`;
export const statusBadge = (s) => {
  const map = { paid: 'green', partial: 'amber', due: 'blue', overdue: 'red', draft: 'neutral', cancelled: 'neutral', sent: 'blue', accepted: 'green',
    active: 'green', 'on-hold': 'amber', completed: 'violet', lead: 'neutral', income: 'green', expense: 'red', transfer: 'blue' };
  const label = { income: 'Revenue', expense: 'Expense', transfer: 'Transfer', 'on-hold': 'On hold' }[s] || (s ? s[0].toUpperCase() + s.slice(1) : '');
  return badge(label, map[s] || 'neutral');
};

export function logoImg(co, size = 36) {
  if (!co) return `<span class="logo-ph" style="width:${size}px;height:${size}px">?</span>`;
  return co.logo
    ? `<img class="logo-img" src="${esc(co.logo)}" alt="${esc(co.name)} logo" width="${size}" height="${size}" loading="lazy">`
    : `<span class="logo-ph" style="width:${size}px;height:${size}px;background:${esc(co.color || '#334')}">${esc((co.short || co.name || '?').slice(0, 3))}</span>`;
}

export function avatar(p, size = 36) {
  const ini = (p?.name || '?').split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase();
  return `<span class="avatar" style="width:${size}px;height:${size}px;background:${esc(p?.color || '#2f80ed')}">${esc(ini)}</span>`;
}
