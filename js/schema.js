// Which Salesforce objects and fields the app shows.
// Types: text, textarea, email, phone, url, number, currency, percent, date, picklist, lookup, bool
// ro: read-only in the app. rel: dotted name used to display a lookup.

export const OBJECTS = {
  Account: {
    label: 'Account', plural: 'Accounts', icon: '🏢',
    title: 'Name', subtitle: r => [r.Industry, cityState(r)].filter(Boolean).join(' · '),
    badge: r => r.Type,
    fields: [
      { name: 'Name', label: 'Account name', type: 'text', required: true },
      { name: 'Type', label: 'Type', type: 'picklist', options: ['Prospect', 'Customer - Direct', 'Customer - Channel', 'Channel Partner / Reseller', 'Technology Partner', 'Other'] },
      { name: 'Industry', label: 'Industry', type: 'picklist', options: ['Technology', 'Finance', 'Healthcare', 'Retail', 'Manufacturing', 'Education', 'Government', 'Media', 'Telecommunications', 'Other'] },
      { name: 'Rating', label: 'Rating', type: 'picklist', options: ['Hot', 'Warm', 'Cold'] },
      { name: 'AnnualRevenue', label: 'Annual revenue', type: 'currency' },
      { name: 'NumberOfEmployees', label: 'Employees', type: 'number' },
      { name: 'Phone', label: 'Phone', type: 'phone' },
      { name: 'Website', label: 'Website', type: 'url' },
      { name: 'BillingCity', label: 'City', type: 'text' },
      { name: 'BillingState', label: 'State', type: 'text' },
      { name: 'OwnerId', label: 'Owner', type: 'lookup', rel: 'Owner.Name', ro: true },
      { name: 'LastActivityDate', label: 'Last activity', type: 'date', ro: true },
      { name: 'Description', label: 'Description', type: 'textarea' },
    ],
    listFields: ['Name', 'Type', 'Industry', 'BillingCity', 'BillingState', 'AnnualRevenue', 'Rating', 'LastActivityDate'],
    sorts: [['Name', 'Name A–Z'], ['-LastActivityDate', 'Recent activity'], ['-AnnualRevenue', 'Biggest revenue']],
    related: [
      { object: 'Opportunity', field: 'AccountId', label: 'Opportunities' },
      { object: 'Contact', field: 'AccountId', label: 'Contacts' },
      { object: 'Task', field: 'WhatId', label: 'Tasks' },
    ],
  },
  Contact: {
    label: 'Contact', plural: 'Contacts', icon: '👤',
    title: 'Name', subtitle: r => [r.Title, rel(r, 'Account.Name')].filter(Boolean).join(' · '),
    fields: [
      { name: 'FirstName', label: 'First name', type: 'text' },
      { name: 'LastName', label: 'Last name', type: 'text', required: true },
      { name: 'Name', label: 'Name', type: 'text', ro: true, hidden: true },
      { name: 'Title', label: 'Title', type: 'text' },
      { name: 'AccountId', label: 'Account', type: 'lookup', rel: 'Account.Name', target: 'Account' },
      { name: 'Email', label: 'Email', type: 'email' },
      { name: 'Phone', label: 'Phone', type: 'phone' },
      { name: 'MobilePhone', label: 'Mobile', type: 'phone' },
      { name: 'LeadSource', label: 'Lead source', type: 'picklist', options: ['Web', 'Phone Inquiry', 'Partner Referral', 'Purchased List', 'Trade Show', 'Other'] },
      { name: 'LastActivityDate', label: 'Last activity', type: 'date', ro: true },
      { name: 'Description', label: 'Notes', type: 'textarea' },
    ],
    listFields: ['Name', 'Title', 'AccountId', 'Email', 'Phone', 'LastActivityDate'],
    sorts: [['LastName', 'Last name A–Z'], ['-LastActivityDate', 'Recent activity']],
    related: [
      { object: 'Task', field: 'WhoId', label: 'Tasks' },
    ],
  },
  Opportunity: {
    label: 'Opportunity', plural: 'Opportunities', icon: '💰', short: 'Opps',
    title: 'Name', subtitle: r => [rel(r, 'Account.Name'), r.CloseDate && 'Closes ' + fmtDate(r.CloseDate)].filter(Boolean).join(' · '),
    badge: r => r.StageName, amount: 'Amount',
    fields: [
      { name: 'Name', label: 'Opportunity name', type: 'text', required: true },
      { name: 'AccountId', label: 'Account', type: 'lookup', rel: 'Account.Name', target: 'Account' },
      { name: 'StageName', label: 'Stage', type: 'picklist', required: true, options: ['Prospecting', 'Qualification', 'Needs Analysis', 'Value Proposition', 'Id. Decision Makers', 'Perception Analysis', 'Proposal/Price Quote', 'Negotiation/Review', 'Closed Won', 'Closed Lost'] },
      { name: 'Amount', label: 'Amount', type: 'currency' },
      { name: 'CloseDate', label: 'Close date', type: 'date', required: true },
      { name: 'Probability', label: 'Probability', type: 'percent' },
      { name: 'Type', label: 'Type', type: 'picklist', options: ['New Customer', 'Existing Customer - Upgrade', 'Existing Customer - Replacement', 'Existing Customer - Downgrade'] },
      { name: 'LeadSource', label: 'Lead source', type: 'picklist', options: ['Web', 'Phone Inquiry', 'Partner Referral', 'Purchased List', 'Trade Show', 'Other'] },
      { name: 'NextStep', label: 'Next step', type: 'text' },
      { name: 'ForecastCategoryName', label: 'Forecast category', type: 'text', ro: true },
      { name: 'IsClosed', label: 'Closed', type: 'bool', ro: true, hidden: true, yes: 'closed (won or lost)', no: 'still open' },
      { name: 'IsWon', label: 'Won', type: 'bool', ro: true, hidden: true, yes: 'won', no: 'not won' },
      { name: 'OwnerId', label: 'Owner', type: 'lookup', rel: 'Owner.Name', ro: true },
      { name: 'LastActivityDate', label: 'Last activity', type: 'date', ro: true },
      { name: 'Description', label: 'Description', type: 'textarea' },
    ],
    listFields: ['Name', 'AccountId', 'StageName', 'Amount', 'CloseDate', 'Probability', 'NextStep', 'LastActivityDate'],
    sorts: [['CloseDate', 'Closing soonest'], ['-Amount', 'Biggest amount'], ['Name', 'Name A–Z'], ['-LastActivityDate', 'Recent activity']],
    related: [
      { object: 'Task', field: 'WhatId', label: 'Tasks' },
    ],
  },
  Lead: {
    label: 'Lead', plural: 'Leads', icon: '🎯',
    title: 'Name', subtitle: r => [r.Title, r.Company].filter(Boolean).join(' · '),
    badge: r => r.Status,
    fields: [
      { name: 'FirstName', label: 'First name', type: 'text' },
      { name: 'LastName', label: 'Last name', type: 'text', required: true },
      { name: 'Name', label: 'Name', type: 'text', ro: true, hidden: true },
      { name: 'Company', label: 'Company', type: 'text', required: true },
      { name: 'Title', label: 'Title', type: 'text' },
      { name: 'Status', label: 'Status', type: 'picklist', required: true, options: ['Open - Not Contacted', 'Working - Contacted', 'Closed - Converted', 'Closed - Not Converted'] },
      { name: 'Rating', label: 'Rating', type: 'picklist', options: ['Hot', 'Warm', 'Cold'] },
      { name: 'LeadSource', label: 'Lead source', type: 'picklist', options: ['Web', 'Phone Inquiry', 'Partner Referral', 'Purchased List', 'Trade Show', 'Other'] },
      { name: 'Industry', label: 'Industry', type: 'picklist', options: ['Technology', 'Finance', 'Healthcare', 'Retail', 'Manufacturing', 'Education', 'Government', 'Media', 'Telecommunications', 'Other'] },
      { name: 'Email', label: 'Email', type: 'email' },
      { name: 'Phone', label: 'Phone', type: 'phone' },
      { name: 'IsConverted', label: 'Converted', type: 'bool', ro: true, hidden: true },
      { name: 'LastActivityDate', label: 'Last activity', type: 'date', ro: true },
      { name: 'CreatedDate', label: 'Created', type: 'date', ro: true },
      { name: 'Description', label: 'Notes', type: 'textarea' },
    ],
    listFields: ['Name', 'Company', 'Title', 'Status', 'Rating', 'LeadSource', 'CreatedDate'],
    sorts: [['-CreatedDate', 'Newest'], ['Company', 'Company A–Z'], ['-LastActivityDate', 'Recent activity']],
    related: [
      { object: 'Task', field: 'WhoId', label: 'Tasks' },
    ],
  },
  Task: {
    label: 'Task', plural: 'Tasks', icon: '✅',
    title: 'Subject', subtitle: r => [r.ActivityDate && 'Due ' + fmtDate(r.ActivityDate), rel(r, 'Who.Name'), rel(r, 'What.Name')].filter(Boolean).join(' · '),
    badge: r => r.Status,
    fields: [
      { name: 'Subject', label: 'Subject', type: 'text', required: true },
      { name: 'Status', label: 'Status', type: 'picklist', required: true, options: ['Not Started', 'In Progress', 'Completed', 'Waiting on someone else', 'Deferred'] },
      { name: 'Priority', label: 'Priority', type: 'picklist', options: ['High', 'Normal', 'Low'] },
      { name: 'ActivityDate', label: 'Due date', type: 'date' },
      { name: 'WhoId', label: 'Name (contact/lead)', type: 'lookup', rel: 'Who.Name', ro: true },
      { name: 'WhatId', label: 'Related to', type: 'lookup', rel: 'What.Name', ro: true },
      { name: 'IsClosed', label: 'Completed', type: 'bool', ro: true, hidden: true, yes: 'completed', no: 'not completed' },
      { name: 'Description', label: 'Comments', type: 'textarea' },
    ],
    listFields: ['Subject', 'Status', 'Priority', 'ActivityDate', 'WhoId', 'WhatId'],
    sorts: [['ActivityDate', 'Due soonest'], ['-ActivityDate', 'Due latest']],
    related: [],
  },
};

export const OBJECT_NAMES = Object.keys(OBJECTS);

export function field(obj, name) {
  return OBJECTS[obj].fields.find(f => f.name === name);
}

// SOQL select list for an object (includes relationship names for lookups)
export function selectList(obj) {
  const out = ['Id'];
  for (const f of OBJECTS[obj].fields) {
    out.push(f.name);
    if (f.rel) out.push(f.rel);
  }
  return [...new Set(out)];
}

export function rel(r, path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), r);
}

// Display value for a field, as text
export function displayValue(r, f) {
  if (f.rel) return rel(r, f.rel) || '';
  const v = r[f.name];
  if (v == null || v === '') return '';
  switch (f.type) {
    case 'currency': return fmtMoney(v);
    case 'percent': return Math.round(v) + '%';
    case 'number': return Number(v).toLocaleString();
    case 'date': return fmtDate(v);
    case 'bool': return v ? 'Yes' : 'No';
    default: return String(v);
  }
}

export function fmtMoney(v, compact) {
  if (v == null || v === '' || isNaN(v)) return '';
  const n = Number(v);
  if (compact && Math.abs(n) >= 1000) {
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    return '$' + Math.round(n / 1e3) + 'K';
  }
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

export function fmtDate(v) {
  if (!v) return '';
  const d = parseDate(v);
  if (!d || isNaN(d)) return String(v);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

// Salesforce dates are "YYYY-MM-DD" (local) or ISO datetimes
export function parseDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  // Salesforce sends "+0000"; Safari needs "+00:00"
  return new Date(String(v).replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
}

function cityState(r) {
  return [r.BillingCity, r.BillingState].filter(Boolean).join(', ');
}
