// Runs inside the report page (the artifact frame). Kept as a plain function so main.js can send it as text.
// wmTr(op, arg):
//   'scan'  -> turns Portuguese on, swaps in every translation it already knows and returns the English texts it still needs.
//   'apply' -> arg is { english: portuguese }; swaps them in and returns what is still missing.
//   'off'   -> puts every original English text back.
// The page keeps working as before: only what is shown on screen changes, never the report data.
module.exports = function wmTr(op, arg) {
  if (!document.body) return null;
  var T = window.__wmTr;
  if (!T) {
    T = window.__wmTr = { on: false, map: {}, orig: new Map(), cur: new WeakMap(), attrs: new Map(), pend: {}, obs: null, busy: false, timer: 0 };
    // Original (English) text of an element, used by Back / reload to find sections even while Portuguese is on.
    window.__wmTrText = function (el) {
      if (!el) return '';
      var s = '', w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) s += T.orig.has(n) && T.cur.get(n) === n.nodeValue ? T.orig.get(n) : n.nodeValue;
      return s;
    };
  }
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1, KBD: 1, SVG: 1, svg: 1, TEMPLATE: 1 };
  // Parts of the report that its own code reads or rewrites by their English text: never touch them.
  var KEEP_SEL = [
    '.wm-pin-b', '.tag.wm-prom', '.wl-chip.wm-prom', 'button[data-wmclose]', '.dcx-badge', '.pcx-badge', '.v18-live', '.wl-w',
    '#pbnow', '#pbtray', '.mast .scn-l', '.wx-pills', '.heat-row',
    '#people section.by-section > details > summary', '#quest-top > * > summary', '#quest-top > * > h2',
    '.sheet h5', 'dl.kv dt',
    // Client and company names shown by the report and its add-ons
    '.wm-co', '.wx-co-i', '.pl-n', '.wm-ho-c', '.wm-tl-c', '.wm-tl-sr b', '.wm-tl-card b', '[data-client] > h4'
  ].join(',');
  // The client card is finished by the report a moment after it opens (it reads its English headings then).
  function sheetNotReady(el) {
    var sh = el.closest && el.closest('.sheet');
    if (!sh) return false;
    if (sh.classList.contains('wx') || sh.querySelector('.sheet-p.wx, .wx-hero') || sh.closest('.wx')) return false;
    T.deferred = true;
    return true;
  }
  // Longer Portuguese labels must not squeeze the client name into one letter per line.
  if (!document.getElementById('wm-tr-css')) {
    var css = document.createElement('style');
    css.id = 'wm-tr-css';
    css.textContent = '.wx .sheet-h .wx-hero{grid-template-columns:minmax(260px,1fr) minmax(0,max-content)!important}.wx-hero>.wx-pills{max-width:45%}';
    (document.head || document.documentElement).appendChild(css);
  }
  var ATTRS = ['placeholder', 'title']; // not aria-label: Back / reload read it to find the open card
  function key(s) { return String(s).replace(/\s+/g, ' ').trim(); }
  function worth(k) {
    if (!k || k.length > 4000) return false;
    if (!/[A-Za-z]{2}/.test(k)) return false; // numbers, dates, prices, icons
    if (/^\S+@\S+\.\S+$/.test(k) || /^(https?:\/\/|www\.)\S+$/i.test(k)) return false; // emails, links
    if (/^[A-Z]{1,4}\d[\w-]*$/.test(k)) return false; // codes like S1, B3, INV-001
    return true;
  }
  function blocked(el) {
    if (!el || el.nodeType !== 1) return false;
    try { if (el.closest(KEEP_SEL)) return true; } catch (e) {}
    if (sheetNotReady(el)) return true;
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (SKIP[e.nodeName]) return true;
      if (e.isContentEditable) return true;
      var t = e.getAttribute('translate');
      if (t === 'no' || (e.classList && e.classList.contains('notranslate'))) return true;
    }
    return false;
  }
  function textNode(n) {
    var v = n.nodeValue;
    if (T.cur.get(n) === v) return; // already showing our Portuguese
    var k = key(v);
    if (!worth(k) || blocked(n.parentNode)) return;
    var pt = T.map[k];
    if (pt === undefined) { T.pend[k] = 1; return; }
    var lead = /^\s*/.exec(v)[0], tail = /\s*$/.exec(v)[0];
    var nv = lead + pt + tail;
    T.orig.set(n, v);
    T.cur.set(n, nv);
    if (nv !== v) n.nodeValue = nv;
  }
  function attrsOf(el) {
    if (!el.getAttribute || blocked(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (v == null) continue;
      var rec = T.attrs.get(el) || {};
      if (rec[a] && rec[a].cur === v) continue;
      var k = key(v);
      if (!worth(k)) continue;
      var pt = T.map[k];
      if (pt === undefined) { T.pend[k] = 1; continue; }
      rec[a] = { orig: v, cur: pt };
      T.attrs.set(el, rec);
      if (pt !== v) el.setAttribute(a, pt);
    }
  }
  function walk(root) {
    T.busy = true;
    try {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), n = root;
      do {
        if (n.nodeType === 3) textNode(n);
        else if (n.nodeType === 1) attrsOf(n);
      } while ((n = w.nextNode()));
      if (document.title) {
        var k = key(document.title);
        if (worth(k) && T.map[k] === undefined && document.title !== T.titleCur) T.pend[k] = 1;
        else if (T.map[k] !== undefined) { T.titleOrig = document.title; T.titleCur = T.map[k]; document.title = T.map[k]; }
      }
    } finally { T.busy = false; }
  }
  function pending() {
    var out = Object.keys(T.pend).filter(function (k) { return T.map[k] === undefined; });
    T.pend = {};
    return out.slice(0, 400);
  }
  function watch() {
    if (T.obs) return;
    var roots = new Set();
    T.obs = new MutationObserver(function (list) {
      if (T.busy || !T.on) return;
      list.forEach(function (m) {
        if (m.type === 'childList') m.addedNodes.forEach(function (n) { roots.add(n); });
        else roots.add(m.target);
      });
      clearTimeout(T.timer);
      T.timer = setTimeout(function () {
        if (!T.on) { roots.clear(); return; }
        var rs = Array.from(roots); roots.clear();
        rs.forEach(function (r) { if (r.isConnected) walk(r); });
      }, 40);
    });
    T.obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (op === 'scan') {
    // First time (or after 'off'): read the whole page. After that the observer keeps up with changes.
    // Also re-read the page when a client card was skipped because it was still being built.
    if (!T.on || !T.obs || T.deferred) { T.deferred = false; T.on = true; watch(); walk(document.body); }
    return pending();
  }
  if (op === 'apply') {
    var m = arg || {};
    for (var k in m) if (Object.prototype.hasOwnProperty.call(m, k) && typeof m[k] === 'string') T.map[k] = m[k];
    if (T.on) walk(document.body);
    return pending();
  }
  if (op === 'names') {
    // Client, person and company names in this report, so they are never translated.
    var set = {};
    function add(v) {
      v = key(v || '');
      if (v.length < 2 || v.length > 120 || !/[A-Za-z]/.test(v)) return;
      set[v] = 1;
      // Also the name without Ltd / Limited / brackets: "Amigos Food Ltd (John)" -> "Amigos Food"
      var base = v.replace(/\s*\(.*?\)\s*/g, ' ').replace(/[\s,.]+(ltd|limited|llp|plc|inc|co|uk|london)\.?$/i, '').trim();
      if (base.length >= 3 && base !== v && /[A-Z]/.test(base)) set[base] = 1;
      v.split(/\s*[()|·•,\/;]\s*|\s+[-–—]\s+/).forEach(function (x) { x = x.trim(); if (x.length >= 2 && x !== v && /[A-Z]/.test(x)) set[x] = 1; });
    }
    document.querySelectorAll('[data-client]').forEach(function (e) { add(e.dataset.client); });
    // The open client panel: its name (aria-label "Client details: X") and its title, even when the
    // client is not in any list yet ("Company not known yet").
    document.querySelectorAll('.sheet').forEach(function (sh) {
      var l = sh.getAttribute('aria-label') || '';
      if (l.indexOf('Client details: ') === 0) add(l.slice(16));
      var h = sh.querySelector('.wx-hero h1, .wx-hero h2, .wx-hero h3, .sheet-h h1, .sheet-h h2, .sheet-h h3');
      if (h) add(window.__wmTrText ? window.__wmTrText(h) : h.textContent);
    });
    // Company names saved by the team (the "companies" list behind the · Company label on the cards)
    try {
      var co = JSON.parse(localStorage.getItem('wm-co') || '{}') || {};
      Object.keys(co).forEach(function (c) {
        add(c);
        var v = co[c] || {};
        Object.keys(v).forEach(function (k) {
          if (typeof v[k] === 'string' && !/^(by|at|src|source|updated|note)$/i.test(k) && v[k].length <= 80 && !/@|^\d|^https?:/i.test(v[k])) add(v[k]);
        });
      });
    } catch (e) {}
    // Every person's report data (report-data, -mark, -alessandro, -lincoln and anyone added later).
    document.querySelectorAll('[id^="report-data"]').forEach(function (el) {
    if (el) {
      try {
        (function dig(o, depth) {
          if (!o || typeof o !== 'object' || depth > 8) return;
          if (Array.isArray(o)) { o.forEach(function (x) { dig(x, depth + 1); }); return; }
          for (var k in o) {
            var v = o[k];
            if (typeof v === 'string' && /^(client|name|company|contact|customer|business|owner|person|who|from|to|trading_name|company_name|reviewer)$/i.test(k)) add(v);
            else if (v && typeof v === 'object') dig(v, depth + 1);
          }
        })(JSON.parse(el.textContent), 0);
      } catch (e) {}
    }
    });
    return Object.keys(set).slice(0, 4000);
  }
  if (op === 'off') {
    T.on = false;
    if (T.obs) { T.obs.disconnect(); T.obs = null; }
    T.busy = true;
    try {
      T.orig.forEach(function (v, n) { if (n.isConnected && T.cur.get(n) === n.nodeValue) n.nodeValue = v; });
      T.attrs.forEach(function (rec, el) { for (var a in rec) if (el.getAttribute(a) === rec[a].cur) el.setAttribute(a, rec[a].orig); });
      if (T.titleOrig && document.title === T.titleCur) document.title = T.titleOrig;
    } finally { T.busy = false; }
    T.orig = new Map(); T.cur = new WeakMap(); T.attrs = new Map(); T.pend = {};
    var st = document.getElementById('wm-tr-css'); if (st) st.remove();
    return [];
  }
  return null;
};
