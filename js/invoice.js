// Invoice templates per business niche + A4 renderer.
import { esc, money, fmtDate, amountInWords, num } from './util.js';
import { store, invoiceTotals, invoicePaid, invoiceStatus } from './store.js';

export const DOC_TYPES = {
  invoice: 'Invoice', proforma: 'Proforma Invoice', quotation: 'Quotation', receipt: 'Payment Receipt',
};

export const DESIGNS = {
  prestige: 'Prestige — navy & gold',
  modern: 'Modern — brand colour',
  minimal: 'Minimal — clean white',
};

/** Niche templates. `fields` become the details panel on the invoice. */
export const TEMPLATES = {
  digital: {
    label: 'Digital & Web Services',
    billTo: 'Bill To', itemHead: 'Service / Deliverable', unit: 'Project',
    fields: [
      { key: 'project', label: 'Project' },
      { key: 'scope', label: 'Scope / Deliverables' },
      { key: 'timeline', label: 'Timeline' },
      { key: 'poRef', label: 'PO / Ref No.' },
    ],
    items: [
      { desc: 'Website Design & Development', sub: 'Responsive design, SEO-ready, hosting setup', qty: 1, unit: 'Project', rate: 0 },
      { desc: 'Digital Marketing — Monthly Retainer', sub: 'Social media, ads management, reports', qty: 1, unit: 'Month', rate: 0 },
    ],
    terms: '50% advance to start work, balance on delivery.\nPayment due within 7 days of invoice date.\nDomain & third-party costs billed at actuals.',
  },
  academy: {
    label: 'Academy & Course Fees',
    billTo: 'Student', itemHead: 'Course / Fee Head', unit: 'Course',
    fields: [
      { key: 'studentId', label: 'Student ID' },
      { key: 'course', label: 'Course' },
      { key: 'batch', label: 'Batch' },
      { key: 'duration', label: 'Duration' },
      { key: 'mode', label: 'Mode', options: ['Offline', 'Online', 'Hybrid'] },
      { key: 'installment', label: 'Instalment', placeholder: '1 of 2' },
    ],
    items: [
      { desc: 'Course Fee', sub: 'Includes training, practicals & certificate', qty: 1, unit: 'Course', rate: 0 },
      { desc: 'Registration Fee', sub: '', qty: 1, unit: 'Nos', rate: 0 },
    ],
    terms: 'Fees once paid are non-refundable and non-transferable.\nCertificate issued on course completion and full fee payment.',
  },
  properties: {
    label: 'Real Estate & Properties',
    billTo: 'Buyer / Client', itemHead: 'Particulars', unit: 'Sq.ft',
    fields: [
      { key: 'property', label: 'Project / Layout' },
      { key: 'plotNo', label: 'Plot / Site No.' },
      { key: 'surveyNo', label: 'Survey No.' },
      { key: 'location', label: 'Location' },
      { key: 'plotSize', label: 'Plot Size' },
      { key: 'facing', label: 'Facing', options: ['', 'East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West'] },
      { key: 'khata', label: 'Khata / Approval' },
    ],
    items: [
      { desc: 'Booking / Token Amount', sub: 'Adjustable against total sale consideration', qty: 1, unit: 'Nos', rate: 0 },
      { desc: 'Brokerage / Service Charges', sub: '', qty: 1, unit: 'Nos', rate: 0 },
    ],
    terms: 'Token amount is valid for the agreed period only.\nBalance payable as per the sale agreement schedule.\nRegistration, stamp duty & legal charges borne by the buyer.',
  },
  ventures: {
    label: 'Ventures & Partnerships',
    billTo: 'Partner / Founder', itemHead: 'Milestone', unit: 'Milestone',
    fields: [
      { key: 'venture', label: 'Venture / Product' },
      { key: 'agreement', label: 'Agreement Ref.' },
      { key: 'milestone', label: 'Current Milestone' },
      { key: 'share', label: 'Partner Contribution' },
      { key: 'gxShare', label: 'GX Group Contribution' },
    ],
    items: [
      { desc: 'Milestone 1 — Discovery, UX & Architecture', sub: 'Partner share of build cost', qty: 1, unit: 'Milestone', rate: 0 },
      { desc: 'Milestone 2 — MVP Build & Launch', sub: 'Partner share of build cost', qty: 1, unit: 'Milestone', rate: 0 },
    ],
    terms: 'Contributions are as per the venture partnership agreement.\nWork on each milestone starts after the contribution is received.',
  },
  generic: {
    label: 'General / Custom',
    billTo: 'Bill To', itemHead: 'Description', unit: 'Nos',
    fields: [],
    items: [{ desc: '', sub: '', qty: 1, unit: 'Nos', rate: 0 }],
    terms: 'Payment due within 7 days of invoice date.',
  },
};

const docTitle = (inv) => {
  if (inv.docType === 'invoice') return inv.showTax ? 'TAX INVOICE' : 'INVOICE';
  return (DOC_TYPES[inv.docType] || 'Invoice').toUpperCase();
};

function upiQr(upi, payee, amount, note) {
  if (!upi || !window.qrcode) return '';
  try {
    const url = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(payee || '')}&cu=INR`
      + (amount > 0 ? `&am=${amount.toFixed(2)}` : '') + (note ? `&tn=${encodeURIComponent(note)}` : '');
    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
  } catch { return ''; }
}

const nl2br = (s) => esc(s).replace(/\n/g, '<br>');

export function renderInvoice(inv) {
  const co = store.get('companies', inv.company) || {};
  const parent = store.get('companies', 'garudawnx') || store.all('companies').find((c) => c.kind === 'parent') || co;
  const isSub = co.id !== parent.id;
  const tpl = TEMPLATES[inv.template] || TEMPLATES.generic;
  const t = invoiceTotals(inv);
  const paid = inv.id ? invoicePaid(inv.id) : 0;
  const balance = Math.max(0, t.total - paid);
  const status = inv.id ? invoiceStatus(inv) : 'draft';
  const accent = inv.accent || co.color || '#1f7bff';
  const design = inv.design || 'prestige';
  const c = inv.client || {};
  const showTaxCol = !!inv.showTax;

  const details = [
    ...tpl.fields.map((f) => [f.label, inv.fields?.[f.key]]),
    ...(inv.custom || []).map((x) => [x.label, x.value]),
  ].filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '');

  // ₹0 lines (unused template rows) are not printed
  const items = (inv.items || []).filter((it) => (it.desc || '').trim() && num(it.rate) !== 0);
  const halfTax = t.tax / 2;
  const qr = inv.showUpi ? upiQr(co.upi, co.accountName || co.legalName || co.name, balance || t.total, inv.number) : '';

  const metaRow = (k, v) => (v ? `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>` : '');

  return `
  <div class="inv-doc d-${design} ${status === 'paid' ? 'is-paid' : ''}" style="--accent:${esc(accent)}">
    ${status === 'paid' && inv.docType === 'invoice' ? '<div class="inv-stamp">PAID</div>' : ''}
    ${inv.status === 'cancelled' ? '<div class="inv-stamp cancel">CANCELLED</div>' : ''}
    <header class="inv-head">
      <div class="inv-brand">
        ${co.logo ? `<img src="${esc(co.logo)}" alt="" class="inv-logo">` : ''}
        <div>
          <h2>${esc(co.legalName || co.name || 'Company')}</h2>
          ${co.tagline ? `<p class="inv-tag">${esc(co.tagline)}</p>` : ''}
          <p class="inv-contact">${[co.address, co.phone, co.email, co.website].filter(Boolean).map(esc).join(' · ')}</p>
          ${co.gstin ? `<p class="inv-contact">GSTIN: <b>${esc(co.gstin)}</b></p>` : ''}
        </div>
      </div>
      <div class="inv-parent">
        <img src="${esc(parent.logo || '')}" alt="GarudawnX">
        <span>${isSub ? 'A unit of' : ''} <b>${esc(parent.name || 'GarudawnX')}</b></span>
      </div>
    </header>

    <div class="inv-titlebar">
      <h1>${docTitle(inv)}</h1>
      <div class="inv-meta">
        ${metaRow(inv.docType === 'quotation' ? 'Quote No.' : inv.docType === 'receipt' ? 'Receipt No.' : 'Invoice No.', inv.number)}
        ${metaRow('Date', fmtDate(inv.date))}
        ${metaRow(inv.docType === 'quotation' ? 'Valid Till' : 'Due Date', fmtDate(inv.dueDate))}
        ${inv.placeOfSupply ? metaRow('Place of Supply', inv.placeOfSupply) : ''}
      </div>
    </div>

    <section class="inv-parties ${details.length ? '' : 'one'}">
      <div class="inv-box">
        <small>${esc(tpl.billTo)}</small>
        <h3>${esc(c.name || '—')}</h3>
        ${c.company ? `<p>${esc(c.company)}</p>` : ''}
        ${c.address ? `<p>${nl2br(c.address)}</p>` : ''}
        <p>${[c.phone, c.email].filter(Boolean).map(esc).join(' · ')}</p>
        ${c.gstin ? `<p>GSTIN: <b>${esc(c.gstin)}</b></p>` : ''}
      </div>
      ${details.length ? `<div class="inv-box">
        <small>${esc(tpl.label)} details</small>
        <div class="inv-kv">${details.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
      </div>` : ''}
    </section>

    <table class="inv-items">
      <thead><tr>
        <th class="c-n">#</th><th>${esc(tpl.itemHead)}</th><th class="c-q">Qty</th><th class="c-r">Rate</th>
        ${showTaxCol ? '<th class="c-t">GST</th>' : ''}<th class="c-a">Amount</th>
      </tr></thead>
      <tbody>
        ${items.map((it, i) => {
          const line = num(it.qty) * num(it.rate);
          return `<tr>
            <td class="c-n">${i + 1}</td>
            <td><b>${esc(it.desc)}</b>${it.sub ? `<small>${nl2br(it.sub)}</small>` : ''}${it.hsn ? `<small>HSN/SAC: ${esc(it.hsn)}</small>` : ''}</td>
            <td class="c-q">${esc(it.qty)} ${esc(it.unit || '')}</td>
            <td class="c-r">${money(it.rate, { decimals: true })}</td>
            ${showTaxCol ? `<td class="c-t">${num(it.tax)}%</td>` : ''}
            <td class="c-a">${money(line, { decimals: true })}</td>
          </tr>`;
        }).join('') || `<tr><td colspan="${showTaxCol ? 6 : 5}" class="inv-noitems">Add items to this ${esc(DOC_TYPES[inv.docType] || 'invoice').toLowerCase()}</td></tr>`}
      </tbody>
    </table>

    <section class="inv-bottom">
      <div class="inv-left">
        <div class="inv-words"><small>Amount in words</small><p>${amountInWords(t.total)}</p></div>
        ${inv.showBank && (co.accountNo || co.upi) ? `
        <div class="inv-pay">
          <div class="inv-bank">
            <small>Payment details</small>
            ${co.bankName ? `<p><span>Bank</span><b>${esc(co.bankName)}</b></p>` : ''}
            ${co.accountName ? `<p><span>A/c Name</span><b>${esc(co.accountName)}</b></p>` : ''}
            ${co.accountNo ? `<p><span>A/c No.</span><b>${esc(co.accountNo)}</b></p>` : ''}
            ${co.ifsc ? `<p><span>IFSC</span><b>${esc(co.ifsc)}</b></p>` : ''}
            ${co.branch ? `<p><span>Branch</span><b>${esc(co.branch)}</b></p>` : ''}
            ${co.upi ? `<p><span>UPI</span><b>${esc(co.upi)}</b></p>` : ''}
          </div>
          ${qr ? `<div class="inv-qr">${qr}<small>Scan to pay via UPI</small></div>` : ''}
        </div>` : ''}
        ${inv.notes ? `<div class="inv-notes"><small>Notes</small><p>${nl2br(inv.notes)}</p></div>` : ''}
      </div>
      <div class="inv-totals">
        <div><span>Sub-total</span><b>${money(t.sub, { decimals: true })}</b></div>
        ${t.discount ? `<div><span>Discount${inv.discountType === 'percent' ? ` (${num(inv.discount)}%)` : ''}</span><b>− ${money(t.discount, { decimals: true })}</b></div>` : ''}
        ${showTaxCol && t.tax ? (inv.taxSplit
          ? `<div><span>CGST</span><b>${money(halfTax, { decimals: true })}</b></div><div><span>SGST</span><b>${money(halfTax, { decimals: true })}</b></div>`
          : `<div><span>${inv.taxSplit === false && inv.igst ? 'IGST' : 'GST'}</span><b>${money(t.tax, { decimals: true })}</b></div>`) : ''}
        ${(inv.charges || []).filter((x) => num(x.amount)).map((x) => `<div><span>${esc(x.label || 'Other charges')}</span><b>${money(x.amount, { decimals: true })}</b></div>`).join('')}
        ${t.roundOff ? `<div><span>Round off</span><b>${money(t.roundOff, { decimals: true })}</b></div>` : ''}
        <div class="inv-grand"><span>Total</span><b>${money(t.total, { decimals: true })}</b></div>
        ${paid && inv.docType === 'invoice' ? `<div><span>Paid</span><b>${money(paid, { decimals: true })}</b></div>
        <div class="inv-due"><span>Balance Due</span><b>${money(balance, { decimals: true })}</b></div>` : ''}
        <div class="inv-sign">
          ${co.signature ? `<img src="${esc(co.signature)}" alt="Signature">` : '<div class="sig-space"></div>'}
          <p>For <b>${esc(co.legalName || co.name || '')}</b></p>
          <small>Authorised Signatory</small>
        </div>
      </div>
    </section>

    ${inv.terms ? `<section class="inv-terms"><small>Terms & Conditions</small><p>${nl2br(inv.terms)}</p></section>` : ''}

    <footer class="inv-foot">
      <span>Thank you for your business!</span>
      <span>${[parent.website, parent.instagram ? '@' + parent.instagram : ''].filter(Boolean).map(esc).join(' · ')}</span>
      ${!inv.showTax && !co.gstin ? '<span class="inv-nogst">Not registered under GST</span>' : ''}
    </footer>
  </div>`;
}

/** Fill an element with the invoice and scale it to fit the container width. */
export function mountPreview(container, inv) {
  container.innerHTML = `<div class="inv-scale">${renderInvoice(inv)}</div>`;
  fitPreview(container);
}
export function fitPreview(container) {
  const scaleEl = container.querySelector('.inv-scale');
  if (!scaleEl) return;
  const avail = container.clientWidth - 4;
  const s = Math.min(1, avail / 794);
  scaleEl.style.transform = `scale(${s})`;
  scaleEl.style.width = '794px';
  scaleEl.style.height = (scaleEl.firstElementChild.offsetHeight * s) + 'px';
  scaleEl.style.marginBottom = '0';
}

export async function downloadPdf(inv) {
  if (!window.html2pdf) throw new Error('PDF engine still loading — try again in a second.');
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff';
  holder.innerHTML = renderInvoice(inv);
  document.body.appendChild(holder);
  try {
    await waitImages(holder);
    const name = `${(inv.number || 'invoice').replace(/[\\/]/g, '-')}${inv.client?.name ? ' - ' + inv.client.name : ''}.pdf`;
    await window.html2pdf().set({
      margin: 0, filename: name,
      image: { type: 'jpeg', quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: 794 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.inv-bottom', '.inv-terms'] },
    }).from(holder.firstElementChild).save();
  } finally {
    holder.remove();
  }
}

export async function printInvoice(inv) {
  let area = document.getElementById('printArea');
  if (!area) { area = document.createElement('div'); area.id = 'printArea'; document.body.appendChild(area); }
  area.innerHTML = renderInvoice(inv);
  await waitImages(area);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); area.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}

function waitImages(root) {
  return Promise.all([...root.querySelectorAll('img')].map((img) => (img.complete ? null
    : new Promise((r) => { img.onload = img.onerror = r; }))));
}
