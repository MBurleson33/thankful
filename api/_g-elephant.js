// White Elephant Bluff room sync. Sealed-bid gift auction with secret (sometimes fake) elf tips.
// Everyone starts with 100 Jingle Bucks. Each round one wrapped gift goes up for bids. Every player privately
// gets an elf's tip on what it's worth: some tips are true, the rest all show the same fake value, and nobody
// knows which kind they got. Highest sealed bid wins and pays (ties go to whoever bid first). Then the gift is
// unwrapped and everyone's tip is shown. Final score = Jingle Bucks left + the value of your gifts.
// Phases: lobby -> bid -> reveal -> ... -> final. Upstash Redis via REST (plain fetch); rooms expire after a day.
// Env: KV_REST_API_URL + KV_REST_API_TOKEN (Vercel Storage) or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
const { GIFTS, WRAPS, VALUES } = require("./_elephant-gifts.js");
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 24;
const P = "elephant:";
const CODE_RE = /^[A-Z]{4}$/;
const START = 100;          // Jingle Bucks each player starts with
const GRACE_MS = 800;       // network slack after the bidding timer hits zero
const COUNTS = [5, 8, 10];
const SECS = [30, 45, 60, 90];
const LOOKS = { paper: 8, ribbon: 4, pattern: 4, shape: 4 };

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
const K = code => ({ room: P + "room:" + code, players: P + "players:" + code, bids: P + "bids:" + code, lock: P + "lock:" + code });
const pairs = arr => { const o = {}; for (let i = 0; i < (arr || []).length; i += 2) o[arr[i]] = arr[i + 1]; return o; };
const { clean: filterWords } = require("./_filter.js");
const cleanName = n => filterWords(String(n || "").replace(/\s+/g, " ").trim().slice(0, 20));
const cleanId = s => String(s || "").replace(/[^a-z0-9]/gi, "").slice(0, 24);
const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = n => Math.floor(Math.random() * n);
// small stable hash, for tips of players who join partway through a round
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// Pick this game's gifts: no repeats from this room's earlier games where possible, and at least one dud and one treasure
function buildGifts(room) {
  const all = GIFTS.map((_, i) => i);
  const seen = new Set(room.seen || []);
  let pool = all.filter(i => !seen.has(i));
  if (pool.length < room.count) { room.seen = []; pool = all.slice(); }
  const pick = shuffle(pool).slice(0, room.count);
  const fix = (test) => {
    if (pick.some(i => test(GIFTS[i][1]))) return;
    const alt = shuffle(pool.filter(i => test(GIFTS[i][1]) && !pick.includes(i)))[0];
    if (alt !== undefined) pick[rnd(pick.length)] = alt;
  };
  fix(v => v < 0); fix(v => v >= 80);
  const wraps = shuffle(WRAPS.map((_, i) => i));
  return pick.map((i, n) => ({
    i, w: wraps[n % wraps.length],
    look: { paper: rnd(LOOKS.paper), ribbon: rnd(LOOKS.ribbon), pattern: rnd(LOOKS.pattern), shape: rnd(LOOKS.shape) },
  }));
}

// Open gift number room.gi: hand out true and fake tips to everyone here now
function openGift(room, players) {
  const g = room.gifts[room.gi];
  const value = GIFTS[g.i][1];
  const far = VALUES.filter(v => Math.abs(v - value) >= 60);
  g.fake = far[rnd(far.length)];
  const ids = shuffle(players.map(p => p.id));
  // about half get the truth: at least one person, and never everyone (so there's always something to doubt)
  let nTrue = Math.max(1, Math.round(ids.length * (0.35 + Math.random() * 0.3)));
  if (ids.length > 1) nTrue = Math.min(nTrue, ids.length - 1);
  g.truth = {}; ids.forEach((id, n) => g.truth[id] = n < nTrue);
  room.bidAt = Date.now();
  room.bidEnd = room.bidAt + room.secs * 1000;
  room.phase = "bid"; room.result = null;
  room.seen = [...(room.seen || []), g.i].slice(-200);
}
const tipFor = (room, g, pid) => {
  const ok = pid in (g.truth || {}) ? g.truth[pid] : hash(pid + ":" + room.game + ":" + room.gi) % 2 === 0;
  return { v: ok ? GIFTS[g.i][1] : g.fake, ok };
};
const coinsOf = (room, pid) => (room.coins && pid in room.coins) ? room.coins[pid] : START;

async function loadRaw(code) {
  const k = K(code);
  const [room, players, bids] = await redis([["GET", k.room], ["HGETALL", k.players], ["HGETALL", k.bids]]);
  if (!room) return null;
  const pl = [];
  for (const [id, v] of Object.entries(pairs(players))) { const j = parse(v); if (j) pl.push({ id, name: j.name, t: j.t }); }
  pl.sort((a, b) => a.t - b.t);
  const bd = {};
  for (const [id, v] of Object.entries(pairs(bids))) { const j = parse(v); if (j) bd[id] = j; }
  return { room: JSON.parse(room), players: pl, bids: bd };
}
const bidNow = (room, b) => b && b.game === room.game && b.gi === room.gi;

// Close bidding once (time's up, everyone has bid, or the host says so) and settle the gift
async function maybeClose(raw, force) {
  const { room, players, bids } = raw;
  if (room.phase !== "bid") return false;
  const everyone = players.length > 0 && players.every(p => bidNow(room, bids[p.id]));
  if (!force && !everyone && Date.now() < room.bidEnd + GRACE_MS) return false;
  const k = K(room.code);
  const [got] = await redis([["SET", `${k.lock}:${room.game}:${room.gi}`, "1", "NX", "EX", 600]]);
  if (got !== "OK") return false;
  const g = room.gifts[room.gi];
  room.coins = room.coins || {}; room.shelf = room.shelf || {};
  for (const p of players) if (!(p.id in room.coins)) room.coins[p.id] = START;
  const placed = {}, tips = {};
  let best = null;
  for (const p of players) {
    tips[p.id] = tipFor(room, g, p.id);
    const b = bids[p.id];
    if (!bidNow(room, b)) { placed[p.id] = null; continue; }
    const amt = Math.max(0, Math.min(b.b, room.coins[p.id]));
    placed[p.id] = amt;
    if (amt > 0 && (!best || amt > best.amt || (amt === best.amt && b.t < best.t))) best = { id: p.id, amt, t: b.t };
  }
  const [name, value, blurb] = GIFTS[g.i];
  const res = { name, value, blurb, fake: g.fake, winner: null, price: 0, bids: placed, tips, tie: false };
  if (best) {
    res.winner = best.id; res.price = best.amt;
    res.tie = Object.values(placed).filter(a => a === best.amt).length > 1;
    room.coins[best.id] -= best.amt;
    room.shelf[best.id] = [...(room.shelf[best.id] || []), room.gi];
  }
  g.res = { winner: res.winner, price: res.price };
  room.result = res;
  room.phase = "reveal";
  await redis([["SET", k.room, JSON.stringify(room), "EX", TTL]]);
  return true;
}

function scoreRows(room, players) {
  return players.map(p => {
    const shelf = (room.shelf && room.shelf[p.id] || []).map(gi => {
      const g = room.gifts[gi];
      return { gi, name: GIFTS[g.i][0], value: GIFTS[g.i][1], price: g.res ? g.res.price : 0 };
    });
    const coins = coinsOf(room, p.id);
    return { id: p.id, coins, gifts: shelf, total: coins + shelf.reduce((s, x) => s + x.value, 0) };
  });
}

function view(raw, me) {
  const { room, players, bids } = raw;
  const out = {
    room: { code: room.code, hostId: room.hostId, phase: room.phase, game: room.game || 0, gi: room.gi || 0, total: (room.gifts || []).length,
            count: room.count, secs: room.secs, start: START, prevRanks: room.prevRanks || {} },
    players: players.map(p => ({ id: p.id, name: p.name, bid: room.phase === "bid" && bidNow(room, bids[p.id]) })),
  };
  if (room.phase === "lobby") return out;
  out.scores = scoreRows(room, players);
  // a quick look at every gift so far (wrapped ones stay wrapped)
  out.gifts = (room.gifts || []).map((g, n) => {
    const x = { n, look: g.look, wrap: WRAPS[g.w] };
    if (n < room.gi || (n === room.gi && room.phase !== "bid") || room.phase === "final") {
      if (g.res) { x.name = GIFTS[g.i][0]; x.value = GIFTS[g.i][1]; x.winner = g.res.winner; x.price = g.res.price; }
    }
    return x;
  });
  if (room.phase === "bid" || room.phase === "reveal") {
    const g = room.gifts[room.gi];
    out.gift = { n: room.gi, wrap: WRAPS[g.w], look: g.look, bidAt: room.bidAt, bidEnd: room.bidEnd };
    if (me && players.some(p => p.id === me)) out.myTip = { v: tipFor(room, g, me).v };
    const mb = bids[me];
    out.myBid = bidNow(room, mb) ? mb.b : null;
    out.myCoins = coinsOf(room, me);
  }
  if (room.phase === "reveal") out.result = room.result;
  if (room.phase === "final") {
    const sold = room.gifts.filter(g => g.res && g.res.winner).map(g => ({ name: GIFTS[g.i][0], value: GIFTS[g.i][1], winner: g.res.winner, price: g.res.price, net: GIFTS[g.i][1] - g.res.price }));
    const by = f => sold.slice().sort(f)[0] || null;
    out.awards = sold.length ? { steal: by((a, b) => b.net - a.net), dud: by((a, b) => a.net - b.net) } : null;
    if (out.awards && out.awards.steal && out.awards.dud && out.awards.steal.name === out.awards.dud.name) out.awards.dud = null;
    out.unsold = room.gifts.filter(g => !g.res || !g.res.winner).map(g => ({ name: GIFTS[g.i][0], value: GIFTS[g.i][1] }));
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
        let code = ""; for (let i = 0; i < 4; i++) code += L[rnd(L.length)];
        if (want) code = want;
        const room = { code, hostId: pid, phase: "lobby", game: 0, gi: 0, gifts: [], count: 8, secs: 45, coins: {}, shelf: {}, result: null, seen: [] };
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
    const touch = [["EXPIRE", k.players, TTL], ["EXPIRE", k.bids, TTL]];
    const saveRoom = () => redis([["SET", k.room, JSON.stringify(room), "EX", TTL], ...touch]);
    const rankMap = () => { const r = {}; scoreRows(room, raw.players).sort((a, b) => b.total - a.total).forEach((x, i) => r[x.id] = i + 1); return r; };

    if (action === "join") {
      const name = cleanName(body.name);
      if (!name) return send(400, { error: "Add your name first." });
      const existing = raw.players.find(p => p.id === pid);
      const taken = raw.players.find(p => p.id !== pid && p.name.toLowerCase() === name.toLowerCase());
      if (taken) return send(409, { error: `Someone named ${taken.name} is already in. Add a last initial.` });
      await redis([["HSET", k.players, pid, JSON.stringify({ name, t: existing ? existing.t : Date.now() })], ...touch]);
    } else if (action === "leave") {
      if (!isHost) await redis([["HDEL", k.players, pid], ["HDEL", k.bids, pid]]);
    } else if (action === "bid") {
      if (!inRoom) return send(403, { error: "Join the game first." });
      if (room.phase !== "bid") return send(400, { error: "Bidding is closed for this gift." });
      if (Date.now() > room.bidEnd + GRACE_MS) return send(400, { error: "Time's up! Bidding is closed." });
      if (+body.gi !== room.gi) return send(400, { error: "That bid was for a different gift." });
      const amt = Math.floor(+body.b);
      const have = coinsOf(room, pid);
      if (!Number.isFinite(amt) || amt < 0) return send(400, { error: "Bid 0 or more." });
      if (amt > have) return send(400, { error: `You only have ${have} Jingle Bucks.` });
      const prev = raw.bids[pid];
      // changing your bid keeps your place in line for ties only if the amount didn't change
      const t = bidNow(room, prev) && prev.b === amt ? prev.t : Date.now();
      await redis([["HSET", k.bids, pid, JSON.stringify({ game: room.game, gi: room.gi, b: amt, t })], ...touch]);
      raw = await loadRaw(code);
      if (await maybeClose(raw)) raw = await loadRaw(code);
      return send(200, view(raw, pid));
    } else {
      if (!isHost) return send(403, { error: "Only the host can do that." });
      if (action === "kick") {
        const who = cleanId(body.who);
        if (who && who !== room.hostId) await redis([["HDEL", k.players, who], ["HDEL", k.bids, who]]);
      } else if (action === "settings") {
        if (room.phase !== "lobby") return send(400, { error: "Change settings in the lobby." });
        if (COUNTS.includes(+body.count)) room.count = +body.count;
        if (SECS.includes(+body.secs)) room.secs = +body.secs;
        await saveRoom();
      } else if (action === "start") {
        if (raw.players.length < 3) return send(400, { error: "You need at least 3 players." });
        if (COUNTS.includes(+body.count)) room.count = +body.count;
        if (SECS.includes(+body.secs)) room.secs = +body.secs;
        room.game = (room.game || 0) + 1; room.gi = 0; room.coins = {}; room.shelf = {}; room.prevRanks = {};
        raw.players.forEach(p => room.coins[p.id] = START);
        room.gifts = buildGifts(room);
        openGift(room, raw.players);
        await redis([["DEL", k.bids]]); await saveRoom();
      } else if (action === "close") {
        if (room.phase !== "bid") return send(400, { error: "Bidding isn't open." });
        if (await maybeClose(raw, true)) raw = await loadRaw(code);
        return send(200, view(raw, pid));
      } else if (action === "next") {
        if (room.phase !== "reveal") return send(400, { error: "Finish this gift first." });
        if (body.gi !== undefined && +body.gi !== room.gi) return send(200, view(raw, pid));   // double tap
        room.prevRanks = rankMap();
        if (room.gi >= room.gifts.length - 1) room.phase = "final";
        else { room.gi++; openGift(room, raw.players); }
        await saveRoom();
      } else if (action === "end") {
        if (room.phase === "bid") return send(400, { error: "Close the bidding first." });
        room.phase = "final"; await saveRoom();
      } else if (action === "lobby") {
        room.phase = "lobby"; room.result = null; await redis([["DEL", k.bids]]); await saveRoom();
      } else {
        return send(400, { error: "Unknown action." });
      }
    }
    return send(200, view(await loadRaw(code), pid));
  } catch (e) {
    return send(500, { error: "The game server had a problem. Try again in a moment." });
  }
};
