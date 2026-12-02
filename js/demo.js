// Sample data so the app can be tried before connecting to Salesforce.
// Saved on the phone, so edits stick around.
const KEY = 'sfapp.demodata';
let db = null;

function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const r = rng(42);
const pick = a => a[Math.floor(r() * a.length)];
const int = (a, b) => a + Math.floor(r() * (b - a + 1));
let n = 0;
const id = p => p + String(++n).padStart(15, '0');

function day(offset) {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function generate() {
  const ME = { Id: '005000000000001', Name: 'Demo User' };
  const companies = ['Northwind Cloud', 'Apex Data Systems', 'BluePeak Networks', 'Cobalt Analytics', 'Crescent Health IT', 'Delta Logistics', 'Evergreen Retail Group', 'Falcon Security', 'Granite Manufacturing', 'Harbor Financial', 'Ironclad Software', 'Juniper Media', 'Keystone University', 'Lumen Telecom', 'Meridian Bank', 'Nimbus AI', 'Orbit Aerospace', 'Pioneer Energy', 'Quantum Devices', 'Redwood Insurance', 'Summit Pharma', 'Titan Automotive', 'Unity Public Schools', 'Vertex Consulting', 'Willow Hospitality'];
  const industries = ['Technology', 'Finance', 'Healthcare', 'Retail', 'Manufacturing', 'Education', 'Government', 'Media', 'Telecommunications'];
  const cities = [['Austin', 'TX'], ['Seattle', 'WA'], ['Denver', 'CO'], ['Chicago', 'IL'], ['Boston', 'MA'], ['San Jose', 'CA'], ['Atlanta', 'GA'], ['New York', 'NY'], ['Dallas', 'TX'], ['Raleigh', 'NC']];
  const first = ['Ava', 'Ben', 'Chloe', 'Daniel', 'Elena', 'Farhan', 'Grace', 'Hiro', 'Isha', 'Jordan', 'Kai', 'Lena', 'Marco', 'Nina', 'Omar', 'Priya', 'Quinn', 'Raj', 'Sofia', 'Tom', 'Uma', 'Victor', 'Wei', 'Yara', 'Zane'];
  const last = ['Patel', 'Nguyen', 'Garcia', 'Smith', 'Kim', 'Johnson', 'Shah', 'Brown', 'Lopez', 'Chen', 'Miller', 'Davis', 'Singh', 'Wilson', 'Martin'];
  const titles = ['CIO', 'CTO', 'VP of IT', 'IT Director', 'Head of Infrastructure', 'Procurement Manager', 'Security Architect', 'Engineering Manager', 'CFO', 'Data Platform Lead'];
  const products = ['Platform Renewal', 'Security Suite Expansion', 'Cloud Migration', 'Analytics Add-on', 'Enterprise License', 'Support Upgrade', 'Pilot - 50 Seats', 'Network Refresh', 'Data Backup Bundle', 'AI Assistant Rollout'];
  const stages = [['Prospecting', 10], ['Qualification', 20], ['Needs Analysis', 30], ['Value Proposition', 40], ['Proposal/Price Quote', 65], ['Negotiation/Review', 80]];
  const sources = ['Web', 'Phone Inquiry', 'Partner Referral', 'Trade Show', 'Other'];

  const Account = companies.map((c, i) => {
    const [city, st] = pick(cities);
    return { Id: id('001'), Name: c, Type: i < 14 ? 'Customer - Direct' : pick(['Prospect', 'Prospect', 'Customer - Channel']), Industry: pick(industries), Rating: pick(['Hot', 'Warm', 'Warm', 'Cold']), AnnualRevenue: int(5, 900) * 1e6, NumberOfEmployees: int(80, 20000), Phone: `(${int(200, 989)}) 555-0${int(100, 199)}`, Website: 'www.' + c.toLowerCase().replace(/[^a-z]/g, '') + '.com', BillingCity: city, BillingState: st, OwnerId: ME.Id, LastActivityDate: r() < 0.85 ? day(-int(0, 120)) : null, Description: '' };
  });

  const Contact = [];
  for (const a of Account) for (let k = 0; k < int(1, 4); k++) {
    const f = pick(first), l = pick(last);
    Contact.push({ Id: id('003'), FirstName: f, LastName: l, Title: pick(titles), AccountId: a.Id, Email: `${f}.${l}@${a.Website.slice(4)}`.toLowerCase(), Phone: a.Phone, MobilePhone: `(${int(200, 989)}) 555-01${int(10, 99)}`, LeadSource: pick(sources), LastActivityDate: r() < 0.7 ? day(-int(0, 90)) : null, Description: '' });
  }

  const Opportunity = [];
  for (let k = 0; k < 46; k++) {
    const a = pick(Account);
    const closedRoll = r();
    let StageName, Probability, CloseDate, IsClosed = false, IsWon = false;
    if (closedRoll < 0.22) { StageName = 'Closed Won'; Probability = 100; CloseDate = day(-int(5, 300)); IsClosed = IsWon = true; }
    else if (closedRoll < 0.34) { StageName = 'Closed Lost'; Probability = 0; CloseDate = day(-int(5, 300)); IsClosed = true; }
    else { const s = pick(stages); StageName = s[0]; Probability = s[1]; CloseDate = day(int(-10, 170)); }
    Opportunity.push({ Id: id('006'), Name: a.Name + ' - ' + pick(products), AccountId: a.Id, StageName, Amount: int(8, 450) * 1000, CloseDate, Probability, Type: pick(['New Customer', 'Existing Customer - Upgrade', 'Existing Customer - Upgrade', 'Existing Customer - Replacement']), LeadSource: pick(sources), NextStep: IsClosed ? '' : pick(['Send proposal', 'Schedule demo', 'Security review', 'Pricing call', 'Legal redlines', 'Exec sponsor meeting', '']), ForecastCategoryName: IsWon ? 'Closed' : IsClosed ? 'Omitted' : Probability >= 65 ? 'Commit' : Probability >= 30 ? 'Best Case' : 'Pipeline', IsClosed, IsWon, OwnerId: ME.Id, LastActivityDate: r() < 0.75 ? day(-int(0, 75)) : null, Description: '' });
  }

  const Lead = [];
  for (let k = 0; k < 30; k++) {
    const f = pick(first), l = pick(last);
    const co = pick(['Arcadia', 'Brightline', 'Clearwater', 'Driftwood', 'Elm Street', 'Foxglove', 'Gemstone', 'Hilltop', 'Indigo', 'Jetstream']) + ' ' + pick(['Labs', 'Systems', 'Group', 'Tech', 'Health', 'Partners']);
    Lead.push({ Id: id('00Q'), FirstName: f, LastName: l, Company: co, Title: pick(titles), Status: pick(['Open - Not Contacted', 'Open - Not Contacted', 'Working - Contacted', 'Working - Contacted', 'Closed - Not Converted']), Rating: pick(['Hot', 'Warm', 'Cold']), LeadSource: pick(sources), Industry: pick(industries), Email: `${f}.${l}@${co.toLowerCase().replace(/[^a-z]/g, '')}.com`.toLowerCase(), Phone: `(${int(200, 989)}) 555-02${int(10, 99)}`, IsConverted: false, LastActivityDate: r() < 0.5 ? day(-int(0, 60)) : null, CreatedDate: day(-int(0, 180)) + 'T15:00:00.000+0000', Description: '' });
  }

  const Task = [];
  const subjects = ['Follow up on proposal', 'Call', 'Send pricing', 'Quarterly business review', 'Email recap', 'Demo prep', 'Check in on renewal', 'Intro call', 'Send case study', 'Contract review'];
  for (let k = 0; k < 40; k++) {
    const useLead = r() < 0.2;
    const who = useLead ? pick(Lead) : pick(Contact);
    const what = useLead ? null : (r() < 0.5 ? Opportunity.find(o => o.AccountId === who.AccountId && !o.IsClosed) : null) || Account.find(a => a.Id === who.AccountId);
    const done = r() < 0.35;
    Task.push({ Id: id('00T'), Subject: pick(subjects), Status: done ? 'Completed' : pick(['Not Started', 'Not Started', 'In Progress', 'Waiting on someone else']), Priority: pick(['High', 'Normal', 'Normal', 'Low']), ActivityDate: done ? day(-int(1, 40)) : day(int(-8, 21)), WhoId: who.Id, WhatId: what ? what.Id : null, IsClosed: done, OwnerId: ME.Id, Description: '' });
  }

  return { Account, Contact, Opportunity, Lead, Task, User: [ME] };
}

function load() {
  if (db) return db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
  if (!db) { db = generate(); save(); }
  return db;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} }

export function ensure() { load(); }
export function reset() { db = generate(); save(); }

function byId(i) {
  if (!i) return null;
  for (const t of Object.values(load())) { const x = t.find(z => z.Id === i); if (x) return x; }
  return null;
}
function nameOf(x) { return x ? (x.Name || [x.FirstName, x.LastName].filter(Boolean).join(' ')) : null; }

function hydrate(obj, row) {
  const o = { ...row };
  if ('FirstName' in o || 'LastName' in o) o.Name = [o.FirstName, o.LastName].filter(Boolean).join(' ');
  if ('AccountId' in o) o.Account = o.AccountId ? { Name: nameOf(byId(o.AccountId)) } : null;
  if ('OwnerId' in o) o.Owner = { Name: 'Demo User' };
  if (obj === 'Task') {
    o.Who = o.WhoId ? { Name: nameOf(byId(o.WhoId)) } : null;
    o.What = o.WhatId ? { Name: nameOf(byId(o.WhatId)) } : null;
  }
  return o;
}

export function list(obj) { return load()[obj].map(x => hydrate(obj, x)); }
export function get(obj, i) {
  const x = load()[obj].find(z => z.Id === i);
  if (!x) throw new Error('Record not found');
  return hydrate(obj, x);
}
export function update(obj, i, values) {
  const x = load()[obj].find(z => z.Id === i);
  Object.assign(x, values);
  derive(obj, x);
  save();
}
export function create(obj, values) {
  const prefix = { Account: '001', Contact: '003', Opportunity: '006', Lead: '00Q', Task: '00T' }[obj];
  const x = { Id: prefix + Date.now().toString().padStart(15, '0').slice(-15), OwnerId: '005000000000001', ...values };
  if (obj === 'Lead') { x.IsConverted = false; x.CreatedDate = new Date().toISOString(); }
  derive(obj, x);
  load()[obj].unshift(x);
  save();
  return x.Id;
}
function derive(obj, x) {
  if (obj === 'Opportunity') {
    x.IsClosed = /^Closed/.test(x.StageName);
    x.IsWon = x.StageName === 'Closed Won';
    if (x.IsWon) x.Probability = 100; else if (x.StageName === 'Closed Lost') x.Probability = 0;
  }
  if (obj === 'Task') x.IsClosed = x.Status === 'Completed';
}
