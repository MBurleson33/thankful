// Naughty or Nice room sync. Each round the host reveals a Christmas confession. Everyone secretly answers
// Naughty ("I've done it") or Nice ("Never"), and guesses how many people in the room said Naughty.
// An exact guess scores 3, off by one scores 1. Answers are anonymous: only the count is ever shown.
// Phases: lobby -> q (answer + guess) -> ans (reveal + scores) -> ... -> final.
// Upstash Redis via REST (plain fetch); rooms expire after a day.
// Env: KV_REST_API_URL + KV_REST_API_TOKEN (Vercel Storage) or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
const { PROMPTS } = require("./_naughty-prompts.js");
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 24;
const P = "naughty:";
const CODE_RE = /^[A-Z]{4}$/;
const COUNTS = [6, 8, 10, 12];
const EXACT = 3, CLOSE = 1;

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
const K = code => ({ room: P + "room:" + code, players: P + "players:" + code, answers: P + "answers:" + code, lock: P + "lock:" + code });
const pairs = arr => { const o = {}; for (let i = 0; i < (arr || []).length; i += 2) o[arr[i]] = arr[i + 1]; return o; };
const { clean: filterWords } = require("./_filter.js");
const cleanName = n => filterWords(String(n || "").replace(/\s+/g, " ").trim().slice(0, 20));
const cleanId = s => String(s || "").replace(/[^a-z0-9]/gi, "").slice(0, 24);
const cleanText = s => filterWords(String(s || "").replace(/\s+/g, " ").trim().slice(0, 120));
const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// pick a fresh confession this room hasn't seen yet
function nextPrompt(room) {
  const seen = new Set(room.seen || []);
  let pool = PROMPTS.map((_, i) => i).filter(i => !seen.has(i));
  if (!pool.length) { room.seen = []; pool = PROMPTS.map((_, i) => i); }
  const i = shuffle(pool)[0];
  room.seen = [...(room.seen || []), i].slice(-200);
  return PROMPTS[i];
}
function openRound(room, players, text) {
  room.prompt = text || nextPrompt(room);
  room.custom = !!text;
  room.size = players.length;   // how many could answer when the round opened (for the guess range)
  room.phase = "q"; room.result = null;
}

async function loadRaw(code) {
  const k = K(code);
  const [room, players, answers] = await redis([["GET", k.room], ["HGETALL", k.players], ["HGETALL", k.answers]]);
  if (!room) return null;
  const pl = [];
  for (const [id, v] of Object.entries(pairs(players))) { const j = parse(v); if (j) pl.push({ id, name: j.name, t: j.t }); }
  pl.sort((a, b) => a.t - b.t);
  const ans = {};
  for (const [id, v] of Object.entries(pairs(answers))) { const j = parse(v); if (j) ans[id] = j; }
  return { room: JSON.parse(room), players: pl, answers: ans };
}
const answeredNow = (room, a) => a && a.game === room.game && a.qi === room.qi;

// Close the round once (everyone's in, or the host says so) and score it
async function maybeClose(raw, force) {
  const { room, players, answers } = raw;
  if (room.phase !== "q") return false;
  const everyone = players.length > 0 && players.every(p => answeredNow(room, answers[p.id]));
  if (!force && !everyone) return false;
  const k = K(room.code);
  const [got] = await redis([["SET", `${k.lock}:${room.game}:${room.qi}`, "1", "NX", "EX", 600]]);
  if (got !== "OK") return false;
  const cur = players.map(p => ({ p, a: answeredNow(room, answers[p.id]) ? answers[p.id] : null })).filter(x => x.a);
  const naughty = cur.filter(x => x.a.n).length;
  room.scores = room.scores || {};
  const res = {};
  for (const { p, a } of cur) {
    const off = Math.abs(a.g - naughty);
    const pts = off === 0 ? EXACT : off === 1 ? CLOSE : 0;
    room.scores[p.id] = (room.scores[p.id] || 0) + pts;
    room.exact = room.exact || {};
    if (off === 0) room.exact[p.id] = (room.exact[p.id] || 0) + 1;
    res[p.id] = { g: a.g, pts, off };
  }
  // guesses tally (how many guessed each number) is fine to share; who answered what is not
  const guesses = {};
  cur.forEach(x => { guesses[x.a.g] = (guesses[x.a.g] || 0) + 1; });
  room.result = { naughty, total: cur.length, res, guesses };
  room.history = [...(room.history || []), { prompt: room.prompt, naughty, total: cur.length }];
  room.phase = "ans";
  await redis([["SET", k.room, JSON.stringify(room), "EX", TTL]]);
  return true;
}

function view(raw, me) {
  const { room, players, answers } = raw;
  const out = {
    room: { code: room.code, hostId: room.hostId, phase: room.phase, game: room.game || 0, qi: room.qi || 0, count: room.count, total: room.count,
            scores: room.scores || {}, prevRanks: room.prevRanks || {}, exact: EXACT, close: CLOSE },
    players: players.map(p => ({ id: p.id, name: p.name, answered: room.phase === "q" && answeredNow(room, answers[p.id]) })),
  };
  if (room.phase === "q" || room.phase === "ans") {
    out.q = { prompt: room.prompt, custom: !!room.custom, max: Math.max(room.size || 0, players.length) };
    const mine = answers[me];
    out.mine = answeredNow(room, mine) ? { n: mine.n, g: mine.g } : null;   // only your own answer comes back to you
  }
  if (room.phase === "ans") out.result = room.result;
  if (room.phase === "final") {
    out.history = room.history || [];
    const ex = Object.entries(room.exact || {}).sort((a, b) => b[1] - a[1]);
    out.awards = { reader: ex.length ? { id: ex[0][0], n: ex[0][1] } : null };
    const hist = room.history || [];
    if (hist.length) {
      const pct = h => h.total ? h.naughty / h.total : 0;
      out.awards.naughtiest = hist.slice().sort((a, b) => pct(b) - pct(a))[0];
      out.awards.nicest = hist.slice().sort((a, b) => pct(a) - pct(b))[0];
    }
  }
  return out;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (status, body) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ ...body, now: Date.now() })); };
  if (!URL_ || !TOKEN) return send(500, { error: "The game server isn't set up yet (no database connected)." });

  try {
    if (req.method === "GET") {
      const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
      const code = String(q.code || "").toUpperCase(), me = cleanId(q.pid);
      if (!CODE_RE.test(code)) return send(400, { error: "That code doesn't look right." });
      let raw = await loadRaw(code);
      if (!raw) return send(404, { error: "No game with that code. Check it and try again." });
      if (await maybeClose(raw)) raw = await loadRaw(code);
      return send(200, view(raw, me));
    }
    if (req.method !== "POST") return send(405, { error: "Method not allowed" });

    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    if (!body || typeof body !== "object") {
      const rawBody = await new Promise(r => { let d = ""; req.on("data", c => d += c); req.on("end", () => r(d)); });
      try { body = JSON.parse(rawBody || "{}"); } catch (e) { body = {}; }
    }
    const action = body.action, pid = cleanId(body.pid);
    if (!pid) return send(400, { error: "Missing player id." });

    if (action === "create") {
      const name = cleanName(body.name);
      if (!name) return send(400, { error: "Add your name first." });
      const L = "ABCDEFGHJKLMNPQRSTUVWXYZ";
      const want = CODE_RE.test(String(body.want || "").toUpperCase()) ? String(body.want).toUpperCase() : "";
      for (let tries = 0; tries < (want ? 1 : 8); tries++) {
        let code = ""; for (let i = 0; i < 4; i++) code += L[Math.floor(Math.random() * L.length)];
        if (want) code = want;
        const room = { code, hostId: pid, phase: "lobby", game: 0, qi: 0, count: 8, prompt: "", scores: {}, seen: [] };
        const k = K(code);
        const [ok] = await redis([["SET", k.room, JSON.stringify(room), "NX", "EX", TTL]]);
        if (ok !== "OK") {
          if (!want) continue;
          const ex = await loadRaw(want);   // party mode: this party's room already exists
          if (!ex) continue;
          if (ex.room.hostId !== pid) return send(409, { error: "That party code is already in use by another game. Start a new party." });
          return send(200, view(ex, pid));
        }
        await redis([["HSET", k.players, pid, JSON.stringify({ name, t: Date.now() })], ["EXPIRE", k.players, TTL]]);
        return send(200, view(await loadRaw(code), pid));
      }
      return send(500, { error: "Couldn't make a room code. Try again." });
    }

    const code = String(body.code || "").toUpperCase();
    if (!CODE_RE.test(code)) return send(400, { error: "That code doesn't look right." });
    let raw = await loadRaw(code);
    if (!raw) return send(404, { error: "No game with that code. Check it and try again." });
    const { room } = raw, k = K(code);
    const isHost = pid === room.hostId;
    const inRoom = raw.players.some(p => p.id === pid);
    const touch = [["EXPIRE", k.players, TTL], ["EXPIRE", k.answers, TTL]];
    const saveRoom = () => redis([["SET", k.room, JSON.stringify(room), "EX", TTL], ...touch]);
    const rankMap = () => { const r = {}; Object.entries(room.scores || {}).sort((a, b) => b[1] - a[1]).forEach(([id], i) => r[id] = i + 1); return r; };

    if (action === "join") {
      const name = cleanName(body.name);
      if (!name) return send(400, { error: "Add your name first." });
      const existing = raw.players.find(p => p.id === pid);
      const taken = raw.players.find(p => p.id !== pid && p.name.toLowerCase() === name.toLowerCase());
      if (taken) return send(409, { error: `Someone named ${taken.name} is already in. Add a last initial.` });
      await redis([["HSET", k.players, pid, JSON.stringify({ name, t: existing ? existing.t : Date.now() })], ...touch]);
    } else if (action === "leave") {
      if (!isHost) await redis([["HDEL", k.players, pid], ["HDEL", k.answers, pid]]);
    } else if (action === "answer") {
      if (!inRoom) return send(403, { error: "Join the game first." });
      if (room.phase !== "q") return send(400, { error: "This round is closed." });
      if (+body.qi !== room.qi) return send(400, { error: "That answer was for a different round." });
      const n = body.n === true || body.n === "naughty";
      const max = Math.max(room.size || 0, raw.players.length);
      const g = Math.floor(+body.g);
      if (!Number.isFinite(g) || g < 0 || g > max) return send(400, { error: `Guess a number from 0 to ${max}.` });
      await redis([["HSET", k.answers, pid, JSON.stringify({ game: room.game, qi: room.qi, n, g })], ...touch]);
      raw = await loadRaw(code);
      if (await maybeClose(raw)) raw = await loadRaw(code);
      return send(200, view(raw, pid));
    } else {
      if (!isHost) return send(403, { error: "Only the host can do that." });
      if (action === "kick") {
        const who = cleanId(body.who);
        if (who && who !== room.hostId) await redis([["HDEL", k.players, who], ["HDEL", k.answers, who]]);
      } else if (action === "settings") {
        if (room.phase !== "lobby") return send(400, { error: "Change settings in the lobby." });
        if (COUNTS.includes(+body.count)) room.count = +body.count;
        await saveRoom();
      } else if (action === "start") {
        if (raw.players.length < 3) return send(400, { error: "You need at least 3 players." });
        if (COUNTS.includes(+body.count)) room.count = +body.count;
        room.game = (room.game || 0) + 1; room.qi = 0; room.scores = {}; room.exact = {}; room.prevRanks = {}; room.history = [];
        raw.players.forEach(p => room.scores[p.id] = 0);
        openRound(room, raw.players);
        await redis([["DEL", k.answers]]); await saveRoom();
      } else if (action === "swap") {
        // host skips this confession (or writes their own) before anyone answers
        if (room.phase !== "q") return send(400, { error: "You can only change the confession during a round." });
        if (raw.players.some(p => answeredNow(room, raw.answers[p.id]))) return send(400, { error: "Someone already answered this one. Close it or keep going." });
        const text = cleanText(body.text);
        if (body.text !== undefined && text.length < 4) return send(400, { error: "Write a confession, like \"I've re-gifted a present\"." });
        openRound(room, raw.players, text || "");
        await saveRoom();
      } else if (action === "close") {
        if (room.phase !== "q") return send(400, { error: "No round is open." });
        const inN = raw.players.filter(p => answeredNow(room, raw.answers[p.id])).length;
        if (inN < Math.min(3, raw.players.length)) return send(400, { error: "Wait for at least 3 answers, so nobody's answer gets given away." });
        if (await maybeClose(raw, true)) raw = await loadRaw(code);
        return send(200, view(raw, pid));
      } else if (action === "next") {
        if (room.phase !== "ans") return send(400, { error: "Finish this round first." });
        if (body.qi !== undefined && +body.qi !== room.qi) return send(200, view(raw, pid));   // double tap
        room.prevRanks = rankMap();
        for (const p of raw.players) if (!(p.id in room.scores)) room.scores[p.id] = 0;
        if (room.qi >= room.count - 1) room.phase = "final";
        else { room.qi++; openRound(room, raw.players); }
        await saveRoom();
      } else if (action === "end") {
        if (room.phase === "q") return send(400, { error: "Close this round first." });
        room.phase = "final"; await saveRoom();
      } else if (action === "lobby") {
        room.phase = "lobby"; room.result = null; await redis([["DEL", k.answers]]); await saveRoom();
      } else {
        return send(400, { error: "Unknown action." });
      }
    }
    return send(200, view(await loadRaw(code), pid));
  } catch (e) {
    return send(500, { error: "The game server had a problem. Try again in a moment." });
  }
};
