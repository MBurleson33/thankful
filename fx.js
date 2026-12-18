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
  var openSafety = null;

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
    ".fxTray .fxFlag{background:rgba(255,255,255,.04);font-size:0;display:grid;place-items:center;margin-left:4px;border-left:1px solid rgba(255,255,255,.15);border-radius:0 50% 50% 0}",
    ".fxTray .fxFlag svg{width:20px;height:20px}",
    ".fxSafe{position:fixed;inset:0;z-index:60;display:none;align-items:flex-end;justify-content:center;background:rgba(8,4,30,.6)}",
    ".fxSafe.open{display:flex}",
    ".fxSafe .sh{width:min(560px,100%);max-height:86vh;overflow:auto;background:linear-gradient(180deg,#fff,#efeaff);color:#1d1446;border:3px solid #140b45;border-bottom:0;border-radius:24px 24px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom));font:16px/1.4 Nunito,system-ui,sans-serif;animation:fxSheet .25s ease-out}",
    "@keyframes fxSheet{from{transform:translateY(40px);opacity:0}}",
    ".fxSafe h3{margin:0 0 4px;font:400 26px/1.1 'Lilita One',system-ui,sans-serif;letter-spacing:.01em}",
    ".fxSafe p{margin:0 0 14px;color:#5a5285;font-size:15px}",
    ".fxSafe .pl{display:flex;align-items:center;gap:8px;padding:10px 0;border-top:1px solid rgba(20,11,69,.12)}",
    ".fxSafe .pl b{flex:1;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".fxSafe .pl small{color:#8a83ad;font-weight:600}",
    ".fxSafe button{font:800 15px Nunito,system-ui,sans-serif;border-radius:12px;border:2px solid #140b45;padding:9px 13px;cursor:pointer;background:#fff;color:#1d1446}",
    ".fxSafe button.pri{background:linear-gradient(180deg,#ffe066,#ffb21e);color:#3b1d00;box-shadow:0 3px 0 #140b45}",
    ".fxSafe button.bad{background:#d6284f;color:#fff}",
    ".fxSafe .row{display:flex;gap:8px;margin-top:14px}",
    ".fxSafe .row button{flex:1;padding:12px}",
    ".fxSafe .why{display:grid;gap:8px}",
    ".fxSafe .why button{text-align:left;font-weight:700}",
    ".fxSafe .why button[aria-pressed=true]{background:#1f63d1;color:#fff}",
    ".fxSafe textarea,.fxSafe input{width:100%;box-sizing:border-box;font:16px Nunito,system-ui,sans-serif;border:2px solid rgba(20,11,69,.2);border-radius:12px;padding:10px 12px;margin-top:10px;color:#1d1446;background:#fff}",
    ".fxSafe .note{margin-top:12px;font-size:14px;color:#5a5285}",
    ".fxSafe .err{color:#c0183d;font-weight:700;margin-top:8px}",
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
    tray.innerHTML = EMO.map(function (e) { return '<button type="button" aria-label="Send ' + e + '">' + e + "</button>"; }).join("")
      + '<button type="button" class="fxFlag" aria-label="Report or block a player"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg></button>';
    document.body.appendChild(tray);
    var last = 0;
    tray.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.classList.contains("fxFlag")) { if (openSafety) openSafety(); return; }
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
    safety();
  }

  // ---------- Report or block a player (phones) ----------
  // Report: sends the room code, game, both names, a reason and optional details to /api/report.
  // Block: hides that player's name everywhere on this phone ("Blocked player"); the host's block
  // also removes them from the game and the party.
  function safety() {
    var API = { thankful: "/api/room", party: "/api/party" };
    var apiOf = function () { return API[game] || "/api/" + game; };
    var BKEY = "gn-blocked-v1";
    var blocked = function () { try { return JSON.parse(localStorage.getItem(BKEY) || "[]"); } catch (e) { return []; } };
    var me = function () {
      if (window.PARTY && window.PARTY.pid) return { pid: window.PARTY.pid, name: window.PARTY.name || "" };
      var k = game === "party" ? "party-v1" : game + "-online-v1";
      try { var o = JSON.parse(localStorage.getItem(k) || "{}"); return { pid: o.pid || "", name: o.name || "" }; } catch (e) { return { pid: "", name: "" }; }
    };
    var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
    var post = function (url, body) { return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong."); return j; }); }); };
    // pull the player list and host out of whichever shape this game's API returns
    var findPlayers = function (j) {
      var out = [], host = "";
      (function walk(o, depth) {
        if (!o || typeof o !== "object" || depth > 3) return;
        if (!host && typeof o.hostId === "string") host = o.hostId;
        var pl = o.players;
        if (Array.isArray(pl) && pl.length && typeof pl[0] === "object" && "name" in pl[0]) { if (!out.length) out = pl.map(function (p) { return { id: p.id || p.pid || "", name: p.name }; }); }
        else if (pl && !Array.isArray(pl) && typeof pl === "object" && !out.length) { out = Object.keys(pl).map(function (k) { var v = pl[k]; if (typeof v === "string") { try { v = JSON.parse(v); } catch (e) { v = { name: v }; } } return { id: k, name: (v && v.name) || "" }; }).filter(function (p) { return p.name; }); }
        Object.keys(o).forEach(function (k) { if (k !== "players" && o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) walk(o[k], depth + 1); });
      })(j, 0);
      return { players: out, host: host };
    };

    var wrap = document.createElement("div");
    wrap.className = "fxSafe"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", "Report or block a player");
    wrap.innerHTML = '<div class="sh" id="fxSafeSh"></div>';
    document.body.appendChild(wrap);
    var sh = wrap.firstChild;
    var close = function () { wrap.classList.remove("open"); };
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });

    var state = { players: [], host: "" };
    var list = function () {
      var m = me(), bl = blocked(), c = codeNow();
      var others = state.players.filter(function (p) { return p.id !== m.pid; });
      sh.innerHTML = '<h3>Report or block</h3><p>Report a player if their name, answers or drawings are offensive. Block hides their name on your phone' + (state.host === m.pid ? ", and removes them from the game." : ".") + "</p>"
        + (others.length ? others.map(function (p) {
            var isB = bl.some(function (b) { return b.code === c && b.name === p.name; });
            return '<div class="pl"><b>' + esc(p.name) + (isB ? " <small>Blocked</small>" : "") + '</b><button type="button" data-r="' + esc(p.id) + '">Report</button>'
              + (isB ? '<button type="button" data-u="' + esc(p.name) + '">Unblock</button>' : '<button type="button" class="bad" data-b="' + esc(p.id) + '">Block</button>') + "</div>";
          }).join("") : '<div class="pl"><b>No other players yet</b></div>')
        + '<div class="row"><button type="button" data-o="1">Report something else</button></div>'
        + '<div class="row"><button type="button" class="pri" data-x="1">Done</button></div>';
    };
    var who = function (id) { return state.players.filter(function (p) { return p.id === id; })[0] || { id: "", name: "" }; };
    var reportForm = function (p) {
      var reason = "";
      sh.innerHTML = "<h3>Report " + esc(p.name || "a problem") + "</h3><p>What's wrong? Reports are reviewed within 24 hours.</p>"
        + (p.name ? "" : '<input id="fxWho" maxlength="20" placeholder="Player\'s name (optional)">')
        + '<div class="why">' + [["name", "Offensive name"], ["content", "Offensive answer or drawing"], ["harass", "Bullying or harassment"], ["other", "Something else"]].map(function (r) { return '<button type="button" aria-pressed="false" data-why="' + r[0] + '">' + r[1] + "</button>"; }).join("") + "</div>"
        + '<textarea id="fxDetail" rows="3" maxlength="400" placeholder="Anything else we should know? (optional)"></textarea>'
        + '<div class="err" id="fxErr" hidden></div>'
        + '<div class="row"><button type="button" data-back="1">Back</button><button type="button" class="pri" id="fxSend" disabled>Send report</button></div>';
      sh.querySelectorAll("[data-why]").forEach(function (b) { b.onclick = function () { reason = b.dataset.why; sh.querySelectorAll("[data-why]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); sh.querySelector("#fxSend").disabled = false; }; });
      sh.querySelector("#fxSend").onclick = function () {
        var m = me(), btn = this; btn.disabled = true; btn.textContent = "Sending…";
        var whoName = p.name || ((sh.querySelector("#fxWho") || {}).value || "");
        post("/api/report", { game: game, code: codeNow(), pid: m.pid, byName: m.name, who: p.id, whoName: whoName, reason: reason, detail: sh.querySelector("#fxDetail").value })
          .then(function () {
            sh.innerHTML = "<h3>Thanks for telling us</h3><p>Your report was sent. We review reports within 24 hours." + (p.id ? " You can also block " + esc(p.name) + " so you don't see their name." : "") + "</p>"
              + '<div class="row">' + (p.id ? '<button type="button" class="bad" data-b="' + esc(p.id) + '">Block ' + esc(p.name) + "</button>" : "") + '<button type="button" class="pri" data-x="1">Done</button></div>';
          })
          .catch(function (e) { var er = sh.querySelector("#fxErr"); er.hidden = false; er.textContent = e.message; btn.disabled = false; btn.textContent = "Send report"; });
      };
    };
    var blockConfirm = function (p) {
      var host = state.host === me().pid;
      sh.innerHTML = "<h3>Block " + esc(p.name) + "?</h3><p>Their name shows as \u201cBlocked player\u201d on your phone for the rest of this game" + (host ? ", and they're removed from the game." : ". Only you see this; they aren't told. The host can remove them from the game.") + "</p>"
        + '<div class="err" id="fxErr" hidden></div>'
        + '<div class="row"><button type="button" data-back="1">Cancel</button><button type="button" class="bad" id="fxDoBlock">Block</button></div>';
      sh.querySelector("#fxDoBlock").onclick = function () {
        var c = codeNow(), m = me();
        var bl = blocked().filter(function (b) { return Date.now() - b.t < 86400000; });
        bl.push({ code: c, id: p.id, name: p.name, t: Date.now() });
        try { localStorage.setItem(BKEY, JSON.stringify(bl)); } catch (e) {}
        mask();
        var jobs = [];
        if (host) {
          jobs.push(post(apiOf(), { action: "kick", pid: m.pid, code: c, who: p.id }).catch(function () {}));
          if (game !== "party" && window.PARTY && window.PARTY.host) jobs.push(post("/api/party", { action: "kick", pid: m.pid, code: c, who: p.id }).catch(function () {}));
        }
        Promise.all(jobs).then(function () { refresh().then(list); });
      };
    };
    sh.addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t) return;
      if (t.dataset.x) return close();
      if (t.dataset.back) return list();
      if (t.dataset.o) return reportForm({ id: "", name: "" });
      if (t.dataset.r !== undefined) return reportForm(who(t.dataset.r));
      if (t.dataset.b !== undefined) return blockConfirm(who(t.dataset.b));
      if (t.dataset.u !== undefined) { var c = codeNow(); try { localStorage.setItem(BKEY, JSON.stringify(blocked().filter(function (b) { return !(b.code === c && b.name === t.dataset.u); }))); } catch (x) {} unmask(t.dataset.u); list(); }
    });
    var refresh = function () {
      var c = codeNow(), m = me(); if (!c) return Promise.resolve();
      return fetch(apiOf() + "?code=" + c + "&pid=" + encodeURIComponent(m.pid), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { state = findPlayers(j); }).catch(function () {});
    };
    openSafety = function () {
      sh.innerHTML = "<h3>Report or block</h3><p>Loading the players…</p>";
      wrap.classList.add("open");
      refresh().then(list);
    };

    // hide blocked names on this phone
    var BL = "Blocked player";
    var names = function () { var c = codeNow(); return blocked().filter(function (b) { return b.code === c && b.name; }).map(function (b) { return b.name; }); };
    var reOf = function (n) { return new RegExp("(^|[^\\w])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\w])", "g"); };
    var orig = new WeakMap();
    function mask() {
      var ns = names(); if (!ns.length) return;
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { return n.parentNode && n.parentNode.closest && n.parentNode.closest(".fxSafe,script,style,textarea,input") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
      var n, todo = [];
      while ((n = w.nextNode())) todo.push(n);
      todo.forEach(function (t) {
        var v = t.nodeValue, nv = v;
        ns.forEach(function (name) { nv = nv.replace(reOf(name), function (m, pre) { return pre + BL; }); });
        if (nv !== v) { if (!orig.has(t)) orig.set(t, v); t.nodeValue = nv; }
      });
    }
    function unmask() { location.reload(); }
    var mt = 0;
    new MutationObserver(function () { clearTimeout(mt); mt = setTimeout(mask, 60); }).observe(document.body, { childList: true, subtree: true, characterData: true });
    mask();
  }
})();
