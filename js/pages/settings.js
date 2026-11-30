import { store, COLLECTIONS } from '../store.js';
import { icon, $, logoImg, avatar, toast, formModal, confirmBox, paintIcons } from '../ui.js';
import { esc, today } from '../util.js';
import { companyForm } from './companies.js';
import { exportEverything } from '../export.js';

export default function settings(view) {
  const c = store.conf;
  const people = store.all('people');
  const parent = store.get('companies', 'garudawnx');
  const split = parent?.profitSplit || {};
  const cats = store.all('categories');

  view.innerHTML = `
    <div class="grid g-2">
      <div class="card">
        <div class="card-head"><h3>${icon('cloud')} Cloud sync — Google Sheets & Drive</h3>${c.apiUrl ? '<span class="badge b-green">Connected</span>' : '<span class="badge b-amber">This device only</span>'}</div>
        <p class="muted tiny">All data is stored free in your own Google Sheet; receipts go to your Google Drive. Both founders see the same data on every device.</p>
        <div class="form-grid mt">
          <div class="field span-2"><label>Apps Script web app URL</label><input id="apiUrl" value="${esc(c.apiUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></div>
          <div class="field span-2"><label>Passcode (set in Code.gs)</label><input id="pass" type="password" value="${esc(c.passcode)}" autocomplete="off"></div>
        </div>
        <div class="btn-row mt">
          <button class="btn primary" id="connect">${icon('plug')} ${c.apiUrl ? 'Save & test' : 'Connect'}</button>
          ${c.apiUrl ? `<button class="btn" id="syncNow">${icon('refresh-cw')} Sync now</button>
          <button class="btn" id="openSheet">${icon('sheet')} Open Google Sheet</button>
          <button class="btn" id="link">${icon('link')} Connect another device</button>
          <button class="btn danger" id="disc">${icon('unplug')} Disconnect</button>` : ''}
        </div>
        <p class="tiny muted mt">${c.lastSync ? 'Last synced ' + new Date(c.lastSync).toLocaleString('en-IN') : ''}</p>
      </div>

      <div class="card">
        <div class="card-head"><h3>${icon('users')} Founders & profit share</h3></div>
        <div class="rows">${people.map((p) => `<div class="row">${avatar(p, 38)}<span class="grow"><b>${esc(p.name)}</b><small>${esc(p.role || '')} · profit share ${Number(split[p.id] ?? 100 / people.length).toFixed(0)}%</small></span><button class="btn sm" data-person="${esc(p.id)}">${icon('pencil')} Edit</button></div>`).join('')}</div>
        <div class="btn-row mt"><button class="btn sm" id="split">${icon('pie-chart')} Set profit split</button></div>
      </div>
    </div>

    <div class="card mt">
      <div class="card-head"><h3>${icon('building-2')} Companies, logos, bank & invoice details</h3><button class="btn sm primary" id="addCo">${icon('plus')} Add company</button></div>
      <div class="rows">${store.all('companies').map((co) => `<div class="row">${logoImg(co, 40)}<span class="grow"><b>${esc(co.name)}</b><small>${co.kind === 'parent' ? 'Parent' : 'Sub-company'} · prefix ${esc(co.prefix || '—')} · ${co.upi ? 'UPI ✓' : 'no UPI'} · ${co.accountNo ? 'bank ✓' : 'no bank details'}</small></span><button class="btn sm" data-co="${esc(co.id)}">${icon('pencil')} Edit</button></div>`).join('')}</div>
    </div>

    <div class="grid g-2 mt">
      <div class="card">
        <div class="card-head"><h3>${icon('tags')} Categories</h3><button class="btn sm" id="addCat">${icon('plus')} Add</button></div>
        ${['company', 'personal', 'income'].map((k) => `<p class="tiny muted" style="margin:10px 0 6px;text-transform:uppercase;letter-spacing:.1em">${{ company: 'Company expenses', personal: 'Founders personal', income: 'Revenue' }[k]}</p>
          <div class="chips">${cats.filter((x) => x.kind === k).map((x) => `<span class="chip" style="cursor:default">${esc(x.name)} <button class="linkish" data-rmcat="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">×</button></span>`).join('')}</div>`).join('')}
      </div>
      <div class="card">
        <div class="card-head"><h3>${icon('database')} Data & backup</h3></div>
        <div class="qa">
          <button class="btn" id="xall">${icon('file-spreadsheet')} Download everything as Excel</button>
          <button class="btn" id="bk">${icon('download')} Download full backup (.json)</button>
          <button class="btn" id="rs">${icon('upload')} Restore from backup</button>
          <button class="btn" id="theme">${icon(c.theme === 'light' ? 'moon' : 'sun')} Switch to ${c.theme === 'light' ? 'dark' : 'light'} mode</button>
          <button class="btn danger" id="reset">${icon('trash')} Clear data on this device</button>
        </div>
        <input type="file" id="rsFile" accept="application/json" hidden>
        <p class="tiny muted mt">${COLLECTIONS.map((k) => `${k}: ${store.all(k).length}`).join(' · ')}</p>
      </div>
    </div>`;

  $('#connect', view).onclick = async () => {
    const url = $('#apiUrl', view).value.trim(), pass = $('#pass', view).value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return toast('Paste the Apps Script web app URL (it starts with https://script.google.com/)', 'warn', 4500);
    if (!pass) return toast('Enter the passcode', 'warn');
    const prev = { apiUrl: c.apiUrl, passcode: c.passcode };
    c.apiUrl = url; c.passcode = pass; c.remember = true;
    try {
      const j = await store.api({ action: 'ping' });
      c.sheetUrl = j.sheetUrl; store.saveConf();
      toast('Connected to Google Sheets');
      await store.pull();
      location.reload();
    } catch (e) {
      Object.assign(c, prev); store.saveConf();
      toast('Could not connect: ' + e.message, 'error', 5000);
    }
  };
  $('#syncNow', view)?.addEventListener('click', async () => { await store.flush(); await store.pull(); toast(store.sync.message, store.sync.state === 'error' ? 'error' : 'ok'); });
  $('#openSheet', view)?.addEventListener('click', async () => {
    let url = c.sheetUrl;
    if (!url) { try { url = (await store.api({ action: 'ping' })).sheetUrl; c.sheetUrl = url; store.saveConf(); } catch (e) { return toast(e.message, 'error'); } }
    window.open(url, '_blank', 'noopener');
  });
  $('#link', view)?.addEventListener('click', () => {
    const token = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ u: c.apiUrl, p: c.passcode })))));
    const link = `${location.origin}${location.pathname}#connect=${token}`;
    formModal({
      title: 'Connect another device', okText: 'Copy link', size: 'md',
      fields: [{ name: 'link', label: 'Private connect link — open it once on the other phone/laptop', type: 'textarea', rows: 4, span: 2, value: link }],
      extra: '<p class="tiny muted" style="margin-top:10px">⚠️ Anyone with this link can see your data. Share it only with the founders (e.g. on your own WhatsApp chat), never publicly.</p>',
    }).then((r) => { if (r) navigator.clipboard?.writeText(link).then(() => toast('Link copied')).catch(() => toast('Copy the link manually', 'warn')); });
  });
  $('#disc', view)?.addEventListener('click', async () => {
    if (!(await confirmBox('Disconnect this device from Google Sheets? Data already on this device stays.', { okText: 'Disconnect' }))) return;
    c.apiUrl = ''; c.passcode = ''; c.sheetUrl = ''; store.saveConf(); localStorage.removeItem('gxl.queue.v1'); location.reload();
  });

  view.querySelectorAll('[data-person]').forEach((b) => b.onclick = async () => {
    const p = store.get('people', b.dataset.person);
    const r = await formModal({ title: 'Edit founder', values: p, fields: [
      { name: 'name', label: 'Full name', required: true }, { name: 'role', label: 'Role' },
      { name: 'phone', label: 'Phone' }, { name: 'color', label: 'Colour', type: 'color' }] });
    if (r) { const { _files, ...v } = r; store.upsert('people', { ...p, ...v }); toast('Saved'); }
  });
  $('#split', view).onclick = async () => {
    const r = await formModal({
      title: 'Profit split between founders', values: Object.fromEntries(people.map((p) => [p.id, split[p.id] ?? 100 / people.length])),
      fields: people.map((p) => ({ name: p.id, label: `${p.name} (%)`, type: 'number', step: '0.1' })),
      validate: (v) => (Math.abs(people.reduce((a, p) => a + Number(v[p.id] || 0), 0) - 100) > 0.01 ? 'The shares must add up to 100%' : ''),
    });
    if (r) { const { _files, ...v } = r; store.upsert('companies', { ...parent, profitSplit: v }); toast('Profit split saved'); }
  };
  view.querySelectorAll('[data-co]').forEach((b) => b.onclick = () => companyForm(store.get('companies', b.dataset.co)));
  $('#addCo', view).onclick = () => companyForm();
  $('#addCat', view).onclick = async () => {
    const r = await formModal({ title: 'New category', fields: [
      { name: 'kind', label: 'Type', type: 'select', options: [{ value: 'company', label: 'Company expense' }, { value: 'personal', label: 'Founders personal' }, { value: 'income', label: 'Revenue' }] },
      { name: 'name', label: 'Name', required: true }] });
    if (r) { store.upsert('categories', { kind: r.kind, name: r.name }); toast('Category added'); }
  };
  view.querySelectorAll('[data-rmcat]').forEach((b) => b.onclick = async () => {
    const cat = store.get('categories', b.dataset.rmcat);
    if (await confirmBox(`Remove category "${cat.name}"? Existing transactions keep their category name.`, { okText: 'Remove' })) store.remove('categories', cat.id);
  });
  $('#xall', view).onclick = () => exportEverything();
  $('#bk', view).onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'gx-ledger', version: 1, exportedAt: new Date().toISOString(), data: store.data }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `gx-ledger-backup-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#rs', view).onclick = () => $('#rsFile', view).click();
  $('#rsFile', view).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j.data) throw new Error('Not a GX Ledger backup');
      if (!(await confirmBox('Replace all data with this backup? (It will also be synced to Google Sheets.)', { okText: 'Restore' }))) return;
      store.replaceAll(j.data); toast('Backup restored');
    } catch (err) { toast('Restore failed: ' + err.message, 'error'); }
  };
  $('#theme', view).onclick = () => { c.theme = c.theme === 'light' ? 'dark' : 'light'; store.saveConf(); location.reload(); };
  $('#reset', view).onclick = async () => {
    if (!(await confirmBox('Clear all GX Ledger data saved in this browser? Data in Google Sheets is NOT touched — it will load again when you reconnect.', { okText: 'Clear this device' }))) return;
    ['gxl.data.v1', 'gxl.conf.v1', 'gxl.queue.v1'].forEach((k) => localStorage.removeItem(k));
    location.reload();
  };
  paintIcons(view);
  return { title: 'Settings', sub: 'Sync, founders, companies, categories & backup' };
}
