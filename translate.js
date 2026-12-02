// English -> Portuguese translation for the report pages (main process).
// Uses Google Translate. Every translation is cached on this computer, so the same text is only sent once.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');

const ENDPOINT = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=pt&dt=t';
const MAX_CACHE = 30000;
let cache = null;
let saveTimer = null;

function file() { return path.join(app.getPath('userData'), 'translations-pt.json'); }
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
    if (c.has(t)) result[t] = c.get(t); else todo.push(t);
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
    b.forEach((t, i) => { const v = pt[i] || t; c.set(t, v); result[t] = v; });
  }
  if (todo.length) save();
  return result;
}

module.exports = { translate };
