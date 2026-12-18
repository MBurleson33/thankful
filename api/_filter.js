// Word filter for anything players type that other players (or the TV) will see: names, answers,
// guesses, confessions. Blocked words are replaced with asterisks, keeping the first letter.
// Bible words like "ass" (Balaam's donkey) and "hell" are left alone. Matching ignores case, common letter swaps (@ for a, 0 for o, 1 for i, 3 for e, $ for s) and
// repeated letters, and only matches whole words or obvious variants, so "class" or "Scunthorpe" stay as they are.
// (Leading underscore keeps Vercel from treating this file as its own API route.)
const WORDS = [
  "fuck", "fucker", "fucking", "fucked", "motherfucker", "shit", "shitty", "bullshit", "bitch", "bitches",
  "asshole", "bastard", "goddamn", "dick", "dicks", "cock", "cocks",
  "pussy", "cunt", "twat", "wanker", "prick", "slut", "sluts", "whore", "whores", "piss", "pissed",
  "tits", "boobs", "penis", "vagina", "dildo", "porn", "porno", "sex", "sexy", "horny", "nude", "nudes",
  "jackass", "dumbass", "douche", "douchebag", "bollocks", "retard", "retarded",
  "nigger", "nigga", "faggot", "fag", "dyke", "tranny", "spic", "chink", "kike", "wetback", "gook",
  "kill yourself", "kys", "nazi", "hitler", "rape", "rapist", "molest", "pedo", "pedophile",
];
const norm = s => s.toLowerCase()
  .replace(/[@4]/g, "a").replace(/[0]/g, "o").replace(/[1!|]/g, "i").replace(/[3]/g, "e").replace(/[$5]/g, "s").replace(/[7]/g, "t")
  .replace(/(.)\1+/g, "$1");
const SET = new Set(WORDS.map(norm));
const PHRASES = WORDS.filter(w => w.includes(" ")).map(norm);

function clean(text) {
  let s = String(text || "");
  // whole words
  s = s.replace(/[A-Za-z0-9@$!|]+/g, w => {
    const n = norm(w);
    if (SET.has(n) || SET.has(n.replace(/(es|s|ed|ing|er)$/, ""))) return w[0] + "*".repeat(Math.max(2, w.length - 1));
    return w;
  });
  // short phrases
  const lower = norm(s);
  for (const p of PHRASES) if (lower.includes(p)) s = s.replace(new RegExp(p.split(" ").map(w => w.split("").map(c => c + "+").join("")).join("\\s+"), "ig"), m => m[0] + "*".repeat(m.length - 1));
  return s;
}
module.exports = { clean };
