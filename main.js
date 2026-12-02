const { app, BrowserWindow, shell, Menu, session, ipcMain, webContents, nativeImage } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');

const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';
const INTERNAL = /^https:\/\/([a-z0-9-]+\.)*(claude\.ai|anthropic\.com|claudeusercontent\.com|accounts\.google\.com|appleid\.apple\.com)\//i;

function isInternal(url) {
  return url.startsWith('file:') || url.startsWith('about:') || INTERNAL.test(url);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 760,
    minHeight: 520,
    title: 'WrapMates Reports',
    backgroundColor: '#0E1634',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      webviewTag: true,
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  mainWin = win;
  win.webContents.on('did-finish-load', () => sendState(lastState));
  // Locked mode: the window cannot be minimised, closed (Alt+F4 included) or hidden.
  win.on('close', (e) => { if (locked && !quitting) e.preventDefault(); });
  win.on('minimize', () => { if (locked) setImmediate(() => { if (!win.isDestroyed()) { win.restore(); win.focus(); } }); });
  win.on('hide', () => { if (locked) setImmediate(() => { if (!win.isDestroyed()) win.show(); }); });
  win.on('unmaximize', () => { if (locked) setImmediate(() => { if (!win.isDestroyed()) win.maximize(); }); });
}

// ---------- Locked mode (Mark's computer): maximised, no minimise / close; other programs can still open in front ----------
// Turned on by the app when Mark signs in; only Christian signing in with his PIN turns it off.
let locked = false;
let quitting = false;
app.on('before-quit', () => { quitting = true; }); // updates and normal quits still close the app
function applyLock(on) {
  locked = !!on;
  const w = mainWin;
  if (!w || w.isDestroyed()) return;
  w.setMinimizable(!locked);
  w.setClosable(!locked);
  if (w.isKiosk()) w.setKiosk(false);          // older versions used full screen on top
  if (w.isAlwaysOnTop()) w.setAlwaysOnTop(false);
  if (locked) { if (w.isMinimized()) w.restore(); w.maximize(); w.show(); }
}
ipcMain.handle('lock-set', (_e, on) => { applyLock(on); return locked; });

// ---------- Updates ----------
let mainWin = null;
let lastState = { phase: 'idle' };
let blocking = false;
function sendState(s) {
  lastState = s;
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('update-state', s);
}
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.on('checking-for-update', () => { if (!blocking) sendState({ phase: 'checking' }); });
autoUpdater.on('update-not-available', () => { blocking = false; sendState({ phase: 'current', version: app.getVersion() }); });
autoUpdater.on('update-available', (info) => { blocking = true; sendState({ phase: 'downloading', version: info.version, percent: 0 }); });
autoUpdater.on('download-progress', (p) => { sendState({ phase: 'downloading', version: lastState.version, percent: Math.round(p.percent || 0) }); });
autoUpdater.on('update-downloaded', (info) => { blocking = true; sendState({ phase: 'ready', version: info.version }); });
autoUpdater.on('error', (err) => {
  // A failed check while offline does not lock the app; a failed download of a known update does.
  sendState({ phase: blocking ? 'failed' : 'check-failed', version: lastState.version, message: String((err && err.message) || err).slice(0, 200) });
});
function checkNow() {
  if (!app.isPackaged) return Promise.resolve(null);
  return autoUpdater.checkForUpdates().catch(() => null);
}
ipcMain.handle('update-check', () => checkNow());
ipcMain.handle('update-install', () => { setImmediate(() => autoUpdater.quitAndInstall(true, true)); });
ipcMain.handle('app-version', () => app.getVersion());
// ---------- "Needs action" list in the side panel ----------
// Reads the open report page (inside its artifact frame) and returns the clients needing action.
const EXTRACT = '(' + require('./tasks-extract.js').toString() + ')()';
function framesOf(wc) {
  if (!wc || wc.isDestroyed()) return [];
  try { return wc.mainFrame.framesInSubtree.filter((f) => /(^|\.)claudeusercontent\.com$/.test(new URL(f.url).hostname)); } catch { return []; }
}
function reportFrames(id) {
  const wc = webContents.fromId(Number(id));
  if (!wc || wc.isDestroyed() || wc.getType() !== 'webview') return [];
  return framesOf(wc);
}
ipcMain.handle('tasks-get', async (_e, id) => {
  for (const f of reportFrames(id)) {
    try { const r = await f.executeJavaScript(EXTRACT); if (r && Array.isArray(r.items)) return r; } catch {}
  }
  return null;
});
ipcMain.handle('tasks-open', async (_e, id, client) => {
  const k = JSON.stringify(String(client || '').slice(0, 300));
  const js = '(function(k){var c=Array.prototype.find.call(document.querySelectorAll(".client[data-client]"),function(e){return e.dataset.client===k;});if(!c)return false;c.click();return true;})(' + k + ')';
  for (const f of reportFrames(id)) {
    try { if (await f.executeJavaScript(js)) return true; } catch {}
  }
  return false;
});
ipcMain.handle('tasks-done', async (_e, id, client, on) => {
  const k = JSON.stringify(String(client || '').slice(0, 300));
  const js = '(function(k,on){if(!window.WMDONE||!window.WMDONE.set)return false;window.WMDONE.set(k,on);try{if(window.WMPAINTDONE)window.WMPAINTDONE();}catch(e){}return !!window.WMDONE.is(k)===on;})(' + k + ',' + (on ? 'true' : 'false') + ')';
  for (const f of reportFrames(id)) {
    try { if (await f.executeJavaScript(js)) return true; } catch {}
  }
  return false;
});
// ---------- Portuguese: translate the open report in one click ----------
const { translate } = require('./translate.js');
const TR_PAGE = require('./translate-page.js').toString();
const trBusy = new Set();
function trCall(op, arg) { return '(' + TR_PAGE + ')(' + JSON.stringify(op) + ',' + JSON.stringify(arg || null) + ')'; }
// on=true: translate everything shown now (and keep up with new text); on=false: back to English.
ipcMain.handle('tr-set', (_e, id, on) => trFrames(reportFrames(id), on, id));
async function trFrames(frames, on, id) {
  if (!on) {
    for (const f of frames) { try { await f.executeJavaScript(trCall('off')); } catch {} }
    return { ok: true };
  }
  if (trBusy.has(id)) return { ok: true, busy: true };
  trBusy.add(id);
  try {
    let found = false;
    for (const f of frames) {
      let need;
      try { need = await f.executeJavaScript(trCall('scan')); } catch { continue; }
      if (!Array.isArray(need)) continue;
      found = true;
      let names = [];
      try { names = (await f.executeJavaScript(trCall('names'))) || []; } catch {}
      // A few rounds: applying translations can reveal more text (e.g. a card that finishes building).
      for (let round = 0; round < 4 && need.length; round++) {
        const map = await translate(need.map(String).slice(0, 400), names);
        need = await f.executeJavaScript(trCall('apply', map));
        if (!Array.isArray(need)) break;
      }
    }
    return { ok: true, found };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err).slice(0, 200) };
  } finally {
    trBusy.delete(id);
  }
}

// ---------- Back / reload keep your place in the report ----------
const NAV = require('./nav-state.js');
const NAV_CAPTURE = '(' + NAV.capture.toString() + ')()';
const NAV_BACK = '(' + NAV.back.toString() + ')()';
async function inReport(id, js) {
  for (const f of reportFrames(id)) {
    try { const r = await f.executeJavaScript(js); if (r !== null && r !== undefined && r !== false) return r; } catch {}
  }
  return null;
}
const TAB_LAYER = '(' + require('./tab-layer.js').install.toString() + ')();';
// Runs every 2 s on the open report: remembers where you are, and makes sure card tabs open as a layer over the card.
ipcMain.handle('nav-capture', (_e, id) => inReport(id, TAB_LAYER + NAV_CAPTURE));
ipcMain.handle('nav-back', async (_e, id) => !!(await inReport(id, NAV_BACK)));
function safeNav(state) {
  return {
    view: String(state.view || '').slice(0, 40), section: String(state.section || '').slice(0, 80), search: String(state.search || '').slice(0, 120),
    card: String(state.card || '').slice(0, 300), tab: String(state.tab || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 30),
    y: Math.max(0, Number(state.y) || 0), sy: Math.max(0, Number(state.sy) || 0),
  };
}
ipcMain.handle('nav-restore', (_e, id, state) => {
  if (!state || typeof state !== 'object') return false;
  return inReport(id, '(' + NAV.restore.toString() + ')(' + JSON.stringify(safeNav(state)) + ')');
});


// Photos and files from the report open in their own window, so the report stays exactly where it was.
function isReportPage(url) {
  try { const u = new URL(url); return u.hostname === 'claude.ai' && /^\/(?:code\/)?artifacts?(\/|$)/.test(u.pathname); } catch { return false; }
}
function isAsset(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)claudeusercontent\.com$/.test(u.hostname); } catch { return false; }
}
function openViewer(contents, url) {
  const parent = BrowserWindow.fromWebContents(contents.hostWebContents || contents) || mainWin;
  const w = new BrowserWindow({
    width: 1200, height: 880, minWidth: 480, minHeight: 360, title: 'WrapMates Reports', backgroundColor: '#0E1634',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true, parent: parent || undefined,
    webPreferences: { session: contents.session, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.__viewer = true;
  w.webContents.on('before-input-event', (ev, input) => { if (input.type === 'keyDown' && input.key === 'Escape') { ev.preventDefault(); w.close(); } });
  w.loadURL(url);
  return w;
}

ipcMain.handle('reset-profile', async (_e, who) => {
  if (!['mark', 'christian', 'alessandro'].includes(who)) return false;
  await session.fromPartition('persist:claude-' + who).clearStorageData();
  return true;
});

// ---------- What each person may open inside the app ----------
// Only the report pages and the Claude sign-in pages are allowed. Claude chats, history,
// new conversations, projects and settings are blocked for everyone.
const REPORTS = {
  // One shared app since 9 Nov 2026 (Vc4y…), each person on their own view (#mark, #alessandro). Old pages kept allowed.
  mark: ['Vc4yAizv2Nytwv6GaqNsD6', 'RGxBZmiPZEz6eTkfYpQGBu'],
  alessandro: ['Vc4yAizv2Nytwv6GaqNsD6', 'Lo97ucJmpYc6D4Wab8qte5'],
  christian: ['RGxBZmiPZEz6eTkfYpQGBu', 'Vc4yAizv2Nytwv6GaqNsD6', 'Lo97ucJmpYc6D4Wab8qte5'],
};
const AUTH_PATHS = [/^\/login(\/|$|\?)/, /^\/logout(\/|$)/, /^\/magic-link/, /^\/api\//, /^\/oauth/, /^\/sso/, /^\/verify/, /^\/auth/, /^\/onboarding/];
function whoFor(contents) {
  for (const who of Object.keys(REPORTS)) {
    if (contents.session === session.fromPartition('persist:claude-' + who)) return who;
  }
  return null;
}
function allowedInWebview(url, who) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol === 'about:') return true;
  if (u.hostname === 'accounts.google.com') return true; // the app shows "use email" instead
  if (u.hostname !== 'claude.ai') return /(^|\.)claudeusercontent\.com$/.test(u.hostname) || /(^|\.)anthropic\.com$/.test(u.hostname);
  const path = u.pathname;
  if (AUTH_PATHS.some((re) => re.test(path))) return true;
  const m = path.match(/^\/(?:code\/)?artifact\/([A-Za-z0-9_-]+)/);
  if (m) return who === 'christian' || (REPORTS[who] || []).includes(m[1]);
  if (who === 'christian' && /^\/code\/artifacts\/?$/.test(path)) return true; // "All reports" gallery
  return false; // chats, history, new conversation, projects, settings…
}
// ---------- Email and WhatsApp open in a layer inside the app (not the browser) ----------
// Each person has their own WhatsApp / Gmail sign-in (partition persist:ext-<who>), remembered on this computer.
const PEOPLE_IDS = ['mark', 'christian', 'alessandro'];
function isExt(contents) {
  try { return PEOPLE_IDS.some((w) => contents.session === session.fromPartition('persist:ext-' + w)); } catch { return false; }
}
function waSend(phone, text) {
  phone = String(phone || '').replace(/\D/g, '');
  if (!phone) return 'https://web.whatsapp.com/';
  return 'https://web.whatsapp.com/send?phone=' + phone + (text ? '&text=' + encodeURIComponent(text) : '');
}
// A link that belongs in the WhatsApp or Email layer -> { kind, url }, else null.
function toInside(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol === 'mailto:') {
    const q = new URLSearchParams({ view: 'cm', fs: '1', to: decodeURIComponent(u.pathname || '') });
    for (const [from, to] of [['subject', 'su'], ['body', 'body'], ['cc', 'cc'], ['bcc', 'bcc']]) { const v = u.searchParams.get(from); if (v) q.set(to, v); }
    return { kind: 'email', url: 'https://mail.google.com/mail/?' + q.toString() };
  }
  if (u.protocol === 'whatsapp:') return { kind: 'whatsapp', url: waSend(u.searchParams.get('phone'), u.searchParams.get('text')) };
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^www\./, '');
  if (host === 'wa.me') return { kind: 'whatsapp', url: waSend(u.pathname.slice(1), u.searchParams.get('text')) };
  if (host === 'api.whatsapp.com' || host === 'whatsapp.com') {
    if (/^\/send/.test(u.pathname)) return { kind: 'whatsapp', url: waSend(u.searchParams.get('phone'), u.searchParams.get('text')) };
    return null;
  }
  if (host === 'web.whatsapp.com') return { kind: 'whatsapp', url: u.toString() };
  if (host === 'mail.google.com') return { kind: 'email', url: u.toString() };
  return null;
}
function openInside(x) {
  if (!x || !mainWin || mainWin.isDestroyed()) return false;
  mainWin.webContents.send('open-inside', x);
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.focus();
  return true;
}
// What the WhatsApp / Email layer may show: WhatsApp Web and Google (Gmail and its sign-in).
function extAllowed(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol === 'about:' || u.protocol === 'blob:' || u.protocol === 'data:') return true;
  if (u.protocol !== 'https:') return false;
  return /(^|\.)(google\.com|google\.co\.uk|gstatic\.com|googleusercontent\.com|googleapis\.com|whatsapp\.com|whatsapp\.net)$/.test(u.hostname);
}

// ---------- "Needs action" alerts: taskbar number + flashing ----------
ipcMain.handle('badge-set', (_e, n, dataUrl) => {
  if (!mainWin || mainWin.isDestroyed()) return;
  try {
    if (n > 0 && typeof dataUrl === 'string' && dataUrl.startsWith('data:image/png')) mainWin.setOverlayIcon(nativeImage.createFromDataURL(dataUrl), n + ' need action');
    else mainWin.setOverlayIcon(null, '');
  } catch {}
});
ipcMain.handle('attention', () => {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (!mainWin.isFocused()) mainWin.flashFrame(true);
});
ipcMain.handle('win-focus', () => {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show(); mainWin.focus(); mainWin.flashFrame(false);
});

const homes = new Map();
const pendingSrc = [];
function goHome(contents) {
  const home = homes.get(contents.id);
  if (home) setImmediate(() => { if (!contents.isDestroyed()) contents.loadURL(home); });
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (_ev, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    pendingSrc.push(params.src);
  });
  contents.on('did-attach-webview', (_ev, wc) => { homes.set(wc.id, pendingSrc.shift()); });

  const isExtWv = () => contents.getType() === 'webview' && isExt(contents);
  const isWv = () => contents.getType() === 'webview' && !isExt(contents);
  // The WhatsApp / Email layer: stays on WhatsApp Web and Google; anything else opens in the normal browser.
  if (contents.getType() === 'webview') {
    contents.on('will-frame-navigate', (details) => {
      if (!isWv() || details.isMainFrame) return; // the main frame is handled by will-navigate
      const x = toInside(details.url);
      if (x) { details.preventDefault(); openInside(x); }
    });
  }
  // Report links: WhatsApp and email open in the layer inside the app; other links (phone numbers etc.) in the normal browser / apps.
  contents.setWindowOpenHandler(({ url }) => {
    if (isExtWv()) {
      const x = toInside(url);
      if (x && x.kind === 'whatsapp' && /web\.whatsapp\.com/.test(contents.getURL())) contents.loadURL(x.url);
      else if (x) openInside(x);
      else if (extAllowed(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, width: 900, height: 760 } }; // e.g. Google sign-in
      else shell.openExternal(url);
      return { action: 'deny' };
    }
    if (isWv()) {
      const inside = toInside(url);
      if (inside) { openInside(inside); return { action: 'deny' }; }
      const who = whoFor(contents);
      if (isAsset(url)) openViewer(contents, url);
      else if (allowedInWebview(url, who)) contents.loadURL(url);
      else if (!/^https:\/\/([a-z0-9-]+\.)*claude\.ai\//i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (e, url) => {
    if (isExtWv()) {
      if (!extAllowed(url)) { e.preventDefault(); const x = toInside(url); if (x) openInside(x); else shell.openExternal(url); }
      return;
    }
    if (isWv()) {
      const inside = toInside(url);
      if (inside) { e.preventDefault(); openInside(inside); return; }
      if (isAsset(url) && isReportPage(contents.getURL())) { e.preventDefault(); openViewer(contents, url); return; }
      if (!allowedInWebview(url, whoFor(contents))) {
        e.preventDefault();
        if (!/^https:\/\/([a-z0-9-]+\.)*claude\.ai\//i.test(url) && !isInternal(url)) shell.openExternal(url);
        else goHome(contents);
      }
      return;
    }
    const bw = BrowserWindow.fromWebContents(contents);
    if (bw && bw.__viewer && isAsset(url)) return;
    if (isExt(contents) && extAllowed(url)) return; // a Google / WhatsApp pop-up (sign-in) moving between its own pages
    if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); }
  });
  {
    contents.on('will-redirect', (e, url, _inPlace, isMainFrame) => {
      if (isWv() && isMainFrame && !allowedInWebview(url, whoFor(contents))) { e.preventDefault(); goHome(contents); }
    });
    contents.on('did-navigate-in-page', (_e2, url, isMainFrame) => {
      if (isWv() && isMainFrame && !allowedInWebview(url, whoFor(contents))) goHome(contents);
    });
    contents.on('did-navigate', (_e3, url) => {
      if (isWv() && !allowedInWebview(url, whoFor(contents))) goHome(contents);
    });
  }
});

app.whenReady().then(() => {
  app.setAppUserModelId('com.wrapmates.reports'); // Windows notifications show as "WrapMates Reports"
  for (const who of PEOPLE_IDS) {
    session.fromPartition('persist:claude-' + who).setUserAgent(CHROME_UA);
    const ext = session.fromPartition('persist:ext-' + who);
    ext.setUserAgent(CHROME_UA); // WhatsApp Web and Google sign-in only work for a normal Chrome
    ext.setPermissionRequestHandler((_wc, perm, cb) => cb(['notifications', 'media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  }
  createWindow();
  checkNow();
  setInterval(checkNow, 30 * 60 * 1000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
