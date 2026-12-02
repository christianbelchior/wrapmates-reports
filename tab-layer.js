// Client card tabs (Reply, Notes, Media, Visual, Create, Production, Designer, Skills, Timeline, Contact, Parcels…)
// open as a layer over the card, in the same window, instead of further down the card.
// Runs inside the report (the artifact frame); kept as plain functions so main.js can send them as text.
//
// How the report builds a card: `.sheet-b > nav.wx-nav` holds the chips; every tab is a
// `.sheet-b > section.wx-sec[data-wx]`, and the shown one is the one without `.wx-off`. The report's own code
// looks for these sections right there, so they are never moved: the shown one is only restyled to cover the card.

module.exports.install = function install() {
  if (window.__wmLayer) return true;
  window.__wmLayer = true;
  var CSS = [
    '.sheet.wm-layer-on .sheet-b > section.wx-sec:not(.wx-off){position:fixed!important;top:52px!important;left:0!important;right:0!important;bottom:0!important;',
    'z-index:2147482000!important;margin:0!important;overflow:auto!important;background:var(--surface,#121A38)!important;padding:18px 22px 40px!important;max-width:none!important;width:auto!important;border-radius:0!important}',
    '.wm-layer-bar{position:fixed;top:0;left:0;right:0;height:52px;z-index:2147482001;display:flex;align-items:center;gap:14px;padding:0 14px;',
    'background:var(--navy,#0E1634);color:#fff;border-bottom:2px solid var(--orange,#F68720);font-family:inherit;box-sizing:border-box}',
    '.wm-layer-bar button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:8px;font-size:13.5px;font-weight:600;border:1px solid rgba(255,255,255,.22)}',
    '.wm-layer-bar button:hover{background:rgba(255,255,255,.1)}.wm-layer-bar button:focus-visible{outline:2px solid var(--orange,#F68720)}',
    '.wm-layer-bar b{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.wm-layer-bar span{color:#C8CDE2;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-left:auto}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'wm-layer-css';
  st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);

  function pt() { return !!(window.__wmTr && window.__wmTr.on); }
  function txt(e) { return e ? String(e.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function close(sheet, back) {
    sheet = sheet || document.querySelector('.sheet.wm-layer-on');
    if (!sheet) return false;
    sheet.classList.remove('wm-layer-on');
    var bar = sheet.querySelector('.wm-layer-bar');
    if (bar) bar.remove();
    if (back !== false) {
      // Back to the card as it opens: History, else Reply, else the first tab. (A click by code: no new layer.)
      var c = sheet.querySelector('.wx-chip[data-k="past"]') || sheet.querySelector('.wx-chip[data-k="reply"]') || sheet.querySelector('.wx-chip[data-k]');
      if (c && !c.classList.contains('on')) c.click();
      var b = sheet.querySelector('.sheet-b');
      if (b) b.scrollTop = 0;
    }
    return true;
  }
  window.__wmLayerClose = function () { return close(null, true); };
  function open(sheet, chip) {
    var bar = sheet.querySelector('.wm-layer-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'wm-layer-bar';
      bar.setAttribute('translate', 'no'); // already in the right language
      var back = document.createElement('button');
      back.type = 'button';
      back.className = 'wm-lb-back';
      back.addEventListener('click', function (e) { e.stopPropagation(); close(sheet, true); });
      var title = document.createElement('b');
      var who = document.createElement('span');
      bar.append(back, title, who);
      sheet.appendChild(bar);
    }
    bar.querySelector('.wm-lb-back').textContent = '← ' + (pt() ? 'Voltar ao card' : 'Back to card');
    bar.querySelector('b').textContent = txt(chip);
    var l = sheet.getAttribute('aria-label') || '';
    bar.querySelector('span').textContent = l.indexOf('Client details: ') === 0 ? l.slice(16) : '';
    sheet.classList.add('wm-layer-on');
    var p = sheet.querySelector('.sheet-b > section.wx-sec:not(.wx-off)');
    if (p) p.scrollTop = 0;
    bar.querySelector('.wm-lb-back').focus({ preventScroll: true });
  }
  // A person clicking a tab: let the report select it as usual, then lift it into the layer.
  document.addEventListener('click', function (e) {
    if (!e.isTrusted || e.button !== 0) return;
    var chip = e.target && e.target.closest && e.target.closest('.sheet .wx-chip[data-k]');
    if (!chip) return;
    var sheet = chip.closest('.sheet');
    setTimeout(function () { if (sheet.isConnected && chip.classList.contains('on')) open(sheet, chip); }, 0);
  }, false);
  // Esc closes the layer first (not the whole card).
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.querySelector('.sheet.wm-layer-on')) { e.preventDefault(); e.stopImmediatePropagation(); close(null, true); }
  }, true);
  return true;
};
