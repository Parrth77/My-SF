import { OBJECTS, OBJECT_NAMES, field, displayValue, fmtMoney, fmtDate, parseDate, rel } from './schema.js';
import * as sf from './sf.js';
import * as R from './reports.js';
import * as demo from './demo.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = () => $('#main');

const ui = { obj: 'Opportunity', search: {}, sort: {}, filter: {} };

// ---------- organize: pins and lists (kept on the phone) ----------
const pins = () => sf.store.get('pins', []);
const isPinned = id => pins().some(p => p.id === id);
function togglePin(ref) {
  const p = pins();
  sf.store.set('pins', isPinned(ref.id) ? p.filter(x => x.id !== ref.id) : [ref, ...p]);
}
const lists = () => sf.store.get('lists', []);
const saveLists = l => sf.store.set('lists', l);
function refOf(obj, r) { return { obj, id: r.Id, title: titleOf(obj, r), sub: OBJECTS[obj].subtitle(r) }; }
function titleOf(obj, r) { return r[OBJECTS[obj].title] || [r.FirstName, r.LastName].filter(Boolean).join(' ') || '(no name)'; }

// ---------- shell ----------
function setHeader(title, { back = false, actions = '' } = {}) {
  $('#hdr-title').textContent = title;
  $('#hdr-back').hidden = !back;
  $('#hdr-actions').innerHTML = actions;
  document.title = title + ' · My Salesforce';
}
function setTab(name) { $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === name)); }

function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ''), 2600);
}

function loading() { main().innerHTML = '<div class="loading"><div class="spin"></div></div>'; }

function showError(e) {
  if (e && e.auth) { location.hash = '#/settings'; toast(e.message, true); return; }
  main().innerHTML = `<div class="empty"><div class="big">⚠️</div><p>${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">Try again</button></div>`;
}

function sheet(html, bind) {
  const s = $('#sheet');
  s.innerHTML = `<div class="sheet-bg"></div><div class="sheet-card">${html}</div>`;
  s.hidden = false;
  const close = () => { s.hidden = true; s.innerHTML = ''; };
  $('.sheet-bg', s).onclick = close;
  bind && bind(s, close);
  return close;
}

// ---------- routing ----------
const routes = [
  [/^#\/?$/, home],
  [/^#\/welcome$/, welcome],
  [/^#\/records(?:\/(\w+))?$/, records],
  [/^#\/r\/(\w+)\/(\w+)$/, detail],
  [/^#\/edit\/(\w+)\/(\w+)$/, (o, i) => editForm(o, i)],
  [/^#\/new\/(\w+)(?:\?(.*))?$/, (o, qs) => editForm(o, null, qs)],
  [/^#\/lists$/, listsView],
  [/^#\/list\/(\w+)$/, listView],
  [/^#\/reports$/, reportsView],
  [/^#\/report\/([\w-]+)$/, reportView],
  [/^#\/build\/([\w-]+)$/, builder],
  [/^#\/settings$/, settingsView],
];

async function route() {
  const h = location.hash || '#/';
  if (sf.mode() === 'none' && !/^#\/(welcome|settings)$/.test(h)) { location.replace('#/welcome'); return; }
  $('#sheet').hidden = true;
  document.body.classList.toggle('demo', sf.mode() === 'demo');
  for (const [re, fn] of routes) {
    const m = re.exec(h);
    if (m) {
      window.scrollTo(0, 0);
      try { await fn(...m.slice(1)); } catch (e) { console.error(e); showError(e); }
      return;
    }
  }
  location.replace('#/');
}

// ---------- welcome ----------
function welcome() {
  setTab(''); setHeader('Welcome');
  document.body.classList.add('no-tabs');
  main().innerHTML = `
    <div class="welcome">
      <div class="logo">☁️</div>
      <h1>My Salesforce</h1>
      <p>Your accounts, deals, leads and tasks in one simple app, with reports built for how you sell.</p>
      <button class="btn primary wide" id="go-demo">Try it with sample data</button>
      <button class="btn wide" id="go-live">Connect my Salesforce</button>
      <p class="fine">Sample data stays on this phone. You can switch to your real Salesforce any time in Settings.</p>
    </div>`;
  $('#go-demo').onclick = () => { sf.startDemo(); document.body.classList.remove('no-tabs'); location.hash = '#/'; };
  $('#go-live').onclick = () => { document.body.classList.remove('no-tabs'); location.hash = '#/settings'; };
}

// ---------- home ----------
async function home() {
  setTab('home');
  setHeader('Home', { actions: `<button class="icon-btn" id="refresh" aria-label="Refresh">↻</button>` });
  loading();
  const [opps, tasks, leads, user] = await Promise.all([sf.list('Opportunity'), sf.list('Task'), sf.list('Lead'), sf.me().catch(() => ({}))]);
  const openOpps = opps.filter(o => !o.IsClosed);
  const pipe = openOpps.reduce((s, o) => s + (+o.Amount || 0), 0);
  const q = R.run(R.findReport('b-quarter'), opps);
  const won = R.run({ object: 'Opportunity', filters: [{ field: 'IsWon', op: 'true' }, { field: 'CloseDate', op: 'this_quarter' }], measure: { fn: 'sum', field: 'Amount' } }, opps);
  const openTasks = tasks.filter(t => !t.IsClosed);
  const due = R.run({ object: 'Task', filters: [{ field: 'IsClosed', op: 'false' }, { field: 'ActivityDate', op: 'next_n_days', value: 0 }], sortRecords: 'ActivityDate' }, tasks).records;
  const overdue = R.run({ object: 'Task', filters: [{ field: 'IsClosed', op: 'false' }, { field: 'ActivityDate', op: 'overdue' }], sortRecords: 'ActivityDate' }, tasks).records;
  const soon = R.run({ object: 'Opportunity', filters: [{ field: 'IsClosed', op: 'false' }, { field: 'CloseDate', op: 'next_n_days', value: 30 }], sortRecords: 'CloseDate' }, opps).records;
  const hot = leads.filter(l => l.Rating === 'Hot' && !/^Closed/.test(l.Status || ''));
  const hr = new Date().getHours();
  const hello = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = (user.name || '').split(' ')[0];
  const p = pins();

  main().innerHTML = `
    <h2 class="hello">${hello}${firstName && firstName !== 'Demo' ? ', ' + esc(firstName) : ''}</h2>
    <div class="tiles">
      <a class="tile" href="#/report/b-pipeline"><span>Open pipeline</span><b>${fmtMoney(pipe, true)}</b><small>${openOpps.length} deals</small></a>
      <a class="tile" href="#/report/b-quarter"><span>Closing this quarter</span><b>${fmtMoney(q.total, true)}</b><small>${q.count} deals</small></a>
      <a class="tile" href="#/report/b-winloss"><span>Won this quarter</span><b>${fmtMoney(won.total, true)}</b><small>${won.count} deals</small></a>
      <a class="tile ${overdue.length ? 'warn' : ''}" href="#/report/b-overdue"><span>Overdue tasks</span><b>${overdue.length}</b><small>${openTasks.length} open in total</small></a>
    </div>
    ${p.length ? `<h3 class="sec">📌 Pinned</h3><div class="card-list">${p.slice(0, 6).map(refRow).join('')}</div>` : ''}
    <h3 class="sec">Due today ${overdue.length ? `<a href="#/report/b-overdue" class="sec-link">${overdue.length} overdue</a>` : ''}</h3>
    <div class="card-list">${due.length ? due.slice(0, 8).map(taskRow).join('') : '<div class="none">Nothing due today 🎉</div>'}</div>
    <h3 class="sec">Closing in the next 30 days</h3>
    <div class="card-list">${soon.length ? soon.slice(0, 8).map(r => row('Opportunity', r)).join('') : '<div class="none">No deals closing soon</div>'}</div>
    ${hot.length ? `<h3 class="sec">🔥 Hot leads</h3><div class="card-list">${hot.slice(0, 5).map(r => row('Lead', r)).join('')}</div>` : ''}
    <div class="spacer"></div>`;
  bindTaskChecks();
  $('#refresh').onclick = () => { sf.clearCache(); home(); };
}

function refRow(p) {
  const o = OBJECTS[p.obj];
  return `<a class="row" href="#/r/${p.obj}/${p.id}"><span class="ico">${o.icon}</span><span class="txt"><b>${esc(p.title)}</b><small>${esc(p.sub || o.label)}</small></span><span class="chev">›</span></a>`;
}

function row(obj, r) {
  const o = OBJECTS[obj];
  const badge = o.badge ? o.badge(r) : '';
  const amt = o.amount && r[o.amount] != null ? `<span class="amt">${fmtMoney(r[o.amount], true)}</span>` : '';
  return `<a class="row" href="#/r/${obj}/${r.Id}"><span class="ico">${o.icon}</span><span class="txt"><b>${esc(titleOf(obj, r))}</b><small>${esc(o.subtitle(r))}</small>${badge ? `<i class="badge ${badgeClass(badge)}">${esc(badge)}</i>` : ''}</span>${amt}<span class="chev">›</span></a>`;
}

function taskRow(r) {
  const od = !r.IsClosed && r.ActivityDate && parseDate(r.ActivityDate) < new Date(new Date().toDateString());
  return `<div class="row task ${r.IsClosed ? 'done' : ''}"><button class="check" data-task="${r.Id}" aria-label="Mark complete">${r.IsClosed ? '✓' : ''}</button><a class="txt" href="#/r/Task/${r.Id}"><b>${esc(r.Subject)}</b><small class="${od ? 'red' : ''}">${esc(OBJECTS.Task.subtitle(r))}</small></a>${r.Priority === 'High' ? '<i class="badge hot">High</i>' : ''}</div>`;
}

function bindTaskChecks(after) {
  $$('[data-task]').forEach(b => b.onclick = async e => {
    e.preventDefault();
    const rowEl = b.closest('.row');
    const done = !rowEl.classList.contains('done');
    rowEl.classList.toggle('done', done); b.textContent = done ? '✓' : '';
    try { await sf.update('Task', b.dataset.task, { Status: done ? 'Completed' : 'Not Started' }); toast(done ? 'Task completed' : 'Task reopened'); after && after(); }
    catch (err) { rowEl.classList.toggle('done', !done); b.textContent = done ? '' : '✓'; toast(err.message, true); }
  });
}

function badgeClass(b) {
  if (/won|completed|customer|converted/i.test(b)) return 'good';
  if (/lost|not converted|deferred/i.test(b)) return 'mute';
  if (/hot|negotiation|high/i.test(b)) return 'hot';
  return '';
}

// ---------- records ----------
const QUICK = {
  Opportunity: [['open', 'Open', [{ field: 'IsClosed', op: 'false' }]], ['won', 'Won', [{ field: 'IsWon', op: 'true' }]], ['lost', 'Lost', [{ field: 'IsClosed', op: 'true' }, { field: 'IsWon', op: 'false' }]], ['all', 'All', []]],
  Task: [['open', 'Open', [{ field: 'IsClosed', op: 'false' }]], ['overdue', 'Overdue', [{ field: 'IsClosed', op: 'false' }, { field: 'ActivityDate', op: 'overdue' }]], ['done', 'Done', [{ field: 'IsClosed', op: 'true' }]], ['all', 'All', []]],
  Lead: [['open', 'Open', [{ field: 'Status', op: 'notin', value: ['Closed - Converted', 'Closed - Not Converted'] }]], ['hot', 'Hot', [{ field: 'Rating', op: 'eq', value: 'Hot' }]], ['all', 'All', []]],
  Account: [['all', 'All', []], ['cust', 'Customers', [{ field: 'Type', op: 'contains', value: 'Customer' }]], ['prospect', 'Prospects', [{ field: 'Type', op: 'eq', value: 'Prospect' }]], ['hot', 'Hot', [{ field: 'Rating', op: 'eq', value: 'Hot' }]]],
  Contact: [['all', 'All', []], ['recent', 'Active (30 days)', [{ field: 'LastActivityDate', op: 'last_n_days', value: 30 }]]],
};

async function records(obj) {
  if (obj && OBJECTS[obj]) ui.obj = obj;
  obj = ui.obj;
  const o = OBJECTS[obj];
  setTab('records');
  setHeader(o.plural, { actions: `<button class="icon-btn" id="refresh" aria-label="Refresh">↻</button><a class="icon-btn plus" href="#/new/${obj}" aria-label="New">＋</a>` });
  const sort = ui.sort[obj] || o.sorts[0][0];
  const quick = ui.filter[obj] || QUICK[obj][0][0];
  main().innerHTML = `
    <div class="seg scroll">${OBJECT_NAMES.map(n => `<a href="#/records/${n}" class="${n === obj ? 'on' : ''}">${OBJECTS[n].icon} ${OBJECTS[n].short || OBJECTS[n].plural}</a>`).join('')}</div>
    <div class="searchbar"><input type="search" id="q" placeholder="Search ${esc(o.plural.toLowerCase())}" value="${esc(ui.search[obj] || '')}" autocomplete="off"></div>
    <div class="filters">
      <div class="chips">${QUICK[obj].map(([k, l]) => `<button data-q="${k}" class="chip ${k === quick ? 'on' : ''}">${l}</button>`).join('')}</div>
      <select id="sort" aria-label="Sort">${o.sorts.map(([k, l]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div id="results"><div class="loading"><div class="spin"></div></div></div>`;
  let rows;
  const draw = () => {
    const term = (ui.search[obj] || '').toLowerCase().trim();
    const flt = QUICK[obj].find(x => x[0] === (ui.filter[obj] || QUICK[obj][0][0]))[2];
    let rs = rows.filter(r => flt.every(f => R.matches(r, obj, f)));
    if (term) rs = rs.filter(r => o.fields.some(f => displayValue(r, f).toLowerCase().includes(term)));
    const s = ui.sort[obj] || o.sorts[0][0];
    const [k, desc] = s[0] === '-' ? [s.slice(1), true] : [s, false];
    rs.sort((a, b) => {
      const x = a[k], y = b[k];
      if (x == null || x === '') return 1; if (y == null || y === '') return -1;
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * (desc ? -1 : 1);
    });
    const total = o.amount ? rs.reduce((t, r) => t + (+r[o.amount] || 0), 0) : null;
    $('#results').innerHTML = `<div class="count">${rs.length} ${rs.length === 1 ? o.label.toLowerCase() : o.plural.toLowerCase()}${total != null ? ' · ' + fmtMoney(total) : ''}</div>
      <div class="card-list">${rs.slice(0, 300).map(r => obj === 'Task' ? taskRow(r) : row(obj, r)).join('') || '<div class="none">Nothing matches</div>'}</div>
      ${rs.length > 300 ? '<p class="fine center">Showing the first 300. Search to narrow down.</p>' : ''}<div class="spacer"></div>`;
    if (obj === 'Task') bindTaskChecks();
  };
  $('#q').oninput = e => { ui.search[obj] = e.target.value; draw(); };
  $('#sort').onchange = e => { ui.sort[obj] = e.target.value; draw(); };
  $$('[data-q]').forEach(b => b.onclick = () => { ui.filter[obj] = b.dataset.q; $$('[data-q]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#refresh').onclick = async () => { rows = await sf.list(obj, { force: true }); draw(); toast('Refreshed'); };
  $('.seg .on').scrollIntoView({ inline: 'center', block: 'nearest' });
  rows = await sf.list(obj);
  draw();
}

// ---------- record detail ----------
async function detail(obj, id) {
  const o = OBJECTS[obj];
  setTab(obj === 'Task' && false ? 'home' : 'records');
  setHeader(o.label, { back: true, actions: `<a class="icon-btn txt" href="#/edit/${obj}/${id}">Edit</a>` });
  loading();
  const r = await sf.get(obj, id);
  const ref = refOf(obj, r);
  const badge = o.badge ? o.badge(r) : '';
  const phone = r.MobilePhone || r.Phone;
  const d = await sf.describe(obj).catch(() => null);
  const stageField = obj === 'Opportunity' ? 'StageName' : obj === 'Lead' ? 'Status' : obj === 'Task' ? 'Status' : null;
  const canEditStage = stageField && (!d || !d[stageField] || d[stageField].updateable);
  const inLists = lists().filter(l => l.items.some(i => i.id === id));

  const shown = o.fields.filter(f => !f.hidden && f.name !== o.title && displayValue(r, f) !== '');
  main().innerHTML = `
    <div class="hero">
      <div class="hero-ico">${o.icon}</div>
      <h1>${esc(titleOf(obj, r))}</h1>
      <p>${esc(o.subtitle(r))}</p>
      ${badge ? `<i class="badge ${badgeClass(badge)}">${esc(badge)}</i>` : ''}
      ${o.amount && r[o.amount] != null ? `<div class="hero-amt">${fmtMoney(r[o.amount])}</div>` : ''}
    </div>
    <div class="actions">
      ${phone ? `<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}"><span>📞</span>Call</a>` : ''}
      ${r.Email ? `<a href="mailto:${esc(r.Email)}"><span>✉️</span>Email</a>` : ''}
      ${obj !== 'Task' ? `<a href="#/new/Task?${taskLink(obj, r)}"><span>📝</span>Task</a>` : ''}
      <button id="pin"><span>📌</span>${isPinned(id) ? 'Unpin' : 'Pin'}</button>
      <button id="addlist"><span>🗂️</span>List</button>
    </div>
    ${canEditStage ? `<h3 class="sec">${field(obj, stageField).label}</h3>
      <div class="chips stage">${(field(obj, stageField).options || []).map(v => `<button class="chip ${v === r[stageField] ? 'on' : ''}" data-stage="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : ''}
    ${inLists.length ? `<p class="fine">In lists: ${inLists.map(l => `<a href="#/list/${l.id}">${esc(l.emoji)} ${esc(l.name)}</a>`).join(', ')}</p>` : ''}
    <h3 class="sec">Details</h3>
    <div class="fields">${shown.map(f => `<div class="f"><span>${esc(f.label)}</span><b>${fieldHtml(r, f)}</b></div>`).join('') || '<div class="none">No details yet</div>'}</div>
    <div id="related"></div>
    <div class="spacer"></div>`;

  $('#pin').onclick = () => { togglePin(ref); toast(isPinned(id) ? 'Pinned to Home' : 'Unpinned'); detail(obj, id); };
  $('#addlist').onclick = () => pickList(ref, () => detail(obj, id));
  $$('[data-stage]').forEach(b => b.onclick = async () => {
    const v = b.dataset.stage;
    $$('[data-stage]').forEach(x => x.classList.toggle('on', x === b));
    try { await sf.update(obj, id, { [stageField]: v }); toast('Saved: ' + v); detail(obj, id); }
    catch (e) { toast(e.message, true); detail(obj, id); }
  });

  // related lists
  const parts = await Promise.all(o.related.map(async rl => ({ rl, rows: await sf.related(rl.object, rl.field, id).catch(() => []) })));
  if (obj === 'Contact' && r.AccountId) parts.unshift({ rl: { object: 'Account', label: 'Account' }, rows: [await sf.get('Account', r.AccountId).catch(() => null)].filter(Boolean) });
  if (obj === 'Opportunity' && r.AccountId) parts.unshift({ rl: { object: 'Account', label: 'Account' }, rows: [await sf.get('Account', r.AccountId).catch(() => null)].filter(Boolean) });
  const relEl = $('#related');
  if (!relEl) return;
  relEl.innerHTML = parts.map(({ rl, rows }) => `
    <h3 class="sec">${esc(rl.label)} <small>${rows.length}</small>${rl.field ? ` <a class="sec-link" href="#/new/${rl.object}?${newLink(rl, obj, r)}">＋ Add</a>` : ''}</h3>
    <div class="card-list">${rows.length ? rows.slice(0, 20).map(x => rl.object === 'Task' ? taskRow(x) : row(rl.object, x)).join('') : '<div class="none">None yet</div>'}</div>`).join('');
  bindTaskChecks();
}

function taskLink(obj, r) {
  if (obj === 'Contact' || obj === 'Lead') return 'WhoId=' + r.Id + (r.AccountId ? '&WhatId=' + r.AccountId : '') + '&_label=' + encodeURIComponent(titleOf(obj, r));
  return 'WhatId=' + r.Id + '&_label=' + encodeURIComponent(titleOf(obj, r));
}
function newLink(rl, obj, r) {
  if (rl.object === 'Task') return taskLink(obj, r);
  return rl.field + '=' + r.Id + '&_label=' + encodeURIComponent(titleOf(obj, r));
}

function fieldHtml(r, f) {
  const v = displayValue(r, f);
  if (f.type === 'email') return `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
  if (f.type === 'phone') return `<a href="tel:${esc(v.replace(/[^\d+]/g, ''))}">${esc(v)}</a>`;
  if (f.type === 'url') return `<a href="${esc(/^https?:/.test(v) ? v : 'https://' + v)}" target="_blank" rel="noopener">${esc(v)}</a>`;
  if (f.type === 'lookup' && f.target && r[f.name]) return `<a href="#/r/${f.target}/${esc(r[f.name])}">${esc(v)}</a>`;
  if (f.type === 'textarea') return esc(v).replace(/\n/g, '<br>');
  return esc(v);
}

// ---------- edit / create ----------
async function editForm(obj, id, qs) {
  const o = OBJECTS[obj];
  const isNew = !id;
  setTab('records');
  setHeader(isNew ? 'New ' + o.label : 'Edit ' + o.label, { back: true });
  loading();
  const params = new URLSearchParams(qs || '');
  const r = isNew ? {} : await sf.get(obj, id);
  const d = await sf.describe(obj).catch(() => null);
  if (isNew) {
    for (const [k, v] of params) if (!k.startsWith('_')) r[k] = v;
    if (obj === 'Task') { r.Status = 'Not Started'; r.Priority = 'Normal'; r.ActivityDate = isoDate(new Date()); }
    if (obj === 'Opportunity') { r.StageName = 'Prospecting'; }
    if (obj === 'Lead') { r.Status = 'Open - Not Contacted'; }
  }
  const editable = f => {
    if (f.hidden) return false;
    if (f.ro) return isNew && params.has(f.name);
    if (d && d[f.name]) return isNew ? d[f.name].createable : d[f.name].updateable;
    return true;
  };
  const fields = o.fields.filter(f => editable(f) || (!isNew && !f.hidden && f.ro === undefined));
  const label = params.get('_label');
  main().innerHTML = `
    <form id="form" class="form" novalidate>
      ${fields.map(f => inputHtml(f, r, editable(f), label)).join('')}
      <button class="btn primary wide" type="submit">${isNew ? 'Create' : 'Save changes'}</button>
      <div class="spacer"></div>
    </form>`;

  $$('[data-lookup]').forEach(b => b.onclick = () => lookupPicker(field(obj, b.dataset.lookup).target, (pickId, pickName) => {
    $(`[name="${b.dataset.lookup}"]`).value = pickId;
    b.textContent = pickName || 'Choose…';
  }));

  $('#form').onsubmit = async e => {
    e.preventDefault();
    const vals = {};
    for (const f of fields) {
      if (!editable(f)) continue;
      const el = $(`[name="${f.name}"]`);
      if (!el) continue;
      let v = f.type === 'bool' ? el.checked : el.value.trim();
      if (['currency', 'number', 'percent'].includes(f.type)) v = v === '' ? null : Number(v.replace(/[$,%\s]/g, ''));
      else if (v === '') v = null;
      if (f.required && (v == null)) { toast(f.label + ' is required', true); el.focus(); return; }
      if (isNew ? v != null : (v ?? null) !== (r[f.name] ?? null)) vals[f.name] = v;
    }
    if (!isNew && !Object.keys(vals).length) { history.back(); return; }
    const btn = $('#form button[type=submit]'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (isNew) { const nid = await sf.create(obj, vals); toast(o.label + ' created'); location.replace(`#/r/${obj}/${nid}`); }
      else { await sf.update(obj, id, vals); toast('Saved'); history.back(); }
    } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = isNew ? 'Create' : 'Save changes'; }
  };
}

function isoDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

function inputHtml(f, r, canEdit, label) {
  const v = r[f.name];
  const lab = `<label for="i-${f.name}">${esc(f.label)}${f.required ? ' *' : ''}</label>`;
  if (!canEdit) return `<div class="fi ro">${lab}<div class="rov">${esc(displayValue(r, f)) || '—'}</div></div>`;
  const val = esc(v ?? '');
  switch (f.type) {
    case 'textarea': return `<div class="fi">${lab}<textarea id="i-${f.name}" name="${f.name}" rows="4">${val}</textarea></div>`;
    case 'picklist': {
      const opts = [...new Set([...(f.options || []), ...(v ? [v] : [])])];
      return `<div class="fi">${lab}<select id="i-${f.name}" name="${f.name}"><option value="">—</option>${opts.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
    }
    case 'date': return `<div class="fi">${lab}<input type="date" id="i-${f.name}" name="${f.name}" value="${val}"></div>`;
    case 'currency': case 'number': case 'percent': return `<div class="fi">${lab}<input inputmode="decimal" id="i-${f.name}" name="${f.name}" value="${val}" placeholder="${f.type === 'currency' ? '$' : f.type === 'percent' ? '%' : ''}"></div>`;
    case 'email': return `<div class="fi">${lab}<input type="email" id="i-${f.name}" name="${f.name}" value="${val}" autocapitalize="off"></div>`;
    case 'phone': return `<div class="fi">${lab}<input type="tel" id="i-${f.name}" name="${f.name}" value="${val}"></div>`;
    case 'url': return `<div class="fi">${lab}<input type="url" id="i-${f.name}" name="${f.name}" value="${val}" autocapitalize="off"></div>`;
    case 'bool': return `<div class="fi row-in">${lab}<input type="checkbox" id="i-${f.name}" name="${f.name}" ${v ? 'checked' : ''}></div>`;
    case 'lookup': {
      const name = (f.rel && rel(r, f.rel)) || (v ? label : '') || '';
      if (!f.target) return `<div class="fi ro">${lab}<input type="hidden" name="${f.name}" value="${val}"><div class="rov">${esc(name) || '—'}</div></div>`;
      return `<div class="fi">${lab}<input type="hidden" name="${f.name}" value="${val}"><button type="button" class="lookup" data-lookup="${f.name}">${esc(name) || 'Choose…'}</button></div>`;
    }
    default: return `<div class="fi">${lab}<input id="i-${f.name}" name="${f.name}" value="${val}"></div>`;
  }
}

function lookupPicker(target, done) {
  sheet(`<h3>Choose ${esc(OBJECTS[target].label.toLowerCase())}</h3>
    <input type="search" id="lk-q" placeholder="Type to search" autocomplete="off">
    <div id="lk-res" class="card-list"></div>
    <button class="btn wide" id="lk-clear">Clear</button>`, (s, close) => {
    const inp = $('#lk-q', s);
    let t;
    const go = async () => {
      const term = inp.value.trim();
      const res = term.length < 2 ? (await sf.list(target)).slice(0, 15) : await sf.search(target, term);
      $('#lk-res', s).innerHTML = res.map(x => `<button class="row" data-pick="${x.Id}" data-name="${esc(x.Name)}"><span class="txt"><b>${esc(x.Name)}</b></span></button>`).join('') || '<div class="none">No matches</div>';
      $$('[data-pick]', s).forEach(b => b.onclick = () => { done(b.dataset.pick, b.dataset.name); close(); });
    };
    inp.oninput = () => { clearTimeout(t); t = setTimeout(go, 250); };
    $('#lk-clear', s).onclick = () => { done('', ''); close(); };
    go(); setTimeout(() => inp.focus(), 50);
  });
}

// ---------- lists (organize) ----------
const EMOJI = ['⭐', '🔥', '🎯', '💼', '🤝', '📞', '🗓️', '🧊', '🚀', '💡'];

function pickList(ref, after) {
  const ls = lists();
  sheet(`<h3>Add to a list</h3>
    <div class="card-list">${ls.map(l => {
      const has = l.items.some(i => i.id === ref.id);
      return `<button class="row" data-l="${l.id}"><span class="ico">${esc(l.emoji)}</span><span class="txt"><b>${esc(l.name)}</b><small>${l.items.length} items</small></span><span class="chk">${has ? '✓' : ''}</span></button>`;
    }).join('') || '<div class="none">No lists yet</div>'}</div>
    <div class="newlist"><input id="nl" placeholder="New list name, e.g. Q1 renewals"><button class="btn primary" id="nlb">Add</button></div>`, (s, close) => {
    $$('[data-l]', s).forEach(b => b.onclick = () => {
      const all = lists(); const l = all.find(x => x.id === b.dataset.l);
      const has = l.items.some(i => i.id === ref.id);
      l.items = has ? l.items.filter(i => i.id !== ref.id) : [ref, ...l.items];
      saveLists(all); toast(has ? 'Removed from ' + l.name : 'Added to ' + l.name); close(); after && after();
    });
    $('#nlb', s).onclick = () => {
      const name = $('#nl', s).value.trim(); if (!name) return;
      const all = lists();
      all.push({ id: 'l' + Date.now(), name, emoji: EMOJI[all.length % EMOJI.length], items: [ref] });
      saveLists(all); toast('Added to ' + name); close(); after && after();
    };
  });
}

function listsView() {
  setTab('lists');
  setHeader('My lists', { actions: `<button class="icon-btn plus" id="newl" aria-label="New list">＋</button>` });
  const ls = lists(); const p = pins();
  main().innerHTML = `
    <p class="fine">Group records your way, like “Q1 renewals” or “Call this week”. Lists live on this phone and don't change anything in Salesforce.</p>
    <div class="card-list">
      <a class="row" href="#/list/pinned"><span class="ico">📌</span><span class="txt"><b>Pinned</b><small>${p.length} items · shown on Home</small></span><span class="chev">›</span></a>
      ${ls.map(l => `<a class="row" href="#/list/${l.id}"><span class="ico">${esc(l.emoji)}</span><span class="txt"><b>${esc(l.name)}</b><small>${l.items.length} items</small></span><span class="chev">›</span></a>`).join('')}
    </div>
    ${ls.length ? '' : '<div class="none">Tip: open any record and tap “List” to start one.</div>'}`;
  $('#newl').onclick = () => sheet(`<h3>New list</h3><input id="nl" placeholder="List name"><div class="emojis">${EMOJI.map((e, i) => `<button class="em ${i === 0 ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div><button class="btn primary wide" id="nlb">Create list</button>`, (s, close) => {
    let emoji = EMOJI[0];
    $$('[data-e]', s).forEach(b => b.onclick = () => { emoji = b.dataset.e; $$('[data-e]', s).forEach(x => x.classList.toggle('on', x === b)); });
    $('#nlb', s).onclick = () => {
      const name = $('#nl', s).value.trim(); if (!name) return;
      const all = lists(); all.push({ id: 'l' + Date.now(), name, emoji, items: [] }); saveLists(all); close(); listsView();
    };
    setTimeout(() => $('#nl', s).focus(), 50);
  });
}

function listView(lid) {
  setTab('lists');
  const isPins = lid === 'pinned';
  const l = isPins ? { name: 'Pinned', emoji: '📌', items: pins() } : lists().find(x => x.id === lid);
  if (!l) { location.replace('#/lists'); return; }
  setHeader(l.emoji + ' ' + l.name, { back: true, actions: isPins ? '' : `<button class="icon-btn txt" id="ledit">Edit</button>` });
  const draw = (editing) => {
    main().innerHTML = `<div class="card-list">${l.items.map(i => editing
      ? `<div class="row"><span class="ico">${OBJECTS[i.obj].icon}</span><span class="txt"><b>${esc(i.title)}</b><small>${esc(i.sub || '')}</small></span><button class="rm" data-rm="${i.id}">Remove</button></div>`
      : refRow(i)).join('') || '<div class="none">Empty. Open any record and tap “' + (isPins ? 'Pin' : 'List') + '” to add it here.</div>'}</div>
      ${editing && !isPins ? '<button class="btn danger wide" id="ldel">Delete this list</button>' : ''}<div class="spacer"></div>`;
    $$('[data-rm]').forEach(b => b.onclick = () => {
      l.items = l.items.filter(i => i.id !== b.dataset.rm);
      if (isPins) sf.store.set('pins', l.items); else { const all = lists(); all.find(x => x.id === lid).items = l.items; saveLists(all); }
      draw(true);
    });
    const del = $('#ldel');
    if (del) del.onclick = () => { if (confirm('Delete list “' + l.name + '”? Records in Salesforce are not affected.')) { saveLists(lists().filter(x => x.id !== lid)); location.replace('#/lists'); } };
  };
  if (isPins) setHeader('📌 Pinned', { back: true, actions: `<button class="icon-btn txt" id="ledit">Edit</button>` });
  let editing = false;
  $('#ledit').onclick = () => { editing = !editing; $('#ledit').textContent = editing ? 'Done' : 'Edit'; draw(editing); };
  draw(false);
}

// ---------- reports ----------
function reportsView() {
  setTab('reports');
  setHeader('Reports', { actions: `<a class="icon-btn plus" href="#/build/new" aria-label="New report">＋</a>` });
  const mine = R.myReports();
  main().innerHTML = `
    <a class="btn primary wide" href="#/build/new">＋ Build a custom report</a>
    ${mine.length ? `<h3 class="sec">My reports</h3><div class="card-list">${mine.map(rpRow).join('')}</div>` : ''}
    <h3 class="sec">Ready-made for account managers</h3>
    <div class="card-list">${R.BUILT_IN.map(rpRow).join('')}</div>
    <div class="spacer"></div>`;
}
function rpRow(d) {
  return `<a class="row" href="#/report/${d.id}"><span class="ico">${d.icon || '📈'}</span><span class="txt"><b>${esc(d.name)}</b><small>${OBJECTS[d.object].plural}${d.groupBy ? ' by ' + esc(field(d.object, d.groupBy).label.toLowerCase()) : ''}</small></span><span class="chev">›</span></a>`;
}

async function reportView(rid) {
  const def = R.findReport(rid);
  if (!def) { location.replace('#/reports'); return; }
  setTab('reports');
  const builtIn = rid.startsWith('b-');
  setHeader('Report', { back: true, actions: `<a class="icon-btn txt" href="#/build/${builtIn ? 'copy-' + rid : rid}">${builtIn ? 'Customize' : 'Edit'}</a>` });
  loading();
  const rows = await sf.list(def.object);
  main().innerHTML = `<h2 class="rp-title">${esc(def.icon || '📈')} ${esc(def.name)}</h2>${reportHtml(def, rows)}<div class="spacer"></div>`;
  bindReport(def);
}

function reportHtml(def, rows) {
  const res = R.run(def, rows);
  const o = OBJECTS[def.object];
  const fmt = v => R.formatMeasure(v, res);
  const isMoney = res.measureField && res.measureField.type === 'currency';
  const fmtShort = v => isMoney ? fmtMoney(v, true) : fmt(v);
  let extra = '';
  if (def.winRate) {
    const won = res.records.filter(r => r.IsWon), lost = res.records.filter(r => !r.IsWon);
    const rate = res.count ? Math.round(won.length / res.count * 100) : 0;
    extra = `<div class="tile"><span>Win rate</span><b>${rate}%</b><small>${won.length} won · ${lost.length} lost</small></div>`;
  }
  const filters = (def.filters || []).map(f => R.describeFilter(def.object, f)).filter(Boolean);
  const max = res.groups ? Math.max(...res.groups.map(g => Math.abs(g.value)), 1) : 1;
  return `
    ${filters.length ? `<p class="fine">${esc(o.plural)}: ${filters.map(esc).join(' · ')}</p>` : `<p class="fine">All ${esc(o.plural.toLowerCase())}</p>`}
    <div class="tiles">
      <div class="tile"><span>Records</span><b>${res.count.toLocaleString()}</b></div>
      ${res.measure.fn !== 'count' && res.measureField ? `<div class="tile"><span>${res.measure.fn === 'avg' ? 'Average' : 'Total'} ${esc(res.measureField.label.toLowerCase())}</span><b>${fmtShort(res.total)}</b></div>` : ''}
      ${extra}
    </div>
    ${res.groups ? `<div class="chart">${res.groups.map((g, i) => `
      <button class="bar" data-g="${i}">
        <span class="bl">${esc(g.label)}</span>
        <span class="bt"><span class="bf" style="width:${Math.max(2, Math.abs(g.value) / max * 100)}%"></span></span>
        <span class="bv">${fmtShort(g.value)}${res.measure.fn !== 'count' ? `<small>${g.count}</small>` : ''}</span>
      </button>
      <div class="grp" id="g${i}" hidden><div class="card-list">${g.records.slice(0, 100).map(r => def.object === 'Task' ? taskRow(r) : row(def.object, r)).join('')}</div></div>`).join('') || '<div class="none">No matching records</div>'}</div>
      <p class="fine center">Tap a bar to see its records.</p>`
    : `<div class="card-list">${res.records.slice(0, 200).map(r => def.object === 'Task' ? taskRow(r) : row(def.object, r)).join('') || '<div class="none">No matching records 🎉</div>'}</div>`}`;
}
function bindReport() {
  $$('[data-g]').forEach(b => b.onclick = () => { const g = $('#g' + b.dataset.g); g.hidden = !g.hidden; b.classList.toggle('open', !g.hidden); });
  bindTaskChecks();
}

// ---------- report builder ----------
async function builder(rid) {
  setTab('reports');
  let def;
  if (rid === 'new') def = { id: 'm' + Date.now(), name: '', icon: '📈', object: 'Opportunity', filters: [{ field: 'IsClosed', op: 'false' }], groupBy: 'StageName', measure: { fn: 'sum', field: 'Amount' } };
  else if (rid.startsWith('copy-')) { def = JSON.parse(JSON.stringify(R.findReport(rid.slice(5)))); def.id = 'm' + Date.now(); def.name = def.name + ' (my version)'; }
  else def = JSON.parse(JSON.stringify(R.findReport(rid)));
  if (!def) { location.replace('#/reports'); return; }
  const existing = R.myReports().some(r => r.id === def.id);
  setHeader(existing ? 'Edit report' : 'New report', { back: true });

  const fieldsFor = obj => OBJECTS[obj].fields;
  const numeric = obj => fieldsFor(obj).filter(f => ['currency', 'number', 'percent'].includes(f.type));
  const groupable = obj => fieldsFor(obj).filter(f => ['picklist', 'date', 'lookup', 'bool', 'text'].includes(f.type) && !['Name', 'Subject', 'FirstName', 'LastName', 'Description', 'NextStep', 'Email', 'Phone'].includes(f.name));
  const filterable = obj => fieldsFor(obj).filter(f => f.type !== 'textarea');

  const draw = async () => {
    const o = OBJECTS[def.object];
    main().innerHTML = `
      <div class="form">
        <div class="fi"><label>Report name</label><input id="b-name" value="${esc(def.name)}" placeholder="e.g. My Q1 renewals"></div>
        <div class="fi"><label>Report on</label><div class="chips">${OBJECT_NAMES.map(n => `<button class="chip ${n === def.object ? 'on' : ''}" data-obj="${n}">${OBJECTS[n].icon} ${OBJECTS[n].plural}</button>`).join('')}</div></div>
        <div class="fi"><label>Show only records where</label>
          <div id="b-filters">${def.filters.map((f, i) => filterRow(def.object, f, i, filterable(def.object))).join('')}</div>
          <button class="btn small" id="b-addf">＋ Add a condition</button>
        </div>
        <div class="fi"><label>Group by</label>
          <select id="b-group"><option value="">No grouping (just a list)</option>${groupable(def.object).map(f => `<option value="${f.name}" ${f.name === def.groupBy ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select>
          ${def.groupBy && field(def.object, def.groupBy).type === 'date' ? `<select id="b-dg"><option value="month" ${def.dateGroup !== 'quarter' && def.dateGroup !== 'year' ? 'selected' : ''}>by month</option><option value="quarter" ${def.dateGroup === 'quarter' ? 'selected' : ''}>by quarter</option><option value="year" ${def.dateGroup === 'year' ? 'selected' : ''}>by year</option></select>` : ''}
        </div>
        <div class="fi"><label>Measure</label>
          <select id="b-measure"><option value="count">Count of records</option>${numeric(def.object).map(f => `<option value="sum:${f.name}" ${def.measure.fn === 'sum' && def.measure.field === f.name ? 'selected' : ''}>Total ${esc(f.label.toLowerCase())}</option><option value="avg:${f.name}" ${def.measure.fn === 'avg' && def.measure.field === f.name ? 'selected' : ''}>Average ${esc(f.label.toLowerCase())}</option>`).join('')}</select>
        </div>
        <div class="fi"><label>Sort records by</label>
          <select id="b-sort">${[['', 'Default'], ...o.sorts].map(([k, l]) => `<option value="${k}" ${k === (def.sortRecords || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="btnrow"><button class="btn primary" id="b-save">Save report</button>${existing ? '<button class="btn danger" id="b-del">Delete</button>' : ''}</div>
      </div>
      <h3 class="sec">Preview</h3>
      <div id="b-preview"><div class="loading"><div class="spin"></div></div></div>
      <div class="spacer"></div>`;
    bindBuilder();
    preview();
  };

  const preview = async () => {
    const rows = await sf.list(def.object);
    const p = $('#b-preview'); if (!p) return;
    p.innerHTML = reportHtml(def, rows);
    bindReport();
  };

  const bindBuilder = () => {
    $('#b-name').oninput = e => (def.name = e.target.value);
    $$('[data-obj]').forEach(b => b.onclick = () => {
      def.object = b.dataset.obj; def.filters = []; def.groupBy = ''; def.measure = { fn: 'count' }; def.sortRecords = '';
      draw();
    });
    $('#b-addf').onclick = () => { const f = filterable(def.object)[0]; def.filters.push({ field: f.name, op: R.opsFor(f)[0], value: '' }); draw(); };
    $('#b-group').onchange = e => { def.groupBy = e.target.value; def.dateGroup = 'month'; draw(); };
    const dg = $('#b-dg'); if (dg) dg.onchange = e => { def.dateGroup = e.target.value; preview(); };
    $('#b-measure').onchange = e => { const [fn, fld] = e.target.value.split(':'); def.measure = { fn, field: fld }; preview(); };
    $('#b-sort').onchange = e => { def.sortRecords = e.target.value; preview(); };
    $$('[data-ff]').forEach(s => s.onchange = () => {
      const i = +s.dataset.ff; const f = field(def.object, s.value);
      def.filters[i] = { field: s.value, op: R.opsFor(f)[0], value: '' }; draw();
    });
    $$('[data-fo]').forEach(s => s.onchange = () => {
      const i = +s.dataset.fo; def.filters[i].op = s.value;
      if (R.OPS[s.value].needs === 'days' && !def.filters[i].value) def.filters[i].value = 30;
      draw();
    });
    $$('[data-fv]').forEach(s => s.oninput = s.onchange = () => {
      const i = +s.dataset.fv; def.filters[i].value = s.value;
      clearTimeout(bindBuilder.t); bindBuilder.t = setTimeout(preview, 300);
    });
    $$('[data-fx]').forEach(b => b.onclick = () => { def.filters.splice(+b.dataset.fx, 1); draw(); });
    $('#b-save').onclick = () => {
      if (!def.name.trim()) { toast('Give your report a name', true); $('#b-name').focus(); return; }
      def.filters = def.filters.filter(f => f.op !== 'in' || f.value.length);
      R.saveReport(def); toast('Report saved'); location.replace('#/report/' + def.id);
    };
    const del = $('#b-del');
    if (del) del.onclick = () => { if (confirm('Delete this report?')) { R.deleteReport(def.id); location.replace('#/reports'); } };
  };

  await draw();
}

function filterRow(obj, flt, i, fields) {
  const f = field(obj, flt.field);
  if (flt.op === 'in' || flt.op === 'notin') {
    return `<div class="frow"><div class="fdesc">${esc(R.describeFilter(obj, flt))}</div><button class="rm" data-fx="${i}">✕</button></div>`;
  }
  const op = R.OPS[flt.op] || {};
  let valInput = '';
  if (op.needs === 'days') valInput = `<input inputmode="numeric" data-fv="${i}" value="${esc(flt.value)}" placeholder="days" class="days">`;
  else if (op.needs === 'value') {
    valInput = f.type === 'picklist'
      ? `<select data-fv="${i}"><option value="">Choose…</option>${(f.options || []).map(x => `<option ${x === flt.value ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`
      : `<input data-fv="${i}" value="${esc(flt.value)}" placeholder="value" ${['currency', 'number', 'percent'].includes(f.type) ? 'inputmode="decimal"' : ''}>`;
  }
  return `<div class="frow">
    <select data-ff="${i}">${fields.map(x => `<option value="${x.name}" ${x.name === flt.field ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>
    <select data-fo="${i}">${R.opsFor(f).map(k => `<option value="${k}" ${k === flt.op ? 'selected' : ''}>${esc(R.OPS[k].label)}</option>`).join('')}</select>
    ${valInput}
    <button class="rm" data-fx="${i}" aria-label="Remove">✕</button>
  </div>`;
}

// ---------- settings ----------
async function settingsView() {
  setTab('settings');
  const m = sf.mode();
  document.body.classList.toggle('no-tabs', m === 'none');
  setHeader('Settings', { back: m === 'none' });
  const s = sf.settings();
  const user = m !== 'none' ? await sf.me().catch(() => null) : null;
  main().innerHTML = `
    <h3 class="sec">Connection</h3>
    <div class="fields">
      <div class="f"><span>Status</span><b>${m === 'live' ? '🟢 Connected to Salesforce' : m === 'demo' ? '🟡 Using sample data' : '⚪ Not connected'}</b></div>
      ${user && m === 'live' ? `<div class="f"><span>Signed in as</span><b>${esc(user.name)}</b></div><div class="f"><span>Org</span><b>${esc(user.org)}</b></div>` : ''}
    </div>
    ${document.querySelector('meta[name=sfapp-preview]') ? `<p class="fine">This is a preview with sample data. Signing in to your real Salesforce works from the app's own web address, which I'll send you soon.</p>` : m === 'live' ? `<button class="btn wide" id="signout">Sign out</button>` : `
    <div class="form">
      <p class="fine">Your Salesforce admin gives you these two things once. After that you just tap “Sign in”.</p>
      <div class="fi"><label>Your Salesforce web address</label><input id="s-url" value="${esc(s.loginUrl)}" placeholder="yourcompany.my.salesforce.com" autocapitalize="off" autocorrect="off" inputmode="url"></div>
      <div class="fi"><label>App key (from your admin)</label><input id="s-key" value="${esc(s.clientId)}" placeholder="Long code starting with 3MVG…" autocapitalize="off" autocorrect="off"></div>
      <button class="btn primary wide" id="signin">Sign in to Salesforce</button>
    </div>`}
    <h3 class="sec">Preferences</h3>
    <div class="fields">
      <label class="f toggle"><span>Only show records I own</span><input type="checkbox" id="s-mine" ${s.mineOnly ? 'checked' : ''}></label>
    </div>
    ${m === 'demo' ? `<button class="btn wide" id="resetdemo">Reset sample data</button><button class="btn wide" id="exitdemo">Stop using sample data</button>` : ''}
    <h3 class="sec">Put this app on your home screen</h3>
    <ol class="howto">
      <li>Open this page in <b>Safari</b> on your iPhone.</li>
      <li>Tap the <b>Share</b> button (the square with an arrow pointing up).</li>
      <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
    </ol>
    <p class="fine center">My Salesforce · v1.0 · Your data stays between this phone and Salesforce.</p>
    <div class="spacer"></div>`;
  $('#s-mine').onchange = e => { sf.saveSettings({ ...sf.settings(), mineOnly: e.target.checked }); sf.clearCache(); toast('Saved'); };
  const si = $('#signin');
  if (si) si.onclick = async () => {
    const loginUrl = $('#s-url').value.trim(), clientId = $('#s-key').value.trim();
    if (!loginUrl || !clientId) { toast('Fill in both boxes first', true); return; }
    sf.saveSettings({ ...sf.settings(), loginUrl, clientId });
    try { await sf.beginLogin(); } catch (e) { toast(e.message, true); }
  };
  const so = $('#signout'); if (so) so.onclick = () => { sf.signOut(); location.hash = '#/welcome'; };
  const rd = $('#resetdemo'); if (rd) rd.onclick = () => { demo.reset(); sf.clearCache(); toast('Sample data reset'); };
  const ed = $('#exitdemo'); if (ed) ed.onclick = () => { sf.signOut(); location.hash = '#/welcome'; };
}

// ---------- live picklists ----------
async function loadPicklists() {
  if (sf.mode() !== 'live') return;
  await Promise.all(OBJECT_NAMES.map(async obj => {
    const d = await sf.describe(obj).catch(() => null);
    if (!d) return;
    for (const f of OBJECTS[obj].fields) if (f.type === 'picklist' && d[f.name] && d[f.name].picklist && d[f.name].picklist.length) f.options = d[f.name].picklist;
  }));
}

// ---------- start ----------
async function start() {
  $('#hdr-back').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/'));
  try {
    if (await sf.finishLoginIfReturning()) { toast('Connected to Salesforce'); history.replaceState(null, '', '#/'); }
  } catch (e) { toast(e.message, true); history.replaceState(null, '', '#/settings'); }
  document.body.classList.toggle('no-tabs', sf.mode() === 'none');
  loadPicklists().catch(() => {});
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
