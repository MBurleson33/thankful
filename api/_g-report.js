// Reports about players (offensive names, answers or drawings, harassment).
// Phones POST a report; it's kept for 90 days in one Redis list so the app owner can review it
// at /reports/ (GET needs the REPORTS_KEY environment variable as ?key=). Upstash Redis via REST.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = process.env.REPORTS_KEY || "";
const CODE_RE = /^[A-Z]{4}$/;
const REASONS = { name: "Offensive name", content: "Offensive answer or drawing", harass: "Bullying or harassment", other: "Something else" };
const GAMES = ["chameleon", "thankful", "gobble", "scribble", "trivia", "insidejob", "elephant", "naughty", "dice", "higher", "timeline", "verse", "whoami", "party"];
const LIST = "reports:all", KEEP = 90 * 24 * 3600;

async function redis(cmds) {
  const r = await fetch(`${URL_}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
const txt = (v, n) => String(v || "").replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const id = v => String(v || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (status, body) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(body)); };
  if (!URL_ || !TOKEN) return send(500, { error: "No database connected." });
  try {
    if (req.method === "GET") {
      const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
      if (!KEY) return send(503, { error: "Reports viewing isn't set up yet. Add REPORTS_KEY in Vercel." });
      if (String(q.key || "") !== KEY) return send(403, { error: "That key doesn't match." });
      const [list] = await redis([["LRANGE", LIST, 0, 499]]);
      return send(200, { list: (list || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean), reasons: REASONS });
    }
    if (req.method !== "POST") return send(405, { error: "Method not allowed" });
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    if (!body || typeof body !== "object") {
      const raw = await new Promise(r => { let d = ""; req.on("data", c => d += c); req.on("end", () => r(d)); });
      try { body = JSON.parse(raw || "{}"); } catch (e) { body = {}; }
    }
    const code = String(body.code || "").toUpperCase(), game = String(body.game || ""), reason = String(body.reason || "");
    if (!CODE_RE.test(code) || !GAMES.includes(game) || !REASONS[reason]) return send(400, { error: "Pick a reason for the report." });
    const by = id(body.pid);
    if (!by) return send(400, { error: "Join the game first." });
    // one report every 10 seconds per phone
    const [ok] = await redis([["SET", "reports:rl:" + by, "1", "NX", "EX", 10]]);
    if (!ok) return send(429, { error: "Report sent already. Wait a few seconds to send another." });
    const item = { t: Date.now(), game, code, reason, by: { id: by, name: txt(body.byName, 20) }, who: { id: id(body.who), name: txt(body.whoName, 20) }, detail: txt(body.detail, 400) };
    await redis([["LPUSH", LIST, JSON.stringify(item)], ["LTRIM", LIST, 0, 999], ["EXPIRE", LIST, KEEP]]);
    return send(200, { ok: true });
  } catch (e) {
    return send(500, { error: "Couldn't send the report. Try again." });
  }
};
