/**
 * Trudden Household Budget - connection for the NEW app (the website on GitHub).
 *
 * Add this as a NEW file named "Api" next to Code.gs (Extensions > Apps Script > + > Script).
 * It does not change Code.gs. It answers the new app and uses Code.gs's own save functions,
 * so every save works exactly like before (month sections, IDs, card balances).
 *
 * Deploy: Deploy > Manage deployments > pencil > Who has access: Anyone > Version: New version > Deploy.
 * The app link stays the same.
 *
 * Sign-in: 6-digit PIN per person (Profiles tab, PIN column).
 * 5 wrong tries locks that person. Nick unlocks Kory in the app.
 * If Nick is locked: on the Profiles tab, clear Nick's "Locked" and "Wrong Tries" cells.
 */

var API_ADMIN = 'Nick';
var API_MAX_TRIES = 5;
var API_VERSION = '1.0.0';
var API_GLOBAL_ = this;

// Code.gs functions the app may call directly (each one checks the sign-in token itself).
var API_PASS_ = {
  markPaid: 1, unmarkPaid: 1, updatePayment: 1, saveRecord: 1, deleteRecord: 1,
  saveBalance: 1, setReceipt: 1, saveSettings: 1, saveChecklist: 1
};

function doPost(e) {
  var out;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = { ok: true, data: apiRoute_(req) };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function apiRoute_(req) {
  var fn = String(req.fn || ''), a = Array.isArray(req.args) ? req.args : [], token = req.token || '';
  switch (fn) {
    case 'ping': return { version: API_VERSION, today: today_() };
    case 'profiles': return apiProfiles_();
    case 'signIn': return apiSignIn_(a[0], a[1]);
    case 'getData': return apiGetData_(token);
    case 'unlock': return apiUnlock_(token, a[0]);
    case 'setPin': return apiSetPin_(token, a[0], a[1]);
  }
  if (API_PASS_[fn] && typeof API_GLOBAL_[fn] === 'function') {
    return API_GLOBAL_[fn].apply(null, [token].concat(a));
  }
  throw new Error('Unknown action');
}

/* ---------- the OLD app ---------- */
// The old app's link now shows a "moved" page, and its sign-in uses the same 6-digit PIN and lockout.
// (These replace the old versions in Budget App Editor.gs because this file loads after it.)
var API_NEW_APP_URL = 'https://nicktrudy.github.io/trudden-budget/';
function doGet() {
  return HtmlService.createHtmlOutput(
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;padding:48px 24px;text-align:center;color:#121820">' +
    '<h2 style="margin:0 0 10px">The budget app moved</h2><p style="color:#56616d">Use the new app and add it to your home screen.</p>' +
    '<p><a href="' + API_NEW_APP_URL + '" target="_top" style="display:inline-block;padding:14px 22px;border-radius:12px;background:#0b7d55;color:#fff;text-decoration:none;font-weight:700">Open the new app</a></p></div>'
  ).setTitle('Trudden Household');
}
function signIn(name, pin) {
  var r = apiSignIn_(name, pin);
  if (r && r.token) return r.token;
  throw new Error(r && r.error === 'LOCKED' ? 'Locked after 5 wrong tries. Ask ' + API_ADMIN + ' to unlock it.' : 'Wrong PIN');
}

/* ---------- profiles, PIN and lockout ---------- */

function apiYes_(v) { return v === true || /^(yes|y|true|locked)$/i.test(String(v == null ? '' : v).trim()); }

// Adds the Wrong Tries / Locked / Locked At columns to Profiles if they are missing.
function apiEnsureCols_(sh) {
  var h = headers_(sh);
  ['Wrong Tries', 'Locked', 'Locked At'].forEach(function (name) {
    if (h.indexOf(name) > -1) return;
    var col = sh.getLastColumn() + 1;
    if (col > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), col - sh.getMaxColumns());
    sh.getRange(1, col).setValue(name);
    h.push(name);
  });
  return headers_(sh);
}

function apiFindProfile_(name) {
  var want = String(name == null ? '' : name).trim().toLowerCase();
  var ps = profiles_();
  for (var i = 0; i < ps.length; i++) if (String(ps[i].Name).trim().toLowerCase() === want && want) return ps[i];
  return null;
}

function apiSetCell_(sh, h, row, header, value) {
  var c = h.indexOf(header) + 1;
  if (c > 0) sh.getRange(row, c).setValue(value);
}

function apiPinMatches_(stored, typed) {
  stored = String(stored == null ? '' : stored).trim();
  typed = String(typed == null ? '' : typed).trim();
  if (!stored || !typed) return false;
  if (stored === typed) return true;
  // A PIN typed into the Sheet as a number loses its leading zeros (012345 -> 12345).
  return /^\d+$/.test(stored) && /^\d{6}$/.test(typed) && Number(stored) === Number(typed);
}

function apiProfiles_() {
  return profiles_().filter(function (p) { return String(p.Name || '').trim(); }).map(function (p) {
    return { name: String(p.Name).trim(), locked: apiYes_(p['Locked']), hasPin: !!String(p.PIN == null ? '' : p.PIN).trim() };
  });
}

// Returns { token, name } or { error: 'WRONG', left } / { error: 'LOCKED' } / { error: 'NO_PIN' } / { error: 'NO_PROFILE' }.
function apiSignIn_(name, pin) {
  return withLock_(function () {
    var sh = sheet_('Profiles'), h = apiEnsureCols_(sh);
    var p = apiFindProfile_(name);
    if (!p) return { error: 'NO_PROFILE' };
    if (apiYes_(p['Locked'])) return { error: 'LOCKED' };
    if (!String(p.PIN == null ? '' : p.PIN).trim()) return { error: 'NO_PIN' };
    if (apiPinMatches_(p.PIN, pin)) {
      apiSetCell_(sh, h, p._row, 'Wrong Tries', '');
      return { token: sign_(p.Name, p.PIN), name: String(p.Name).trim() };
    }
    var tries = (parseInt(p['Wrong Tries'], 10) || 0) + 1;
    apiSetCell_(sh, h, p._row, 'Wrong Tries', tries);
    if (tries >= API_MAX_TRIES) {
      apiSetCell_(sh, h, p._row, 'Locked', 'Yes');
      apiSetCell_(sh, h, p._row, 'Locked At', new Date());
      return { error: 'LOCKED' };
    }
    return { error: 'WRONG', left: API_MAX_TRIES - tries };
  });
}

function apiUnlock_(token, name) {
  var me = auth_(token);
  if (String(me.Name).trim() !== API_ADMIN) throw new Error('Only ' + API_ADMIN + ' can unlock the app.');
  return withLock_(function () {
    var sh = sheet_('Profiles'), h = apiEnsureCols_(sh), p = apiFindProfile_(name);
    if (!p) throw new Error('No profile named ' + name);
    apiSetCell_(sh, h, p._row, 'Wrong Tries', '');
    apiSetCell_(sh, h, p._row, 'Locked', '');
    apiSetCell_(sh, h, p._row, 'Locked At', '');
    return true;
  });
}

// Sets a new 6-digit PIN. Anyone can change their own; Nick can also reset Kory's.
// Changing your own PIN returns a fresh token (the old one stops working).
function apiSetPin_(token, name, newPin) {
  var me = auth_(token), myName = String(me.Name).trim();
  name = String(name || myName).trim();
  if (name.toLowerCase() !== myName.toLowerCase() && myName !== API_ADMIN) throw new Error('You can only change your own PIN.');
  newPin = String(newPin == null ? '' : newPin).trim();
  if (!/^\d{6}$/.test(newPin)) throw new Error('The PIN must be exactly 6 numbers.');
  return withLock_(function () {
    var sh = sheet_('Profiles'), h = apiEnsureCols_(sh), p = apiFindProfile_(name);
    if (!p) throw new Error('No profile named ' + name);
    var c = h.indexOf('PIN') + 1;
    if (c < 1) throw new Error('The Profiles tab has no PIN column.');
    sh.getRange(p._row, c).setNumberFormat('@').setValue(newPin);
    apiSetCell_(sh, h, p._row, 'Wrong Tries', '');
    apiSetCell_(sh, h, p._row, 'Locked', '');
    apiSetCell_(sh, h, p._row, 'Locked At', '');
    SpreadsheetApp.flush();
    return name.toLowerCase() === myName.toLowerCase() ? { token: sign_(p.Name, newPin), name: String(p.Name).trim() } : true;
  });
}

/* ---------- read everything (fast: tidies the Sheet at most every 10 minutes) ---------- */

function apiGetData_(token) {
  var me = auth_(token);
  var cache = CacheService.getScriptCache();
  if (!cache.get('API_TIDY')) {
    cache.put('API_TIDY', '1', 600);
    try { withLock_(function () { fillMissingIds_(); tidyAll_(); }); } catch (e) {}
  }

  var bills = rows_('Bills').filter(function (b) { return b['Bill'] && b['Bill ID']; }).map(function (b) {
    return {
      id: String(b['Bill ID']), name: String(b['Bill']), owner: String(b['Owner'] || ''),
      type: String(b['Type'] || 'Other'), dueDay: num_(b['Due Day']) || 0,
      amount: num_(b['Amount']), from: String(b['Paid From'] || ''),
      autopay: String(b['Autopay']).toLowerCase() === 'yes', notes: String(b['Notes'] || '')
    };
  });

  var payments = rows_('Payments').filter(function (p) { return p['Payment ID']; }).map(function (p) {
    return {
      pid: String(p['Payment ID']), id: String(p['Bill ID']), month: String(p['Month']),
      amount: num_(p['Amount']), date: iso_(p['Date Paid']), by: String(p['Marked By'] || '')
    };
  });

  var income = rows_('Income').map(function (r) {
    return {
      date: iso_(r['Date']), source: String(r['Source'] || ''), who: String(r['Who'] || ''),
      amount: num_(r['Amount']), setAside: num_(r['Set-Aside']), id: String(r['ID'] || ''),
      sa: String(r['Set Aside 30%?'] || '')
    };
  }).filter(function (r) { return r.date && r.amount; });

  var spending = rows_('Spending').map(function (r) {
    return {
      date: iso_(r['Date']), amount: num_(r['Amount']), where: String(r['Purchase'] || ''),
      whatFor: String(r['What For'] || ''), who: String(r['Who'] || ''),
      category: String(r['Category'] || 'Other'), id: String(r['ID'] || ''),
      paidWith: String(r['Paid With'] || 'Checking').trim() || 'Checking'
    };
  }).filter(function (r) { return r.date && r.amount; });

  var debt = rows_('Debt').filter(function (d) { return d['Debt'] && !isSection_(d['Debt']); }).map(function (d) {
    var rate = d['Rate'];
    var rv = (rate === '' || rate === null) ? null : num_(rate);
    if (rv !== null && rv > 0 && rv < 1) rv = rv * 100;
    return {
      name: String(d['Debt']), owner: String(d['Owner'] || ''), category: String(d['Category'] || 'Other'),
      balance: d['Balance'] === '' || d['Balance'] === '-' ? null : num_(d['Balance']), rate: rv,
      payment: d['Payment'] === '' || d['Payment'] === '-' ? null : num_(d['Payment']),
      interest: d['Interest Per Month'] === '' || d['Interest Per Month'] === '-' ? null : num_(d['Interest Per Month']),
      notes: String(d['Notes'] || ''), id: String(d['ID'] || ''),
      priority: d['Priority'] === '' || d['Priority'] === null ? null : num_(d['Priority'])
    };
  });

  var savings = rows_('Savings').map(function (r) {
    return { date: iso_(r['Date']), type: String(r['Type'] || ''), amount: num_(r['Amount']), note: String(r['Note'] || ''), id: String(r['ID'] || '') };
  }).filter(function (r) { return r.date && r.amount; });

  var writeoffs = rows_('Write-Offs').map(function (r) {
    return {
      date: iso_(r['Date']), what: String(r['What'] || ''), category: String(r['Category'] || 'Other'),
      amount: num_(r['Amount']), receipt: String(r['Receipt On File']).toLowerCase() === 'yes', id: String(r['ID'] || '')
    };
  }).filter(function (r) { return r.date && r.amount; });

  var history = rows_('History').map(function (r) {
    return { month: String(r['Month'] instanceof Date ? Utilities.formatDate(r['Month'], TZ, 'MMM yyyy') : r['Month']),
      nick: num_(r['Nick']), household: num_(r['Household']), bills: num_(r['Bills']) };
  }).filter(function (r) { return r.month; });

  var limits = rows_('Limits').map(function (r) {
    return { category: String(r['Category']), limit: r['Monthly Limit'] === '' ? null : num_(r['Monthly Limit']) };
  }).filter(function (r) { return r.category; });

  var accounts = rows_('Accounts').map(function (r) {
    return { date: iso_(r['Date']), account: String(r['Account'] || 'Joint checking').trim(), balance: num_(r['Balance']),
      expected: r['Expected'] === '' ? null : num_(r['Expected']), gap: r['Gap'] === '' ? null : num_(r['Gap']), id: String(r['ID'] || '') };
  }).filter(function (r) { return r.date && r.id; });

  var nums = {};
  var an = rows_('App Numbers');
  if (an.length) Object.keys(an[0]).forEach(function (k) { if (k !== '_row') nums[k] = num_(an[0][k]); });

  // Savings balance: the Home tab's "Savings balance now" cell (N24 label, O24 value).
  var savingsBalance = nums['Savings'] || 0;
  try {
    var home = sheet_('Home');
    if (/savings/i.test(String(home.getRange('N24').getValue()))) { var sb = home.getRange('O24').getValue(); savingsBalance = typeof sb === 'number' ? sb : num_(sb); }
  } catch (e) {}
  var year = today_().slice(0, 4);
  var setAsideYtd = nums['Set Aside YTD'] || income.filter(function (r) { return r.date.slice(0, 4) === year; }).reduce(function (a, r) { return a + (r.setAside || 0); }, 0);

  var setAsideRate = 0.3;
  try { var sr = num_(sheet_('Home').getRange('O31').getValue()); if (sr > 0 && sr < 1) setAsideRate = sr; } catch (e) {}

  var checklist = {};
  try { checklist = JSON.parse(PropertiesService.getScriptProperties().getProperty('CHECKLIST') || '{}'); } catch (e) {}

  var admin = String(me.Name).trim() === API_ADMIN;
  var out = {
    version: API_VERSION,
    me: { name: String(me.Name).trim(), theme: String(me.Theme || 'Emerald'), mode: String(me.Mode || 'Match iPhone'), admin: admin },
    today: today_(),
    bills: linkBalances_(bills, debt), payments: payments, income: income, spending: spending, debt: debt,
    savings: savings, savingsBalance: Math.round(savingsBalance * 100) / 100, writeoffs: writeoffs, history: history,
    limits: limits, setAsideRate: setAsideRate, setAsideYtd: Math.round(setAsideYtd * 100) / 100,
    cards: debt.filter(function (d) { return /credit/i.test(d.category); }).map(function (d) { return d.name; }),
    accounts: accounts, checklist: checklist
  };
  if (admin) {
    out.locks = profiles_().filter(function (p) { return String(p.Name || '').trim(); }).map(function (p) {
      var at = p['Locked At'];
      return { name: String(p.Name).trim(), locked: apiYes_(p['Locked']), tries: parseInt(p['Wrong Tries'], 10) || 0,
        lockedAt: at instanceof Date ? Utilities.formatDate(at, TZ, "MMM d 'at' h:mm a") : '',
        hasPin: !!String(p.PIN == null ? '' : p.PIN).trim() };
    });
  }
  return out;
}

// Run this once from the editor (select apiSelfTest, press Run) to check the connection works.
function apiSelfTest() {
  var p = apiProfiles_();
  Logger.log('Profiles: ' + JSON.stringify(p));
  Logger.log('Today: ' + today_() + ', version ' + API_VERSION);
  Logger.log(p.every(function (x) { return x.hasPin; }) ? 'Every profile has a PIN. Good.' : 'Add a 6-digit PIN for each person on the Profiles tab.');
}
