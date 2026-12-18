// One serverless function for every game API (/api/trivia, /api/party, ...).
// Vercel's Hobby plan allows 12 functions per deployment, so the games share this one
// and each game's handler lives in api/_g-<name>.js (underscore files are not deployed as functions).
const HANDLERS = {
  chameleon: () => require("./_g-chameleon.js"),
  dice: () => require("./_g-dice.js"),
  elephant: () => require("./_g-elephant.js"),
  gobble: () => require("./_g-gobble.js"),
  higher: () => require("./_g-higher.js"),
  insidejob: () => require("./_g-insidejob.js"),
  naughty: () => require("./_g-naughty.js"),
  party: () => require("./_g-party.js"),
  react: () => require("./_g-react.js"),
  report: () => require("./_g-report.js"),
  room: () => require("./_g-room.js"),
  scribble: () => require("./_g-scribble.js"),
  timeline: () => require("./_g-timeline.js"),
  trivia: () => require("./_g-trivia.js"),
  verse: () => require("./_g-verse.js"),
  whoami: () => require("./_g-whoami.js"),
};

module.exports = async (req, res) => {
  const name = String((req.query && req.query.game) || "").toLowerCase();
  const load = Object.prototype.hasOwnProperty.call(HANDLERS, name) && HANDLERS[name];
  if (!load) { res.statusCode = 404; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ error: "Not found" })); }
  // drop the route parameter so each handler sees only the real query string
  try { const own = new URL(req.url, "http://x").searchParams; if (!own.has("game")) delete req.query.game; } catch (e) {}
  return load()(req, res);
};
