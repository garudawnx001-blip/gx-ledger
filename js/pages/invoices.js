import { store, invoiceTotals, invoicePaid, invoiceStatus, nextInvoiceNumber } from '../store.js';
import { icon, $, $$, paintIcons, table, statusBadge, logoImg, toast, confirmBox } from '../ui.js';
import { esc, money, sum, fmtDate, today, addDays, num, debounce, inRange, fyRange, uid } from '../util.js';
import { TEMPLATES, DESIGNS, DOC_TYPES, mountPreview, fitPreview, downloadPdf, printInvoice } from '../invoice.js';
import { txForm, clientForm } from '../forms.js';
import { exportSheets, rows } from '../export.js';

const st = { status: '', company: '', docType: '', q: '', period: 'fy' };

export function invoicesList(view, { query }) {
  if (query.company) st.company = query.company;
  const fy = store.conf.fy;
  view.innerHTML = `
    <div class="toolbar">
      <input type="search" id="q" placeholder="Search number, client, phone…" value="${esc(st.q)}">
      <select id="period"><option value="fy">FY ${esc(fy)}</option><option value="all">All time</option></select>
      <select id="company"><option value="">All companies</option>${store.all('companies').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
      <select id="docType"><option value="">All documents</option>${Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select id="status"><option value="">Any status</option>${['due', 'overdue', 'partial', 'paid', 'draft', 'sent', 'cancelled'].map((s) => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>
      <span class="spacer"></span>
      <button class="btn" id="xls">${icon('file-spreadsheet')} Excel</button>
      <a class="btn primary" href="#/invoice/new${st.company ? '?company=' + esc(st.company) : ''}">${icon('plus')} New invoice</a>
    </div>
    <div class="grid g-4" id="sums"></div>
    <div class="card mt" id="list"></div>`;
  for (const k of ['company', 'docType', 'status', 'period']) $('#' + k, view).value = st[k];

  const filtered = () => {
    const { from, to } = st.period === 'fy' ? fyRange(fy) : { from: '', to: '' };
    const q = st.q.toLowerCase();
    return store.all('invoices').filter((i) => inRange(i.date, from, to)
      && (!st.company || i.company === st.company)
      && (!st.docType || i.docType === st.docType)
      && (!st.status || invoiceStatus(i) === st.status)
      && (!q || [i.number, i.client?.name, i.client?.phone, i.client?.email].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.number || '').localeCompare(a.number || ''));
  };
  const draw = () => {
    const list = filtered();
    const real = list.filter((i) => i.docType === 'invoice' && !['draft', 'cancelled'].includes(i.status));
    const billed = sum(real, (i) => invoiceTotals(i).total);
    const got = sum(real, (i) => invoicePaid(i.id));
    const overdue = real.filter((i) => invoiceStatus(i) === 'overdue');
    $('#sums', view).innerHTML = [
      ['file-text', 'Billed', money(billed), 'var(--blue-2)'],
      ['check-circle-2', 'Collected', money(got), 'var(--green)'],
      ['hourglass', 'Outstanding', money(billed - got), 'var(--amber)'],
      ['alert-circle', `Overdue (${overdue.length})`, money(sum(overdue, (i) => invoiceTotals(i).total - invoicePaid(i.id))), 'var(--red)'],
    ].map(([ic, l, v, c]) => `<div class="card kpi" style="min-height:0"><span class="k-ic" style="color:${c};background:color-mix(in srgb, ${c} 14%, transparent)">${icon(ic)}</span><div class="k-body"><div class="k-label">${l}</div><div class="k-val" style="font-size:20px">${v}</div></div></div>`).join('');
    $('#list', view).innerHTML = table([
      { label: 'Number', html: (i) => `<span class="cell-main">${logoImg(store.get('companies', i.company), 30)}<span><b>${esc(i.number)}</b><small>${esc(DOC_TYPES[i.docType] || '')}</small></span></span>`, mobile: 'title' },
      { label: 'Client', html: (i) => `<b>${esc(i.client?.name || '—')}</b><small class="muted" style="display:block">${esc(i.client?.phone || '')}</small>`, mobile: 'sub' },
      { label: 'Date', html: (i) => fmtDate(i.date), mobile: 'meta' },
      { label: 'Due', html: (i) => fmtDate(i.dueDate), mobile: 'meta' },
      { label: 'Status', html: (i) => statusBadge(invoiceStatus(i)), mobile: 'badge' },
      { label: 'Total', html: (i) => `<b>${money(invoiceTotals(i).total)}</b>`, cls: 'amt', mobile: 'amount' },
      { label: 'Balance', html: (i) => (i.docType === 'invoice' ? money(Math.max(0, invoiceTotals(i).total - invoicePaid(i.id))) : '—'), cls: 'amt', mobile: 'meta' },
    ], list, { empty: 'No invoices yet — create your first one.', emptyIcon: 'file-text', rowAttr: (i) => `data-href="#/invoice/${esc(i.id)}"` });
    $$('tr[data-href]', view).forEach((tr) => tr.onclick = () => { location.hash = tr.dataset.href; });
    paintIcons(view);
  };
  view.addEventListener('change', (e) => { if (e.target.id in st) { st[e.target.id] = e.target.value; draw(); } });
  $('#q', view).addEventListener('input', debounce((e) => { st.q = e.target.value; draw(); }, 200));
  $('#xls', view).onclick = () => exportSheets('Invoices', { Invoices: rows.invoices(filtered()) });
  draw();
  return { title: 'Invoices', sub: 'Invoices, quotations, proforma & receipts for every company' };
}

// ====================================================================== editor
function blankInvoice(companyId, docType = 'invoice') {
  const co = store.get('companies', companyId) || store.all('companies')[0];
  const tplKey = co?.niche && TEMPLATES[co.niche] ? co.niche : 'generic';
  const tpl = TEMPLATES[tplKey];
  return {
    docType, company: co.id, template: tplKey, design: 'prestige', number: nextInvoiceNumber(co.id, docType),
    date: today(), dueDate: addDays(today(), docType === 'quotation' ? 15 : 7), status: 'sent',
    client: { name: '', phone: '', email: '', address: '', gstin: '', company: '' }, fields: {}, custom: [],
    items: tpl.items.map((x) => ({ ...x })), showTax: !!co.gstin, taxSplit: true, discount: 0, discountType: 'flat',
    charges: [], roundOff: true, showBank: true, showUpi: !!co.upi, notes: '', terms: co.terms || tpl.terms,
  };
}

export function invoiceEditor(view, { id, query }) {
  const existing = id && id !== 'new' ? store.get('invoices', id) : null;
  if (id && id !== 'new' && !existing) { view.innerHTML = '<div class="card empty"><p>Invoice not found.</p><a class="btn" href="#/invoices">Back</a></div>'; return { title: 'Invoice' }; }
  let inv = existing ? structuredClone(existing) : blankInvoice(query.company || 'garudawnx', query.type || 'invoice');
  if (query.from) { // duplicate / convert
    const src = store.get('invoices', query.from);
    if (src) {
      inv = { ...structuredClone(src), id: undefined, docType: query.type || src.docType, date: today(), dueDate: addDays(today(), 7), status: 'sent', convertedFrom: src.id };
      inv.number = nextInvoiceNumber(inv.company, inv.docType);
    }
  }
  if (query.project) {
    const p = store.get('projects', query.project);
    if (p) { inv.project = p.id; inv.company = p.company || inv.company; const cl = store.get('clients', p.client); if (cl) inv.client = pickClient(cl); inv.fields.project = p.name; }
  }
  let dirty = false;

  const coOpts = () => store.all('companies').map((c) => `<option value="${esc(c.id)}" ${c.id === inv.company ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const tpl = () => TEMPLATES[inv.template] || TEMPLATES.generic;

  view.innerHTML = `
    <div class="toolbar inv-actions">
      <a class="btn ghost" href="#/invoices">${icon('arrow-left')} Invoices</a>
      <span class="spacer"></span>
      ${existing ? `<button class="btn" data-a="pay">${icon('indian-rupee')} Record payment</button>
      <button class="btn" data-a="wa">${icon('message-circle')} WhatsApp</button>` : ''}
      <button class="btn" data-a="print">${icon('printer')} Print</button>
      <button class="btn" data-a="pdf">${icon('download')} PDF</button>
      <button class="btn primary" data-a="save">${icon('save')} Save</button>
      ${existing ? `<button class="icon-btn" data-a="more" aria-label="More">${icon('more-vertical')}</button>` : ''}
    </div>
    <div class="inv-layout">
      <div class="inv-form" id="form"></div>
      <div class="inv-preview-wrap">
        <div class="card" style="padding:12px">
          <div class="card-head" style="margin-bottom:10px"><h3>Live preview</h3>
            <span id="pStatus"></span><b id="pTotal" style="font-size:16px"></b></div>
          <div class="inv-preview-scroll" id="preview"></div>
        </div>
      </div>
    </div>`;

  const form = $('#form', view);
  const preview = $('#preview', view);

  const renderForm = () => {
    const t = tpl();
    const clients = store.all('clients');
    const projects = store.all('projects').filter((p) => !inv.company || p.company === inv.company);
    form.innerHTML = `
      <div class="card">
        <div class="card-head"><h3>${icon('file-text')} Document</h3></div>
        <div class="form-grid">
          <div class="field span-2"><label>Document type</label><div class="segment">${Object.entries(DOC_TYPES).map(([k, v]) => `<label><input type="radio" name="docType" value="${k}" ${inv.docType === k ? 'checked' : ''}><span>${v.replace(' Invoice', '').replace('Payment ', '')}</span></label>`).join('')}</div></div>
          <div class="field"><label>Company</label><select data-k="company">${coOpts()}</select></div>
          <div class="field"><label>Invoice template</label><select data-k="template">${Object.entries(TEMPLATES).map(([k, v]) => `<option value="${k}" ${inv.template === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
          <div class="field"><label>Number</label><input data-k="number" value="${esc(inv.number)}"></div>
          <div class="field"><label>Design</label><select data-k="design">${Object.entries(DESIGNS).map(([k, v]) => `<option value="${k}" ${inv.design === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label>Date</label><input type="date" data-k="date" value="${esc(inv.date)}"></div>
          <div class="field"><label>${inv.docType === 'quotation' ? 'Valid till' : 'Due date'}</label><input type="date" data-k="dueDate" value="${esc(inv.dueDate || '')}"></div>
          <div class="field"><label>Status</label><select data-k="status">${[['draft', 'Draft'], ['sent', 'Sent / Issued'], ['accepted', 'Accepted (quotes)'], ['cancelled', 'Cancelled']].map(([k, v]) => `<option value="${k}" ${inv.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label>Linked project</label><select data-k="project"><option value="">— None —</option>${projects.map((p) => `<option value="${esc(p.id)}" ${inv.project === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Accent colour (Modern design)</label><input type="color" data-k="accent" value="${esc(inv.accent || store.get('companies', inv.company)?.color || '#1f7bff')}"></div>
          <div class="field"><label>Place of supply</label><input data-k="placeOfSupply" value="${esc(inv.placeOfSupply || '')}" placeholder="Karnataka (29)"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>${icon('user')} ${esc(t.billTo)}</h3>
          <select id="pickClient" style="width:auto;max-width:220px"><option value="">Pick saved client…</option>${clients.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div>
        <div class="form-grid">
          <div class="field"><label>Name *</label><input data-k="client.name" value="${esc(inv.client?.name || '')}" placeholder="${esc(t.billTo)} name"></div>
          <div class="field"><label>Company / organisation</label><input data-k="client.company" value="${esc(inv.client?.company || '')}"></div>
          <div class="field"><label>Phone / WhatsApp</label><input type="tel" data-k="client.phone" value="${esc(inv.client?.phone || '')}"></div>
          <div class="field"><label>Email</label><input type="email" data-k="client.email" value="${esc(inv.client?.email || '')}"></div>
          <div class="field span-2"><label>Address</label><textarea rows="2" data-k="client.address">${esc(inv.client?.address || '')}</textarea></div>
          <div class="field"><label>GSTIN</label><input data-k="client.gstin" value="${esc(inv.client?.gstin || '')}"></div>
          <label class="check"><input type="checkbox" id="saveClient" ${inv.clientId ? 'checked disabled' : ''}> <span>${inv.clientId ? 'Saved in clients' : 'Save to clients list'}</span></label>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>${icon('list')} ${esc(t.label)} details</h3><button class="btn sm" id="addCustom">${icon('plus')} Custom field</button></div>
        <div class="form-grid">
          ${t.fields.map((f) => `<div class="field"><label>${esc(f.label)}</label>${f.options
            ? `<select data-k="fields.${f.key}">${f.options.map((o) => `<option ${inv.fields?.[f.key] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
            : `<input data-k="fields.${f.key}" value="${esc(inv.fields?.[f.key] || '')}" placeholder="${esc(f.placeholder || '')}">`}</div>`).join('')}
        </div>
        <div id="customs" style="margin-top:12px">${(inv.custom || []).map((c, i) => `<div class="kv-ed"><input data-c="${i}" data-ck="label" value="${esc(c.label)}" placeholder="Label"><input data-c="${i}" data-ck="value" value="${esc(c.value)}" placeholder="Value"><button class="icon-btn sm" data-rmc="${i}" aria-label="Remove">${icon('x')}</button></div>`).join('')}</div>
        ${!t.fields.length && !(inv.custom || []).length ? '<p class="muted tiny">Add any extra fields you want printed on this invoice.</p>' : ''}
      </div>

      <div class="card">
        <div class="card-head"><h3>${icon('package')} Items</h3>
          <label class="check" style="padding:0"><input type="checkbox" data-k="showTax" ${inv.showTax ? 'checked' : ''}> <span>GST</span></label>
          <button class="btn sm" id="addItem">${icon('plus')} Add item</button></div>
        <div class="items-ed">${inv.items.map((it, i) => `
          <div class="item-ed ${inv.showTax ? '' : 'no-tax'}">
            <div class="desc">
              <input data-i="${i}" data-ik="desc" value="${esc(it.desc)}" placeholder="${esc(t.itemHead)}">
              <textarea rows="1" data-i="${i}" data-ik="sub" placeholder="Details (optional)">${esc(it.sub || '')}</textarea>
            </div>
            <div><small>Qty</small><input type="number" inputmode="decimal" step="any" data-i="${i}" data-ik="qty" value="${esc(it.qty)}"></div>
            <div><small>Rate ₹</small><input type="number" inputmode="decimal" step="any" data-i="${i}" data-ik="rate" value="${esc(it.rate)}"></div>
            ${inv.showTax ? `<div><small>GST %</small><input type="number" step="any" data-i="${i}" data-ik="tax" value="${esc(it.tax ?? 18)}"></div>` : ''}
            <div><small>&nbsp;</small><button class="icon-btn sm" data-rmi="${i}" aria-label="Remove item">${icon('trash-2')}</button></div>
            <div style="grid-column:1/-1;display:flex;gap:8px"><input data-i="${i}" data-ik="unit" value="${esc(it.unit || '')}" placeholder="Unit (Nos, Month, Sq.ft…)" style="max-width:200px">
              ${inv.showTax ? `<input data-i="${i}" data-ik="hsn" value="${esc(it.hsn || '')}" placeholder="HSN/SAC" style="max-width:160px">` : ''}
              <b style="margin-left:auto;align-self:center">${money(num(it.qty) * num(it.rate))}</b></div>
          </div>`).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>${icon('calculator')} Totals</h3></div>
        <div class="form-grid">
          <div class="field"><label>Discount</label><div style="display:flex;gap:8px"><input type="number" step="any" data-k="discount" value="${esc(inv.discount || 0)}"><select data-k="discountType" style="width:90px"><option value="flat" ${inv.discountType !== 'percent' ? 'selected' : ''}>₹</option><option value="percent" ${inv.discountType === 'percent' ? 'selected' : ''}>%</option></select></div></div>
          ${inv.showTax ? `<div class="field"><label>GST split</label><select data-k="taxSplit"><option value="1" ${inv.taxSplit ? 'selected' : ''}>CGST + SGST (within Karnataka)</option><option value="" ${!inv.taxSplit ? 'selected' : ''}>IGST (other state)</option></select></div>` : '<div></div>'}
          <label class="check"><input type="checkbox" data-k="roundOff" ${inv.roundOff ? 'checked' : ''}> <span>Round off total</span></label>
          <div></div>
        </div>
        <div id="charges" style="margin-top:10px">${(inv.charges || []).map((c, i) => `<div class="kv-ed"><input data-ch="${i}" data-chk="label" value="${esc(c.label)}" placeholder="e.g. Domain renewal"><input type="number" step="any" data-ch="${i}" data-chk="amount" value="${esc(c.amount)}" placeholder="Amount"><button class="icon-btn sm" data-rmch="${i}" aria-label="Remove">${icon('x')}</button></div>`).join('')}</div>
        <button class="btn sm" id="addCharge">${icon('plus')} Extra charge</button>
      </div>

      <div class="card">
        <div class="card-head"><h3>${icon('wallet')} Payment & notes</h3></div>
        <div class="form-grid">
          <label class="check"><input type="checkbox" data-k="showBank" ${inv.showBank ? 'checked' : ''}> <span>Show bank details</span></label>
          <label class="check"><input type="checkbox" data-k="showUpi" ${inv.showUpi ? 'checked' : ''}> <span>Show UPI QR code</span></label>
          ${!store.get('companies', inv.company)?.accountNo && !store.get('companies', inv.company)?.upi ? `<p class="tiny muted span-2">Add bank / UPI details for this company in <a href="#/company/${esc(inv.company)}">its profile</a> (✏️ Edit) to print them here.</p>` : ''}
          <div class="field span-2"><label>Notes (visible on invoice)</label><textarea rows="2" data-k="notes">${esc(inv.notes || '')}</textarea></div>
          <div class="field span-2"><label>Terms & conditions</label><textarea rows="4" data-k="terms">${esc(inv.terms || '')}</textarea></div>
        </div>
      </div>
      ${existing ? paymentsCard(existing) : ''}`;
    paintIcons(form);
  };

  const refresh = () => {
    mountPreview(preview, { ...inv, id: existing?.id });
    const tt = invoiceTotals(inv);
    $('#pTotal', view).textContent = money(tt.total);
    $('#pStatus', view).innerHTML = existing ? statusBadge(invoiceStatus(store.get('invoices', existing.id) || existing)) : '<span class="badge b-neutral">Unsaved</span>';
  };
  const softRefresh = debounce(refresh, 120);

  const setPath = (path, val) => {
    const parts = path.split('.');
    let o = inv;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] ||= {};
    o[parts.at(-1)] = val;
  };

  form.addEventListener('input', (e) => {
    const el = e.target;
    dirty = true;
    if (el.dataset.k) {
      const k = el.dataset.k;
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (k === 'discount') v = num(v);
      if (k === 'taxSplit') v = !!v;
      setPath(k, v);
      if (['company', 'template', 'showTax'].includes(k)) return; // handled on change
    } else if (el.dataset.i !== undefined) {
      const it = inv.items[+el.dataset.i];
      it[el.dataset.ik] = ['qty', 'rate', 'tax'].includes(el.dataset.ik) ? (el.value === '' ? '' : num(el.value)) : el.value;
      const box = el.closest('.item-ed');
      const b = box?.querySelector('b');
      if (b) b.textContent = money(num(it.qty) * num(it.rate));
    } else if (el.dataset.c !== undefined) {
      inv.custom[+el.dataset.c][el.dataset.ck] = el.value;
    } else if (el.dataset.ch !== undefined) {
      inv.charges[+el.dataset.ch][el.dataset.chk] = el.dataset.chk === 'amount' ? num(el.value) : el.value;
    }
    softRefresh();
  });
  form.addEventListener('change', (e) => {
    const el = e.target;
    if (el.name === 'docType') {
      inv.docType = el.value; dirty = true;
      if (!existing) inv.number = nextInvoiceNumber(inv.company, inv.docType, inv.date);
      renderForm(); refresh();
    }
    if (el.dataset.k === 'company') {
      const co = store.get('companies', el.value);
      inv.company = el.value;
      if (co?.niche && TEMPLATES[co.niche]) inv.template = co.niche;
      if (!existing) inv.number = nextInvoiceNumber(inv.company, inv.docType, inv.date);
      inv.terms = co?.terms || tpl().terms; inv.accent = '';
      inv.showUpi = !!co?.upi; inv.showTax = !!co?.gstin;
      if (!inv.items.some((x) => num(x.rate))) inv.items = tpl().items.map((x) => ({ ...x }));
      renderForm(); refresh();
    }
    if (el.dataset.k === 'template') {
      const keepItems = inv.items.some((x) => num(x.rate));
      if (!keepItems) inv.items = tpl().items.map((x) => ({ ...x }));
      if (!existing && !store.get('companies', inv.company)?.terms) inv.terms = tpl().terms;
      renderForm(); refresh();
    }
    if (el.dataset.k === 'showTax') {
      inv.items.forEach((x) => { if (x.tax === undefined || x.tax === '') x.tax = 18; });
      renderForm(); refresh();
    }
    if (el.id === 'pickClient' && el.value) {
      const c = store.get('clients', el.value);
      inv.client = pickClient(c); inv.clientId = c.id; dirty = true;
      renderForm(); refresh();
    }
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    if (b.id === 'addItem') inv.items.push({ desc: '', sub: '', qty: 1, unit: tpl().unit, rate: 0, tax: 18 });
    else if (b.dataset.rmi !== undefined) inv.items.splice(+b.dataset.rmi, 1);
    else if (b.id === 'addCustom') (inv.custom ||= []).push({ label: '', value: '' });
    else if (b.dataset.rmc !== undefined) inv.custom.splice(+b.dataset.rmc, 1);
    else if (b.id === 'addCharge') (inv.charges ||= []).push({ label: '', amount: 0 });
    else if (b.dataset.rmch !== undefined) inv.charges.splice(+b.dataset.rmch, 1);
    else if (b.dataset.payedit) { txForm(store.get('transactions', b.dataset.payedit)); return; }
    else return;
    dirty = true;
    renderForm(); refresh();
  });

  // ---- actions
  const save = (silent = false) => {
    if (!inv.client?.name?.trim()) { toast(`Enter the ${tpl().billTo.toLowerCase()} name`, 'warn'); form.querySelector('[data-k="client.name"]')?.focus(); return null; }
    if (!inv.number?.trim()) { toast('Enter an invoice number', 'warn'); return null; }
    const dup = store.all('invoices').find((x) => x.number === inv.number && x.id !== existing?.id);
    if (dup) { toast(`Number ${inv.number} is already used`, 'warn'); return null; }
    inv.items = inv.items.filter((x) => x.desc || num(x.rate));
    if ($('#saveClient', view)?.checked && !inv.clientId) {
      const c = store.upsert('clients', { ...inv.client, company: inv.company });
      inv.clientId = c.id;
    }
    const saved = store.upsert('invoices', { ...inv, id: existing?.id || inv.id || uid('inv-') });
    dirty = false;
    if (!silent) toast(`${DOC_TYPES[saved.docType]} ${saved.number} saved`);
    return saved;
  };

  view.querySelector('.inv-actions').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'save') { const s = save(); if (s && !existing) { location.hash = `#/invoice/${s.id}`; } else if (s) route2(); }
    if (a === 'pdf') { b.disabled = true; try { await downloadPdf({ ...inv, id: existing?.id }); } catch (err) { toast(err.message, 'error'); } b.disabled = false; }
    if (a === 'print') printInvoice({ ...inv, id: existing?.id });
    if (a === 'pay' && existing) {
      if (dirty) save(true);
      const cur = store.get('invoices', existing.id);
      const bal = Math.max(0, invoiceTotals(cur).total - invoicePaid(cur.id));
      const co = store.get('companies', cur.company);
      await txForm(null, {
        type: 'income', company: cur.company, invoice: cur.id, project: cur.project || '', amount: bal || '',
        category: { academy: 'Course Fees', properties: 'Brokerage / Commission', ventures: 'Venture / Partnership Share' }[co?.niche] || 'Project Payment',
        description: `Payment for ${cur.number} — ${cur.client?.name || ''}`, clientName: cur.client?.name || '',
      });
      route2();
    }
    if (a === 'wa' && existing) {
      const cur = store.get('invoices', existing.id) || inv;
      const tt = invoiceTotals(cur), bal = Math.max(0, tt.total - invoicePaid(cur.id));
      const co = store.get('companies', cur.company);
      const phone = String(cur.client?.phone || '').replace(/\D/g, '');
      const to = phone.length === 10 ? '91' + phone : phone;
      const msg = `Hello ${cur.client?.name || ''},\n\nGreetings from ${co?.name || 'GarudawnX'}!\n\n${DOC_TYPES[cur.docType]} *${cur.number}* dated ${fmtDate(cur.date)}\nTotal: *${money(tt.total)}*${cur.docType === 'invoice' ? `\nBalance due: *${money(bal)}*${cur.dueDate ? ` (due ${fmtDate(cur.dueDate)})` : ''}` : ''}${co?.upi ? `\n\nPay via UPI: ${co.upi}` : ''}\n\nThank you!\n${co?.name || ''}${co?.phone ? ' · ' + co.phone : ''}`;
      window.open(`https://wa.me/${to}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
      toast('Tip: download the PDF and attach it in WhatsApp', 'ok', 4000);
    }
    if (a === 'more' && existing) moreMenu(b, existing);
  });

  const route2 = () => { renderForm(); refresh(); };

  // keep the preview sized to its box
  const ro = new ResizeObserver(() => fitPreview(preview));
  ro.observe(preview);

  // warn about unsaved edits when leaving
  const leave = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', leave);
  const onHash = () => {
    if (!location.hash.startsWith('#/invoice/')) { window.removeEventListener('beforeunload', leave); window.removeEventListener('hashchange', onHash); ro.disconnect(); }
  };
  window.addEventListener('hashchange', onHash);

  renderForm();
  refresh();
  return {
    title: existing ? `${DOC_TYPES[inv.docType]} ${inv.number}` : `New ${DOC_TYPES[inv.docType].toLowerCase()}`,
    sub: store.get('companies', inv.company)?.name || '',
  };
}

function pickClient(c) {
  return { name: c.name, company: c.contactPerson ? `Attn: ${c.contactPerson}` : '', phone: c.phone || '', email: c.email || '', address: c.address || '', gstin: c.gstin || '' };
}

function paymentsCard(inv) {
  const pays = store.all('transactions').filter((t) => t.invoice === inv.id && t.type === 'income').sort((a, b) => a.date.localeCompare(b.date));
  const tt = invoiceTotals(inv);
  const paid = sum(pays, (t) => t.amount);
  return `<div class="card"><div class="card-head"><h3>${icon('indian-rupee')} Payments received</h3><b>${money(paid)} / ${money(tt.total)}</b></div>
    <div class="progress"><span style="width:${tt.total ? Math.min(100, (paid / tt.total) * 100) : 0}%"></span></div>
    ${pays.length ? `<div class="rows mt">${pays.map((t) => `<div class="row"><span class="r-ic" style="color:var(--green)">${icon('check')}</span><span class="grow"><b>${money(t.amount)}</b><small>${fmtDate(t.date)} · ${esc(t.mode || '')} · ${esc(store.get('accounts', t.account)?.name || '')}</small></span><button class="btn sm" data-payedit="${esc(t.id)}">Edit</button></div>`).join('')}</div>` : '<p class="muted tiny mt">No payments yet. Use “Record payment” when the client pays — it adds the revenue automatically.</p>'}
  </div>`;
}

function moreMenu(btn, inv) {
  document.querySelector('.menu')?.remove();
  const r = btn.getBoundingClientRect();
  const m = document.createElement('div');
  m.className = 'menu';
  m.innerHTML = `
    <a href="#/invoice/new?from=${esc(inv.id)}">${icon('copy')} Duplicate</a>
    ${inv.docType !== 'invoice' ? `<a href="#/invoice/new?from=${esc(inv.id)}&type=invoice">${icon('file-check')} Convert to invoice</a>` : ''}
    <a href="#/invoice/new?from=${esc(inv.id)}&type=receipt">${icon('receipt')} Make payment receipt</a>
    <hr><button data-del>${icon('trash-2')} Delete</button>`;
  document.body.appendChild(m);
  paintIcons(m);
  m.style.top = r.bottom + 8 + 'px';
  m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
  const close = () => { m.remove(); document.removeEventListener('click', close); };
  setTimeout(() => document.addEventListener('click', close), 0);
  m.querySelector('[data-del]').onclick = async () => {
    close();
    const linked = store.all('transactions').filter((t) => t.invoice === inv.id);
    if (!(await confirmBox(`Delete ${inv.number}?${linked.length ? ` Its ${linked.length} payment(s) will stay in transactions.` : ''}`))) return;
    store.remove('invoices', inv.id);
    toast('Invoice deleted');
    location.hash = '#/invoices';
  };
}

void clientForm;
