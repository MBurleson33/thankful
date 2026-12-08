// White Elephant Bluff: shared drawing for the phone and TV pages.
// window.presentSVG(look, {open}) draws a wrapped gift from the server's look numbers;
// window.snowBurst(el, amount) is a decorative burst of snowflakes and stars (skipped under reduced motion).
(function () {
  const PAPER = ["#8e2638", "#2f4a3a", "#b08a3e", "#2f5d8a", "#5e3a5a", "#efe2c2", "#a8432f", "#2f6b6b"];
  const RIBBON = ["#e6c36a", "#fbf6ec", "#8e2638", "#2f4a3a"];
  const SHAPES = [[124, 104], [92, 140], [164, 74], [86, 70]];   // [width, height] of the box body
  let uid = 0;
  const darker = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = s => Math.round(((n >> s) & 255) * f); return `rgb(${c(16)},${c(8)},${c(0)})`; };

  window.presentSVG = function (look, opt) {
    look = look || {}; opt = opt || {};
    const id = "pp" + (++uid);
    const paper = PAPER[(look.paper || 0) % PAPER.length];
    let ribbon = RIBBON[(look.ribbon || 0) % RIBBON.length];
    if (ribbon.toLowerCase() === paper.toLowerCase() || (paper === "#efe2c2" && ribbon === "#fbf6ec")) ribbon = paper === "#8e2638" ? "#e6c36a" : "#8e2638";
    const [w, h] = SHAPES[(look.shape || 0) % SHAPES.length];
    const light = paper === "#efe2c2" || paper === "#b08a3e";
    const ink = light ? "rgba(43,36,32,.18)" : "rgba(251,246,236,.22)";
    const pat = (look.pattern || 0) % 4;
    const defs = [
      "",
      `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="14" height="14" fill="${paper}"/><rect width="5" height="14" fill="${ink}"/></pattern>`,
      `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${paper}"/><circle cx="4" cy="4" r="2.2" fill="${ink}"/><circle cx="12" cy="12" r="2.2" fill="${ink}"/></pattern>`,
      `<pattern id="${id}" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="${paper}"/><path d="M6 2v8M2 6h8M3.2 3.2l5.6 5.6M8.8 3.2l-5.6 5.6" stroke="${ink}" stroke-width="1.1"/><path d="M17 13v6M14 16h6" stroke="${ink}" stroke-width="1.1"/></pattern>`,
    ][pat];
    const fill = pat ? `url(#${id})` : paper;
    const x = 100 - w / 2, y = 186 - h, lidH = 18, lidW = w + 10, lx = 100 - lidW / 2;
    const rb = Math.max(12, Math.round(w * 0.13));
    const lidY = y - lidH + 2;
    const lift = opt.open ? `transform="translate(${w * 0.3} -22) rotate(16 100 ${lidY})"` : "";
    const bow = `<g><path d="M100 ${lidY} C ${86} ${lidY - 26}, ${62} ${lidY - 18}, ${74} ${lidY - 4} C ${80} ${lidY + 2}, ${92} ${lidY + 1}, 100 ${lidY}Z" fill="${ribbon}" stroke="${darker(ribbon.startsWith("#") ? ribbon : "#cccccc", .78)}" stroke-width="1.4"/><path d="M100 ${lidY} C ${114} ${lidY - 26}, ${138} ${lidY - 18}, ${126} ${lidY - 4} C ${120} ${lidY + 2}, ${108} ${lidY + 1}, 100 ${lidY}Z" fill="${ribbon}" stroke="${darker(ribbon, .78)}" stroke-width="1.4"/><path d="M96 ${lidY + 2} l-10 16 M104 ${lidY + 2} l10 16" stroke="${ribbon}" stroke-width="5" stroke-linecap="round"/><circle cx="100" cy="${lidY}" r="6" fill="${ribbon}" stroke="${darker(ribbon, .78)}" stroke-width="1.4"/></g>`;
    const glow = opt.open ? `<ellipse cx="100" cy="${y + 6}" rx="${w * 0.55}" ry="26" fill="#f6e3a6" opacity=".75"/><g stroke="#e6c36a" stroke-width="2.2" stroke-linecap="round"><path d="M100 ${y - 30}v-18M70 ${y - 22}l-10-12M130 ${y - 22}l10-12"/></g>` : "";
    return `<svg viewBox="${opt.open ? "-10 -44 220 244" : "0 0 200 200"}" class="present${opt.open ? " open" : ""}" aria-hidden="true"><defs>${defs}</defs>
      <ellipse cx="100" cy="188" rx="${w * 0.62}" ry="7" fill="rgba(60,40,20,.16)"/>
      ${glow}
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="${darker(paper, .7)}" stroke-width="1.6"/>
      <rect x="${100 - rb / 2}" y="${y}" width="${rb}" height="${h}" fill="${ribbon}" opacity=".95"/>
      ${opt.open ? "" : `<rect x="${x}" y="${y + h / 2 - rb / 2}" width="${w}" height="${rb}" fill="${ribbon}" opacity=".95"/>`}
      <g ${lift}>
        <rect x="${lx}" y="${y - lidH + 2}" width="${lidW}" height="${lidH}" rx="3" fill="${fill}" stroke="${darker(paper, .7)}" stroke-width="1.6"/>
        <rect x="${100 - rb / 2}" y="${y - lidH + 2}" width="${rb}" height="${lidH}" fill="${ribbon}"/>
        ${bow}
      </g>
    </svg>`;
  };

  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTV = document.body.classList.contains("tv");
  const COLORS = ["#e6c36a", "#8e2638", "#2f4a3a", "#fbf6ec", "#b08a3e"];
  const FLAKE = c => `<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="${c}" stroke-width="3" stroke-linecap="round"><path d="M20 4v32M6 12l28 16M6 28l28-16"/></g></svg>`;
  const STAR = c => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3l4.6 11.2L36 15l-8.8 7.6L30 35l-10-6.4L10 35l2.8-12.4L4 15l11.4-.8z" fill="${c}" stroke="rgba(43,36,32,.25)" stroke-width="1"/></svg>`;
  window.snowBurst = function (target, amount) {
    if (reduce || !target || !target.getBoundingClientRect) return;
    const r = target.getBoundingClientRect();
    const n = amount || (isTV ? 28 : 16), big = isTV ? 1.7 : 1;
    for (let i = 0; i < n; i++) {
      const el = document.createElement("span");
      el.className = "fx-burst";
      const size = (10 + Math.random() * 12) * big;
      const x0 = r.left + Math.random() * r.width, y0 = r.top + r.height * (0.2 + Math.random() * 0.4);
      el.style.cssText = `position:fixed;z-index:40;pointer-events:none;left:${x0 - size / 2}px;top:${y0 - size / 2}px;width:${size}px;height:${size}px`;
      const c = COLORS[i % COLORS.length];
      el.innerHTML = i % 3 ? FLAKE(c === "#fbf6ec" ? "#b08a3e" : c) : STAR(c === "#fbf6ec" ? "#e6c36a" : c);
      document.body.appendChild(el);
      const up = -(30 + Math.random() * 80) * big, side = (Math.random() * 2 - 1) * 90 * big;
      const fall = (160 + Math.random() * 220) * big, spin = (Math.random() * 300 - 150) | 0;
      el.animate([
        { transform: "translate(0,0) rotate(0deg)", opacity: 0 },
        { transform: `translate(${side * 0.4}px,${up}px) rotate(${spin * 0.3}deg)`, opacity: 1, offset: .25 },
        { transform: `translate(${side}px,${fall}px) rotate(${spin}deg)`, opacity: 0 }
      ], { duration: 2200 + Math.random() * 900, easing: "cubic-bezier(.25,.6,.35,1)", fill: "forwards", delay: Math.random() * 180 }).onfinish = () => el.remove();
    }
  };
})();
