// Report engine: filter, group and total records. Used for built-in and custom reports.
import { OBJECTS, field, rel, parseDate, displayValue } from './schema.js';
import { store } from './sf.js';

export const OPS = {
  eq: { label: 'is', needs: 'value' },
  ne: { label: 'is not', needs: 'value' },
  contains: { label: 'contains', needs: 'value' },
  gt: { label: 'greater than', needs: 'value' },
  lt: { label: 'less than', needs: 'value' },
  blank: { label: 'is empty' },
  notblank: { label: 'is not empty' },
  true: { label: 'is yes' },
  false: { label: 'is no' },
  today: { label: 'is today' },
  overdue: { label: 'is before today' },
  last_n_days: { label: 'in the last N days', needs: 'days' },
  next_n_days: { label: 'in the next N days', needs: 'days' },
  stale: { label: 'more than N days ago (or never)', needs: 'days' },
  this_month: { label: 'is this month' },
  this_quarter: { label: 'is this quarter' },
  next_quarter: { label: 'is next quarter' },
  this_year: { label: 'is this year' },
};

export function opsFor(f) {
  switch (f.type) {
    case 'date': return ['today', 'overdue', 'last_n_days', 'next_n_days', 'stale', 'this_month', 'this_quarter', 'next_quarter', 'this_year', 'blank', 'notblank'];
    case 'currency': case 'number': case 'percent': return ['gt', 'lt', 'eq', 'blank', 'notblank'];
    case 'bool': return ['true', 'false'];
    case 'picklist': return ['eq', 'ne', 'blank', 'notblank'];
    default: return ['contains', 'eq', 'ne', 'blank', 'notblank'];
  }
}

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function quarterStart(d, offset = 0) { return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3 + offset * 3, 1); }

function raw(r, f) { return f.rel ? rel(r, f.rel) : r[f.name]; }

export function matches(r, obj, flt) {
  const f = field(obj, flt.field);
  if (!f) return true;
  const v = raw(r, f);
  const empty = v == null || v === '';
  const today = startOfDay(new Date());
  const val = flt.value;
  const num = x => Number(String(x).replace(/[$,%\s]/g, ''));
  const str = x => String(x ?? '').toLowerCase();
  const d = f.type === 'date' && !empty ? startOfDay(parseDate(v)) : null;
  switch (flt.op) {
    case 'eq': return f.type === 'currency' || f.type === 'number' || f.type === 'percent' ? num(v) === num(val) : str(v) === str(val);
    case 'ne': return str(v) !== str(val);
    case 'in': return (val || []).includes(v);
    case 'notin': return !(val || []).includes(v);
    case 'contains': return str(v).includes(str(val));
    case 'gt': return !empty && num(v) > num(val);
    case 'lt': return !empty && num(v) < num(val);
    case 'blank': return empty;
    case 'notblank': return !empty;
    case 'true': return !!v;
    case 'false': return !v;
    case 'today': return !!d && +d === +today;
    case 'overdue': return !!d && d < today;
    case 'last_n_days': return !!d && d <= today && d >= addDays(today, -num(val));
    case 'next_n_days': return !!d && d >= today && d <= addDays(today, num(val));
    case 'stale': return !d || d < addDays(today, -num(val));
    case 'this_month': return !!d && d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
    case 'this_quarter': return !!d && d >= quarterStart(today) && d < quarterStart(today, 1);
    case 'next_quarter': return !!d && d >= quarterStart(today, 1) && d < quarterStart(today, 2);
    case 'this_year': return !!d && d.getFullYear() === today.getFullYear();
    default: return true;
  }
}

export function describeFilter(obj, flt) {
  const f = field(obj, flt.field);
  if (!f) return '';
  const op = OPS[flt.op];
  if (flt.op === 'in') return `${f.label} is ${flt.value.join(' or ')}`;
  if (flt.op === 'notin') return `${f.label} is not ${flt.value.join(' or ')}`;
  if (!op) return f.label;
  if (f.type === 'bool' && f.yes) return flt.op === 'true' ? f.yes : f.no;
  let label = op.label;
  if (op.needs === 'days') label = label.replace('N', flt.value);
  return `${f.label.toLowerCase()} ${label}${op.needs === 'value' ? ' “' + flt.value + '”' : ''}`;
}

export function run(def, rows) {
  const obj = def.object;
  const recs = rows.filter(r => (def.filters || []).every(f => matches(r, obj, f)));
  const m = def.measure || { fn: 'count' };
  const mf = m.field ? field(obj, m.field) : null;
  const val = rs => {
    if (m.fn === 'count' || !mf) return rs.length;
    const nums = rs.map(r => Number(r[mf.name])).filter(x => !isNaN(x));
    const sum = nums.reduce((a, b) => a + b, 0);
    return m.fn === 'avg' ? (nums.length ? sum / nums.length : 0) : sum;
  };
  const out = { records: recs, count: recs.length, total: val(recs), groups: null, measure: m, measureField: mf };
  if (def.sortRecords) {
    const [k, desc] = def.sortRecords[0] === '-' ? [def.sortRecords.slice(1), true] : [def.sortRecords, false];
    recs.sort((a, b) => cmp(a[k], b[k]) * (desc ? -1 : 1));
  }
  if (def.groupBy) {
    const gf = field(obj, def.groupBy);
    const map = new Map();
    for (const r of recs) {
      const key = groupKey(r, gf, def.dateGroup);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    }
    let groups = [...map].map(([key, rs]) => ({ key, label: groupLabel(key, gf, def.dateGroup), records: rs, count: rs.length, value: val(rs) }));
    if (gf.type === 'date') groups.sort((a, b) => cmp(a.key, b.key));
    else if (gf.type === 'picklist' && def.sortGroups !== 'value') {
      const order = gf.options || [];
      groups.sort((a, b) => idx(order, a.key) - idx(order, b.key) || cmp(a.key, b.key));
    } else groups.sort((a, b) => b.value - a.value);
    if (def.top) groups = groups.slice(0, def.top);
    out.groups = groups;
  }
  return out;
}

function idx(arr, k) { const i = arr.indexOf(k); return i < 0 ? 999 : i; }
function cmp(a, b) {
  if (a == null || a === '') return 1;
  if (b == null || b === '') return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function groupKey(r, f, dateGroup) {
  const v = raw(r, f);
  if (v == null || v === '') return '';
  if (f.type === 'date') {
    const d = parseDate(v);
    if (dateGroup === 'quarter') return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1);
    if (dateGroup === 'year') return String(d.getFullYear());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  if (f.type === 'bool') return v ? 'Yes' : 'No';
  return String(v);
}
function groupLabel(key, f, dateGroup) {
  if (key === '') return '(none)';
  if (f.type === 'date' && (!dateGroup || dateGroup === 'month')) {
    const [y, m] = key.split('-');
    return new Date(+y, +m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  }
  if (f.type === 'date' && dateGroup === 'quarter') return key.replace('-', ' ');
  return key;
}

export function formatMeasure(value, res) {
  const f = res.measureField;
  if (res.measure.fn === 'count' || !f) return Math.round(value).toLocaleString();
  const r = { [f.name]: value };
  return displayValue(r, f);
}

const open = { field: 'IsClosed', op: 'false' };

export const BUILT_IN = [
  { id: 'b-pipeline', icon: '📊', name: 'Open pipeline by stage', object: 'Opportunity', filters: [open], groupBy: 'StageName', measure: { fn: 'sum', field: 'Amount' }, sortRecords: '-Amount' },
  { id: 'b-quarter', icon: '🎯', name: 'Closing this quarter', object: 'Opportunity', filters: [open, { field: 'CloseDate', op: 'this_quarter' }], groupBy: 'StageName', measure: { fn: 'sum', field: 'Amount' }, sortRecords: 'CloseDate' },
  { id: 'b-forecast', icon: '📅', name: 'Forecast by close month', object: 'Opportunity', filters: [open, { field: 'CloseDate', op: 'next_n_days', value: 180 }], groupBy: 'CloseDate', dateGroup: 'month', measure: { fn: 'sum', field: 'Amount' }, sortRecords: 'CloseDate' },
  { id: 'b-commit', icon: '🔒', name: 'Forecast category (open deals)', object: 'Opportunity', filters: [open], groupBy: 'ForecastCategoryName', measure: { fn: 'sum', field: 'Amount' }, sortRecords: '-Amount' },
  { id: 'b-winloss', icon: '🏆', name: 'Won vs lost this year', object: 'Opportunity', filters: [{ field: 'IsClosed', op: 'true' }, { field: 'CloseDate', op: 'this_year' }], groupBy: 'StageName', measure: { fn: 'sum', field: 'Amount' }, sortRecords: '-CloseDate', winRate: true },
  { id: 'b-stale', icon: '🕸️', name: 'Stale deals (no activity in 30 days)', object: 'Opportunity', filters: [open, { field: 'LastActivityDate', op: 'stale', value: 30 }], measure: { fn: 'sum', field: 'Amount' }, sortRecords: '-Amount' },
  { id: 'b-pastdue', icon: '⏰', name: 'Deals past their close date', object: 'Opportunity', filters: [open, { field: 'CloseDate', op: 'overdue' }], measure: { fn: 'sum', field: 'Amount' }, sortRecords: 'CloseDate' },
  { id: 'b-topaccts', icon: '🏢', name: 'Top accounts by open pipeline', object: 'Opportunity', filters: [open], groupBy: 'AccountId', measure: { fn: 'sum', field: 'Amount' }, top: 10, sortRecords: '-Amount' },
  { id: 'b-newexp', icon: '🌱', name: 'New business vs expansion', object: 'Opportunity', filters: [open], groupBy: 'Type', measure: { fn: 'sum', field: 'Amount' }, sortGroups: 'value', sortRecords: '-Amount' },
  { id: 'b-quiet', icon: '🔕', name: 'Quiet accounts (no activity in 60 days)', object: 'Account', filters: [{ field: 'Type', op: 'contains', value: 'Customer' }, { field: 'LastActivityDate', op: 'stale', value: 60 }], sortRecords: 'LastActivityDate' },
  { id: 'b-tasks', icon: '✅', name: 'My open tasks by due date', object: 'Task', filters: [open], groupBy: 'ActivityDate', dateGroup: 'month', sortRecords: 'ActivityDate' },
  { id: 'b-overdue', icon: '🚨', name: 'Overdue tasks', object: 'Task', filters: [open, { field: 'ActivityDate', op: 'overdue' }], groupBy: 'Priority', sortRecords: 'ActivityDate' },
  { id: 'b-leadstatus', icon: '🎯', name: 'Leads by status', object: 'Lead', filters: [], groupBy: 'Status', sortRecords: '-CreatedDate' },
  { id: 'b-leadsource', icon: '📣', name: 'New leads by source (90 days)', object: 'Lead', filters: [{ field: 'CreatedDate', op: 'last_n_days', value: 90 }], groupBy: 'LeadSource', sortGroups: 'value', sortRecords: '-CreatedDate' },
];

export function myReports() { return store.get('reports', []); }
export function saveReport(def) {
  const all = myReports();
  const i = all.findIndex(r => r.id === def.id);
  if (i >= 0) all[i] = def; else all.unshift(def);
  store.set('reports', all);
}
export function deleteReport(id) { store.set('reports', myReports().filter(r => r.id !== id)); }
export function findReport(id) { return BUILT_IN.find(r => r.id === id) || myReports().find(r => r.id === id); }

export { OBJECTS };
