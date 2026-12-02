// English -> Portuguese translation for the report pages (main process).
// Uses Google Translate. Every translation is cached on this computer, so the same text is only sent once.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');

const ENDPOINT = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=pt&dt=t';
const MAX_CACHE = 30000;

// Names and labels that must stay exactly as they are (people, mailboxes, WhatsApp lines, apps).
const KEEP = new Set(['christian', 'mark', 'alessandro', 'wrapmates', 'wrapmates live', 'company', 'design', 'office', 'personal',
  'leads', 'xero', 'zoom', 'whatsapp', 'gmail', 'stripe', 'meta', 'google', 'claude', 'barclays', 'natwest', 'roland', 'arlon']);
function keep(t) {
  const k = t.trim().toLowerCase();
  if (KEEP.has(k)) return true;
  if (/^[\w.+-]*@[\w.-]*$/.test(k)) return true;             // info@, artwork@, emails
  if (/^[\w.+-]*@\S*\s+[\d/: ]+$/.test(k)) return true;      // "info@ 18:12"
  return false;
}
// Put back what Google translated but must not change: the names and every word@ handle.
function fix(orig, pt) {
  const handles = orig.match(/[\w.+-]*@[\w.-]*/g) || [];
  let i = 0;
  if (handles.length) pt = pt.replace(/[^\s()"'«»,;:]*@[\w.-]*/g, (m) => (i < handles.length ? handles[i++] : m));
  if (/\bChristian\b/.test(orig)) pt = pt.replace(/\b(?:crist[ãa]o|crist[ãa]os|cristiano)\b/gi, 'Christian');
  if (/\bMark\b/.test(orig)) pt = pt.replace(/\bMarc(?:a|o|os)\b/g, 'Mark');
  if (/\bAlessandro\b/.test(orig)) pt = pt.replace(/\bAlexandre\b/g, 'Alessandro');
  return pt;
}
let cache = null;
let saveTimer = null;

function file() { return path.join(app.getPath('userData'), 'translations-pt-v2.json'); } // v2: older cache had names translated
function load() {
  if (cache) return cache;
  cache = new Map();
  try {
    const o = JSON.parse(fs.readFileSync(file(), 'utf8'));
    for (const k of Object.keys(o)) if (typeof o[k] === 'string') cache.set(k, o[k]);
  } catch {}
  return cache;
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
      fs.writeFileSync(file(), JSON.stringify(Object.fromEntries(cache)));
    } catch {}
  }, 2000);
}

async function fetchBatch(list) {
  const body = list.map((s) => 'q=' + encodeURIComponent(s)).join('&');
  const res = await net.fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body,
  });
  if (!res.ok) throw new Error('Translation service answered ' + res.status);
  const out = await res.json();
  // An array with one entry per text; each entry is the translation (or [translation, lang]).
  const arr = out;
  if (!Array.isArray(arr) || arr.length !== list.length) throw new Error('Unexpected answer from the translation service');
  return arr.map((x) => (Array.isArray(x) ? String(x[0]) : String(x)));
}

// Returns { english: portuguese } for every text given; texts already cached are not sent again.
async function translate(texts) {
  const c = load();
  const result = {};
  const todo = [];
  for (const t of new Set(texts)) {
    if (typeof t !== 'string' || !t) continue;
    if (keep(t)) result[t] = t;
    else if (c.has(t)) result[t] = c.get(t); else todo.push(t);
  }
  // Batches of at most 80 texts / ~4500 characters.
  const batches = [];
  let cur = [], len = 0;
  for (const t of todo) {
    if (cur.length && (cur.length >= 80 || len + t.length > 4500)) { batches.push(cur); cur = []; len = 0; }
    cur.push(t); len += t.length;
  }
  if (cur.length) batches.push(cur);
  for (const b of batches) {
    const pt = await fetchBatch(b);
    b.forEach((t, i) => { const v = fix(t, pt[i] || t); c.set(t, v); result[t] = v; });
  }
  if (todo.length) save();
  return result;
}

module.exports = { translate };
