// Dirty Santa Dice room sync: one shared 12-sided die for an in-person gift exchange.
// Anyone in the room can roll; the server picks the number, and every phone and the TV show the same roll.
// The host picks the set of actions (or writes their own 12). Upstash Redis via REST (plain fetch); rooms expire after a day.
// Env: KV_REST_API_URL + KV_REST_API_TOKEN (Vercel Storage) or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
const crypto = require("crypto");
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 24;
const P = "dice:";
const CODE_RE = /^[A-Z]{4}$/;
const SETS = ["dirty", "kind", "chaos"];
const COOLDOWN_MS = 1600;   // one roll at a time, so two taps don't stack up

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
const K = code => ({ room: P + "room:" + code, players: P + "players:" + code, lock: P + "lock:" + code });
const pairs = arr => { const o = {}; for (let i = 0; i < (arr || []).length; i += 2) o[arr[i]] = arr[i + 1]; return o; };
const { clean: filterWords } = require("./_filter.js");
const cleanName = n => filterWords(String(n || "").replace(/\s+/g, " ").trim().slice(0, 20));
const cleanId = s => String(s || "").replace(/[^a-z0-9]/gi, "").slice(0, 24);
const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

async function loadRaw(code) {
  const k = K(code);
  const [room, players] = await redis([["GET", k.room], ["HGETALL", k.players]]);
  if (!room) return null;
  const pl = [];
  for (const [id, v] of Object.entries(pairs(players))) { const j = parse(v); if (j) pl.push({ id, name: j.name, t: j.t }); }
  pl.sort((a, b) => a.t - b.t);
  return { room: JSON.parse(room), players: pl };
}
function view(raw) {
  const { room, players } = raw;
  return {
    room: { code: room.code, hostId: room.hostId, set: room.set, faces: room.faces || null, roll: room.roll || null, hist: room.hist || [] },
    players: players.map(p => ({ id: p.id, name: p.name })),
  };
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
      const raw = await loadRaw(code);
      if (!raw) return send(404, { error: "No game with that code. Check it and try again." });
      return send(200, view(raw));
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
        const room = { code, hostId: pid, set: "dirty", faces: null, roll: null, hist: [] };
        const k = K(code);
        const [ok] = await redis([["SET", k.room, JSON.stringify(room), "NX", "EX", TTL]]);
        if (ok !== "OK") {
          if (!want) continue;
          const ex = await loadRaw(want);   // party mode: this party's dice room already exists
          if (!ex) continue;
          if (ex.room.hostId !== pid) return send(409, { error: "That party code is already in use by another game. Start a new party." });
          return send(200, view(ex));
        }
        await redis([["HSET", k.players, pid, JSON.stringify({ name, t: Date.now() })], ["EXPIRE", k.players, TTL]]);
        return send(200, view(await loadRaw(code)));
      }
      return send(500, { error: "Couldn't make a room code. Try again." });
    }

    const code = String(body.code || "").toUpperCase();
    if (!CODE_RE.test(code)) return send(400, { error: "That code doesn't look right." });
    const raw = await loadRaw(code);
    if (!raw) return send(404, { error: "No game with that code. Check it and try again." });
    const { room } = raw, k = K(code);
    const isHost = pid === room.hostId;
    const me = raw.players.find(p => p.id === pid);
    const saveRoom = () => redis([["SET", k.room, JSON.stringify(room), "EX", TTL], ["EXPIRE", k.players, TTL]]);

    if (action === "join") {
      const name = cleanName(body.name);
      if (!name) return send(400, { error: "Add your name first." });
      const taken = raw.players.find(p => p.id !== pid && p.name.toLowerCase() === name.toLowerCase());
      if (taken) return send(409, { error: `Someone named ${taken.name} is already in. Add a last initial.` });
      await redis([["HSET", k.players, pid, JSON.stringify({ name, t: me ? me.t : Date.now() })], ["EXPIRE", k.players, TTL]]);
    } else if (action === "leave") {
      if (!isHost) await redis([["HDEL", k.players, pid]]);
    } else if (action === "roll") {
      if (!me) return send(403, { error: "Join the game first." });
      if (room.roll && Date.now() - room.roll.at < COOLDOWN_MS) return send(200, view(raw));   // someone just rolled
      const [got] = await redis([["SET", k.lock, "1", "NX", "PX", COOLDOWN_MS]]);
      if (got !== "OK") return send(200, view(await loadRaw(code)));
      const n = crypto.randomInt(1, 13);
      room.roll = { n, seq: ((room.roll && room.roll.seq) || 0) + 1, by: pid, byName: me.name, at: Date.now() };
      room.hist = [{ n, by: me.name }, ...(room.hist || [])].slice(0, 8);
      await saveRoom();
    } else {
      if (!isHost) return send(403, { error: "Only the host can do that." });
      if (action === "settings") {
        if (Array.isArray(body.faces)) {
          if (body.faces.length !== 12) return send(400, { error: "The die needs all 12 sides." });
          const f = body.faces.map(x => [clip(x && x[0], 4), filterWords(clip(x && x[1], 40)), filterWords(clip(x && x[2], 120))]);
          const blank = f.findIndex(x => !x[1]);
          if (blank >= 0) return send(400, { error: `Side ${blank + 1} doesn't have an action yet.` });
          room.faces = f;
        } else if (SETS.includes(body.set)) { room.set = body.set; room.faces = null; }
        room.hist = []; room.roll = null;
        await saveRoom();
      } else if (action === "kick") {
        const who = cleanId(body.who);
        if (who && who !== room.hostId) await redis([["HDEL", k.players, who]]);
      } else {
        return send(400, { error: "Unknown action." });
      }
    }
    return send(200, view(await loadRaw(code)));
  } catch (e) {
    return send(500, { error: "The game server had a problem. Try again in a moment." });
  }
};
