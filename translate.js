// English -> Portuguese translation for the report pages (main process).
// Uses Google Translate. Every translation is cached on this computer, so the same text is only sent once.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');

// HTML mode, so names wrapped in <span translate="no"> come back untouched.
const ENDPOINT = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=pt&dt=t&format=html';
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
  for (const [re, w] of GLOSSARY) pt = pt.replace(re, w);
  return pt;
}
// ---------- Proper names (people, companies) are never translated ----------
const NOT_NAMES = new Set(['I', 'OK', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February',
  'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Mr', 'Mrs', 'Ms', 'Dr']);
// Words that start a sentence but are not part of a name ("Called Smith Plumbing Ltd…").
const STARTERS = /^(?:\w+ed|\w+ing|Sent|Asked|Spoke|Met|Paid|Need|Needs|The|A|An|To|For|From|With|Client|Customer|Reply|Follow|Chase|Check|Send|Call|Ask|Quote|Quotes|Invoice|Design|Job|Van|New|Install|Waiting|Email|Phone|Message|Told|Said|Gave|Got|Has|Have|Had|Is|Was|Will|Can|Please|Re|Fw|Fwd)$/;
// Trade words Google gets wrong for a wrap and frosting business.
const W = (s) => new RegExp('(?<![\\p{L}])(?:' + s + ')(?![\\p{L}])', 'giu');
const GLOSSARY = [[W('envolt[óo]rios?|embrulhos?'), 'envelopamento'], [W('cobertura de (?:janelas?|vidros?)|geada de (?:janelas?|vidros?)'), 'jateamento de vidros'],
  [W('glac[êe]|geada|fosqueamento'), 'jateamento'], [W('vidro fosco'), 'vidro jateado'], [W('citar para'), 'Orçamento para']];
const KEEP_WORDS = /\b(?:Christian|Mark|Alessandro|WrapMates(?: Live)?|Xero|Zoom|WhatsApp|Gmail|Stripe|Google|Claude|Barclays|NatWest|Roland|Arlon|Meta|Instagram|Facebook|TikTok)\b/g;
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function unesc(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
}
function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
let namesRe = null, namesKey = '';
function setNames(names) {
  const list = (names || []).filter((n) => typeof n === 'string' && n.length >= 2).sort((a, b) => b.length - a.length).slice(0, 4000);
  const k = list.join('\n');
  if (k === namesKey) return;
  namesKey = k;
  namesRe = list.length ? new RegExp('(?<![\\w])(?:' + list.map(reEsc).join('|') + ')(?![\\w])', 'g') : null;
}
// Character ranges of t that are names and must stay as they are.
function nameRanges(t) {
  const r = [];
  const push = (re) => { re.lastIndex = 0; let m; while ((m = re.exec(t))) { if (!m[0]) { re.lastIndex++; continue; } r.push([m.index, m.index + m[0].length]); } };
  if (namesRe) push(namesRe);
  push(KEEP_WORDS);
  push(/[\w.+-]*@[\w.-]*/g);                       // info@, emails
  push(/\b[A-Z][A-Z0-9&]{1,7}\b/g);               // acronyms and company codes: OTHM, LES, B&Q
  // In ordinary sentences, capitalised words are names: "called Smith Plumbing Ltd about…".
  const sentence = /(^|\s)[a-z]{3,}/.test(t);
  const run = /[A-Z][\w'’&.-]*(?:\s+(?:&|and|of|de|da|do|the)?\s*[A-Z][\w'’&.-]*)*/g;
  let m;
  while ((m = run.exec(t))) {
    const words = m[0].split(/\s+/);
    if (words.length === 1 && NOT_NAMES.has(m[0].replace(/[.'’]+$/, ''))) continue;
    const before = t.slice(0, m.index);
    const atStart = /(^|[.!?:•\n]\s*|^\W*)$/.test(before);
    const caps = words.filter((w) => /^[A-Z]/.test(w)).length;
    const lead = atStart && STARTERS.test(words[0]) ? words[0].length + (m[0].slice(words[0].length).match(/^\s*/)[0].length) : 0;
    if (lead && caps < 3 && !/\b(?:Ltd|Limited|LLP|PLC|Plc|Inc|Co)\.?$/.test(m[0])) { if (sentence) r.push([m.index + lead, m.index + m[0].length]); continue; }
    if (/\b(?:Ltd|Limited|LLP|PLC|Plc|Inc|Co|Group|Services|Solutions|Studio|Agency|Motors|Builders|Electrical|Plumbing)\.?$/.test(m[0]) && caps >= 2) { r.push([m.index + lead, m.index + m[0].length]); continue; }
    if (!sentence) continue;                           // Title Case labels ("New Enquiries") are translated
    if (atStart && caps < 2) continue;                 // first word of a sentence
    let from = m.index;
    if (atStart && STARTERS.test(words[0])) from += words[0].length + (m[0].slice(words[0].length).match(/^\s*/)[0].length);
    if (from < m.index + m[0].length) r.push([from, m.index + m[0].length]);
  }
  for (let i = r.length - 1; i >= 0; i--) if (r[i][1] <= r[i][0]) r.splice(i, 1);
  r.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const x of r) { const l = out[out.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else out.push(x.slice()); }
  return out;
}
// -> { html, whole } : the text as HTML with names wrapped; whole=true when the entire text is a name.
function protect(t) {
  const rs = nameRanges(t);
  if (rs.length === 1 && rs[0][0] === 0 && rs[0][1] === t.length) return { whole: true };
  if (!/[A-Za-z]{2}/.test(t.replace(/./g, (c, i) => (rs.some(([a, b]) => i >= a && i < b) ? ' ' : c)))) return { whole: true };
  let html = '', at = 0;
  for (const [a, b] of rs) { html += esc(t.slice(at, a)) + '<span translate="no">' + esc(t.slice(a, b)) + '</span>'; at = b; }
  return { html: html + esc(t.slice(at)) };
}
function unprotect(html) { return unesc(html.replace(/<span translate="no">([\s\S]*?)<\/span>/g, '$1').replace(/<\/?[a-z][^>]*>/gi, '')); }

let cache = null;
let saveTimer = null;

function file() { return path.join(app.getPath('userData'), 'translations-pt-v3.json'); } // v3: names are protected now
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
async function translate(texts, names) {
  const c = load();
  setNames(names);
  const result = {};
  const todo = [];
  for (const t of new Set(texts)) {
    if (typeof t !== 'string' || !t) continue;
    if (keep(t)) { result[t] = t; continue; }
    const p = protect(t);
    if (c.has(t)) {
      // An older translation that changed a name (saved before that name was known) is translated again.
      const v = c.get(t);
      const ok = p.whole ? v === t : nameRanges(t).every(([a, b]) => v.includes(t.slice(a, b)));
      if (ok) { result[t] = v; continue; }
      c.delete(t);
    }
    if (p.whole) { result[t] = t; continue; }
    todo.push({ t, html: p.html });
  }
  // Batches of at most 80 texts / ~4500 characters.
  const batches = [];
  let cur = [], len = 0;
  for (const x of todo) {
    if (cur.length && (cur.length >= 80 || len + x.html.length > 4500)) { batches.push(cur); cur = []; len = 0; }
    cur.push(x); len += x.html.length;
  }
  if (cur.length) batches.push(cur);
  for (const b of batches) {
    const pt = await fetchBatch(b.map((x) => x.html));
    b.forEach((x, i) => { const v = pt[i] ? fix(x.t, unprotect(pt[i])) : x.t; c.set(x.t, v); result[x.t] = v; });
  }
  if (todo.length) save();
  return result;
}

module.exports = { translate, _test: { protect, setNames, nameRanges } };
