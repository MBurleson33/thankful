// Party mode: join once with one code, and the host switches games while everyone stays connected.
// Each game's room reuses the party code, so phones jump straight in. Upstash Redis via REST (plain fetch).
// The party also keeps the night's standings: when the host moves on from a game, each player's place in
// that game earns party points (1st 5, 2nd 3, 3rd 2, everyone else who played 1). The host can line up
// games in a queue, and finishing the night shows an MVP podium on every phone and the TV.
// Env: KV_REST_API_URL + KV_REST_API_TOKEN (Vercel Storage) or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 24;
const P = "party:";
const CODE_RE = /^[A-Z]{4}$/;
const GAMES = ["chameleon", "thankful", "gobble", "scribble", "trivia", "insidejob", "elephant", "naughty", "dice", "higher", "timeline", "verse", "whoami"];
// game room keys that a new party code must not collide with
const { GIFTS } = require("./_elephant-gifts.js");
const AVATARS = ["🦊","🐻","🐼","🐨","🐯","🦁","🐸","🐵","🦉","🐧","🐢","🐙","🦄","🐝","🐶","🐱"];
const COLORS = 8;
const PLACE_PTS = [5, 3, 2];
const GAME_ROOM_KEYS = code => ["chameleon:room:" + code, "thankful:room:" + code, "gobble:room:" + code, "scribble:room:" + code, "trivia:room:" + code, "insidejob:room:" + code, "elephant:room:" + code, "naughty:room:" + code, "dice:room:" + code, "higher:room:" + code, "timeline:room:" + code, "verse:room:" + code, "whoami:room:" + code];

async function redis(cmds) {
  const r = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  const out = await r.json();
  return out.map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
const K = code => ({ room: P + "room:" + code, players: P + "players:" + code, hb: P + "hb:" + code });
const HB_SECS = 25;   // the host's phone checks in at least this often while it's awake
const pairs = arr => { const o = {}; for (let i = 0; i < (arr || []).length; i += 2) o[arr[i]] = arr[i + 1]; return o; };
const { clean: filterWords } = require("./_filter.js");
const cleanName = n => filterWords(String(n || "").replace(/\s+/g, " ").trim().slice(0, 20));
const cleanId = s => String(s || "").replace(/[^a-z0-9]/gi, "").slice(0, 24);

async function load(code) {
  const k = K(code);
  const [room, players, hb] = await redis([["GET", k.room], ["HGETALL", k.players], ["EXISTS", k.hb]]);
  if (!room) return null;
  const pl = [];
  for (const [id, v] of Object.entries(pairs(players))) { try { const j = JSON.parse(v); pl.push({ id, name: j.name, t: j.t, av: j.av || null, tm: Number.isInteger(j.tm) ? j.tm : null }); } catch (e) {} }
  pl.sort((a, b) => a.t - b.t);
  const r = JSON.parse(room);
  r.totals = r.totals || {}; r.queue = r.queue || []; r.history = r.history || [];
  r.teams = r.teams || 0; r.kids = !!r.kids;
  return { hostAway: !hb, room: r, players: pl.map((p, i) => ({ id: p.id, name: p.name, av: p.av || { e: AVATARS[i % AVATARS.length], c: i % COLORS },
    tm: r.teams ? (p.tm !== null && p.tm < r.teams ? p.tm : i % r.teams) : null })) };
}
const cleanAv = a => (a && AVATARS.includes(a.e) ? { e: a.e, c: Math.max(0, Math.min(COLORS - 1, a.c | 0)) } : null);

// Final scores of the game the party is leaving, as [{id, score}] (null if nobody scored)
async function gameScores(game, code) {
  const [raw, praw] = await redis([["GET", `${game}:room:${code}`], ["HGETALL", `${game}:players:${code}`]]);
  if (!raw) return null;
  let room; try { room = JSON.parse(raw); } catch (e) { return null; }
  let rows = [];
  if (game === "elephant") {
    const ids = Object.keys(pairs(praw));
    if (!room.shelf || !Object.keys(room.shelf).length) return null;
    rows = ids.map(id => ({ id, score: ((room.coins && id in room.coins) ? room.coins[id] : 100)
      + (room.shelf[id] || []).reduce((t, gi) => t + ((GIFTS[(room.gifts[gi] || {}).i] || [])[1] || 0), 0) }));
  } else if (room.scores && typeof room.scores === "object") {
    rows = Object.entries(room.scores).map(([id, score]) => ({ id, score: +score || 0 }));
  }
  if (!rows.some(r => r.score > 0)) return null;
  return { rows, key: `${game}:${room.game || 0}:${room.round || 0}:${room.qi || 0}` };
}
// Add the leaving game's places to the party standings (once per finished game)
async function tally(room, code) {
  const g = room.game;
  if (!g) return;
  const res = await gameScores(g, code).catch(() => null);
  if (!res || room.tallied && room.tallied.includes(res.key)) return;
  const sorted = res.rows.slice().sort((a, b) => b.score - a.score);
  const top = [];
  let place = 0;
  sorted.forEach((r, i) => {
    if (i > 0 && r.score < sorted[i - 1].score) place = i;   // ties share a place
    const pts = PLACE_PTS[place] || 1;
    room.totals[r.id] = (room.totals[r.id] || 0) + pts;
    if (place === 0) top.push(r.id);
  });
  room.tallied = [...(room.tallied || []), res.key].slice(-40);
  room.history = [...room.history, { game: g, top }].slice(-20);
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (status, body) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ ...body, now: Date.now() })); };
  if (!URL_ || !TOKEN) return send(500, { error: "The game server isn't set up yet (no database connected)." });
  try {
    if (req.method === "GET") {
      const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
      const code = String(q.code || "").toUpperCase();
      if (!CODE_RE.test(code)) return send(400, { error: "That code doesn't look right." });
      const st = await load(code);
      if (!st) return send(404, { error: "No party with that code. Check it and try again." });
      // the host's phone keeps a heartbeat so guests can take over if it goes quiet
      if (q.pid && cleanId(q.pid) === st.room.hostId) { await redis([["SET", K(code).hb, "1", "EX", HB_SECS]]); st.hostAway = false; }
      return send(200, st);
    }
    if (req.method !== "POST") return send(405, { error: "Method not allowed" });
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    if (!body || typeof body !== "object") {
      const raw = await new Promise(r => { let d = ""; req.on("data", c => d += c); req.on("end", () => r(d)); });
      try { body = JSON.parse(raw || "{}"); } catch (e) { body = {}; }
    }
    const action = body.action, pid = cleanId(body.pid);
    if (!pid) return send(400, { error: "Missing player id." });

    if (action === "create") {
      const name = cleanName(body.name);
      if (!name) return send(400, { error: "Add your name first." });
      const L = "ABCDEFGHJKLMNPQRSTUVWXYZ";
      for (let tries = 0; tries < 10; tries++) {
        let code = ""; for (let i = 0; i < 4; i++) code += L[Math.floor(Math.random() * L.length)];
        const taken = await redis(GAME_ROOM_KEYS(code).map(key => ["EXISTS", key]));
        if (taken.some(Boolean)) continue;
        const k = K(code);
        const room = { code, hostId: pid, game: "", switchedAt: Date.now(), totals: {}, queue: [], history: [], done: false };
        const [ok] = await redis([["SET", k.room, JSON.stringify(room), "NX", "EX", TTL]]);
        if (ok !== "OK") continue;
        await redis([["HSET", k.players, pid, JSON.stringify({ name, t: Date.now(), av: cleanAv(body.av) })], ["EXPIRE", k.players, TTL]]);
        return send(200, await load(code));
      }
      return send(500, { error: "Couldn't make a party code. Try again." });
    }

    const code = String(body.code || "").toUpperCase();
    if (!CODE_RE.test(code)) return send(400, { error: "That code doesn't look right." });
    const st = await load(code);
    if (!st) return send(404, { error: "No party with that code. Check it and try again." });
    const k = K(code), room = st.room;
    if (pid === room.hostId) await redis([["SET", k.hb, "1", "EX", HB_SECS]]);

    if (action === "join") {
      const name = cleanName(body.name);
      if (!name) return send(400, { error: "Add your name first." });
      const taken = st.players.find(p => p.id !== pid && p.name.toLowerCase() === name.toLowerCase());
      if (taken) return send(409, { error: `Someone named ${taken.name} is already in. Add a last initial.` });
      const [old] = await redis([["HGET", k.players, pid]]);
      let t = Date.now(), av = cleanAv(body.av), tm = null; try { if (old) { const o = JSON.parse(old); t = o.t || t; av = av || o.av || null; tm = Number.isInteger(o.tm) ? o.tm : null; } } catch (e) {}
      if (room.teams && tm === null) {   // latecomers join the smallest team
        const sizes = Array.from({ length: room.teams }, (_, i) => st.players.filter(p => p.id !== pid && p.tm === i).length);
        tm = sizes.indexOf(Math.min(...sizes));
      }
      await redis([["HSET", k.players, pid, JSON.stringify({ name, t, av, tm })], ["EXPIRE", k.players, TTL], ["EXPIRE", k.room, TTL]]);
    } else if (action === "team") {
      // a player moves to another team
      const tm = body.tm | 0;
      if (!room.teams || tm < 0 || tm >= room.teams) return send(400, { error: "Pick a team." });
      const [old] = await redis([["HGET", k.players, pid]]);
      let o = {}; try { o = JSON.parse(old) || {}; } catch (e) {}
      if (!o.name) return send(400, { error: "Join the party first." });
      await redis([["HSET", k.players, pid, JSON.stringify({ ...o, tm })]]);
    } else if (action === "takeover") {
      // the host's phone went quiet (asleep, dead battery, left): a guest can become the host,
      // of the party and of the game that's being played
      if (!st.players.some(p => p.id === pid)) return send(403, { error: "Join the party first." });
      if (!st.hostAway) return send(409, { error: "The host is still here." });
      room.hostId = pid;
      const cmds = [["SET", k.room, JSON.stringify(room), "EX", TTL], ["SET", k.hb, "1", "EX", HB_SECS]];
      if (room.game) {
        const [graw] = await redis([["GET", `${room.game}:room:${code}`]]);
        try { if (graw) { const g = JSON.parse(graw); g.hostId = pid; cmds.push(["SET", `${room.game}:room:${code}`, JSON.stringify(g), "EX", TTL]); } } catch (e) {}
      }
      await redis(cmds);
    } else if (action === "avatar") {
      const me = st.players.find(p => p.id === pid);
      const av = cleanAv(body.av);
      if (!me || !av) return send(400, { error: "Pick an avatar." });
      const [old] = await redis([["HGET", k.players, pid]]);
      let o = {}; try { o = JSON.parse(old) || {}; } catch (e) {}
      await redis([["HSET", k.players, pid, JSON.stringify({ ...o, name: me.name, av })]]);
    } else if (action === "leave") {
      if (pid !== room.hostId) await redis([["HDEL", k.players, pid]]);
    } else if (action === "end") {
      // host ends the game night: everyone's phone sees the party is gone and returns to the start screen
      if (pid !== room.hostId) return send(403, { error: "Only the host can end the party." });
      await redis([["DEL", k.room, k.players]]);
      return send(200, { ended: true });
    } else {
      if (pid !== room.hostId) return send(403, { error: "Only the host can do that." });
      const save = () => redis([["SET", k.room, JSON.stringify(room), "EX", TTL], ["EXPIRE", k.players, TTL]]);
      if (action === "game") {
        // body.next: play the first game in the queue
        const g = body.next ? (room.queue[0] || "") : String(body.game || "");
        if (g && !GAMES.includes(g)) return send(400, { error: "Unknown game." });
        await tally(room, code);
        if (g && room.queue[0] === g) room.queue = room.queue.slice(1);
        room.game = g; room.switchedAt = Date.now(); room.done = false;
        await save();
      } else if (action === "queue") {
        room.queue = (Array.isArray(body.queue) ? body.queue : []).filter(g => GAMES.includes(g)).slice(0, 8);
        await save();
      } else if (action === "finish") {
        // end of the night: count the last game and show the podium everywhere
        await tally(room, code);
        room.game = ""; room.done = true; room.switchedAt = Date.now();
        await save();
      } else if (action === "more") {
        // back to the lobby from the podium; standings carry on
        room.done = false; await save();
      } else if (action === "kids") {
        room.kids = !!body.on; await save();
      } else if (action === "teams") {
        // split everyone into 2-4 even teams in join order (0 turns teams off)
        const n = +body.n;
        if (![0, 2, 3, 4].includes(n)) return send(400, { error: "Pick 2, 3 or 4 teams." });
        room.teams = n; await save();
        if (n) {
          const raw = await redis([["HGETALL", k.players]]);
          const cmds = [];
          st.players.forEach((p, i) => { let o = {}; try { o = JSON.parse(pairs(raw[0])[p.id]) || {}; } catch (e) {} cmds.push(["HSET", k.players, p.id, JSON.stringify({ ...o, tm: i % n })]); });
          if (cmds.length) await redis(cmds);
        }
      } else if (action === "reset") {
        room.totals = {}; room.history = []; room.tallied = []; room.done = false; await save();
      } else if (action === "kick") {
        const who = cleanId(body.who);
        if (who && who !== room.hostId) await redis([["HDEL", k.players, who]]);
      } else {
        return send(400, { error: "Unknown action." });
      }
    }
    return send(200, await load(code));
  } catch (e) {
    return send(500, { error: "The game server had a problem. Try again in a moment." });
  }
};
