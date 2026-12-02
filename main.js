const { app, BrowserWindow, shell, Menu, session, ipcMain, webContents } = require('electron');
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
}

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
const TAB = require('./tab-window.js');
const TAB_HOOK = '(' + TAB.hook.toString() + ')(' + NAV.capture.toString() + ');';
// Runs every 2 s on the open report: remembers where you are, and makes sure card tabs open in their own window.
ipcMain.handle('nav-capture', (_e, id) => inReport(id, TAB_HOOK + NAV_CAPTURE));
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

// ---------- Card tabs open in their own window ----------
// The window shows the same report (same sign-in), opens the same client on the chosen tab and makes the card fill it.
function openTabWindow(contents, raw) {
  let st;
  try { st = JSON.parse(decodeURIComponent(raw)); } catch { return; }
  if (!st || typeof st !== 'object' || !st.card) return;
  const nav = safeNav(st);
  nav.y = 0; nav.sy = 0;
  const pt = !!st.pt;
  const label = String(st.label || '').slice(0, 40);
  const url = contents.getURL();
  if (!isReportPage(url)) return;
  const parent = BrowserWindow.fromWebContents(contents.hostWebContents || contents) || mainWin;
  const w = new BrowserWindow({
    width: 1100, height: 900, minWidth: 520, minHeight: 400, backgroundColor: '#0E1634',
    title: nav.card + (label ? ' · ' + label : '') + ' · WrapMates', icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { session: contents.session, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.__tabwin = true;
  w.on('page-title-updated', (e) => e.preventDefault()); // keep "Client · Tab" as the window title
  w.webContents.on('before-input-event', (ev, input) => { if (input.type === 'keyDown' && input.key === 'Escape') { ev.preventDefault(); w.close(); } });
  const wc = w.webContents;
  const run = async (js) => {
    for (const f of framesOf(wc)) { try { const r = await f.executeJavaScript(js); if (r !== null && r !== undefined && r !== false) return r; } catch {} }
    return null;
  };
  const RESTORE = 'window.__wmTabWin=true;(' + NAV.restore.toString() + ')(' + JSON.stringify(nav) + ')';
  const FOCUS = '(' + TAB.focus.toString() + ')(' + JSON.stringify(nav.tab) + ')';
  let restored = false, tries = 0;
  const timer = setInterval(async () => {
    if (w.isDestroyed()) { clearInterval(timer); return; }
    tries++;
    if (!restored) {
      const r = await run(RESTORE);
      if (r === true) restored = true;
      else if (tries > 60) clearInterval(timer); // report never loaded (signed out?): leave the window as it is
      return;
    }
    const f = await run(FOCUS);
    if (f === 'gone') { clearInterval(timer); if (!w.isDestroyed()) w.close(); return; }
    if (pt) trFrames(framesOf(wc), true, 'tab-' + wc.id).catch(() => {});
  }, 700);
  w.on('closed', () => clearInterval(timer));
  w.loadURL(url);
}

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

  const isWv = () => contents.getType() === 'webview';
  // Links to Gmail, WhatsApp, phone numbers etc. open in the normal browser / apps.
  contents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://wm-tab.invalid/#')) {
      if (isWv()) openTabWindow(contents, url.slice('https://wm-tab.invalid/#'.length));
      return { action: 'deny' };
    }
    const owner = !isWv() && BrowserWindow.fromWebContents(contents);
    if (isWv() || (owner && owner.__tabwin)) {
      const who = whoFor(contents);
      if (isAsset(url)) openViewer(contents, url);
      else if (!isWv()) { if (!/^https:\/\/([a-z0-9-]+\.)*claude\.ai\//i.test(url)) shell.openExternal(url); }
      else if (allowedInWebview(url, who)) contents.loadURL(url);
      else if (!/^https:\/\/([a-z0-9-]+\.)*claude\.ai\//i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (e, url) => {
    if (isWv()) {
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
    if (bw && bw.__tabwin && allowedInWebview(url, whoFor(contents))) return;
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
  for (const who of ['mark', 'christian', 'alessandro']) session.fromPartition('persist:claude-' + who).setUserAgent(CHROME_UA);
  createWindow();
  checkNow();
  setInterval(checkNow, 30 * 60 * 1000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
