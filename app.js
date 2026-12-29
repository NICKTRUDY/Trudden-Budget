/* Trudden Household Budget - the app.
 * Screens show changes the moment you tap. Saving to the Google Sheet happens quietly in the background,
 * one change at a time, and keeps trying if the signal drops.
 */
(function () {
  'use strict';
  var CFG = window.TB_CONFIG || {};
  var VERSION = CFG.version || '1.0.0';
  var ADMIN = CFG.adminName || 'Nick';

  /* ---------- small helpers ---------- */
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function jget(k, d) { try { var v = JSON.parse(LS.get(k)); return v == null ? d : v; } catch (e) { return d; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function js(v) { return esc(JSON.stringify(v == null ? null : v)); }   // a value safe inside onclick="..."
  function money(n) { n = +n || 0; return (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money0(n) { n = +n || 0; return (n < 0 ? '-' : '') + '$' + Math.round(Math.abs(n)).toLocaleString('en-US'); }
  function r2(n) { return Math.round((+n || 0) * 100) / 100; }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[$,%\s]/g, '')); return isNaN(n) ? NaN : n; }
  var MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function ym(d) { return String(d || '').slice(0, 7); }
  function localToday() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function today() { var t = localToday(); return D && D.today && D.today > t ? D.today : t; }
  function mLabel(m) { var p = m.split('-'); return MN[+p[1] - 1] + ' ' + p[0]; }
  function mShort(m) { return MN[+m.split('-')[1] - 1].slice(0, 3); }
  function dShort(iso) { if (!iso) return ''; var p = iso.split('-'); return MN[+p[1] - 1].slice(0, 3) + ' ' + (+p[2]); }
  function addMonth(m, k) { var p = m.split('-'), y = +p[0], mo = +p[1] - 1 + k; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + '-' + String(mo + 1).padStart(2, '0'); }
  function lastDay(m) { var p = m.split('-'); return new Date(+p[0], +p[1], 0).getDate(); }
  function days(a, b) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000); }
  function whenText(iso) { var n = days(today(), iso); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? 'in ' + n + ' days' : 'on ' + dShort(iso); }
  function plural(n, a, b) { return n + ' ' + (n === 1 ? a : (b || a + 's')); }
  function uid() { return 'tmp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function key(s) { return String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\b(card|20\d\d)\b/g, '').replace(/[^a-z0-9]/g, ''); }
  function sum(list, f) { return list.reduce(function (a, x) { return a + (+(f ? f(x) : x) || 0); }, 0); }

  var I = {   // icons (simple line drawings)
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>',
    bills: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/></svg>',
    spend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
    money: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    left: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    chev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    lock: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    sms: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    bank: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10l9-6 9 6M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 15l2 2 4-4"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg>',
    brief: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 13h18"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>'
  };

  /* ---------- state ---------- */
  var TOKEN = LS.get('tb2_token');
  var D = jget('tb2_data', null);              // last copy of the Sheet, so the app opens instantly
  var Q = jget('tb2_queue', []);               // changes waiting to be saved to the Sheet
  var IDMAP = jget('tb2_idmap', {});           // temporary id -> real id from the Sheet
  var NET = { state: 'ok', loading: false, synced: +LS.get('tb2_synced') || 0, err: '' };
  var MUT = 0;                                 // goes up with every change made on this phone
  var S = {
    scr: 'home', bm: null, bv: 'date', sm: null, who: 'All', im: null, msub: 'Debt', dv: 'rate', showAllBills: false,
    showNone: false, showAllDebt: false, open: null, paying: null, repay: null, ed: null, fv: {}, del: false,
    recent: {}, q: null, qa: 'spending', addBack: 'home', acDate: null, acGap: null, signin: null, pinFor: null, signOutAsk: false
  };
  if (D && D.me && D.me.name !== LS.get('tb2_me')) D = null;

  function saveD() { if (D) LS.set('tb2_data', JSON.stringify(D)); }
  function saveQ() { LS.set('tb2_queue', JSON.stringify(Q)); LS.set('tb2_idmap', JSON.stringify(IDMAP)); }
  function changed() { MUT++; saveD(); }

  /* ---------- talking to the Google Sheet ---------- */
  function apiErr(msg, kind) { var e = new Error(msg); e.kind = kind; return e; }
  function api(fn, args) {
    if (!CFG.api) return Promise.reject(apiErr('The app link is missing from config.js', 'setup'));
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 45000);
    return fetch(CFG.api, {
      method: 'POST', redirect: 'follow', cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: fn, token: TOKEN || '', args: args || [] }),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = JSON.parse(t); } catch (e) {}
        if (!j) throw apiErr(r.ok ? 'The Sheet connection isn\u2019t set up for the new app yet.' : 'The Sheet didn\u2019t answer (' + r.status + ').', r.ok ? 'setup' : 'net');
        if (!j.ok) throw apiErr(j.error || 'Something went wrong', 'server');
        return j.data;
      });
    }, function () { throw apiErr('No connection', 'net'); }).finally(function () { clearTimeout(timer); });
  }

  // Every change goes into a line and is saved in order. Temporary ids get swapped for the Sheet's real ones.
  var pumping = false, retryIn = 3000, retryT = null;
  function enqueue(fn, args, tmp) { Q.push({ fn: fn, args: args, tmp: tmp || null }); saveQ(); paintSync(); pump(); }
  function realId(id) { return IDMAP[id] || id; }
  function swapIds(from, to) {
    var fix = function (v) { if (v === from) return to; if (Array.isArray(v)) return v.map(fix); if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = fix(v[k]); }); return o; } return v; };
    Q.forEach(function (op) { op.args = fix(op.args); });
    if (D) ['payments'].forEach(function (L) { (D[L] || []).forEach(function (p) { if (p.pid === from) p.pid = to; }); });
    if (D) ['spending', 'income', 'writeoffs', 'savings', 'bills', 'debt'].forEach(function (L) { (D[L] || []).forEach(function (x) { if (x.id === from) x.id = to; }); });
    if (D) (D.payments || []).forEach(function (p) { if (p.id === from) p.id = to; });
    IDMAP[from] = to;
    if (S.open === from) S.open = to;
    if (S.repay === from) S.repay = to;
  }
  function pump() {
    if (pumping || !Q.length || !TOKEN) { paintSync(); return; }
    pumping = true; paintSync();
    var op = Q[0];
    api(op.fn, op.args).then(function (res) {
      Q.shift();
      if (op.tmp && typeof res === 'string' && res && res !== 'already') swapIds(op.tmp, res);
      saveQ(); saveD();
      pumping = false; retryIn = 3000; NET.state = 'ok'; NET.err = '';
      if (Q.length) pump(); else { paintSync(); refreshSoon(1200); }
    }, function (err) {
      pumping = false;
      if (err.kind === 'net') {
        NET.state = 'off'; paintSync();
        clearTimeout(retryT); retryT = setTimeout(pump, retryIn); retryIn = Math.min(retryIn * 2, 30000);
        return;
      }
      Q.shift(); saveQ();
      if (/SIGNED_OUT/.test(err.message)) { signOut('Your PIN changed. Sign in again.'); return; }
      toast('Didn\u2019t save: ' + (err.message.length < 80 ? err.message : 'the Sheet said no.'));
      if (Q.length) pump(); else refreshSoon(300);
    });
  }
  window.addEventListener('online', function () { retryIn = 3000; pump(); refreshSoon(500); });

  var refreshT = null, lastRefresh = 0;
  function refreshSoon(ms) { clearTimeout(refreshT); refreshT = setTimeout(refresh, ms || 0); }
  function refresh(manual) {
    if (!TOKEN) return;
    if (Q.length || pumping) return;               // it refreshes by itself after the last change is saved
    if (NET.loading) return;
    NET.loading = true; lastRefresh = Date.now(); paintSync();
    var startMut = MUT;
    api('getData', []).then(function (d) {
      NET.loading = false;
      if (MUT !== startMut || Q.length || pumping) { refreshSoon(1500); return; }   // you changed something meanwhile
      var before = LS.get('tb2_data'), after = JSON.stringify(d);
      D = d; LS.set('tb2_data', after); LS.set('tb2_me', d.me.name);
      NET.synced = Date.now(); LS.set('tb2_synced', String(NET.synced)); NET.state = 'ok'; NET.err = '';
      if (d.me.theme) LS.set('tb2_theme', d.me.theme); if (d.me.mode) LS.set('tb2_mode', d.me.mode);
      if (before !== after) safeRender(); else paintSync();
      if (manual) toast('Up to date');
    }, function (err) {
      NET.loading = false;
      if (err.kind === 'server' && /SIGNED_OUT/.test(err.message)) { signOut('Please sign in again.'); return; }
      NET.state = 'off'; NET.err = err.kind === 'setup' ? err.message : '';
      if (!D) renderLoadError(err); else paintSync();
      if (manual) toast(err.kind === 'net' ? 'No connection right now' : err.message);
    });
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && TOKEN) { pump(); if (Date.now() - lastRefresh > 20000) refreshSoon(0); }
  });

  /* ---------- theme ---------- */
  var THEMES = { Emerald: ['#34d399', '#0b7d55'], Purple: ['#b69cff', '#6544d6'], Navy: ['#86adff', '#2a52c2'], Rose: ['#ff92a6', '#c42a52'] };
  var darkQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function themeName() { var t = (D && D.me && D.me.theme) || LS.get('tb2_theme') || 'Emerald'; return THEMES[t] ? t : 'Emerald'; }
  function modeName() { var m = (D && D.me && D.me.mode) || LS.get('tb2_mode') || 'Match iPhone'; return /light|dark/i.test(m) ? (/light/i.test(m) ? 'Light' : 'Dark') : 'Match phone'; }
  function isDark() { var m = modeName(); return m === 'Dark' || (m === 'Match phone' && (!darkQ || darkQ.matches)); }
  function applyTheme() {
    var a = THEMES[themeName()], dark = isDark(), s = document.documentElement.style;
    var P = dark
      ? { bg: '#07090b', cd: '#101418', cd2: '#151a1f', ln: '#232a31', tx: '#eef2f5', mu: '#97a3ae', ac: a[0], bb: a[0], bt: '#06110c', gd: '#f2c45a', rd: '#ff8a8a' }
      : { bg: '#f2f4f7', cd: '#ffffff', cd2: '#f7f8fa', ln: '#dfe4e9', tx: '#121820', mu: '#56616d', ac: a[1], bb: a[1], bt: '#ffffff', gd: '#8a5d00', rd: '#c62f3b' };
    Object.keys(P).forEach(function (k) { s.setProperty('--' + k, P[k]); });
    s.colorScheme = dark ? 'dark' : 'light';
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', P.bg);
  }
  if (darkQ && darkQ.addEventListener) darkQ.addEventListener('change', function () { applyTheme(); });

  /* ---------- toast with Undo ---------- */
  var toastT = null, toastUndo = null;
  function toast(text, undo) {
    var el = document.getElementById('toast');
    toastUndo = undo || null;
    el.innerHTML = '<span>' + esc(text) + '</span>' + (undo ? '<button type="button" onclick="TB.undo()">Undo</button>' : '');
    el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('show'); toastUndo = null; }, undo ? 5000 : 2200);
  }
  function undo() { var f = toastUndo; toastUndo = null; document.getElementById('toast').classList.remove('show'); if (f) f(); }

  /* ---------- bills math ---------- */
  function billsFor(m) {
    var cur = ym(today()) === m, t = today();
    return D.bills.map(function (b) {
      var p = D.payments.filter(function (x) { return x.id === b.id && x.month === m; })[0] || null;
      var due = b.dueDay ? m + '-' + String(Math.min(b.dueDay, lastDay(m))).padStart(2, '0') : '';
      var zero = !b.amount, owe = zero && b.balance > 0;
      return { b: b, p: p, due: due, amt: p ? p.amount : b.amount, none: zero && !owe, owe: owe,
        late: !p && !b.autopay && cur && due && due < t && !(zero && !owe),
        autoDue: !p && b.autopay && cur && due && due <= t && b.amount > 0 };
    });
  }
  function sortDue(a, b) { return (a.b.dueDay || 99) - (b.b.dueDay || 99) || a.b.name.localeCompare(b.b.name); }
  function billLine(x) {
    var b = x.b;
    var when = b.dueDay ? (x.late ? '<span class="rd">' + dShort(x.due) + ' · late</span>' : dShort(x.due)) : 'Any time';
    var how = b.autopay ? (x.autoDue ? '<span class="gd">Autopay · went through?</span>' : 'Autopay') : 'Manual';
    return when + ' · ' + how;
  }
  function amtText(x) {
    if (x.amt) return money(x.amt);
    if (x.owe) return '<span class="rd">needs amount</span>';
    return '<span class="mu">$0</span>';
  }
  function chk(x, m) {
    return '<button type="button" class="chk' + (x.p ? ' on' : '') + '" aria-label="' + esc((x.p ? 'Undo paid: ' : 'Mark paid: ') + x.b.name) + '" onclick="TB.tapPay(' + js(x.b.id) + ',' + js(m) + ')"><span>' + (x.p ? I.check : '') + '</span></button>';
  }
  function billRow(x, m, full) {
    var b = x.b;
    if (S.paying === b.id) return payBox(x, m);
    if (x.p && S.repay === x.p.pid) return repayBox(x);
    var open = S.open === b.id;
    var meta = x.p ? '<span class="ac">Paid ' + dShort(x.p.date) + (x.p.by ? ' · ' + esc(x.p.by) : '') + '</span>' : billLine(x);
    var h = '<div class="row' + (x.p ? ' paid' : '') + '">' + chk(x, m) +
      '<button type="button" class="rowbtn" onclick="TB.openBill(' + js(b.id) + ')" aria-expanded="' + open + '"><span class="main"><span class="nm" style="' + (x.p ? 'color:var(--mu)' : '') + '">' + esc(b.name) + (full ? '<span class="tag">' + esc(b.owner || '') + '</span>' : '') + '</span><span class="meta" style="display:block">' + meta + '</span></span>' +
      '<span class="amt" style="' + (x.p ? 'color:var(--mu)' : '') + '">' + amtText(x) + '</span></button></div>';
    if (open) {
      h += '<div style="padding:0 0 12px 56px;display:flex;flex-direction:column;gap:8px">' +
        '<div class="sub">' + [b.from ? 'From ' + esc(b.from) : '', b.notes ? esc(b.notes) : '', b.balance != null && b.balance > 0 ? 'Balance ' + money(b.balance) : ''].filter(Boolean).join(' · ') + '</div>' +
        '<div class="sub">' + lastPaid(b.id, m) + '</div><div class="btns">' +
        (x.p ? '<button type="button" class="btn sm ghost" onclick="TB.startRepay(' + js(x.p.pid) + ')">Change amount</button><button type="button" class="btn sm danger" onclick="TB.tapPay(' + js(b.id) + ',' + js(m) + ')">Undo paid</button>'
             : '<button type="button" class="btn sm ghost" onclick="TB.startPay(' + js(b.id) + ')">Pay a different amount</button>') +
        '<button type="button" class="btn sm ghost" onclick="TB.openEd(\'bill\',' + js(b.id) + ')">Edit bill</button></div></div>';
    }
    return h;
  }
  function payBox(x, m) {
    var b = x.b;
    return '<div class="c tint" style="margin:8px 0"><div class="nm" style="font-weight:700">Pay ' + esc(b.name) + '</div>' +
      '<label class="fld" style="margin-top:10px">Amount paid<input id="payAmt" class="amt" type="text" inputmode="decimal" value="' + (x.amt ? r2(x.amt).toFixed(2) : '') + '" placeholder="$0.00"></label>' +
      '<div class="small" style="margin:6px 0 12px">Today, ' + dShort(today()) + (b.from ? ' · from ' + esc(b.from) : '') + '</div>' +
      '<div class="btns"><button type="button" class="btn sm ghost" onclick="TB.cancelPay()">Cancel</button><button type="button" class="btn sm" onclick="TB.payFromBox(' + js(b.id) + ',' + js(m) + ')">Mark paid</button></div></div>';
  }
  function repayBox(x) {
    var p = x.p;
    return '<div class="c tint" style="margin:8px 0"><div class="nm" style="font-weight:700">Change what you paid · ' + esc(x.b.name) + '</div>' +
      '<label class="fld" style="margin-top:10px">Amount paid<input id="repAmt" class="amt" type="text" inputmode="decimal" value="' + r2(p.amount).toFixed(2) + '"></label>' +
      '<label class="fld" style="margin:10px 0 12px">Date paid<input id="repDate" type="date" max="' + today() + '" value="' + esc(p.date || today()) + '"></label>' +
      '<div class="btns"><button type="button" class="btn sm ghost" onclick="TB.cancelPay()">Cancel</button><button type="button" class="btn sm" onclick="TB.saveRepay(' + js(p.pid) + ')">Save</button></div></div>';
  }
  function lastPaid(id, m) {
    var out = []; for (var k = 1; k <= 2; k++) { var pm = addMonth(m, -k); var p = D.payments.filter(function (x) { return x.id === id && x.month === pm; })[0]; out.push(mShort(pm) + ': ' + (p ? 'paid ' + money(p.amount) : 'no record')); }
    return out.join(' · ');
  }
  function billName(id) { var b = D.bills.filter(function (x) { return x.id === id; })[0]; return b ? b.name : 'Bill'; }

  function payNow(id, m, amount, quiet) {
    var tmp = uid();
    D.payments.push({ pid: tmp, id: id, month: m, amount: r2(amount), date: today(), by: D.me.name });
    S.paying = null; if (!quiet) S.recent[id] = true; changed();
    enqueue('markPaid', [id, m, r2(amount)], tmp);
    if (!quiet) { render(); toast(billName(id) + ' · paid', function () { unpay(realId(tmp), true); }); }
    return tmp;
  }
  function unpay(pid, quiet) {
    var p = D.payments.filter(function (x) { return x.pid === pid; })[0];
    D.payments = D.payments.filter(function (x) { return x.pid !== pid; });
    S.repay = null; changed();
    enqueue('unmarkPaid', [pid]);
    render();
    if (!quiet && p) toast(billName(p.id) + ' · not paid', function () { payNow(p.id, p.month, p.amount); });
  }
  function tapPay(id, m) {
    var x = billsFor(m).filter(function (y) { return y.b.id === id; })[0];
    if (!x) return;
    if (x.p) { unpay(x.p.pid); return; }
    if (!x.amt) { S.paying = id; S.open = null; render(); focusSoon('payAmt'); return; }
    payNow(id, m, x.amt);
  }
  function payAllAuto() {
    var m = ym(today()), L = billsFor(m).filter(function (x) { return x.autoDue; });
    var tmps = L.map(function (x) { return payNow(x.b.id, m, x.amt, true); });
    render();
    toast(plural(L.length, 'autopay bill') + ' marked paid', function () { tmps.forEach(function (t) { unpay(realId(t), true); }); toast('Undone'); });
  }

  /* ---------- checking: last bank balance + everything logged since ---------- */
  function isCard(p) { return p && !/^checking$/i.test(String(p).trim()); }
  function onCard(name) { var k = key(name); return !!k && (D.cards || []).some(function (c) { return key(c) === k; }); }
  function lastBal() { var A = (D.accounts || []).filter(function (a) { return /checking/i.test(a.account); }).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id < b.id ? -1 : 1); }); return A.length ? A[A.length - 1] : null; }
  function flows(since, upto) {
    var ok = function (d) { return d && d > since && d <= upto; }, inn = 0, bills = 0, buys = 0, sav = 0;
    D.income.forEach(function (r) { if (ok(r.date)) inn += r.amount; });
    var byId = {}; D.bills.forEach(function (b) { byId[b.id] = b; });
    D.payments.forEach(function (p) { var b = byId[p.id]; if (ok(p.date) && p.amount && !(b && onCard(b.from))) bills += p.amount; });
    D.spending.forEach(function (s) { if (ok(s.date) && !isCard(s.paidWith)) buys += s.amount; });
    (D.savings || []).forEach(function (s) { if (!ok(s.date)) return; if (/withdraw/i.test(s.type)) inn += Math.abs(s.amount); else sav += Math.abs(s.amount); });
    return { inn: inn, out: bills + buys + sav };
  }
  function liveBal() { var L = lastBal(); if (!L) return null; var f = flows(L.date, today()); return { last: L, f: f, now: L.balance + f.inn - f.out }; }

  /* ---------- screens ---------- */
  var V = {};

  function monthBar(cur, set, max) {
    return '<div class="mhead"><button type="button" aria-label="Previous month" onclick="TB.set(' + js(set) + ',' + js(addMonth(cur, -1)) + ')">' + I.left + '</button><span>' + mLabel(cur) + '</span>' +
      '<button type="button" aria-label="Next month" ' + (max && cur >= max ? 'disabled' : '') + ' onclick="TB.set(' + js(set) + ',' + js(addMonth(cur, 1)) + ')">' + I.right + '</button></div>';
  }
  function seg(items, cur, set) {
    return '<div class="seg">' + items.map(function (x) { var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x; return '<button type="button" class="' + (v === cur ? 'on' : '') + '" aria-pressed="' + (v === cur) + '" onclick="TB.set(' + js(set) + ',' + js(v) + ')">' + esc(l) + '</button>'; }).join('') + '</div>';
  }
  function stat(label, value, color, small, go, cls) {
    var tag = go ? 'button type="button" onclick="' + go + '"' : 'div';
    return '<' + tag + ' class="stat ' + (cls || '') + '"' + (color === 'gd' ? ' style="background:var(--gdTint);border-color:var(--gdLine)"' : color === 'ac' ? ' style="background:var(--tint);border-color:var(--tintLine)"' : '') + '>' +
      '<div class="l">' + label + '</div><div class="big ' + (color || '') + '" style="font-size:22px">' + value + '</div>' + (small ? '<div class="small">' + small + '</div>' : '') + '</' + (go ? 'button' : 'div') + '>';
  }
  function priorityDebt() {
    var L = D.debt.filter(function (d) { return d.balance > 0; });
    var withP = L.filter(function (d) { return d.priority; }).sort(function (a, b) { return a.priority - b.priority; });
    return withP[0] || L.sort(function (a, b) { return (b.rate || 0) - (a.rate || 0); })[0] || null;
  }
  function billForDebt(d) { var k = key(d.name); return D.bills.filter(function (b) { return key(b.name) === k; })[0] || null; }

  function nextMove(m) {
    var t = today(), L = billsFor(m).filter(function (x) { return !x.none; });
    var late = L.filter(function (x) { return x.late; });
    var auto = L.filter(function (x) { return x.autoDue; });
    var soon = L.filter(function (x) { return !x.p && x.due && x.due >= t && days(t, x.due) <= 3; }).sort(sortDue);
    var cov = function (amount) { var v = liveBal(); if (!v) return ''; return v.now >= amount ? ' Checking has ' + money(v.now) + ', so you\u2019re covered.' : ' Checking is short by ' + money(amount - v.now) + '.'; };
    if (late.length) return { cls: 'red', title: plural(late.length, 'bill') + ' past due', text: late.map(function (x) { return esc(x.b.name); }).join(', ') + ' · ' + money(sum(late, function (x) { return x.amt; })) + '.' + cov(sum(late, function (x) { return x.amt; })), btn: 'Open bills', go: "TB.go('bills')" };
    if (auto.length) return { cls: 'tint', title: plural(auto.length, 'autopay bill') + ' went through', text: auto.slice(0, 3).map(function (x) { return esc(x.b.name); }).join(', ') + (auto.length > 3 ? ' and ' + (auto.length - 3) + ' more' : '') + ' · ' + money(sum(auto, function (x) { return x.amt; })) + '. Check your bank, then mark them paid in one tap.', btn: 'Mark ' + auto.length + ' paid', go: 'TB.payAllAuto()' };
    if (soon.length) { var tot = sum(soon, function (x) { return x.amt; }); return { cls: 'tint', title: plural(soon.length, 'bill') + (soon.length === 1 ? ' is' : ' are') + ' due ' + whenText(soon[0].due), text: money(tot) + (soon.every(function (x) { return x.b.autopay; }) ? ' on autopay.' : ' total.') + cov(tot), btn: 'Open bills', go: "TB.go('bills')" }; }
    var next = L.filter(function (x) { return !x.p && x.due; }).sort(sortDue)[0];
    if (next) return { cls: 'tint', title: 'You\u2019re caught up', text: 'Next up: ' + esc(next.b.name) + ' · ' + money(next.amt) + ' ' + whenText(next.due) + '.', btn: 'Open bills', go: "TB.go('bills')" };
    return { cls: 'tint', title: 'Every bill is paid this month', text: 'Nice work. Nothing left to pay in ' + MN[+m.slice(5) - 1] + '.', btn: 'See bills', go: "TB.go('bills')" };
  }

  V.home = function () {
    var m = ym(today()), L = billsFor(m).filter(function (x) { return !x.none; });
    var tot = sum(L, function (x) { return x.amt; }), left = sum(L.filter(function (x) { return !x.p; }), function (x) { return x.amt; });
    var inc = D.income.filter(function (r) { return ym(r.date) === m; });
    var incT = sum(inc, function (r) { return r.amount; }), nick = sum(inc.filter(function (r) { return r.who === 'Nick'; }), function (r) { return r.amount; });
    var sp = D.spending.filter(function (s) { return ym(s.date) === m; }), spT = sum(sp, function (s) { return s.amount; });
    var next = L.filter(function (x) { return (!x.p || S.recent[x.b.id]) && x.b.dueDay; }).sort(sortDue).slice(0, 3);
    var mv = nextMove(m), h = '';
    var locked = (D.locks || []).filter(function (l) { return l.locked && l.name !== D.me.name; });
    locked.forEach(function (l) {
      h += '<div class="c red"><div class="nm rd" style="font-weight:700">' + esc(l.name) + '\u2019s app is locked</div><div class="sub" style="margin-top:4px">5 wrong PIN tries' + (l.lockedAt ? ' · ' + esc(l.lockedAt) : '') + '. If that was ' + esc(l.name) + ', unlock it.</div>' +
        '<div class="btns" style="margin-top:12px"><button type="button" class="btn sm" onclick="TB.unlock(' + js(l.name) + ')">Unlock ' + esc(l.name) + '</button><button type="button" class="btn sm ghost" onclick="TB.startPin(' + js(l.name) + ')">Reset ' + esc(l.name) + '\u2019s PIN</button></div></div>';
    });
    h += '<div class="c ' + mv.cls + '"><div class="lab ' + (mv.cls === 'red' ? 'rd' : 'ac') + '" style="padding-top:0">Your next move</div><h2>' + mv.title + '</h2><div class="sub" style="margin-top:6px">' + mv.text + '</div>' +
      '<button type="button" class="btn" style="margin-top:14px" onclick="' + mv.go + '">' + mv.btn + ' ' + I.chev + '</button></div>';
    var v = liveBal();
    var chkCard = v
      ? '<div class="c"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px"><div><div class="lab" style="padding:0">' + I.bank + ' Joint checking</div><div class="huge ' + (v.now < 0 ? 'rd' : 'ac') + '">' + money(v.now) + '</div><div class="small">Live · counts what you log</div></div><button type="button" class="mini-btn" onclick="TB.go(\'acct\')">Update</button></div>' +
        '<div class="row" style="min-height:0;padding:9px 0;margin-top:10px"><span class="main sub">Bank balance · ' + dShort(v.last.date) + '</span><span>' + money(v.last.balance) + '</span></div>' +
        '<div class="row" style="min-height:0;padding:9px 0"><span class="main sub">Money in since then</span><span class="ac">+' + money(v.f.inn) + '</span></div>' +
        '<div class="row" style="min-height:0;padding:9px 0"><span class="main sub">Money out since then</span><span>-' + money(v.f.out) + '</span></div></div>'
      : '<button type="button" class="c" style="text-align:left" onclick="TB.go(\'acct\')"><div class="lab" style="padding:0">' + I.bank + ' Joint checking</div><div class="sub" style="margin-top:6px">Add your balance from the PNC app to start tracking.</div></button>';
    var nextCard = '<div class="c list"><div class="lab">Next up · tap the circle to pay<button type="button" onclick="TB.go(\'bills\')">All bills</button></div>' +
      (next.length ? next.map(function (x) { return billRow(x, m); }).join('') : '<div class="empty">All caught up this month.</div>') + '</div>';
    var pd = priorityDebt(), pdb = pd ? billForDebt(pd) : null, pdx = pdb ? billsFor(m).filter(function (x) { return x.b.id === pdb.id; })[0] : null;
    var pdSmall = pdx ? (pdx.p ? '<span class="ac">Paid ' + money(pdx.p.amount) + ' this month</span>' : (pdx.amt ? 'Pay ' + money(pdx.amt) + ' by ' + dShort(pdx.due) : 'Set a payment amount')) : (pd && pd.rate ? pd.rate.toFixed(2) + '% interest' : '');
    var stats = '<div class="g2 g4w">' +
      '<button type="button" class="stat" style="background:var(--gdTint);border-color:var(--gdLine)" onclick="TB.go(\'bills\')"><div class="l">Bills left</div><div class="big gd" style="font-size:22px">' + money(left) + '</div><div class="bar"><div style="width:' + (tot ? Math.round((1 - left / tot) * 100) : 0) + '%;background:var(--gd)"></div></div><div class="small">of ' + money(tot) + ' this month</div></button>' +
      stat('Income so far', money(incT), 'ac', 'Nick ' + money0(nick) + ' · Kory ' + money0(incT - nick), "TB.goMoney('Income')") +
      (pd ? stat(esc(pd.name) + (pd.priority ? ' · #' + pd.priority + ' to pay off' : ''), money(pd.balance), 'rd', pdSmall, "TB.goMoney('Debt')") : stat('Debt', '$0', 'ac', 'Nothing owed', "TB.goMoney('Debt')")) +
      stat('Spending', money(spT), '', plural(sp.length, 'purchase') + ' · tap to see', "TB.go('spend')") + '</div>';
    var allBills = sum(billsFor(m).filter(function (x) { return !x.none; }), function (x) { return x.b.amount || x.amt; });
    var goal = allBills * 6, debtT = sum(D.debt, function (d) { return d.balance; }), mort = sum(D.debt.filter(function (d) { return /mortgage/i.test(d.name); }), function (d) { return d.balance; });
    var saT = sum(inc, function (r) { return r.setAside; });
    var minis = '<div class="g3">' +
      '<button type="button" class="stat mini" onclick="TB.goMoney(\'Savings\')"><div class="l">Savings</div><div class="v ' + (D.savingsBalance > 0 ? 'ac' : 'rd') + '">' + money(D.savingsBalance) + '</div><div class="s">Goal ' + money0(goal) + '</div></button>' +
      '<button type="button" class="stat mini" onclick="TB.goMoney(\'Debt\')"><div class="l">Total debt</div><div class="v">' + money0(debtT) + '</div><div class="s">' + money0(debtT - mort) + ' w/o house</div></button>' +
      '<button type="button" class="stat mini" onclick="TB.goMoney(\'Income\')"><div class="l">Tax set-aside</div><div class="v gd">' + money(saT) + '</div><div class="s">' + money0(D.setAsideYtd) + ' this year</div></button></div>';
    return '<div class="wide-2"><div>' + h + chkCard + '</div><div>' + nextCard + '</div></div>' + stats + minis;
  };

  V.bills = function () {
    var m = S.bm || ym(today()), ALL = billsFor(m), NONE = ALL.filter(function (x) { return x.none; }), L = ALL.filter(function (x) { return !x.none; });
    var tot = sum(L, function (x) { return x.amt; }), paidL = L.filter(function (x) { return x.p; }), paid = sum(paidL, function (x) { return x.amt; });
    var un = L.filter(function (x) { return !x.p || S.recent[x.b.id]; }).sort(sortDue), pd = paidL.filter(function (x) { return !S.recent[x.b.id]; });
    var h = '<div style="display:flex;justify-content:space-between;align-items:center"><h1>Bills</h1><button type="button" class="mini-btn" style="height:40px" onclick="TB.openEd(\'bill\',null)">+ Add bill</button></div>' + monthBar(m, 'bm') +
      '<div class="c"><div style="display:flex;justify-content:space-between"><div><div class="sub">Paid</div><div class="big ac">' + money(paid) + '</div></div><div style="text-align:right"><div class="sub">Left to pay</div><div class="big gd">' + money(tot - paid) + '</div></div></div>' +
      '<div class="bar" style="height:8px;margin-top:12px"><div style="width:' + (tot ? Math.round(paid / tot * 100) : 0) + '%;background:var(--ac)"></div></div><div class="small" style="margin-top:8px">' + paidL.length + ' of ' + L.length + ' paid · ' + money(tot) + ' total</div></div>' +
      seg([['date', 'By due date'], ['type', 'By type']], S.bv, 'bv');
    if (S.bv !== 'type') {
      var shown = S.showAllBills ? un : un.slice(0, 10);
      h += '<div class="c list"><div class="lab">Still to pay · ' + (L.length - paidL.length) + ' · tap the circle</div>' + (shown.map(function (x) { return billRow(x, m, true); }).join('') || '<div class="empty">All paid. Nice.</div>') +
        (un.length > shown.length ? '<button type="button" class="btn sm ghost" style="margin:8px 0 12px" onclick="TB.set(\'showAllBills\',true)">Show ' + (un.length - shown.length) + ' more bills</button>' : '') + '</div>';
      h += '<div class="c list"><div class="lab">Paid · ' + pd.length + ' · tap a bill to change it</div>' + (pd.sort(sortDue).map(function (x) { return billRow(x, m, true); }).join('') || '<div class="empty">Nothing marked paid yet.</div>') + '</div>';
    } else {
      var G = {}; L.forEach(function (x) { (G[x.b.type] = G[x.b.type] || []).push(x); });
      Object.keys(G).sort(function (a, b) { return sum(G[b], function (x) { return x.amt; }) - sum(G[a], function (x) { return x.amt; }); }).forEach(function (k) {
        var lft = sum(G[k].filter(function (x) { return !x.p; }), function (x) { return x.amt; });
        h += '<div class="c list"><div class="lab" style="color:var(--tx);font-family:var(--f);font-size:15px;letter-spacing:0;text-transform:none;font-weight:700">' + esc(k) + '<span>' + money(sum(G[k], function (x) { return x.amt; })) + '</span></div><div class="small" style="margin:-4px 0 6px">' + plural(G[k].length, 'bill') + ' · ' + (lft ? '<span class="gd">' + money(lft) + ' left</span>' : 'all paid') + '</div>' +
          G[k].sort(sortDue).map(function (x) { return billRow(x, m, true); }).join('') + '</div>';
      });
    }
    if (NONE.length) h += '<div class="c list"><button type="button" class="lab" style="width:100%" onclick="TB.set(\'showNone\',' + !S.showNone + ')"><span>Nothing due · $0 balance · ' + NONE.length + '</span><span>' + (S.showNone ? 'Hide' : 'Show') + '</span></button>' +
      (S.showNone ? NONE.sort(sortDue).map(function (x) { return billRow(x, m, true); }).join('') : '<div class="small" style="padding-bottom:12px">' + NONE.map(function (x) { return esc(x.b.name); }).join(' · ') + '</div>') + '</div>';
    return h;
  };

  /* spending */
  var CAT_D = ['#ffa46b', '#ff8fa3', '#5fe0a8', '#8fb7ff', '#c7a6ff', '#b4bfcc', '#f5c451', '#5fd3d0'], CAT_L = ['#b4530f', '#b8304f', '#0b7d55', '#2a52c2', '#6544d6', '#56616d', '#8a5d00', '#0f7b78'];
  function catList() { var c = D.limits.map(function (l) { return l.category; }); return c.length ? c : ['Fast Food', 'Restaurants', 'Groceries', 'Gas', 'Shopping', 'Other']; }
  function catColor(c) { var i = catList().map(function (x) { return x.toLowerCase(); }).indexOf(String(c).toLowerCase()); var P = isDark() ? CAT_D : CAT_L; return P[(i < 0 ? 5 : i) % P.length]; }
  function catBars(list, onlyLimits) {
    var T = {}; list.forEach(function (s) { var k = String(s.category).toLowerCase(); T[k] = (T[k] || 0) + s.amount; });
    return catList().map(function (k) {
      var v = T[k.toLowerCase()] || 0, lim = (D.limits.filter(function (l) { return l.category.toLowerCase() === k.toLowerCase(); })[0] || {}).limit;
      var over = lim != null && v > lim, w = lim ? Math.min(100, v / lim * 100) : (v ? 100 : 0);
      return '<div style="margin-top:12px"><div style="display:flex;justify-content:space-between;font-size:14px;gap:8px"><span><span class="dot" style="background:' + catColor(k) + '"></span>' + esc(k) + '</span><span><b style="' + (over ? 'color:var(--rd)' : '') + '">' + money(v) + '</b>' + (lim != null ? '<span class="mu"> / ' + money0(lim) + '</span>' : '') + '</span></div>' +
        '<div class="bar"><div style="width:' + Math.round(w) + '%;background:' + (over ? 'var(--rd)' : catColor(k)) + '"></div></div>' +
        (onlyLimits ? '' : '<div class="small" style="' + (over ? 'color:var(--rd)' : '') + '">' + (lim == null ? 'No limit set' : over ? money(v - lim) + ' over' : money(lim - v) + ' left') + '</div>') + '</div>';
    }).join('');
  }
  V.spend = function () {
    var cur = ym(today()), m = S.sm && S.sm <= cur ? S.sm : cur;
    var L = D.spending.filter(function (s) { return ym(s.date) === m && (S.who === 'All' || s.who === S.who); }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var tot = sum(L, function (s) { return s.amount; }), cards = sum(L.filter(function (s) { return isCard(s.paidWith); }), function (s) { return s.amount; });
    var st = {}; L.forEach(function (s) { var k = (s.where || '').trim(); if (k) st[k] = (st[k] || 0) + s.amount; });
    var stores = Object.keys(st).sort(function (a, b) { return st[b] - st[a]; }).slice(0, 5);
    return '<div style="display:flex;justify-content:space-between;align-items:center"><h1>Spending</h1><button type="button" class="mini-btn" style="height:40px" onclick="TB.add(\'spending\')">+ Add</button></div>' + monthBar(m, 'sm', cur) +
      seg(['All', 'Ours', 'Nick', 'Kory'], S.who, 'who') +
      '<div class="g2">' + stat('Spent', money(tot), 'gd', plural(L.length, 'purchase')) + stat('On credit cards', money(cards), '', 'Adds to card balances') + '</div>' +
      '<div class="c"><div class="lab" style="padding-top:0">Limits this month</div>' + catBars(L) + '</div>' +
      (stores.length ? '<div class="c list"><div class="lab">Top stores</div>' + stores.map(function (s) { return '<div class="row" style="min-height:48px"><span class="main nm">' + esc(s) + '</span><span class="amt">' + money(st[s]) + '</span></div>'; }).join('') + '</div>' : '') +
      '<div class="c list"><div class="lab">Purchases · tap one to fix it</div>' + (L.length ? L.map(function (s) {
        var c = catColor(s.category);
        return '<div class="row"><button type="button" class="rowbtn" onclick="TB.openEd(\'spending\',' + js(s.id) + ')"><span class="ico" style="background:color-mix(in srgb,' + c + ' 16%,var(--cd));color:' + c + '">' + esc(String(s.category || 'O').slice(0, 2)) + '</span>' +
          '<span class="main"><span class="nm" style="display:block">' + esc(s.whatFor && s.where ? s.where : (s.where || s.whatFor || 'Purchase')) + '</span><span class="meta" style="display:block">' + esc(s.category) + (s.whatFor && s.where ? ' · ' + esc(s.whatFor) : '') + ' · ' + esc(s.who) + ' · ' + dShort(s.date) + (isCard(s.paidWith) ? ' · <span class="gd">' + esc(s.paidWith) + '</span>' : '') + '</span></span><span class="amt">' + money(s.amount) + '</span></button></div>';
      }).join('') : '<div class="empty">Nothing logged for this month.</div>') + '</div>';
  };

  /* money: income, debt, savings, write-offs */
  V.money = function () {
    var h = '<h1>Money</h1>' + seg(['Income', 'Debt', 'Savings', 'Write-offs'], S.msub, 'msub');
    var cur = ym(today()), y = today().slice(0, 4);
    if (S.msub === 'Income') {
      var m = S.im && S.im <= cur ? S.im : cur;
      var L = D.income.filter(function (r) { return ym(r.date) === m; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var tot = sum(L, function (r) { return r.amount; }), nk = sum(L.filter(function (r) { return r.who === 'Nick'; }), function (r) { return r.amount; }), sa = sum(L, function (r) { return r.setAside; });
      h += monthBar(m, 'im', cur) + '<div class="g2">' + stat(MN[+m.slice(5) - 1] + ' income', money(tot), 'ac', 'Nick ' + money0(nk) + ' · Kory ' + money0(tot - nk)) + stat('Tax set-aside', money(sa), 'gd', money(D.setAsideYtd) + ' this year') + '</div>' +
        '<div class="c list"><div class="lab">Deposits · tap one to fix it<button type="button" onclick="TB.add(\'income\')">+ Add</button></div>' + (L.map(function (r) {
          return '<div class="row"><button type="button" class="rowbtn" onclick="TB.openEd(\'income\',' + js(r.id) + ')"><span class="main"><span class="nm" style="display:block">' + esc(r.source || 'Deposit') + '<span class="tag">' + esc(r.who) + '</span></span><span class="meta" style="display:block">' + dShort(r.date) + (r.setAside ? ' · ' + money(r.setAside) + ' set aside' : '') + '</span></span><span class="amt ac">' + money(r.amount) + '</span></button></div>';
        }).join('') || '<div class="empty">No income logged this month.</div>') + '</div>';
    } else if (S.msub === 'Debt') {
      var tb = sum(D.debt, function (d) { return d.balance; }), ti = sum(D.debt, function (d) { return d.interest; });
      var mort = D.debt.filter(function (d) { return /mortgage/i.test(d.name); }), mb = sum(mort, function (d) { return d.balance; }), mi = sum(mort, function (d) { return d.interest; });
      h += '<div class="g2"><div class="stat" style="background:var(--rdTint);border-color:var(--rdLine)"><div class="l">Total debt</div><div class="big rd" style="font-size:21px">' + money(tb) + '</div><div class="small">' + money(tb - mb) + ' without the house</div></div>' +
        '<div class="stat" style="background:var(--gdTint);border-color:var(--gdLine)"><div class="l">Interest a month</div><div class="big gd" style="font-size:21px">' + money(ti) + '</div><div class="small">' + money(ti - mi) + ' without the house</div></div></div>';
      var P = D.debt.filter(function (d) { return d.priority && d.balance > 0; }).sort(function (a, b) { return a.priority - b.priority; }).slice(0, 3);
      if (P.length) h += '<div class="c"><div class="lab ac" style="padding-top:0">Payoff order · attack #1 first</div><div class="podium" style="margin-top:6px">' + P.map(function (d, i) {
        var b = billForDebt(d);
        return '<button type="button" class="p' + (i === 0 ? ' one' : '') + '" style="text-align:left" onclick="TB.openEd(\'debt\',' + js(d.id) + ')"><div class="n">#' + d.priority + '</div><b>' + esc(d.name) + '</b><div style="font-weight:700;margin-top:2px;' + (i === 0 ? 'color:var(--rd);font-size:16px' : '') + '">' + money(d.balance) + '</div><div class="small" style="font-size:11px">' + (d.rate != null ? d.rate.toFixed(2) + '%' : '') + (i === 0 && b && b.amount ? ' · ' + money0(b.amount) + '/mo' : '') + '</div></button>';
      }).join('') + '</div></div>';
      h += seg([['rate', 'Highest rate first'], ['type', 'By type']], S.dv, 'dv');
      var rc = function (r) { return r == null ? 'var(--gd)' : r >= 15 ? 'var(--rd)' : r >= 9 ? 'var(--gd)' : 'var(--mu)'; };
      var dRow = function (d) {
        return '<div class="row"><button type="button" class="rowbtn" onclick="TB.openEd(\'debt\',' + js(d.id) + ')"><span class="main"><span class="nm" style="display:block">' + esc(d.name) + '</span><span class="meta" style="display:block"><b style="color:' + rc(d.rate) + '">' + (d.rate != null ? d.rate.toFixed(2) + '%' : 'needs rate') + '</b> · ' + esc(d.owner) + (d.interest ? ' · ' + money(d.interest) + ' interest/mo' : '') + '</span></span><span class="amt">' + (d.balance != null ? money(d.balance) : '<span class="gd">needs balance</span>') + '</span></button></div>';
      };
      var withBal = D.debt.filter(function (d) { return d.balance > 0 || d.balance == null; }), zero = D.debt.filter(function (d) { return d.balance === 0; });
      h += '<div class="c list"><div class="lab">Tap one to update it<button type="button" onclick="TB.openEd(\'debt\',null)">+ Add</button></div>';
      if (S.dv === 'type') {
        var G = {}; withBal.forEach(function (d) { (G[d.category] = G[d.category] || []).push(d); });
        Object.keys(G).forEach(function (k) { h += '<div class="lab" style="color:var(--tx);font-family:var(--f);font-size:14px;letter-spacing:0;text-transform:none;font-weight:700;border-top:1px solid var(--ln)">' + esc(k) + '<span>' + money(sum(G[k], function (d) { return d.balance; })) + '</span></div>' + G[k].map(dRow).join(''); });
      } else {
        var sorted = withBal.slice().sort(function (a, b) { return (b.rate == null ? -1 : b.rate) - (a.rate == null ? -1 : a.rate); });
        var shown = S.showAllDebt ? sorted : sorted.slice(0, 10);
        h += shown.map(dRow).join('') + (sorted.length > shown.length ? '<button type="button" class="btn sm ghost" style="margin:8px 0 12px" onclick="TB.set(\'showAllDebt\',true)">Show ' + (sorted.length - shown.length) + ' more</button>' : '');
      }
      if (zero.length) h += '<div class="small" style="padding:10px 0 12px;border-top:1px solid var(--ln)">Paid off / $0: ' + zero.map(function (d) { return esc(d.name); }).join(' · ') + '</div>';
      h += '</div>';
    } else if (S.msub === 'Savings') {
      var bal = D.savingsBalance, goal = sum(billsFor(cur).filter(function (x) { return !x.none; }), function (x) { return x.b.amount || x.amt; }) * 6, pct = goal ? Math.min(100, Math.round(bal / goal * 100)) : 0;
      h += '<div class="c ' + (bal > 0 ? 'tint' : 'red') + '"><div class="sub">Joint savings</div><div class="huge ' + (bal > 0 ? 'ac' : 'rd') + '">' + money(bal) + '</div></div>' +
        '<div class="c"><div class="lab" style="padding-top:0">Emergency fund goal · 6 months of bills</div><div class="nm" style="margin:4px 0">' + money(bal) + ' of ' + money(goal) + '</div><div class="bar" style="height:9px"><div style="width:' + pct + '%;background:var(--ac)"></div></div><div class="small">' + pct + '% there · ' + money(Math.max(0, goal - bal)) + ' to go</div></div>' +
        '<div class="c list"><div class="lab">Deposits and withdrawals<button type="button" onclick="TB.add(\'savings\')">+ Add</button></div>' + (D.savings.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (s) {
          var w = /withdraw/i.test(s.type);
          return '<div class="row"><button type="button" class="rowbtn" onclick="TB.openEd(\'savings\',' + js(s.id) + ')"><span class="main"><span class="nm" style="display:block">' + esc(s.type || 'Deposit') + '</span><span class="meta" style="display:block">' + dShort(s.date) + ' ' + s.date.slice(0, 4) + (s.note ? ' · ' + esc(s.note) : '') + '</span></span><span class="amt ' + (w ? 'rd' : 'ac') + '">' + (w ? '-' : '+') + money(Math.abs(s.amount)) + '</span></button></div>';
        }).join('') || '<div class="empty">Nothing logged yet.</div>') + '</div>';
    } else {
      var W = D.writeoffs.filter(function (w) { return w.date.slice(0, 4) === y; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var wt = sum(W, function (w) { return w.amount; }), C = {}; W.forEach(function (w) { C[w.category] = (C[w.category] || 0) + w.amount; });
      var rcpt = W.filter(function (w) { return w.receipt; }).length;
      h += '<div class="g2">' + stat('Write-offs ' + y, money(wt), 'gd', 'Lowers what you owe') + stat('Tax set-aside ' + y, money(D.setAsideYtd), 'ac', 'Saved for taxes') + '</div>' +
        (Object.keys(C).length ? '<div class="c list"><div class="lab">By category</div>' + Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).map(function (k) { return '<div class="row" style="min-height:46px"><span class="main nm">' + esc(k) + '</span><span class="amt">' + money(C[k]) + '</span></div>'; }).join('') + '</div>' : '') +
        '<div class="c list"><div class="lab">' + rcpt + ' of ' + W.length + ' receipts saved<button type="button" onclick="TB.add(\'writeoff\')">+ Add</button></div>' + (W.map(function (w) {
          return '<div class="row"><button type="button" class="rowbtn" onclick="TB.openEd(\'writeoff\',' + js(w.id) + ')"><span class="main"><span class="nm" style="display:block">' + esc(w.what || 'Write-off') + '</span><span class="meta" style="display:block">' + dShort(w.date) + ' · ' + esc(w.category) + ' · ' + (w.receipt ? '<span class="ac">receipt saved</span>' : 'no receipt') + '</span></span><span class="amt">' + money(w.amount) + '</span></button></div>';
        }).join('') || '<div class="empty">No write-offs logged this year yet.</div>') + '</div>';
    }
    return h;
  };

  /* joint checking update */
  V.acct = function () {
    var L = lastBal(), A = (D.accounts || []).filter(function (a) { return /checking/i.test(a.account); }).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var dt = S.acDate || today(), exp = null;
    if (L) { var f = flows(L.date, dt); exp = L.balance + f.inn - f.out; }
    var h = '<button type="button" class="back" onclick="TB.go(\'home\')">' + I.left + ' Home</button><h1>Joint checking</h1>';
    if (S.acGap != null) h += Math.abs(S.acGap) < 1 ? '<div class="c tint"><div class="nm ac">Matched. Everything is logged.</div></div>'
      : '<div class="c gold"><div class="nm gd">' + money(Math.abs(S.acGap)) + (S.acGap > 0 ? ' not logged' : ' more than expected') + '</div><div class="sub" style="margin-top:6px">' + (S.acGap > 0 ? 'Usually a purchase nobody entered: Uber Eats, Swig, a Zelle. Check the bank app and add it.' : 'Usually money that came in but wasn\u2019t logged as income, or a purchase logged twice.') + '</div></div>';
    h += '<div class="c"><label class="fld">Balance in the PNC app right now<input id="acBal" class="amt" type="text" inputmode="decimal" placeholder="$0.00"></label>' +
      '<label class="fld" style="margin-top:10px">Date<input id="acDate" type="date" max="' + today() + '" value="' + dt + '" onchange="TB.set(\'acDate\',this.value)"></label>' +
      (exp != null ? '<div class="small" style="margin:8px 0 12px">On ' + dShort(dt) + ' the app expects about ' + money(exp) + '.</div>' : '<div style="height:12px"></div>') +
      '<button type="button" class="btn" onclick="TB.saveBal()">Save balance</button></div>' +
      '<div class="c list"><div class="lab">Balance history</div>' + (A.map(function (a) { return '<div class="row" style="min-height:48px"><span class="main">' + dShort(a.date) + ' ' + a.date.slice(0, 4) + '</span><span class="amt">' + money(a.balance) + (a.gap == null ? ' <span class="mu">start</span>' : Math.abs(a.gap) < 1 ? ' <span class="ac">matched</span>' : ' <span class="gd">' + money(Math.abs(a.gap)) + ' gap</span>') + '</span></div>'; }).join('') || '<div class="empty">No updates yet.</div>') + '</div>' +
      '<div class="small" style="text-align:center">Card purchases don\u2019t lower checking. Paying a card bill does.</div>';
    return h;
  };

  /* quick add */
  var KINDS = [['spending', 'Spending'], ['income', 'Income'], ['writeoff', 'Write-off'], ['savings', 'Savings']];
  var WO_CATS = ['Licensing', 'Travel and training', 'Software and subscriptions', 'Payouts to other agents', 'Recruiting', 'Other'];
  var INC_SRC = ['Commission', 'Leadership Bonus', 'Renewals', 'Paycheck', 'Other'];
  function newQ(kind) {
    var me = D.me.name;
    return { kind: kind, amount: '', what: '', where: '', cat: catList()[0], who: kind === 'income' ? (me === 'Kory' ? 'Kory' : 'Nick') : me, pay: 'Checking', date: today(),
      src: kind === 'income' && me === 'Kory' ? 'Paycheck' : 'Commission', wcat: WO_CATS[0], receipt: false, stype: 'Deposit', note: '' };
  }
  function chips(list, cur, field) { return '<div class="pills">' + list.map(function (x) { return '<button type="button" class="pill' + (x === cur ? ' on' : '') + '" aria-pressed="' + (x === cur) + '" onclick="TB.qset(' + js(field) + ',' + js(x) + ')">' + esc(x) + '</button>'; }).join('') + '</div>'; }
  V.add = function () {
    var q = S.q || (S.q = newQ(S.qa)), k = q.kind;
    var h = '<div style="display:flex;justify-content:space-between;align-items:center"><h1>Quick add</h1><button type="button" class="me" aria-label="Close" onclick="TB.go(' + js(S.addBack || 'home') + ')">\u2715</button></div>' +
      '<div class="seg">' + KINDS.map(function (x) { return '<button type="button" class="' + (x[0] === k ? 'on' : '') + '" onclick="TB.qkind(' + js(x[0]) + ')">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<label class="fld">Amount<input class="amt" data-q="amount" type="text" inputmode="decimal" placeholder="$0.00" value="' + esc(q.amount) + '" oninput="TB.qin(this)"></label>';
    if (k === 'spending') {
      h += '<label class="fld">What did you buy<input data-q="what" placeholder="Coffee, groceries, shoes…" value="' + esc(q.what) + '" oninput="TB.qin(this)"></label>' +
        '<label class="fld">Where (store)<input data-q="where" placeholder="Starbucks" value="' + esc(q.where) + '" oninput="TB.qin(this)" list="storeList"></label><datalist id="storeList">' + topStores().map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>' +
        '<div class="fld">Category' + chips(catList(), q.cat, 'cat') + '</div><div class="fld">Who' + chips(['Ours', 'Nick', 'Kory'], q.who, 'who') + '</div><div class="fld">Paid with' + chips(['Checking'].concat(D.cards || []), q.pay, 'pay') + '</div>';
    } else if (k === 'income') {
      h += '<div class="fld">Type' + chips(INC_SRC, q.src, 'src') + '</div><div class="fld">Who' + chips(['Nick', 'Kory'], q.who, 'who') + '</div>' +
        '<div class="c gold sub" style="color:var(--tx)">' + (q.who === 'Kory' ? 'Kory\u2019s W-2 pay: no tax set-aside.' : Math.round((D.setAsideRate || .3) * 100) + '% gets set aside for taxes automatically.') + '</div>';
    } else if (k === 'writeoff') {
      h += '<label class="fld">What was it for<input data-q="what" placeholder="NIPR license fee" value="' + esc(q.what) + '" oninput="TB.qin(this)"></label><div class="fld">Category' + chips(WO_CATS, q.wcat, 'wcat') + '</div>' +
        '<div class="c" style="display:flex;justify-content:space-between;align-items:center"><span class="nm">Receipt saved?</span><button type="button" class="sw' + (q.receipt ? ' on' : '') + '" role="switch" aria-checked="' + q.receipt + '" aria-label="Receipt saved" onclick="TB.qset(\'receipt\',' + !q.receipt + ')"><span></span></button></div>';
    } else {
      h += '<div class="fld">Type' + chips(['Deposit', 'Withdrawal'], q.stype, 'stype') + '</div><label class="fld">Note (optional)<input data-q="note" value="' + esc(q.note) + '" oninput="TB.qin(this)"></label>';
    }
    h += '<label class="fld">Date<input data-q="date" type="date" max="' + today() + '" value="' + esc(q.date) + '" oninput="TB.qin(this)"></label>' +
      '<button type="button" class="btn" style="margin-top:6px;height:56px;font-size:17px" onclick="TB.qsave()">Save</button>';
    return h;
  };
  function topStores() { var C = {}; D.spending.forEach(function (s) { var k = (s.where || '').trim(); if (k) C[k] = (C[k] || 0) + 1; }); return Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).slice(0, 40); }

  /* more */
  V.more = function () {
    var y = today().slice(0, 4), ch = (D.checklist[ym(today())] || []).filter(Boolean).length;
    var items = [['monthend', I.cal, 'Month-end checklist', ch + ' of 5 done'], ['limits', I.sliders, 'Spending limits', 'A monthly limit per category'], ['acct', I.bank.replace('width="14" height="14"', ''), 'Joint checking', 'Update the bank balance'],
      ['history', I.hist, 'History', 'Past months'], ['settings', I.gear, 'Colors and look', themeName() + ' · ' + modeName()], ['pin', I.key, 'Change my PIN', '6 numbers']];
    if (D.me.admin) items.push(['admin', I.shield, 'Locks and PINs', 'Unlock or reset a PIN']);
    var synced = NET.synced ? Math.max(0, Math.round((Date.now() - NET.synced) / 60000)) : null;
    return '<h1>More</h1><div class="c" style="padding:2px 16px">' + items.map(function (l) { return '<button type="button" class="li" onclick="TB.go(' + js(l[0]) + ')">' + l[1] + '<span class="main"><span class="nm" style="display:block">' + l[2] + '</span><span class="meta" style="display:block">' + esc(l[3]) + '</span></span>' + I.chev + '</button>'; }).join('') + '</div>' +
      '<div class="c"><div class="sub">Signed in as <b style="color:var(--tx)">' + esc(D.me.name) + '</b></div><div class="small">' + (synced == null ? '' : synced < 1 ? 'Synced just now' : 'Synced ' + synced + ' min ago') + (Q.length ? ' · ' + plural(Q.length, 'change') + ' still saving' : '') + ' · version ' + VERSION + '</div>' +
      '<div class="btns" style="margin-top:12px"><button type="button" class="btn sm ghost" onclick="TB.refresh(true)">' + I.refresh.replace('<svg', '<svg width="16" height="16"') + ' Refresh now</button><button type="button" class="btn sm danger" onclick="TB.signOutAsk()">' + (S.signOutAsk ? (Q.length ? 'Changes not saved yet. Tap again' : 'Tap again to sign out') : 'Sign out') + '</button></div></div>';
  };
  function backTo(s, label) { return '<button type="button" class="back" onclick="TB.go(' + js(s) + ')">' + I.left + ' ' + label + '</button>'; }
  var CHECK = ['Every bill marked paid', 'Spending caught up, cards included', '30% set-aside moved to the tax account', 'Savings deposit made and logged', 'Debt balances updated from statements'];
  V.monthend = function () {
    var m = ym(today()), c = D.checklist[m] || [];
    return backTo('more', 'More') + '<h1>Month-end · ' + MN[+m.slice(5) - 1] + '</h1><div class="sub">Sit down together once a month. Nothing resets: this is just the review.</div><div class="c" style="padding:2px 16px">' +
      CHECK.map(function (t, i) { return '<button type="button" class="li" role="checkbox" aria-checked="' + !!c[i] + '" onclick="TB.tick(' + i + ')"><span class="chk' + (c[i] ? ' on' : '') + '" style="width:30px;height:30px;flex-basis:30px"><span>' + (c[i] ? I.check : '') + '</span></span><span class="main nm">' + t + '</span></button>'; }).join('') + '</div>';
  };
  V.limits = function () {
    var m = ym(today()), sp = D.spending.filter(function (s) { return ym(s.date) === m; });
    return backTo('more', 'More') + '<h1>Spending limits</h1><div class="sub">Shared by both of you. Tap a category to change its limit.</div><div class="c list"><div class="lab">This month<button type="button" onclick="TB.openEd(\'limit\',null)">+ Add category</button></div>' +
      D.limits.map(function (l) { var used = sum(sp.filter(function (s) { return s.category === l.category; }), function (s) { return s.amount; });
        return '<div class="row"><button type="button" class="rowbtn" onclick="TB.openEd(\'limit\',' + js(l.category) + ')"><span class="main"><span class="nm" style="display:block"><span class="dot" style="background:' + catColor(l.category) + '"></span>' + esc(l.category) + '</span><span class="meta" style="display:block">' + money(used) + ' spent this month</span></span><span class="amt">' + (l.limit != null ? money(l.limit) : '<span class="mu">no limit</span>') + '</span></button></div>'; }).join('') + '</div>';
  };
  V.history = function () {
    var rows = [], months = {}, seen = {};
    D.payments.forEach(function (p) { if (/^\d{4}-\d{2}$/.test(p.month)) months[p.month] = 1; }); D.income.forEach(function (r) { if (r.date >= '2026-10') months[ym(r.date)] = 1; });
    Object.keys(months).sort().reverse().forEach(function (m) {
      var inc = sum(D.income.filter(function (r) { return ym(r.date) === m; }), function (r) { return r.amount; });
      var bl = sum(D.payments.filter(function (p) { return p.month === m; }), function (p) { return p.amount; });
      rows.push({ label: mShort(m) + ' ' + m.slice(0, 4), inc: inc, bills: bl, note: m === ym(today()) ? 'so far' : '' }); seen[mShort(m) + ' ' + m.slice(0, 4)] = 1;
    });
    (D.history || []).slice().reverse().forEach(function (h) { if (!seen[h.month]) rows.push({ label: h.month, inc: h.household || h.nick, bills: h.bills, note: h.household ? '' : 'Nick only' }); });
    return backTo('more', 'More') + '<h1>History</h1><div class="c list">' + rows.map(function (r) { var d = r.inc - r.bills;
      return '<div class="row"><span class="main"><span class="nm" style="display:block">' + esc(r.label) + (r.note ? '<span class="tag">' + r.note + '</span>' : '') + '</span><span class="meta" style="display:block">In ' + money(r.inc) + ' · Bills ' + money(r.bills) + '</span></span><span class="amt ' + (d < 0 ? 'rd' : 'ac') + '">' + (d < 0 ? '-' : '+') + money(Math.abs(d)) + '</span></div>'; }).join('') + '</div>';
  };
  V.settings = function () {
    return backTo('more', 'More') + '<h1>Colors and look</h1><div class="c"><div class="lab" style="padding-top:0">Color</div><div class="pills">' + Object.keys(THEMES).map(function (t) {
      return '<button type="button" class="pill' + (themeName() === t ? ' on' : '') + '" onclick="TB.setLook(' + js(t) + ',null)"><span class="swatch" style="background:' + THEMES[t][isDark() ? 0 : 1] + '"></span>' + t + '</button>'; }).join('') + '</div>' +
      '<div class="lab">Light or dark</div><div class="pills">' + ['Light', 'Dark', 'Match phone'].map(function (m) { return '<button type="button" class="pill' + (modeName() === m ? ' on' : '') + '" onclick="TB.setLook(null,' + js(m) + ')">' + m + '</button>'; }).join('') + '</div></div>' +
      '<div class="small">Each of you picks your own look. It follows you on any phone or computer.</div>';
  };
  V.pin = function () {
    var who = S.pinFor || D.me.name, self = who === D.me.name;
    return backTo(self ? 'more' : 'admin', self ? 'More' : 'Locks and PINs') + '<h1>' + (self ? 'Change my PIN' : 'New PIN for ' + esc(who)) + '</h1>' +
      '<div class="c"><label class="fld">New 6-digit PIN<input id="pin1" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" pattern="[0-9]*"></label>' +
      '<label class="fld" style="margin-top:10px">Type it again<input id="pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" pattern="[0-9]*"></label>' +
      '<div class="msg rd" id="pinMsg"></div><button type="button" class="btn" onclick="TB.savePin()">Save PIN</button></div>' +
      '<div class="small">' + (self ? 'Your other phones and computers will ask for the new PIN.' : esc(who) + ' signs in with this PIN next time. Tell them in person or by text.') + '</div>';
  };
  V.admin = function () {
    var L = D.locks || [];
    return backTo('more', 'More') + '<h1>Locks and PINs</h1><div class="sub">5 wrong PIN tries locks that person until you unlock them here. If you ever get locked out yourself: open the Google Sheet, Profiles tab, and clear your Locked and Wrong Tries cells.</div>' +
      '<div class="c list">' + L.map(function (l) {
        var state = l.locked ? '<span class="rd">Locked' + (l.lockedAt ? ' · ' + esc(l.lockedAt) : '') + '</span>' : !l.hasPin ? '<span class="gd">No PIN yet</span>' : l.tries ? '<span class="gd">' + plural(l.tries, 'wrong try', 'wrong tries') + '</span>' : '<span class="ac">OK</span>';
        return '<div class="row"><span class="main"><span class="nm" style="display:block">' + esc(l.name) + '</span><span class="meta" style="display:block">' + state + '</span></span>' +
          (l.locked ? '<button type="button" class="mini-btn" style="border-color:var(--ac);color:var(--ac)" onclick="TB.unlock(' + js(l.name) + ')">Unlock</button>' : '') +
          '<button type="button" class="mini-btn" onclick="TB.startPin(' + js(l.name) + ')">New PIN</button></div>';
      }).join('') + '</div>';
  };

  /* ---------- editor for any list ---------- */
  var FORMS = {
    spending: { t: 'purchase', back: 'spend', f: [['Date', 'date'], ['Amount', 'money'], ['What For', 'text', 'What did you buy'], ['Purchase', 'text', 'Where (store)'], ['Category', 'pick', function () { return catList(); }], ['Who', 'pick', ['Ours', 'Nick', 'Kory']], ['Paid With', 'pick', function () { return ['Checking'].concat(D.cards || []); }]] },
    income: { t: 'deposit', back: 'money', f: [['Date', 'date'], ['Amount', 'money'], ['Source', 'list', function () { return INC_SRC; }], ['Who', 'pick', ['Nick', 'Kory']], ['Set Aside 30%?', 'yesno', 'Set aside for taxes?']] },
    writeoff: { t: 'write-off', back: 'money', f: [['Date', 'date'], ['Amount', 'money'], ['What', 'text', 'What was it'], ['Category', 'pick', WO_CATS], ['Receipt On File', 'yesno', 'Receipt saved?']] },
    savings: { t: 'savings entry', back: 'money', f: [['Date', 'date'], ['Type', 'pick', ['Deposit', 'Withdrawal']], ['Amount', 'money'], ['Note', 'text', 'Note (optional)']] },
    bill: { t: 'bill', back: 'bills', f: [['Bill', 'text', 'Bill name'], ['Amount', 'money', 'Usual amount'], ['Due Day', 'num', 'Due day (1 to 31, blank = any time)'], ['Owner', 'pick', ['Ours', 'Nick', 'Kory', 'Work']], ['Type', 'list', function () { return uniq(D.bills.map(function (b) { return b.type; })); }], ['Paid From', 'list', function () { return uniq(D.bills.map(function (b) { return b.from; })); }], ['Autopay', 'yesno', 'Autopay?'], ['Notes', 'text', 'Notes (optional)']] },
    debt: { t: 'debt', back: 'money', f: [['Debt', 'text', 'Name'], ['Balance', 'money', 'Balance owed now'], ['Rate', 'num', 'Interest rate %'], ['Payment', 'money', 'Monthly payment'], ['Owner', 'pick', ['Ours', 'Nick', 'Kory']], ['Category', 'list', function () { return uniq(D.debt.map(function (d) { return d.category; })); }], ['Priority', 'pick', function () { var o = ['None']; for (var i = 1; i <= 20; i++) o.push(String(i)); return o; }], ['Notes', 'text', 'Notes (optional)']] },
    limit: { t: 'limit', back: 'limits', f: [['Category', 'text', 'Category name'], ['Monthly Limit', 'money', 'Monthly limit (blank = no limit)']] }
  };
  function uniq(a) { var o = []; a.forEach(function (x) { x = String(x || '').trim(); if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
  function listOf(k) { return { spending: D.spending, income: D.income, writeoff: D.writeoffs, savings: D.savings, bill: D.bills, debt: D.debt }[k]; }
  function rec(k, id) { if (k === 'limit') return D.limits.filter(function (l) { return l.category === id; })[0]; return (listOf(k) || []).filter(function (x) { return x.id === id; })[0]; }
  function openEd(k, id) {
    var r = id ? rec(k, id) : null, v = {};
    if (id && !r) { toast('Can\u2019t find that one. Refreshing…'); refreshSoon(0); return; }
    if (k === 'spending') v = r ? { Date: r.date, Amount: r.amount, Purchase: r.where, 'What For': r.whatFor, Category: r.category, Who: r.who || 'Ours', 'Paid With': r.paidWith || 'Checking' } : { Date: today(), Category: catList()[0], Who: D.me.name, 'Paid With': 'Checking' };
    if (k === 'income') v = r ? { Date: r.date, Amount: r.amount, Source: r.source, Who: r.who, 'Set Aside 30%?': r.sa || (r.setAside ? 'Yes' : 'No') } : { Date: today(), Who: D.me.name === 'Kory' ? 'Kory' : 'Nick', 'Set Aside 30%?': D.me.name === 'Kory' ? 'No' : 'Yes' };
    if (k === 'writeoff') v = r ? { Date: r.date, Amount: r.amount, What: r.what, Category: r.category, 'Receipt On File': r.receipt ? 'Yes' : 'No' } : { Date: today(), Category: WO_CATS[0], 'Receipt On File': 'No' };
    if (k === 'savings') v = r ? { Date: r.date, Type: r.type || 'Deposit', Amount: Math.abs(r.amount), Note: r.note } : { Date: today(), Type: 'Deposit' };
    if (k === 'bill') v = r ? { Bill: r.name, Amount: r.amount || '', 'Due Day': r.dueDay || '', Owner: r.owner || 'Ours', Type: r.type, 'Paid From': r.from, Autopay: r.autopay ? 'Yes' : 'No', Notes: r.notes } : { Owner: 'Ours', Autopay: 'No' };
    if (k === 'debt') v = r ? { Debt: r.name, Balance: r.balance == null ? '' : r.balance, Rate: r.rate == null ? '' : r2(r.rate), Payment: r.payment == null ? '' : r.payment, Owner: r.owner || 'Ours', Category: r.category, Notes: r.notes, Priority: r.priority ? String(r.priority) : 'None' } : { Owner: 'Ours', Priority: 'None' };
    if (k === 'limit') v = r ? { Category: r.category, 'Monthly Limit': r.limit == null ? '' : r.limit } : {};
    S.ed = { k: k, id: id || null, back: S.scr === 'ed' ? FORMS[k].back : S.scr }; S.fv = v; S.del = false; go('ed');
  }
  V.ed = function () {
    if (!S.ed) return V.home();
    var F = FORMS[S.ed.k], v = S.fv, isNew = !S.ed.id;
    var h = backTo(S.ed.back, 'Back') + '<h1>' + (isNew ? 'Add a ' : 'Edit ') + F.t + '</h1><div class="c" style="display:flex;flex-direction:column;gap:14px">';
    F.f.forEach(function (fd, n) {
      var name = fd[0], type = fd[1], label = typeof fd[2] === 'string' ? fd[2] : name, val = v[name] == null ? '' : v[name];
      if (type === 'date') h += '<label class="fld">Date<input data-f="' + esc(name) + '" type="date" max="' + today() + '" value="' + esc(val) + '" oninput="TB.fin(this)"></label>';
      else if (type === 'money' || type === 'num') h += '<label class="fld">' + esc(type === 'money' && label === name ? 'Amount' : label) + '<input data-f="' + esc(name) + '" type="text" inputmode="decimal" value="' + esc(val) + '" placeholder="' + (type === 'money' ? '$0.00' : '') + '"' + (name === 'Amount' ? ' class="amt"' : '') + ' oninput="TB.fin(this)"></label>';
      else if (type === 'text') h += '<label class="fld">' + esc(label) + '<input data-f="' + esc(name) + '" value="' + esc(val) + '" oninput="TB.fin(this)"></label>';
      else if (type === 'list') h += '<label class="fld">' + esc(name) + '<input data-f="' + esc(name) + '" list="dl' + n + '" value="' + esc(val) + '" oninput="TB.fin(this)"></label><datalist id="dl' + n + '">' + fd[2]().map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>';
      else if (type === 'pick') { var o = typeof fd[2] === 'function' ? fd[2]() : fd[2]; if (val && o.indexOf(val) < 0) o = o.concat([val]);
        h += '<div class="fld">' + esc(name) + '<div class="pills">' + o.map(function (x) { return '<button type="button" class="pill' + (val === x ? ' on' : '') + '" onclick="TB.fset(' + js(name) + ',' + js(x) + ')">' + esc(x) + '</button>'; }).join('') + '</div></div>'; }
      else if (type === 'yesno') { var on = val === 'Yes'; h += '<div style="display:flex;justify-content:space-between;align-items:center"><span class="nm">' + esc(label) + '</span><button type="button" class="sw' + (on ? ' on' : '') + '" role="switch" aria-checked="' + on + '" aria-label="' + esc(label) + '" onclick="TB.fset(' + js(name) + ',' + js(on ? 'No' : 'Yes') + ')"><span></span></button></div>'; }
    });
    h += '<button type="button" class="btn" onclick="TB.saveEd()">' + (isNew ? 'Add' : 'Save changes') + '</button>';
    if (!isNew) h += '<button type="button" class="btn danger" onclick="TB.delEd()">' + (S.del ? 'Tap again to delete for good' : 'Delete') + '</button>' +
      (S.ed.k === 'bill' ? '<div class="small">Deleting a bill hides its past payments in the app. To stop a bill, it\u2019s usually better to set its amount to 0.</div>' : '');
    return h + '</div>';
  };
  // Puts a change into the app right away (so the screen updates now) and queues it for the Sheet.
  function applyLocal(k, id, f) {
    var n = function (x) { var v = num(x); return isNaN(v) ? null : r2(v); };
    if (k === 'limit') {
      var L = D.limits.filter(function (l) { return l.category === (id || f.Category); })[0];
      if (L) { L.category = f.Category || L.category; L.limit = n(f['Monthly Limit']); } else D.limits.push({ category: f.Category, limit: n(f['Monthly Limit']) });
      return;
    }
    var list = listOf(k), r = id ? rec(k, id) : null, isNew = !r;
    if (isNew) { r = { id: id }; list.push(r); }
    if (k === 'spending') {
      var oldAmt = isNew ? 0 : r.amount, oldCard = isNew ? null : r.paidWith;
      Object.assign(r, { date: f.Date, amount: n(f.Amount) || 0, where: f.Purchase || '', whatFor: f['What For'] || '', category: f.Category || 'Other', who: f.Who || D.me.name, paidWith: f['Paid With'] || 'Checking' });
      if (oldCard && isCard(oldCard)) bumpDebt(oldCard, -oldAmt);
      if (isCard(r.paidWith)) bumpDebt(r.paidWith, r.amount);
    }
    if (k === 'income') Object.assign(r, { date: f.Date, amount: n(f.Amount) || 0, source: f.Source || '', who: f.Who || 'Nick', sa: f['Set Aside 30%?'] || 'No', setAside: f['Set Aside 30%?'] === 'Yes' ? r2((n(f.Amount) || 0) * (D.setAsideRate || .3)) : 0 });
    if (k === 'writeoff') Object.assign(r, { date: f.Date, amount: n(f.Amount) || 0, what: f.What || '', category: f.Category || 'Other', receipt: f['Receipt On File'] === 'Yes' });
    if (k === 'savings') {
      var before = isNew ? 0 : (/withdraw/i.test(r.type) ? -1 : 1) * Math.abs(r.amount);
      Object.assign(r, { date: f.Date, type: f.Type || 'Deposit', amount: n(f.Amount) || 0, note: f.Note || '' });
      D.savingsBalance = r2((D.savingsBalance || 0) - before + (/withdraw/i.test(r.type) ? -1 : 1) * Math.abs(r.amount));
    }
    if (k === 'bill') Object.assign(r, { name: f.Bill || 'Bill', amount: n(f.Amount) || 0, dueDay: parseInt(f['Due Day'], 10) || 0, owner: f.Owner || 'Ours', type: f.Type || 'Other', from: f['Paid From'] || '', autopay: f.Autopay === 'Yes', notes: f.Notes || '' });
    if (k === 'debt') { Object.assign(r, { name: f.Debt || 'Debt', balance: n(f.Balance), rate: n(f.Rate), payment: n(f.Payment), owner: f.Owner || 'Ours', category: f.Category || 'Other', notes: f.Notes || '', priority: /^\d+$/.test(String(f.Priority)) ? +f.Priority : null });
      r.interest = r.balance != null && r.rate != null ? r2(r.balance * r.rate / 100 / 12) : null; }
  }
  function bumpDebt(name, delta) { var k2 = key(name); D.debt.forEach(function (d) { if (key(d.name) === k2 && d.balance != null) d.balance = Math.max(0, r2(d.balance + delta)); }); }
  function saveRecord(k, id, send, label) {
    var tmp = id ? null : uid();
    applyLocal(k, id || tmp, send);
    changed();
    enqueue('saveRecord', [k, id || '', send], k === 'limit' ? null : tmp);
    return tmp;
  }
  function deleteRec(k, id) {
    if (k === 'spending') { var r = rec(k, id); if (r && isCard(r.paidWith)) bumpDebt(r.paidWith, -r.amount); }
    if (k === 'savings') { var s = rec(k, id); if (s) D.savingsBalance = r2((D.savingsBalance || 0) - (/withdraw/i.test(s.type) ? -1 : 1) * Math.abs(s.amount)); }
    if (k === 'limit') D.limits = D.limits.filter(function (l) { return l.category !== id; });
    else { var key2 = k === 'writeoff' ? 'writeoffs' : k === 'bill' ? 'bills' : k; D[key2] = D[key2].filter(function (x) { return x.id !== id; }); }
    changed();
    enqueue('deleteRecord', [k, id]);
  }
  function cleanSend(k, v) {
    var send = {}; FORMS[k].f.forEach(function (fd) { var x = v[fd[0]]; if (fd[1] === 'money' || fd[1] === 'num') x = String(x == null ? '' : x).replace(/[$,%\s]/g, ''); send[fd[0]] = x == null ? '' : String(x); });
    if (send.Date && send.Date > today()) send.Date = today();
    if (send.Date === '') send.Date = today();
    return send;
  }
  function saveEd() {
    var k = S.ed.k, v = S.fv, need = { spending: 'Amount', income: 'Amount', writeoff: 'Amount', savings: 'Amount', bill: 'Bill', debt: 'Debt', limit: 'Category' }[k];
    if (!String(v[need] == null ? '' : v[need]).trim()) { toast('Fill in ' + need.toLowerCase()); return; }
    if (['Amount'].indexOf(need) > -1 && isNaN(num(v.Amount))) { toast('That amount doesn\u2019t look like a number'); return; }
    var send = cleanSend(k, v), id = S.ed.id, back = S.ed.back;
    saveRecord(k, id, send);
    if (k === 'spending' && send.Date) S.sm = ym(send.Date);
    if (k === 'income' && send.Date) S.im = ym(send.Date);
    S.ed = null; go(back); toast(id ? 'Saved' : 'Added');
  }
  function delEd() {
    if (!S.del) { S.del = true; render(); return; }
    var k = S.ed.k, id = S.ed.id, back = S.ed.back;
    deleteRec(k, id); S.ed = null; go(back); toast('Deleted');
  }

  /* ---------- sign in ---------- */
  var PCOL = { Nick: '#b69cff', Kory: '#ff92a6' };
  function renderSignIn() {
    var st = S.signin || (S.signin = { profiles: jget('tb2_profiles', [{ name: 'Nick' }, { name: 'Kory' }]), who: LS.get('tb2_me') || 'Nick', pin: '', msg: '', msgC: 'mu', busy: false, locked: false });
    document.body.classList.add('bare'); document.getElementById('top').hidden = true; document.getElementById('nav').hidden = true;
    var v = document.getElementById('view');
    if (st.locked) {
      var body = encodeURIComponent('Hi ' + ADMIN + ', the budget app locked me out (' + st.who + '). Can you unlock it?');
      v.innerHTML = '<div class="signin"><div style="width:76px;height:76px;border-radius:50%;background:var(--rdTint);border:1px solid var(--rdLine);color:var(--rd);display:flex;align-items:center;justify-content:center">' + I.lock + '</div>' +
        '<h1 style="margin-top:18px">App locked</h1><div class="sub" style="margin-top:10px;font-size:15px">Too many wrong PIN tries on ' + esc(st.who) + '\u2019s profile.<br>' + (st.who === ADMIN ? 'Open the Google Sheet, Profiles tab, and clear your Locked and Wrong Tries cells.' : 'Text ' + esc(ADMIN) + ' so he can unlock it.') + '</div>' +
        (st.who !== ADMIN && CFG.adminPhone ? '<a class="btn" style="margin-top:26px;height:56px" href="sms:' + esc(CFG.adminPhone) + '&body=' + body + '">' + I.sms + ' Text ' + esc(ADMIN) + ' · ' + esc(CFG.adminPhoneShown || CFG.adminPhone) + '</a><div class="small" style="margin-top:10px">Opens Messages with your text ready to send.</div>' : '') +
        '<button type="button" class="btn ghost" style="margin-top:22px" onclick="TB.retryLocked()">' + (st.busy ? 'Checking…' : 'I\u2019m unlocked · try again') + '</button>' +
        '<button type="button" class="back" style="margin:14px auto 0" onclick="TB.pickWho(' + js(st.who === 'Nick' ? 'Kory' : 'Nick') + ')">Sign in as someone else</button></div>';
      return;
    }
    v.innerHTML = '<div class="signin"><div class="logo"><img src="icons/icon-192.png" alt=""></div><h1 style="margin-top:14px;font-size:24px">Trudden Household</h1><div class="lab" style="justify-content:center;padding:6px 0 0">Who\u2019s using the app?</div>' +
      '<div class="who">' + st.profiles.map(function (p) { return '<button type="button" class="' + (p.name === st.who ? 'on' : '') + '" aria-pressed="' + (p.name === st.who) + '" onclick="TB.pickWho(' + js(p.name) + ')"><i style="background:' + (PCOL[p.name] || '#8fb7ff') + '">' + esc(p.name.slice(0, 1)) + '</i>' + esc(p.name) + '</button>'; }).join('') + '</div>' +
      '<div class="sub" style="margin-top:22px;font-size:14px">Enter your 6-digit PIN</div><div class="dots" id="dots" aria-label="' + st.pin.length + ' of 6 numbers entered">' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<span class="' + (i < st.pin.length ? 'on' : '') + '"></span>'; }).join('') + '</div>' +
      '<div class="msg ' + st.msgC + '" role="alert">' + esc(st.busy ? 'Checking…' : st.msg) + '</div>' +
      '<div class="pad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map(function (k) { return k === '' ? '<span></span>' : '<button type="button" aria-label="' + (k === 'del' ? 'Delete' : k) + '" onclick="TB.key(' + js(k) + ')">' + (k === 'del' ? '\u232B' : k) + '</button>'; }).join('') + '</div>' +
      '<div style="flex:1;min-height:20px"></div><div class="small" style="line-height:1.5">Stays signed in on this phone.<br>5 wrong tries locks the app until ' + esc(ADMIN) + ' unlocks it.</div></div>';
  }
  function loadProfiles() {
    api('profiles', []).then(function (ps) {
      if (!Array.isArray(ps) || !ps.length) return;
      LS.set('tb2_profiles', JSON.stringify(ps));
      if (S.signin) { S.signin.profiles = ps; if (!ps.some(function (p) { return p.name === S.signin.who; })) S.signin.who = ps[0].name; var me = ps.filter(function (p) { return p.name === S.signin.who; })[0]; if (me && me.locked) S.signin.locked = true; if (!TOKEN) renderSignIn(); }
    }, function (err) { if (S.signin && !TOKEN) { S.signin.msg = err.kind === 'net' ? 'No connection. Check your signal or Wi-Fi.' : err.message; S.signin.msgC = 'rd'; renderSignIn(); } });
  }
  function pickWho(n) { var st = S.signin; st.who = n; st.pin = ''; st.msg = ''; st.locked = false; var p = st.profiles.filter(function (x) { return x.name === n; })[0]; if (p && p.locked) st.locked = true; renderSignIn(); }
  function keyPress(k) {
    var st = S.signin; if (st.busy) return;
    if (k === 'del') { st.pin = st.pin.slice(0, -1); renderSignIn(); return; }
    if (st.pin.length >= 6) return;
    st.pin += k; st.msg = '';
    renderSignIn();
    if (st.pin.length === 6) doSignIn();
  }
  function doSignIn() {
    var st = S.signin; st.busy = true; renderSignIn();
    api('signIn', [st.who, st.pin]).then(function (r) {
      st.busy = false;
      if (r && r.token) {
        if (LS.get('tb2_me') !== r.name) { D = null; LS.del('tb2_data'); Q = []; IDMAP = {}; saveQ(); }
        TOKEN = r.token; LS.set('tb2_token', TOKEN); LS.set('tb2_me', r.name); S.signin = null; S.scr = 'home';
        boot(); return;
      }
      st.pin = '';
      if (r && r.error === 'LOCKED') { st.locked = true; }
      else if (r && r.error === 'WRONG') { st.msg = 'Wrong PIN · ' + plural(r.left, 'try', 'tries') + ' left'; st.msgC = 'rd'; }
      else if (r && r.error === 'NO_PIN') { st.msg = 'No PIN set for ' + st.who + ' yet. ' + ADMIN + ' adds one on the Profiles tab.'; st.msgC = 'gd'; }
      else { st.msg = 'Couldn\u2019t sign in. Try again.'; st.msgC = 'rd'; }
      renderSignIn();
      if (r && r.error === 'WRONG') { var d = document.getElementById('dots'); if (d) d.classList.add('shake'); }
    }, function (err) {
      st.busy = false; st.pin = ''; st.msg = err.kind === 'net' ? 'No connection. Check your signal or Wi-Fi.' : err.message; st.msgC = 'rd'; renderSignIn();
    });
  }
  function retryLocked() { var st = S.signin; st.busy = true; renderSignIn(); api('profiles', []).then(function (ps) { st.busy = false; LS.set('tb2_profiles', JSON.stringify(ps)); st.profiles = ps; var p = ps.filter(function (x) { return x.name === st.who; })[0]; st.locked = !!(p && p.locked); if (st.locked) toast('Still locked. Ask ' + ADMIN + ' to unlock it.'); renderSignIn(); }, function () { st.busy = false; toast('No connection right now'); renderSignIn(); }); }
  function signOut(msg) {
    TOKEN = null; LS.del('tb2_token'); LS.del('tb2_data'); D = null; Q = []; IDMAP = {}; saveQ();
    S = Object.assign(S, { scr: 'home', ed: null, signin: null, signOutAsk: false });
    renderSignIn(); loadProfiles(); if (msg) { S.signin.msg = msg; S.signin.msgC = 'gd'; renderSignIn(); }
  }

  /* ---------- shell ---------- */
  var TABS = [['home', 'home', 'Home'], ['bills', 'bills', 'Bills'], ['add'], ['spend', 'spend', 'Spending'], ['money', 'money', 'Money'], ['more', 'more', 'More', true]];
  var PARENT = { acct: 'home', ed: null, limits: 'more', monthend: 'more', history: 'more', settings: 'more', pin: 'more', admin: 'more', add: 'add' };
  function paintSync() {
    var el = document.getElementById('sync'); if (!el) return;
    var cls = '', txt = 'Synced';
    if (Q.length || pumping) { cls = NET.state === 'off' ? 'off' : 'saving'; txt = NET.state === 'off' ? 'Offline · will save' : 'Saving…'; }
    else if (NET.state === 'off') { cls = 'off'; txt = NET.err ? 'Not connected' : 'Offline'; }
    else if (NET.loading) { cls = 'saving'; txt = 'Updating…'; }
    el.className = 'sync ' + cls; el.innerHTML = '<i></i>' + txt;
  }
  function renderShell() {
    var top = document.getElementById('top'), nav = document.getElementById('nav');
    document.body.classList.remove('bare'); top.hidden = false; nav.hidden = false;
    top.innerHTML = '<div class="logo"><img src="icons/icon-96.png" alt=""></div><div class="ttl"><b>Trudden Household</b><span>' + mLabel(ym(today())) + '</span></div><div class="sync" id="sync"></div>' +
      '<button type="button" class="me" aria-label="More and settings" onclick="TB.go(\'more\')">' + esc((D.me.name || '?').slice(0, 1)) + '</button>';
    var cur = S.scr === 'ed' ? (S.ed && ({ spend: 'spend', bills: 'bills', home: 'home' }[S.ed.back] || (S.ed.back === 'money' ? 'money' : 'more'))) : (PARENT[S.scr] || S.scr);
    nav.innerHTML = '<div class="side-only side-brand"><div class="logo"><img src="icons/icon-96.png" alt=""></div><div class="ttl"><b>Trudden Household</b><span>' + mLabel(ym(today())) + '</span></div></div>' +
      TABS.map(function (t) {
        if (t[0] === 'add') return '<button type="button" class="plus" aria-label="Quick add" onclick="TB.add()">' + I.plus + '</button>';
        return '<button type="button" class="tb' + (cur === t[0] ? ' on' : '') + (t[3] ? ' side-only' : '') + '" aria-current="' + (cur === t[0] ? 'page' : 'false') + '" onclick="TB.go(' + js(t[0]) + ')">' + I[t[1]] + t[2] + '</button>';
      }).join('');
    paintSync();
  }
  var pendingRender = false;
  function editing() { var a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && document.getElementById('view').contains(a); }
  function safeRender() { if (editing()) { pendingRender = true; return; } render(); }
  document.addEventListener('focusout', function () { setTimeout(function () { if (pendingRender && !editing()) { pendingRender = false; render(); } }, 50); });
  function render() {
    applyTheme();
    if (!TOKEN) { renderSignIn(); return; }
    if (!D) return;
    pendingRender = false;
    renderShell();
    var v = document.getElementById('view'), html;
    try { html = (V[S.scr] || V.home)(); } catch (e) { console.error(e); S.scr = 'home'; html = V.home(); toast('Something went wrong on that screen'); }
    v.innerHTML = html;
  }
  function renderLoadError(err) {
    document.body.classList.add('bare'); document.getElementById('top').hidden = true; document.getElementById('nav').hidden = true;
    document.getElementById('view').innerHTML = '<div class="signin"><div class="logo"><img src="icons/icon-192.png" alt=""></div><h1 style="margin-top:14px;font-size:22px">Can\u2019t reach the Sheet</h1><div class="sub" style="margin-top:8px">' +
      esc(err.kind === 'net' ? 'No connection. Check your signal or Wi-Fi.' : err.message) + '</div><button type="button" class="btn" style="margin-top:22px" onclick="TB.refresh(true)">Try again</button><button type="button" class="back" style="margin:14px auto 0" onclick="TB.signOut()">Sign out</button></div>';
  }
  function go(s) {
    if (s !== 'more') S.signOutAsk = false;
    if (s !== 'acct') { S.acGap = null; }
    S.scr = s; S.paying = null; S.repay = null; S.open = null; S.recent = {}; S.showAllBills = s === 'bills' ? S.showAllBills : false;
    render(); window.scrollTo(0, 0);
  }
  function focusSoon(id) { setTimeout(function () { var e = document.getElementById(id); if (e) { e.focus(); try { e.select(); } catch (x) {} } }, 30); }
  window.addEventListener('scroll', function () { var t = document.getElementById('top'); if (t) t.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  function boot() {
    applyTheme();
    if (!TOKEN) { renderSignIn(); loadProfiles(); return; }
    if (D) render(); else document.getElementById('view').innerHTML = '<div class="empty" style="text-align:center;padding-top:40vh">Loading your budget…</div>';
    if (Q.length) pump(); else refresh();
  }

  /* ---------- what buttons call ---------- */
  window.TB = {
    go: go, render: render, undo: undo, refresh: function (m) { refresh(m); },
    set: function (k, v) { S[k] = v; if (k === 'bm') { S.open = null; S.showAllBills = false; S.recent = {}; } render(); },
    goMoney: function (sub) { S.msub = sub; go('money'); },
    tapPay: tapPay, payAllAuto: payAllAuto,
    openBill: function (id) { S.open = S.open === id ? null : id; S.paying = null; S.repay = null; render(); },
    startPay: function (id) { S.paying = id; S.open = null; render(); focusSoon('payAmt'); },
    cancelPay: function () { S.paying = null; S.repay = null; render(); },
    payFromBox: function (id, m) { var a = num(document.getElementById('payAmt').value); if (isNaN(a) || a < 0) { toast('Enter an amount'); return; } payNow(id, m, a); },
    startRepay: function (pid) { S.repay = pid; S.open = null; render(); focusSoon('repAmt'); },
    saveRepay: function (pid) {
      var a = num(document.getElementById('repAmt').value); if (isNaN(a)) { toast('Enter an amount'); return; }
      var dt = document.getElementById('repDate').value || ''; if (dt > today()) dt = today();
      D.payments.forEach(function (p) { if (p.pid === pid) { p.amount = r2(a); if (dt) p.date = dt; } });
      S.repay = null; changed(); enqueue('updatePayment', [pid, r2(a), dt]); render(); toast('Payment updated');
    },
    saveBal: function () {
      var b = num(document.getElementById('acBal').value); if (isNaN(b)) { toast('Enter the balance'); return; }
      var dt = document.getElementById('acDate').value || today(); if (dt > today()) dt = today();
      var L = lastBal(), exp = null; if (L) { var f = flows(L.date, dt); exp = r2(L.balance + f.inn - f.out); }
      S.acGap = exp == null ? null : r2(exp - b); S.acDate = null;
      D.accounts = (D.accounts || []).concat([{ date: dt, account: 'Joint checking', balance: r2(b), expected: exp, gap: S.acGap, id: 'A' + Date.now() }]);
      changed(); enqueue('saveBalance', ['Joint checking', dt, r2(b), exp]); render(); toast('Balance saved');
    },
    add: function (kind) { S.addBack = S.scr === 'add' ? S.addBack : S.scr; S.qa = kind || 'spending'; S.q = newQ(S.qa); go('add'); },
    qkind: function (k) { var keep = S.q ? { amount: S.q.amount, date: S.q.date } : {}; S.qa = k; S.q = Object.assign(newQ(k), keep); render(); },
    qin: function (el) { S.q[el.getAttribute('data-q')] = el.value; },
    qset: function (f, v) { S.q[f] = v; render(); },
    qsave: function () {
      var q = S.q, a = num(q.amount);
      if (isNaN(a) || a <= 0) { toast('Enter an amount'); return; }
      var d = q.date && q.date <= today() ? q.date : today(), send, k = q.kind;
      if (k === 'spending') { if (!q.what && !q.where) { toast('Add what you bought or where'); return; } send = { Date: d, Amount: String(a), 'What For': q.what, Purchase: q.where, Category: q.cat, Who: q.who, 'Paid With': q.pay }; }
      if (k === 'income') send = { Date: d, Amount: String(a), Source: q.src, Who: q.who, 'Set Aside 30%?': q.who === 'Kory' ? 'No' : 'Yes' };
      if (k === 'writeoff') send = { Date: d, Amount: String(a), What: q.what || q.wcat, Category: q.wcat, 'Receipt On File': q.receipt ? 'Yes' : 'No' };
      if (k === 'savings') send = { Date: d, Type: q.stype, Amount: String(a), Note: q.note };
      var tmp = saveRecord(k, null, send);
      var back = S.addBack && S.addBack !== 'add' ? S.addBack : 'home';
      if (k === 'spending') S.sm = ym(d); if (k === 'income') S.im = ym(d);
      S.q = null; go(back);
      toast(money(a) + ' saved', function () { deleteRec(k, realId(tmp)); render(); toast('Removed'); });
    },
    openEd: openEd, saveEd: saveEd, delEd: delEd,
    fin: function (el) { S.fv[el.getAttribute('data-f')] = el.value; },
    fset: function (n, v) { S.fv[n] = v; render(); },
    tick: function (i) { var m = ym(today()), c = (D.checklist[m] || []).slice(); c[i] = !c[i]; D.checklist[m] = c; changed(); enqueue('saveChecklist', [m, c]); render(); },
    setLook: function (t, m) {
      if (t) D.me.theme = t; if (m) D.me.mode = m === 'Match phone' ? 'Match iPhone' : m;
      LS.set('tb2_theme', D.me.theme); LS.set('tb2_mode', D.me.mode); changed();
      enqueue('saveSettings', [t || null, m ? D.me.mode : null]); render();
    },
    startPin: function (name) { S.pinFor = name; go('pin'); focusSoon('pin1'); },
    savePin: function () {
      var a = document.getElementById('pin1').value.trim(), b = document.getElementById('pin2').value.trim(), msg = document.getElementById('pinMsg');
      if (!/^\d{6}$/.test(a)) { msg.textContent = 'Use exactly 6 numbers.'; return; }
      if (a !== b) { msg.textContent = 'The two PINs don\u2019t match.'; return; }
      var who = S.pinFor || D.me.name; msg.textContent = ''; msg.className = 'msg mu'; msg.textContent = 'Saving…';
      api('setPin', [who, a]).then(function (r) {
        if (r && r.token) { TOKEN = r.token; LS.set('tb2_token', TOKEN); }
        (D.locks || []).forEach(function (l) { if (l.name === who) { l.locked = false; l.tries = 0; l.hasPin = true; } });
        S.pinFor = null; go(who === D.me.name ? 'more' : (D.me.admin ? 'admin' : 'more')); toast('PIN saved for ' + who); refreshSoon(500);
      }, function (err) { msg.className = 'msg rd'; msg.textContent = err.kind === 'net' ? 'No connection. Try again when you have signal.' : err.message; });
    },
    unlock: function (name) {
      toast('Unlocking ' + name + '…');
      api('unlock', [name]).then(function () { (D.locks || []).forEach(function (l) { if (l.name === name) { l.locked = false; l.tries = 0; } }); saveD(); render(); toast(name + ' is unlocked'); refreshSoon(500); },
        function (err) { toast(err.kind === 'net' ? 'No connection right now' : err.message); });
    },
    signOutAsk: function () { if (!S.signOutAsk) { S.signOutAsk = true; render(); return; } signOut(); },
    signOut: function () { signOut(); },
    pickWho: pickWho, key: keyPress, retryLocked: retryLocked
  };

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  boot();
})();
