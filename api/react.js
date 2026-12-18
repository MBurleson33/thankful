// Emoji reactions: phones send a quick emoji, the TV floats it up the screen.
// Kept for 5 minutes in a short Redis list per room code. Upstash Redis via REST (plain fetch).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const EMO = ["😂", "🔥", "😱", "👏", "🙏", "🤯"];
const CODE_RE = /^[A-Z]{4}$/;

async function redis(cmds) {
  const r = await fetch(`${URL_}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (status, body) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(body)); };
  if (!URL_ || !TOKEN) return send(500, { error: "No database connected." });
  try {
    if (req.method === "GET") {
      const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
      const code = String(q.code || "").toUpperCase(), since = +q.since || 0;
      if (!CODE_RE.test(code)) return send(400, { error: "Bad code." });
      const [list] = await redis([["LRANGE", "react:" + code, 0, 29]]);
      const out = (list || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(r => r && r.t > since).reverse();
      return send(200, { list: out });
    }
    if (req.method !== "POST") return send(405, { error: "Method not allowed" });
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    if (!body || typeof body !== "object") {
      const raw = await new Promise(r => { let d = ""; req.on("data", c => d += c); req.on("end", () => r(d)); });
      try { body = JSON.parse(raw || "{}"); } catch (e) { body = {}; }
    }
    const code = String(body.code || "").toUpperCase();
    if (!CODE_RE.test(code) || !EMO.includes(body.e)) return send(400, { error: "Bad reaction." });
    const n = require("./_filter.js").clean(String(body.n || "").replace(/\s+/g, " ").trim().slice(0, 20));
    const t = Date.now();
    const item = JSON.stringify({ id: t.toString(36) + Math.random().toString(36).slice(2, 6), e: body.e, n, t });
    await redis([["LPUSH", "react:" + code, item], ["LTRIM", "react:" + code, 0, 29], ["EXPIRE", "react:" + code, 300]]);
    return send(200, { ok: true });
  } catch (e) {
    return send(500, { error: "The game server had a problem." });
  }
};
