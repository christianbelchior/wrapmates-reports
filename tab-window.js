// Client card tabs (Reply, Notes, Media, Visual, Create, Production, Designer, Skills, Timeline, Contact, Parcels, Ask AI)
// open in their own window instead of further down the card. Plain functions, sent to the report frame as text.

// hook(capture): installed in the report. A click on a tab of the open card asks the app (through a
// marker window.open) for a new window showing that client on that tab. Clicks made by code are left alone.
module.exports.hook = function hook(capture) {
  if (window.__wmTabHook) return true;
  window.__wmTabHook = true;
  document.addEventListener('click', function (e) {
    if (window.__wmTabWin || !e.isTrusted || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var ch = e.target && e.target.closest && e.target.closest('.sheet .wx-chip[data-k]');
    if (!ch) return;
    var st = capture();
    if (!st || !st.card) return;
    st.tab = ch.dataset.k || '';
    var t = window.__wmTrText ? window.__wmTrText(ch) : ch.textContent;
    st.label = String(ch.textContent || t || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    st.pt = !!(window.__wmTr && window.__wmTr.on);
    e.preventDefault();
    e.stopImmediatePropagation();
    window.open('https://wm-tab.invalid/#' + encodeURIComponent(JSON.stringify(st)), '_blank');
  }, true);
  return true;
};

// focus(): in the new window, the card fills the window and its tab content starts at the top.
// Returns 'gone' once the card was closed (the window then closes too), true when done, false while waiting.
module.exports.focus = function focus(tab) {
  window.__wmTabWin = true;
  var sh = document.querySelector('.sheet');
  if (!sh) return window.__wmTabShown ? 'gone' : false;
  window.__wmTabShown = true;
  if (!document.getElementById('wm-tabwin-css')) {
    var c = document.createElement('style');
    c.id = 'wm-tabwin-css';
    c.textContent = '.sheet{position:fixed!important;inset:0!important;width:auto!important;max-width:none!important;height:auto!important;max-height:none!important;margin:0!important;border-radius:0!important;transform:none!important;z-index:2147483000!important}';
    (document.head || document.documentElement).appendChild(c);
  }
  var on = sh.querySelector('.wx-chip.on'), b = sh.querySelector('.sheet-b');
  if (on && tab && on.dataset.k !== tab) on = null; // the chosen tab is still being selected
  if (b && !window.__wmTabScrolled) {
    if (on && b.contains(on)) b.scrollTop += on.getBoundingClientRect().top - b.getBoundingClientRect().top - 8;
    else b.scrollTop = 0;
    if (on) window.__wmTabScrolled = true;
  }
  return !!on;
};
