// native.js: Game Night app bridge.
// Loaded by every page. On the website it only defines window.GNNative = { isNative: false }.
// Inside the iOS/Android app (Capacitor around the live site) it adds haptics, the native share sheet,
// keeping the screen awake during games, safe areas, a way back to the games menu, and the Android back button.
(function () {
  'use strict';
  var C = window.Capacitor;
  var isNative = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  var GN = (window.GNNative = { isNative: isNative, platform: isNative ? C.getPlatform() : 'web', share: null });
  // Shared polling loop for the game pages: full speed while a round is running, slower while everyone
  // waits on the host (lobby, reveals, results), and paused while the page is in the background.
  // Returns an interval id, so the pages' clearInterval() still stops it.
  window.gnLoop = function (fn, fast, phaseOf) {
    var last = 0, SLOW = ['lobby', 'ans', 'final', 'reveal', 'done', 'collect', 'results', 'rev', 'score'];
    var gap = function () { var ph = ''; try { ph = String(phaseOf ? phaseOf() : '') || ''; } catch (e) {} return SLOW.indexOf(ph) >= 0 ? Math.max(fast, 2000) : fast; };
    var id = setInterval(function () { if (document.hidden) return; var t = Date.now(); if (t - last >= gap()) { last = t; fn(); } }, 300);
    gnLive[id] = true;
    document.addEventListener('visibilitychange', function () { if (!document.hidden && gnLive[id]) { last = Date.now(); fn(); } });
    return id;
  };
  var gnLive = {}, clearI = window.clearInterval.bind(window);
  window.clearInterval = function (id) { delete gnLive[id]; return clearI(id); };
  if (!isNative) return;

  // The app loads the live site, so plugins come from Capacitor.Plugins (registerPlugin may not exist)
  var P = function (name) {
    if (C.Plugins && C.Plugins[name]) return C.Plugins[name];
    if (typeof C.registerPlugin === 'function') return C.registerPlugin(name);
    return {};
  };
  var App = P('App'), Haptics = P('Haptics'), Share = P('Share'), KeepAwake = P('KeepAwake'), Browser = P('Browser');
  var call = function (fn) { try { var r = fn(); if (r && r.catch) r.catch(function () {}); } catch (e) {} };

  var root = document.documentElement;
  root.classList.add('native-app', 'native-' + GN.platform);
  var vp = document.querySelector('meta[name="viewport"]');
  if (vp && vp.content.indexOf('viewport-fit') === -1) vp.content += ', viewport-fit=cover';

  var path = location.pathname;
  var isMenu = /^\/app\/?/.test(path);
  var isTV = /tv\.html$/.test(path);
  // Every page has the dark night background, so use light status bar text
  call(function () { return P('StatusBar').setStyle({ style: 'DARK' }); });

  // ── Look & feel: keep content clear of the notch and the home bar ──
  var T = 'max(env(safe-area-inset-top), var(--safe-area-inset-top, 0px))';
  var B = 'max(env(safe-area-inset-bottom), var(--safe-area-inset-bottom, 0px))';
  var css = document.createElement('style');
  css.textContent = [
    'html.native-app body { padding-top: ' + T + '; padding-bottom: ' + B + '; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }',
    'html.native-app input, html.native-app textarea { -webkit-touch-callout: default; }',
    'html.native-app .rulesFab { bottom: calc(16px + ' + B + ') !important; }',
    // "‹ Games" link back to the in-app menu, for pages that don't have one
    '.gnBack { display: inline-flex; align-items: center; gap: 4px; margin: 8px 0 0 14px; padding: 6px 12px 6px 8px; border-radius: 999px; border: 1px solid rgba(43,36,32,.15); background: #fffcf7; color: #2b2420; font: 600 14px Figtree, system-ui, sans-serif; text-decoration: none; }',
    '.gnBack svg { width: 14px; height: 14px; }'
  ].join('\n');
  (document.head || root).appendChild(css);

  // ── Haptics: the games already call navigator.vibrate(); iPhones' web views don't have it ──
  navigator.vibrate = function (pattern) {
    var ms = Array.isArray(pattern) ? pattern[0] : pattern;
    call(function () { return Haptics.impact({ style: ms && ms > 40 ? 'MEDIUM' : 'LIGHT' }); });
    return true;
  };

  // ── Native share sheet ──
  GN.share = function (opts) {
    return Share.share({ title: opts.title || 'Game Night', text: opts.text || '', url: opts.url || undefined, dialogTitle: opts.title || 'Share' })
      .then(function () { return true; }).catch(function () { return false; });
  };
  // Every "Copy link" in the games copies a URL. In the app, open the share sheet (which also has Copy).
  if (navigator.clipboard) {
    var copy = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = function (text) {
      if (/^https?:\/\//.test(String(text).trim())) return GN.share({ url: String(text).trim(), text: 'Join my game night' }).then(function () {});
      return copy(text);
    };
  }

  // ── Keep the screen on while the app is open (phones sit on the table between turns) ──
  call(function () { return KeepAwake.keepAwake(); });

  // ── Links ──
  var MENU = '/app/';
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    // The website's Game Night menu lives on GitHub Pages; the app has its own copy
    if (u.hostname === 'mburleson33.github.io') { e.preventDefault(); location.href = MENU; return; }
    // TV mode is for another screen: share the link instead of opening it on this phone
    if (u.hostname === location.hostname && /tv\.html$/.test(u.pathname)) { e.preventDefault(); GN.share({ url: u.href, text: 'Open this on the TV or laptop' }); return; }
    // Anything off-site opens in an in-app browser
    if (u.hostname !== location.hostname && /^https?:$/.test(u.protocol)) { e.preventDefault(); call(function () { return Browser.open({ url: u.href }); }); }
  }, true);

  function addBack() {
    if (isMenu || isTV || document.querySelector('.gnBack')) return;
    if (document.querySelector('a[href*="mburleson33.github.io/games"]')) return;   // page already links to the menu
    var a = document.createElement('a');
    a.className = 'gnBack'; a.href = MENU;
    a.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M9 2L4 7l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Games';
    document.body.insertBefore(a, document.body.firstChild);
  }
  if (document.body) addBack(); else document.addEventListener('DOMContentLoaded', addBack);

  // ── Invite links (https://thankful-ebon.vercel.app/...) open the app: go to that page ──
  call(function () {
    return App.addListener('appUrlOpen', function (ev) {
      try {
        var u = new URL(ev.url);
        if (u.host !== location.host || /^\/api\//.test(u.pathname)) return;
        if (u.href !== location.href) location.href = u.href;
      } catch (e) {}
    });
  });

  // ── Android back button: go back a page, or close the app from the menu ──
  call(function () {
    return App.addListener('backButton', function (ev) {
      if (document.querySelector('.scrim.open, .iscrim.open, .pscrim.open')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return; }
      if (isMenu) App.exitApp();
      else if (ev.canGoBack) history.back();
      else location.href = MENU;
    });
  });
})();
