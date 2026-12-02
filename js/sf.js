// Salesforce connection: sign-in (OAuth with PKCE, no secret) and REST API calls.
// Also a "demo" mode that uses sample data stored on the phone.
import { OBJECTS, selectList } from './schema.js';
import * as demo from './demo.js';

const API = 'v62.0';
const LS = 'sfapp.';

export const store = {
  get(k, d) { try { const v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(LS + k); } catch {} },
};

export function settings() {
  return Object.assign({ loginUrl: '', clientId: '', mineOnly: true }, store.get('settings', {}));
}
export function saveSettings(s) { store.set('settings', s); }

export function mode() {
  if (store.get('auth')) return 'live';
  if (store.get('demo')) return 'demo';
  return 'none';
}

export function startDemo() { store.set('demo', true); demo.ensure(); }
export function signOut() { store.del('auth'); store.del('demo'); cache.clear(); }

function redirectUri() { return location.origin + location.pathname; }

function cleanLoginUrl(u) {
  u = (u || '').trim();
  if (!u) return 'https://login.salesforce.com';
  if (!/^https?:\/\//.test(u)) u = 'https://' + u;
  return u.replace(/\/+$/, '').replace(/\/lightning.*$/, '');
}

function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function beginLogin() {
  const s = settings();
  const loginUrl = cleanLoginUrl(s.loginUrl);
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  store.set('pkce', { verifier, state, loginUrl });
  const p = new URLSearchParams({
    response_type: 'code', client_id: s.clientId.trim(), redirect_uri: redirectUri(),
    code_challenge: challenge, code_challenge_method: 'S256', state, scope: 'api refresh_token',
  });
  location.href = loginUrl + '/services/oauth2/authorize?' + p;
}

// Called on page load. Returns true if it finished a sign-in.
export async function finishLoginIfReturning() {
  const q = new URLSearchParams(location.search);
  if (q.get('error')) {
    history.replaceState(null, '', redirectUri());
    throw new Error(q.get('error_description') || q.get('error'));
  }
  const code = q.get('code');
  if (!code) return false;
  const pk = store.get('pkce');
  history.replaceState(null, '', redirectUri());
  if (!pk || pk.state !== q.get('state')) throw new Error('Sign-in expired. Please try again.');
  const body = new URLSearchParams({
    grant_type: 'authorization_code', code, client_id: settings().clientId.trim(),
    redirect_uri: redirectUri(), code_verifier: pk.verifier,
  });
  const r = await fetch(pk.loginUrl + '/services/oauth2/token', { method: 'POST', body });
  const t = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(t.error_description || 'Sign-in failed');
  store.del('pkce');
  store.set('auth', { access: t.access_token, refresh: t.refresh_token, instance: t.instance_url, loginUrl: pk.loginUrl, userId: (t.id || '').split('/').pop() });
  store.del('demo');
  cache.clear();
  return true;
}

async function refresh() {
  const a = store.get('auth');
  if (!a || !a.refresh) throw new AuthError();
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: a.refresh, client_id: settings().clientId.trim() });
  const r = await fetch(a.loginUrl + '/services/oauth2/token', { method: 'POST', body });
  if (!r.ok) { store.del('auth'); throw new AuthError(); }
  const t = await r.json();
  a.access = t.access_token;
  if (t.instance_url) a.instance = t.instance_url;
  store.set('auth', a);
}

export class AuthError extends Error { constructor() { super('Please sign in to Salesforce again.'); this.auth = true; } }

async function call(path, opts = {}, retried) {
  const a = store.get('auth');
  if (!a) throw new AuthError();
  let r;
  try {
    r = await fetch(a.instance + '/services/data/' + API + path, {
      ...opts,
      headers: { Authorization: 'Bearer ' + a.access, 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
  } catch (e) {
    throw new Error("Couldn't reach Salesforce. Check your connection. (If this keeps happening, your admin may need to finish the CORS step.)");
  }
  if (r.status === 401 && !retried) { await refresh(); return call(path, opts, true); }
  if (r.status === 204) return null;
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = Array.isArray(j) && j[0] ? j[0].message : (j && j.message) || ('Salesforce error ' + r.status);
    throw new Error(msg);
  }
  return j;
}

async function soql(q) {
  let j = await call('/query?q=' + encodeURIComponent(q));
  const out = [...j.records];
  while (j.nextRecordsUrl && out.length < 4000) {
    j = await call(j.nextRecordsUrl.replace(/^.*\/services\/data\/v[\d.]+/, ''));
    out.push(...j.records);
  }
  return out;
}

const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

// ---- Public data API (same for demo and live) ----

const cache = new Map();
export function clearCache() { cache.clear(); }

// All records of an object (mine only if the setting is on), cached for this session.
export async function list(obj, { force } = {}) {
  const key = 'list:' + obj;
  if (!force && cache.has(key)) return cache.get(key);
  const pr = loadList(obj).catch(e => { cache.delete(key); throw e; });
  cache.set(key, pr);
  return pr;
}

async function loadList(obj) {
  let rows;
  if (mode() === 'demo') rows = demo.list(obj);
  else {
    const a = store.get('auth');
    const where = [];
    if (obj === 'Task' || settings().mineOnly) where.push('OwnerId = ' + q(a.userId));
    if (obj === 'Lead') where.push('IsConverted = false');
    const order = obj === 'Task' ? 'ActivityDate DESC NULLS LAST' : 'LastModifiedDate DESC';
    rows = await soql(`SELECT ${(await fieldsFor(obj)).join(', ')} FROM ${obj}${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT 4000`);
  }
  return rows;
}

export async function related(obj, fieldName, id) {
  if (mode() === 'demo') return demo.list(obj).filter(r => r[fieldName] === id);
  return soql(`SELECT ${(await fieldsFor(obj)).join(', ')} FROM ${obj} WHERE ${fieldName} = ${q(id)} ORDER BY LastModifiedDate DESC LIMIT 200`);
}

export async function get(obj, id) {
  if (mode() === 'demo') return demo.get(obj, id);
  const rows = await soql(`SELECT ${(await fieldsFor(obj)).join(', ')} FROM ${obj} WHERE Id = ${q(id)}`);
  if (!rows[0]) throw new Error('Record not found');
  return rows[0];
}

export async function update(obj, id, values) {
  if (mode() === 'demo') demo.update(obj, id, values);
  else await call(`/sobjects/${obj}/${id}`, { method: 'PATCH', body: JSON.stringify(values) });
  cache.clear();
}

export async function create(obj, values) {
  let id;
  if (mode() === 'demo') id = demo.create(obj, values);
  else id = (await call(`/sobjects/${obj}`, { method: 'POST', body: JSON.stringify(values) })).id;
  cache.clear();
  return id;
}

export async function search(obj, term) {
  if (mode() === 'demo') {
    const t = term.toLowerCase();
    return demo.list(obj).filter(r => (r.Name || '').toLowerCase().includes(t)).slice(0, 20);
  }
  return soql(`SELECT Id, Name FROM ${obj} WHERE Name LIKE ${q('%' + term.replace(/[%_]/g, '') + '%')} ORDER BY Name LIMIT 20`);
}

export async function me() {
  if (mode() === 'demo') return { name: 'Demo User', org: 'Sample data' };
  if (cache.has('me')) return cache.get('me');
  const a = store.get('auth');
  const pr = call('/sobjects/User/' + a.userId + '?fields=Name,Email')
    .then(u => ({ name: u.Name, email: u.Email, org: a.instance.replace('https://', '') }))
    .catch(e => { cache.delete('me'); throw e; });
  cache.set('me', pr);
  return pr;
}

// Live picklist values and which fields this user may see/edit, from Salesforce.
export async function describe(obj) {
  if (mode() !== 'live') return null;
  const key = 'describe:' + obj;
  if (cache.has(key)) return cache.get(key);
  const saved = store.get(key);
  if (saved && saved.t > Date.now() - 864e5) { cache.set(key, saved.d); return saved.d; }
  const pr = call(`/sobjects/${obj}/describe`).then(d => {
    const out = {};
    for (const f of d.fields) {
      out[f.name] = {
        updateable: f.updateable, createable: f.createable,
        picklist: f.type === 'picklist' ? f.picklistValues.filter(p => p.active).map(p => p.value) : null,
      };
    }
    store.set(key, { t: Date.now(), d: out });
    return out;
  }).catch(e => { cache.delete(key); throw e; });
  cache.set(key, pr);
  return pr;
}

// Only ask Salesforce for fields this org actually has and this user can see.
async function fieldsFor(obj) {
  const d = await describe(obj).catch(() => null);
  return selectList(obj).filter(n => {
    if (!d || n === 'Id') return true;
    if (n.includes('.')) return d[relIdField(obj, n)] !== undefined;
    return d[n] !== undefined;
  });
}
function relIdField(obj, dotted) {
  const f = OBJECTS[obj].fields.find(f => f.rel === dotted);
  return f ? f.name : 'Id';
}
