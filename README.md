# 🍂 Who's Thankful For That?

A pass-the-phone gratitude guessing game for small groups.

1. Pass one phone around the table. Each person adds their name and one thing they're thankful for; their answer hides right away.
2. Start the reveal: answers come out shuffled, one at a time. Everyone guesses who wrote it, then tap to reveal.

Single static file (`index.html`), no server. Answers are saved in the phone's browser so a refresh won't lose them.

## Run it
Open `index.html`, or enable GitHub Pages (Settings → Pages → Deploy from branch → `main` / root).

## Gobble Minds

A second game lives at `/gobble/` (TV mode at `/gobble/tv.html`), using the same Upstash database through `api/gobble.js`. Everyone answers a prompt; matching the most popular answer scores, and a lone unique answer takes the turkey.

## Scribble Telephone

At `/scribble/` (TV mode at `/scribble/tv.html`), using `api/scribble.js`. Write, draw, guess, pass it on. Each owner reveals their own chain from their phone, everyone votes for a favorite drawing or guess (1 point per vote), and a game runs 1-3 rounds with a running scoreboard. Drawings are stored as compact strokes.

## Party mode

`/party/` lets everyone join once; the host picks a game and every phone (and `/party/tv.html`) follows. Each game room reuses the party code (`want` on create). `party-link.js` adds the party bar and follows switches. Chameleon is also served here at `/chameleon/` via `api/chameleon.js` (same data prefix as the standalone Chameleon project).

## Fast Finger Trivia

At `/trivia/` (TV mode at `/trivia/tv.html`), using `api/trivia.js`. Everyone answers the same multiple-choice question on their own phone; right answers score 500-1,000 points by speed, plus a streak bonus. The host picks categories (Bible, holidays, food, geography, science, history, sports, movies & games), 10/15/20 questions and 10-30 seconds per question. Questions live server-side in `api/_trivia-bank.js` so answers never reach phones early; a room won't repeat questions across games. Works with party mode.

## Inside Job

At `/insidejob/`, using `api/insidejob.js`. Everyone gets the same secret location and a role, except the Mole, who doesn't know where you are. The 30 locations (each with a picture in `insidejob/img/`) are shown in the lobby and hidden once the round starts. A random player asks first; whoever answers asks next (not back to the asker). Anyone can stop the round and accuse someone: everyone else votes yes or no, the accuser counts as yes, the accused doesn't vote, and more than half of the other players must agree. A failed vote resumes the round and the paused timer. Wrong person: the Mole wins. Caught Mole: one last guess at the location with the list in view. The Mole can also stop the round and guess. If the timer runs out first, the Mole wins. The server keeps the secrets, so each phone only gets its own card. 3-12 players, works with party mode.

## White Elephant Bluff

At `/elephant/` (TV mode at `/elephant/tv.html`), using `api/elephant.js`. A Christmas sealed-bid gift auction. Everyone starts with 100 Jingle Bucks. Each round one wrapped mystery gift comes up, and each phone privately shows an elf's tip on its value (press and hold to read). About half the room gets the true value; everyone else gets the same fake number. Players bluff out loud, then bid in secret (changeable until bidding closes; it closes early once everyone has bid). Highest bid wins and pays; ties go to whoever placed that bid first. The gift is unwrapped and everyone's tip and bid are shown. Final score is leftover Jingle Bucks plus gift values (from -60 for a dud to 120 for a treasure). The host picks 5, 8 or 10 gifts and 30-90 seconds to bid. The gift deck and values live server-side in `api/_elephant-gifts.js`. 3+ players, works with party mode.

## Naughty or Nice

At `/naughty/` (TV mode at `/naughty/tv.html`), using `api/naughty.js`. Each round the host reveals a Christmas confession ("I've re-gifted a present"). Everyone secretly taps Naughty (done it) or Nice (never), and guesses how many in the room said Naughty. Exact guess: 3 points; off by one: 1 point. Answers are anonymous: only the total and a tally of guesses are ever shown, and the host can't close a round early with fewer than 3 answers in, so nobody's answer is given away. Before anyone answers, the host can skip a confession or write their own. 6-12 rounds; the 60 confessions live in `api/_naughty-prompts.js`. 3+ players, works with party mode.

## Dirty Santa Dice

At `/dice/` (TV mode at `/dice/tv.html`), using `api/dice.js`. A shared 12-sided die for an in-person white elephant / Dirty Santa exchange. In party mode anyone can tap Roll; the server picks the number and every phone and the TV show the same tumble and action card, with who rolled. The host picks the actions (Dirty Santa, Kind Santa, Total Chaos, or their own 12 sides); everyone can mute their own rattle sound. Opened without a party, it works as a single-device die. The sets and the die drawing live in `dice/dice.js`. A standalone copy also lives on the Game Night menu site (`MBurleson33/games`, `/dice/`).

## Higher or Lower

At `/higher/` (TV mode at `/higher/tv.html`), using `api/higher.js`. A Bible fact and its number are showing (the card to beat). A new fact comes up with its number hidden, and everyone taps Higher or Lower on their phone. Right calls score 500-1,000 points by speed, plus the same streak bonus as trivia. After the reveal (number, verse and how the room voted), the new fact becomes the next card to beat, so facts chain round to round; neighbors never tie. The host picks categories (Old Testament, New Testament, Books & chapters), 10/15/20 rounds and 10-20 seconds per round. The ~100 facts live server-side in `api/_higher-facts.js`, so hidden numbers never reach phones early; a room won't repeat facts across games. 2+ players, works with party mode.

## Timeline

At `/timeline/` (TV mode at `/timeline/tv.html`), using `api/timeline.js`. Each round everyone gets the same 4 or 5 Bible events in a jumbled order and taps them in from earliest to latest (tap a placed event to send it back), then locks in. 100 points per event in the right spot, plus a 200-500 speed bonus for a perfect order. If time runs out, whatever is placed is sent and counts. The reveal shows the real order with references, which spots each player got right, and how many got each spot. Each round draws from one of the chosen categories (Old Testament, Life of Jesus, Early church), rotating between them; the host picks 5/8/10 rounds, 4 or 5 events, and 30/45/60 seconds. Events live server-side in `api/_timeline-events.js` (references would give the order away, so they stay hidden until the reveal). 2+ players, works with party mode.

## Finish the Verse

At `/verse/` (TV at `/verse/tv.html`), using `api/verse.js` on the trivia engine with `api/_verse-bank.js`: well-known King James verses with one word missing and four choices. Speed + streak scoring like Fast Finger Trivia. Old Testament, New Testament, and a Kids set for Kids mode.

## Who Am I?

At `/whoami/` (TV at `/whoami/tv.html`), using `api/whoami.js` (trivia engine) with `api/_whoami-bank.js`: a Bible person is revealed one clue at a time (one more every quarter of the round), and everyone picks the name from four. First clue 1,000 points, then 750, 500, 300, plus streaks. Only the clues shown so far are sent to phones.

## Bible Scribble

Scribble Telephone with **Phrase ideas: Bible** turned on in its lobby (or opened as `/scribble/?bible=1`): the idea button suggests Bible stories to draw.

## Party extras

Avatars, night standings (1st 5 points, 2nd 3, 3rd 2, everyone else who played 1, counted when the host moves on), an Up next queue, an MVP podium, Kids mode (easier questions, 1.5x time, bigger text) and Teams (2-4; team score is the members' average). `fx.js` adds TV sounds, emoji reactions (`api/react.js`), haptics and sliding leaderboards to every page.
