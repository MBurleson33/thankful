// fx.js: the "feel" layer, loaded on every game page (phones and TV).
// - TV: synthesized sound effects (no audio files) for new rounds, the last 5 seconds, reveals and winners,
//   with a sound button in the corner (browsers only allow sound after a tap, so the button asks for one).
// - TV: emoji reactions sent from phones float up the screen.
// - Phones: a reaction tray during games, and haptic patterns for right and wrong answers.
// - Everywhere: leaderboard rows slide to their new places when the order changes.
// It reads each page's existing views and elements, so the games themselves don't need to know about it.
(function () {
  "use strict";
  var isTV = document.body.classList.contains("tv");
  var seg = (location.pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
  var game = (!seg || seg === "index.html" || seg === "tv.html") ? "thankful" : seg;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var OKEYS = { chameleon: 1, thankful: 1, gobble: 1, scribble: 1, trivia: 1, insidejob: 1, elephant: 1, naughty: 1, dice: 1, higher: 1, timeline: 1, verse: 1, whoami: 1, party: 1 };
  if (!OKEYS[game]) return;

  var css = document.createElement("style");
  css.textContent = [
    ".fxSnd{position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:8px;border:2px solid #140b45;border-radius:999px;padding:10px 16px;background:linear-gradient(180deg,#4b3bc4,#35279a);color:#fff;font:800 16px Nunito,system-ui,sans-serif;cursor:pointer;box-shadow:0 3px 0 #140b45}",
    ".fxSnd.ask{background:linear-gradient(180deg,#ffe066,#ffb21e);color:#3b1d00;animation:fxPulse 1.6s infinite}",
    "@keyframes fxPulse{50%{transform:translateX(-50%) scale(1.06)}}",
    ".fxR{position:fixed;bottom:-60px;z-index:45;font-size:clamp(40px,4.5vw,84px);pointer-events:none;will-change:transform;animation:fxUp 3.2s cubic-bezier(.2,.6,.3,1) forwards;filter:drop-shadow(0 6px 8px rgba(0,0,0,.35))}",
    ".fxR small{display:block;text-align:center;font:800 clamp(12px,1vw,18px) Nunito,system-ui,sans-serif;color:#fff;text-shadow:0 2px 0 #140b45;margin-top:-6px}",
    "@keyframes fxUp{0%{transform:translateY(0) scale(.6);opacity:0}12%{opacity:1;transform:translateY(-12vh) scale(1.1)}100%{transform:translateY(-85vh) translateX(var(--dx,0)) scale(1);opacity:0}}",
    ".fxTray{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:35;display:flex;gap:6px;padding:6px;border-radius:999px;background:rgba(20,11,69,.82);border:2px solid #140b45;box-shadow:0 4px 14px rgba(0,0,0,.35)}",
    ".fxTray button{width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.1);font-size:24px;cursor:pointer;transition:transform .12s}",
    ".fxTray button:active{transform:scale(1.25)}",
    ".fxTray button:disabled{opacity:.4}",
    ".fxTray[hidden]{display:none}",
    "body.fxHasTray{padding-bottom:84px !important}",
    "body.fxHasTray .rulesFab{bottom:84px !important}"
  ].join("\n");
  document.head.appendChild(css);

  // ---------------------------------------------------------------- sound (TV only)
  var ctx = null, muted = false;
  try { muted = localStorage.getItem("gn-sound") === "off"; } catch (e) {}
  function ac() {
    if (!ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    return ctx;
  }
  function tone(f, t0, dur, type, vol, slideTo) {
    var c = ac(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, c.currentTime + t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + t0 + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, c.currentTime + t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    o.connect(g).connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
  }
  function noise(t0, dur, vol) {
    var c = ac(); if (!c) return;
    var n = c.sampleRate * dur, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    f.type = "bandpass"; f.frequency.value = 900;
    s.buffer = b; g.gain.value = vol || 0.25; s.connect(f).connect(g).connect(c.destination); s.start(c.currentTime + t0);
  }
  var SOUNDS = {
    go: function () { tone(330, 0, .14, "triangle", .16, 660); tone(660, .12, .2, "triangle", .14, 990); },
    tick: function () { tone(1250, 0, .06, "square", .06); },
    buzz: function () { tone(160, 0, .45, "sawtooth", .12, 110); },
    reveal: function () { for (var i = 0; i < 10; i++) noise(i * .055, .05, .12 + i * .012); tone(523, .6, .35, "triangle", .2); tone(784, .6, .45, "triangle", .14); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * .14, .3, "triangle", .2); }); tone(1047, .6, .9, "triangle", .2); tone(1319, .6, .9, "sine", .1); },
    pop: function () { tone(880, 0, .08, "sine", .1, 1400); }
  };
  var GN = window.GNSound = {
    play: function (n) { if (!isTV || muted || !SOUNDS[n]) return; var c = ac(); if (!c || c.state !== "running") return; try { SOUNDS[n](); } catch (e) {} }
  };

  if (isTV) {
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "fxSnd";
    document.body.appendChild(btn);
    var paintBtn = function () {
      var c = ctx, running = c && c.state === "running";
      btn.classList.toggle("ask", !muted && !running);
      btn.textContent = muted ? "🔇 Sound off" : (running ? "🔊 Sound on" : "🔊 Tap for sound");
      btn.setAttribute("aria-label", muted ? "Turn sound on" : (running ? "Turn sound off" : "Turn on sound"));
    };
    btn.onclick = function () {
      var c = ac();
      if (muted || !c || c.state !== "running") { muted = false; if (c) c.resume().then(paintBtn); GN.play("pop"); }
      else muted = true;
      try { localStorage.setItem("gn-sound", muted ? "off" : "on"); } catch (e) {}
      paintBtn();
    };
    // any tap or key on the TV page counts as permission
    var unlock = function () { if (!muted) { var c = ac(); if (c && c.state !== "running") c.resume().then(paintBtn); } };
    document.addEventListener("pointerdown", unlock, true); document.addEventListener("keydown", unlock, true);
    try { ac(); } catch (e) {}
    setTimeout(paintBtn, 300);

    // sounds for the page's own views
    var START = ["vQ", "vBid", "vAnswer", "vPlay", "vCollect"], REVEAL = ["vAns", "vRev", "vResults", "vReveal", "vScore"], END = ["vFinal", "vDone"];
    var lastView = "";
    var watchViews = function () {
      var vis = Array.prototype.filter.call(document.querySelectorAll("main[id^=v],section[id^=v]"), function (el) { return !el.classList.contains("hidden"); })[0];
      var id = vis ? vis.id : "";
      if (id === lastView) return;
      var prev = lastView; lastView = id;
      if (!prev) return;   // don't play on first load
      if (START.indexOf(id) >= 0) GN.play("go");
      else if (REVEAL.indexOf(id) >= 0) GN.play("reveal");
      else if (END.indexOf(id) >= 0) { GN.play("win"); var b = document.querySelector("#" + id + " .board,#" + id + " .podium,#" + id); if (window.leafBurst && b) setTimeout(function () { leafBurst(b, 50); }, 400); }
    };
    new MutationObserver(watchViews).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
    // the last five seconds tick, and time's up buzzes
    var lastN = {};
    setInterval(function () {
      ["qLeft", "bLeft"].forEach(function (id) {
        var el = document.getElementById(id); if (!el || !el.offsetParent) return;
        var n = parseInt(el.textContent, 10); if (isNaN(n) || n === lastN[id]) return;
        if (lastN[id] !== undefined) { if (n <= 5 && n > 0) GN.play("tick"); else if (n === 0) GN.play("buzz"); }
        lastN[id] = n;
      });
    }, 200);
  }

  // ---------------------------------------------------------------- haptics (phones)
  if (!isTV) {
    var buzz = function (p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
    var lastRes = "";
    new MutationObserver(function () {
      var r = document.querySelector(".res:not(.hidden)");
      var cls = r && r.offsetParent ? r.className : "";
      if (cls === lastRes) return; lastRes = cls;
      if (/\bok\b/.test(cls)) buzz([18, 50, 18]); else if (/\bno\b/.test(cls)) buzz(140);
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  // ---------------------------------------------------------------- leaderboards slide into their new order
  var tops = new WeakMap();
  var keyOf = function (row) { return (row.querySelector(".nm,.n,.name") || row).textContent.replace(/[\d,+.\s]|\(you\)/g, ""); };
  var lists = new WeakSet();
  function watchList(list) {
    if (lists.has(list)) return; lists.add(list);
    var snap = function () { var m = {}; Array.prototype.forEach.call(list.children, function (r) { m[keyOf(r)] = r.getBoundingClientRect().top; }); tops.set(list, m); };
    snap();
    new MutationObserver(function () {
      var old = tops.get(list) || {}, had = Object.keys(old).length;
      Array.prototype.forEach.call(list.children, function (r) {
        var k = keyOf(r), now = r.getBoundingClientRect().top;
        if (reduce || !had || !(k in old)) return;
        var dy = old[k] - now;
        if (Math.abs(dy) < 4) return;
        r.animate([{ transform: "translateY(" + dy + "px)" }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" });
        if (dy > 0) r.animate([{ background: "rgba(255,201,60,.35)" }, { background: "transparent" }], { duration: 1400 });
      });
      snap();
    }).observe(list, { childList: true });
  }
  var findLists = function () { document.querySelectorAll(".board ul,.board ol,ul.board,ol.board,#aBoard,#fBoard,.stand").forEach(watchList); };
  findLists(); setInterval(findLists, 1500);

  // ---------------------------------------------------------------- reactions
  var EMO = ["😂", "🔥", "😱", "👏", "🙏", "🤯"];
  var codeNow = function () {
    if (window.PARTY && window.PARTY.code) return window.PARTY.code;
    var q = new URLSearchParams(location.search).get("code");
    if (isTV) return q && /^[A-Za-z]{4}$/.test(q) ? q.toUpperCase() : "";
    try { var o = JSON.parse(localStorage.getItem(game + "-online-v1") || "{}"); if (/^[A-Z]{4}$/.test(o.code || "")) return o.code; } catch (e) {}
    try { var p = JSON.parse(localStorage.getItem("party-v1") || "{}"); if (game === "party" && /^[A-Z]{4}$/.test(p.code || "")) return p.code; } catch (e) {}
    return "";
  };
  if (isTV) {
    var since = Date.now(), seen = {};
    var float = function (r) {
      var el = document.createElement("div"); el.className = "fxR";
      el.style.left = (6 + Math.random() * 82) + "vw"; el.style.setProperty("--dx", (Math.random() * 16 - 8) + "vw");
      el.innerHTML = r.e + (r.n ? "<small></small>" : "");
      if (r.n) el.querySelector("small").textContent = r.n;
      document.body.appendChild(el); setTimeout(function () { el.remove(); }, 3400);
    };
    setInterval(function () {
      var c = codeNow(); if (!c || document.hidden) return;
      fetch("/api/react?code=" + c + "&since=" + since, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.list) return;
        j.list.forEach(function (r, i) { if (seen[r.id]) return; seen[r.id] = 1; since = Math.max(since, r.t); setTimeout(function () { float(r); if (i === 0) GN.play("pop"); }, i * 140); });
      }).catch(function () {});
    }, 2000);
  } else {
    var tray = document.createElement("div");
    tray.className = "fxTray"; tray.hidden = true; tray.setAttribute("role", "group"); tray.setAttribute("aria-label", "Send a reaction to the TV");
    tray.innerHTML = EMO.map(function (e) { return '<button type="button" aria-label="Send ' + e + '">' + e + "</button>"; }).join("");
    document.body.appendChild(tray);
    var last = 0;
    tray.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var now = Date.now(); if (now - last < 900) return; last = now;
      var c = codeNow(); if (!c) return;
      var name = (window.PARTY && window.PARTY.name) || (function () { try { return JSON.parse(localStorage.getItem(game + "-online-v1") || "{}").name || ""; } catch (x) { return ""; } })();
      b.animate([{ transform: "scale(1.5) translateY(-10px)" }, { transform: "none" }], { duration: 350 });
      try { navigator.vibrate && navigator.vibrate(8); } catch (x) {}
      fetch("/api/react", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: c, e: b.textContent, n: name }) }).catch(function () {});
    });
    // show the tray once this phone is in a game (not on the join screen)
    setInterval(function () {
      var start = document.getElementById("vStart");
      var inGame = !!codeNow() && !(start && !start.classList.contains("hidden"));
      if (tray.hidden === inGame) { tray.hidden = !inGame; document.body.classList.toggle("fxHasTray", inGame); }
    }, 1000);
  }
})();
