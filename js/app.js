// App shell: login, navigation, router, search, notifications, quick add.
import { store } from './store.js';
import { icon, paintIcons, modal, toast, avatar, $, $$ } from './ui.js';
import { esc, fyOf, money, fmtDate, debounce } from './util.js';
import { destroyCharts } from './charts.js';
import { alerts } from './analytics.js';
import { txForm, projectForm, clientForm } from './forms.js';
import { pages } from './pages/index.js';
import { API_URL, REFRESH_MS } from './config.js';

const NAV = [
  ['dashboard', '#/', 'layout-dashboard', 'Dashboard'],
  ['companies', '#/companies', 'building-2', 'Companies'],
  ['transactions', '#/transactions', 'arrow-left-right', 'Transactions'],
  ['founders', '#/founders', 'users', 'Founders'],
  ['invoices', '#/invoices', 'file-text', 'Invoices'],
  ['projects', '#/projects', 'kanban-square', 'Projects'],
  ['clients', '#/clients', 'contact', 'Clients'],
  ['accounts', '#/accounts', 'landmark', 'Bank & Cash'],
  ['bills', '#/bills', 'receipt', 'Recurring Bills'],
  ['budgets', '#/budgets', 'gauge', 'Budgets'],
  ['reports', '#/reports', 'bar-chart-3', 'Reports'],
  ['settings', '#/settings', 'settings', 'Settings'],
];

// ---------------------------------------------------------------- boot
store.init();
if (!store.conf.apiUrl) store.conf.apiUrl = API_URL;
// passcode not remembered on this device: it lives only for this browser session
if (!store.conf.remember) store.conf.passcode = sessionStorage.getItem('gxl.pass') || '';
applyTheme();
if (!store.conf.fy) { store.conf.fy = fyOf(); store.saveConf(); }

function applyTheme() {
  document.documentElement.dataset.theme = store.conf.theme || 'dark';
  document.querySelector('meta[name=theme-color]').content = store.conf.theme === 'light' ? '#f3f6fc' : '#060d1f';
}

// One-tap device connect: #connect=<base64 of {u: apiUrl, p: passcode}>
// The hash never leaves the browser, so the link is private to whoever holds it.
(function readConnectLink() {
  const m = location.hash.match(/connect=([^&]+)/);
  if (!m) return;
  try {
    const { u, p } = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
    if (u && p) { store.conf.apiUrl = u; store.conf.passcode = p; store.conf.remember = true; store.saveConf(); }
  } catch { /* ignore a malformed link */ }
  history.replaceState(null, '', location.pathname + '#/');
})();
// a connect link opened while the app is already open in this tab
window.addEventListener('hashchange', () => { if (/connect=/.test(location.hash)) location.reload(); });

// Every fresh open of the site (new tab, app relaunch, any device) starts at the login page.
const SESSION_KEY = 'gxl.session';
function needsLogin() {
  return !sessionStorage.getItem(SESSION_KEY) || !store.conf.user || !store.get('people', store.conf.user) || !store.conf.passcode;
}

function showLogin() {
  $('#app').hidden = true;
  const box = $('#login');
  box.hidden = false;
  const people = store.all('people');
  $('#loginPeople').innerHTML = people.map((p, i) => `
    <label><input type="radio" name="who" value="${esc(p.id)}" ${(store.conf.user ? store.conf.user === p.id : i === 0) ? 'checked' : ''}>
    <span>${avatar(p, 44)}${esc(p.name)}</span></label>`).join('');

  const pass = $('#loginPass'), wrap = $('#passWrap'), btn = $('#loginBtn'), hint = $('#loginHint');
  const remembered = !!(store.conf.passcode && store.conf.remember);
  // remembered device: no typing, just pick your name
  wrap.querySelectorAll('.login-remembered').forEach((n) => n.remove());
  [...wrap.children].forEach((n) => { n.hidden = remembered; });
  if (remembered) {
    const r = document.createElement('div');
    r.className = 'login-remembered';
    r.innerHTML = `${icon('shield-check')}<span>Passcode remembered on this device</span><button type="button" class="btn sm ghost" id="forgetPass">Use a different one</button>`;
    wrap.appendChild(r);
    r.querySelector('#forgetPass').onclick = () => { store.conf.passcode = ''; store.conf.remember = false; store.saveConf(); showLogin(); };
  }
  pass.value = '';
  hint.textContent = 'Your data is stored in the founders\' Google Sheet — the same on every device.';
  $('#passEye').onclick = () => { pass.type = pass.type === 'password' ? 'text' : 'password'; };
  paintIcons(box);

  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const who = box.querySelector('input[name=who]:checked')?.value;
    if (!who) return toast('Choose who is signing in', 'warn');
    const code = remembered ? store.conf.passcode : pass.value.trim();
    if (!code) { pass.focus(); return toast('Enter the passcode', 'warn'); }
    btn.disabled = true; btn.textContent = 'Checking…';
    const prev = store.conf.passcode;
    store.conf.passcode = code;
    try {
      if (navigator.onLine) await store.api({ action: 'ping' });
      else if (!remembered) throw new Error('You are offline — connect to the internet to sign in.');
    } catch (err) {
      store.conf.passcode = remembered ? prev : '';
      btn.disabled = false; btn.textContent = 'Sign in';
      if (err.message === 'Wrong passcode') { store.conf.passcode = ''; store.conf.remember = false; store.saveConf(); showLogin(); return toast('Wrong passcode', 'error'); }
      return toast(err.message, 'error', 4500);
    }
    store.conf.user = who;
    if (!remembered) store.conf.remember = $('#remember').checked;
    store.saveConf();
    sessionStorage.setItem(SESSION_KEY, '1');
    // load the latest shared data before showing anything
    btn.textContent = 'Loading your data…';
    if (navigator.onLine) await store.pull();
    btn.disabled = false; btn.textContent = 'Sign in';
    if (!store.conf.remember) { /* keep the passcode only for this session */ sessionStorage.setItem('gxl.pass', code); }
    startApp();
  };
}

function signOut() {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem('gxl.pass');
  if (!store.conf.remember) store.conf.passcode = '';
  store.saveConf();
  showLogin();
}

let started = false;
function startApp() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  if (!started) {
    started = true;
    buildShell();
    window.addEventListener('hashchange', route);
    store.on((what) => {
      if (what === 'sync') { renderSync(); return; }
      renderAlerts();
      scheduleRerender();
    });
    // refresh from the Sheet on every open (also covers a page reload inside a session)
    store.pull({ silent: true });
    // keep every device showing the same data
    setInterval(() => { if (document.visibilityState === 'visible' && !editing()) store.pull({ silent: true }); }, REFRESH_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !editing()) store.pull({ silent: true }); });
    window.addEventListener('online', () => store.flush());
  }
  renderUser(); renderSync(); renderAlerts();
  route();
}

const editing = () => !!document.querySelector('.modal-wrap') || location.hash.startsWith('#/invoice/');

// Re-render current page after data changes (but never under an open form).
const scheduleRerender = debounce(() => { if (!editing()) route({ keepScroll: true }); }, 120);

// ---------------------------------------------------------------- shell
function buildShell() {
  renderNav();
  store.on((w) => { if (w === 'companies' || w === '*') renderNav(); });

  const fySel = $('#fySelect');
  const cur = parseInt(fyOf(), 10);
  const years = new Set([cur + 1, cur, cur - 1, cur - 2, cur - 3, parseInt(store.conf.fy, 10)]);
  fySel.innerHTML = [...years].sort((a, b) => b - a).map((y) => { const f = `${y}-${String(y + 1).slice(2)}`; return `<option value="${f}">${y} – ${String(y + 1).slice(2)}</option>`; }).join('');
  fySel.value = store.conf.fy;
  fySel.onchange = () => { store.conf.fy = fySel.value; store.saveConf(); route({ keepScroll: true }); toast(`Showing FY ${fySel.value}`); };

  $('#menuBtn').onclick = () => document.body.classList.toggle('nav-open');
  $('#scrim').onclick = () => document.body.classList.remove('nav-open');
  $('#searchBtn').onclick = openSearch;
  $('#searchBtnM').onclick = openSearch;
  $('#notifBtn').onclick = openAlerts;
  $('#userBtn').onclick = openUserMenu;
  $('#syncBtn').onclick = syncInfo;
  $('#fab').onclick = quickAdd;
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  });
  paintIcons(document.querySelector('.app'));
}

function renderNav() {
  const subs = store.all('companies').filter((c) => c.active !== false);
  const link = ([key, href, ic, label]) =>
    `<a href="${href}" data-r="${key}">${icon(ic)}<span>${label}</span>${key === 'invoices' ? '<b class="pill" id="navOverdue" hidden></b>' : ''}</a>`;
  $('#nav').innerHTML = link(NAV[0])
    + '<div class="sep">Our Companies</div>'
    + subs.map((c) => `<a href="#/company/${esc(c.id)}" data-r="company:${esc(c.id)}" class="nav-co">
        <img src="${esc(c.logo || '')}" alt="" onerror="this.style.visibility='hidden'"><span>${esc(c.name)}</span></a>`).join('')
    + '<div class="sep">Business</div>' + NAV.slice(1, 7).map(link).join('')
    + '<div class="sep">Money & Planning</div>' + NAV.slice(7, 10).map(link).join('')
    + '<div class="sep">Insights</div>' + NAV.slice(10).map(link).join('');
  paintIcons($('#nav'));
  renderAlerts();
  highlightNav();
}

function highlightNav() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [name, id] = hash.split('?')[0].split('/');
  const key = !name ? 'dashboard' : name === 'company' ? `company:${id}` : ({ founder: 'founders', project: 'projects', invoice: 'invoices', client: 'clients' }[name] || name);
  $$('#nav a, #bottomNav a').forEach((a) => a.classList.toggle('active', a.dataset.r === key));
}

function renderUser() {
  const p = store.get('people', store.conf.user);
  $('#userAvatar').innerHTML = avatar(p, 40);
  $('#userName').textContent = p?.name || '';
  $('#userRole').textContent = p?.role || '';
}

function renderSync() {
  const b = $('#syncBtn');
  if (!b) return;
  b.dataset.state = store.conf.apiUrl ? store.sync.state : 'local';
  b.title = store.conf.apiUrl ? store.sync.message : 'Not connected to Google Sheets — data is saved on this device only';
}

function renderAlerts() {
  const list = alerts();
  const c = $('#notifCount');
  if (!c) return;
  c.hidden = !list.length; c.textContent = list.length;
  const od = list.filter((a) => a.kind === 'overdue' && a.href.startsWith('#/invoice')).length;
  const pill = $('#navOverdue');
  if (pill) { pill.hidden = !od; pill.textContent = od; }
}

// ---------------------------------------------------------------- router
let lastPath = '';
export function route(opt = {}) {
  const keepScroll = opt && opt.keepScroll;
  const hash = location.hash.replace(/^#/, '') || '/';
  const [pathPart, query = ''] = hash.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const name = parts[0] || 'dashboard';
  const params = { id: parts[1], query: Object.fromEntries(new URLSearchParams(query)) };
  const page = pages[name] || pages.dashboard;
  const key = name === 'dashboard' && !pages[name] ? 'dashboard' : name;

  void key;
  highlightNav();
  document.body.classList.remove('nav-open');

  const y = window.scrollY;
  destroyCharts();
  // fresh container each render so page listeners never pile up
  const old = $('#view');
  const view = old.cloneNode(false);
  old.replaceWith(view);
  try {
    const meta = page(view, params) || {};
    $('#pageTitle').textContent = meta.title || '';
    $('#pageSub').textContent = meta.sub || '';
    document.title = `${meta.title || 'GX Ledger'} · GX Ledger`;
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="card empty">${icon('bug')}<p>Something went wrong on this page.</p><p class="tiny muted">${esc(err.message)}</p><a class="btn" href="#/">Back to dashboard</a></div>`;
  }
  paintIcons(view);
  const samePage = lastPath === pathPart;
  lastPath = pathPart;
  // every new page opens from the top
  if (keepScroll && samePage) window.scrollTo(0, y);
  else { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); view.focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- quick add
export function quickAdd() {
  const m = modal({
    title: 'Quick add', size: 'sm',
    body: `<div class="qa">
      <button class="btn primary" data-a="income">${icon('plus')} Add revenue</button>
      <button class="btn" data-a="expense">${icon('minus-circle')} Company expense</button>
      <button class="btn" data-a="personal">${icon('user')} My personal expense</button>
      <button class="btn" data-a="transfer">${icon('arrow-left-right')} Transfer funds</button>
      <button class="btn" data-a="invoice">${icon('file-plus')} Create invoice</button>
      <button class="btn" data-a="project">${icon('kanban-square')} New project</button>
      <button class="btn" data-a="client">${icon('user-plus')} New client</button>
    </div>`,
  });
  m.$$('[data-a]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.a;
    m.close();
    setTimeout(() => {
      if (a === 'income') txForm(null, { type: 'income', category: 'Project Payment' });
      if (a === 'expense') txForm(null, { type: 'expense', scope: 'company' });
      if (a === 'personal') txForm(null, { type: 'expense', scope: 'personal', person: store.conf.user });
      if (a === 'transfer') txForm(null, { type: 'transfer' });
      if (a === 'invoice') location.hash = '#/invoice/new';
      if (a === 'project') projectForm();
      if (a === 'client') clientForm();
    }, 220);
  }));
}

// ---------------------------------------------------------------- search (Ctrl K)
function openSearch() {
  const m = modal({
    title: 'Search', size: 'md',
    body: `<div class="palette"><input type="search" placeholder="Search transactions, invoices, clients, projects…" autocomplete="off"><div class="results rows"></div></div>`,
  });
  const input = m.$('input'), out = m.$('.results');
  let sel = 0, items = [];
  const name = (c, id) => store.get(c, id)?.name || '';
  const run = () => {
    const q = input.value.trim().toLowerCase();
    items = [];
    const nav = NAV.map(([, href, ic, label]) => ({ ic, title: label, sub: 'Page', href }));
    if (!q) { items = nav.slice(0, 8); }
    else {
      const hit = (...s) => s.join(' ').toLowerCase().includes(q);
      items.push(...nav.filter((n) => hit(n.title)));
      store.all('companies').forEach((c) => hit(c.name, c.tagline) && items.push({ ic: 'building-2', title: c.name, sub: 'Company', href: `#/company/${c.id}` }));
      store.all('invoices').forEach((i) => hit(i.number, i.client?.name, i.client?.phone) && items.push({ ic: 'file-text', title: `${i.number} · ${i.client?.name || ''}`, sub: `Invoice · ${fmtDate(i.date)}`, href: `#/invoice/${i.id}` }));
      store.all('clients').forEach((c) => hit(c.name, c.phone, c.email, c.city) && items.push({ ic: 'contact', title: c.name, sub: `Client · ${c.phone || ''}`, href: `#/client/${c.id}` }));
      store.all('projects').forEach((p) => hit(p.name, p.type) && items.push({ ic: 'kanban-square', title: p.name, sub: 'Project', href: `#/project/${p.id}` }));
      store.all('people').forEach((p) => hit(p.name) && items.push({ ic: 'user', title: p.name, sub: 'Founder', href: `#/founder/${p.id}` }));
      store.all('transactions').filter((t) => hit(t.description, t.category, t.notes, name('companies', t.company), String(t.amount))).slice(0, 25)
        .forEach((t) => items.push({ ic: t.type === 'income' ? 'arrow-down-left' : 'arrow-up-right', title: t.description || t.category, sub: `${fmtDate(t.date)} · ${money(t.amount)} · ${t.category || ''}`, href: `#/transactions?q=${encodeURIComponent(t.description || t.category || '')}` }));
    }
    items = items.slice(0, 40);
    sel = 0;
    out.innerHTML = items.length ? items.map((it, i) => `<a class="row link ${i === 0 ? 'sel' : ''}" href="${it.href}" data-i="${i}"><span class="r-ic">${icon(it.ic)}</span><span class="grow"><b>${esc(it.title)}</b><small>${esc(it.sub)}</small></span></a>`).join('')
      : '<div class="empty"><p>No matches</p></div>';
    paintIcons(out);
  };
  input.addEventListener('input', debounce(run, 120));
  input.addEventListener('keydown', (e) => {
    const rows = $$('.row', out);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      rows.forEach((r, i) => r.classList.toggle('sel', i === sel));
      rows[sel]?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter' && items[sel]) { e.preventDefault(); location.hash = items[sel].href; m.close(); }
  });
  out.addEventListener('click', (e) => { if (e.target.closest('a')) m.close(); });
  run();
  setTimeout(() => input.focus(), 80);
}

// ---------------------------------------------------------------- notifications
function openAlerts() {
  const list = alerts();
  const m = modal({
    title: 'Notifications', size: 'sm',
    body: list.length ? `<div class="rows">${list.map((a) => `<a class="row link" href="${a.href}"><span class="r-ic" style="color:${a.kind === 'overdue' ? 'var(--red)' : a.kind === 'budget' ? 'var(--amber)' : 'var(--blue-2)'}">${icon(a.icon)}</span><span class="grow"><b>${esc(a.text)}</b><small>${esc(a.sub)}</small></span></a>`).join('')}</div>`
      : `<div class="empty">${icon('bell-off')}<p>You're all caught up.</p></div>`,
  });
  m.el.addEventListener('click', (e) => { if (e.target.closest('a')) m.close(); });
}

// ---------------------------------------------------------------- user menu
function openUserMenu(e) {
  e.stopPropagation();
  document.querySelector('.menu')?.remove();
  const r = e.currentTarget.getBoundingClientRect();
  const menu = document.createElement('div');
  menu.className = 'menu';
  const other = store.all('people').filter((p) => p.id !== store.conf.user);
  menu.innerHTML = `
    <div class="menu-head">Signed in as <b>${esc(store.get('people', store.conf.user)?.name || '')}</b></div>
    <a href="#/founder/${esc(store.conf.user)}">${icon('user')} My expenses</a>
    ${other.map((p) => `<button data-switch="${esc(p.id)}">${icon('repeat')} Switch to ${esc(p.name)}</button>`).join('')}
    <button data-theme>${icon(store.conf.theme === 'light' ? 'moon' : 'sun')} ${store.conf.theme === 'light' ? 'Dark' : 'Light'} mode</button>
    <a href="#/settings">${icon('settings')} Settings</a>
    <hr><button data-logout>${icon('log-out')} Sign out</button>`;
  document.body.appendChild(menu);
  paintIcons(menu);
  const w = menu.offsetWidth;
  menu.style.top = r.bottom + 8 + 'px';
  menu.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
  const close = () => { menu.remove(); document.removeEventListener('click', close); };
  setTimeout(() => document.addEventListener('click', close), 0);
  menu.addEventListener('click', (ev) => {
    const b = ev.target.closest('button,a');
    if (!b) return;
    if (b.dataset.switch) { store.conf.user = b.dataset.switch; store.saveConf(); renderUser(); route({ keepScroll: true }); toast(`Switched to ${store.get('people', b.dataset.switch)?.name}`); }
    if (b.hasAttribute('data-logout')) { close(); signOut(); return; }
    if (b.hasAttribute('data-theme')) { store.conf.theme = store.conf.theme === 'light' ? 'dark' : 'light'; store.saveConf(); applyTheme(); route({ keepScroll: true }); }
    close();
  });
}

function syncInfo() {
  const m = modal({
    title: 'Cloud sync', size: 'sm',
    body: store.conf.apiUrl
      ? `<p><b>${esc(store.sync.message)}</b></p><p class="muted">Last synced: ${store.conf.lastSync ? new Date(store.conf.lastSync).toLocaleString('en-IN') : 'never'}<br>Waiting to upload: ${store.queue().length} change(s)</p>`
      : `<p>Google Sheets is <b>not connected</b> yet. Everything you add is saved on this device only.</p><p class="muted">Connect it in Settings → Cloud sync so both founders see the same data on every device.</p>`,
    footer: store.conf.apiUrl
      ? `<button class="btn ghost" data-close>Close</button><button class="btn primary" data-sync>${icon('refresh-cw')} Sync now</button>`
      : `<button class="btn ghost" data-close>Close</button><a class="btn primary" href="#/settings" data-close>Open Settings</a>`,
  });
  m.$('[data-sync]')?.addEventListener('click', async () => { await store.flush(); await store.pull(); toast(store.sync.state === 'error' ? store.sync.message : 'Synced', store.sync.state === 'error' ? 'error' : 'ok'); m.close(); });
}

// ---------------------------------------------------------------- start
if (needsLogin()) showLogin(); else startApp();
window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast(String(e.reason?.message || e.reason || 'Unexpected error'), 'error', 4500); });

// service worker for install-as-app + offline shell
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
