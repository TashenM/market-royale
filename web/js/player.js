// A player's own "stock": every player's share price starts at 100.00 each stage and moves with their returns.
// Your page shows everything; a friend's page hides what they hold (no stock names, no sector mix).
import { db } from "./data.js";
import { esc, money, signed, pct, tone } from "./fmt.js";
import { avatarBtn, bindAvatar, refreshHome, state } from "./views.js";
import { has, more } from "./more.js";
import { early } from "./early.js";
import { icon, sheet } from "./ui.js";
import { runGuide } from "./guide.js";

const go = (h) => { location.hash = h; };
const pts = (n) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}`;
const idx = (n) => n.toFixed(2);
const INFO = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6v.2"/></svg>`;
const info = (k, label) => `<button class="pp-i" type="button" data-ppinfo="${k}" aria-label="${label}">${INFO}</button>`;

export async function playerPage(root, { ticker, mine } = {}) {
  const h = mine ? state.home ?? await refreshHome().catch(() => null) : null;
  const you = early(h?.me);   // yours, inside the You tab; otherwise a page with a way back
  root.innerHTML = `${you ? `<header class="bar pp-head you-head"><h1>You</h1>${h?.me ? avatarBtn(h.me) : ""}</header><div data-more>${has()?.tabs(h) ?? ""}</div>`
    : `<header class="bar pp-head"><button class="back" aria-label="Back">${icon.back}</button><h1 style="font-size:20px">${mine ? "Your stock" : "Player"}</h1></header>`}
    <div class="pp"><div class="skeleton" style="height:420px;border-radius:26px"></div></div>`;
  if (you) bindAvatar(root, h.me);
  if (you && !has()) more(h.me).then((m) => { const el = root.querySelector("[data-more]"); if (m && el) el.innerHTML = m.tabs(h); });
  if (!you) root.querySelector(".back").onclick = () => (history.length > 1 && state.prevRoute ? history.back() : go(mine ? "#/" : "#/ladder"));
  let d;
  try { d = await db.profile(mine ? null : ticker); }
  catch { root.querySelector(".pp").innerHTML = `<div class="empty"><b>Couldn't load this player</b>Try again in a moment.</div>`; return; }
  if (!root.isConnected) return;
  if (d.soon) {
    root.querySelector(".pp").innerHTML = `<div class="pp-soon"><svg class="pp-soon-mark" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 36 L18 24 L26 30 L42 12" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="42" cy="12" r="3.5" fill="currentColor"/></svg><b>Coming soon</b><span>Every player gets their own stock page here. Check back shortly.</span></div>`;
    return;
  }
  const p = d.player;
  if (!you) root.querySelector(".bar h1").textContent = p.me ? "Your stock" : p.name;
  const host = root.querySelector(".pp");
  host.style.setProperty("--pc", p.color);
  let range = "stage";
  let rival = d.rivals?.[0]?.ticker ?? null;   // who your own page compares you with
  const draw = () => { host.innerHTML = page(d, range, rival); wire(); };
  const wire = () => {
    host.querySelectorAll("[data-range]").forEach((b) => b.onclick = () => { range = b.dataset.range; navigator.vibrate?.(4); draw(); });
    host.querySelectorAll("[data-ppinfo]").forEach((b) => b.onclick = () => explain(b.dataset.ppinfo, p));
    host.querySelectorAll("[data-rival]").forEach((b) => b.onclick = () => { rival = b.dataset.rival; navigator.vibrate?.(4); const c = host.querySelector(".pp-cmp"); c.outerHTML = compareCard(d, rival); wire(); });
    host.querySelector("[data-pp-chart]") && chart(host.querySelector("[data-pp-chart]"), d, range);
  };
  draw();
  runGuide("player");   // the first visit, once the page is drawn
  // brought up to date right after an instant opening, then every few minutes while it's on show
  let at = Date.now();
  state.onLive = async (tick) => {
    if (tick && Date.now() - at < 4 * 60e3) return;
    at = Date.now();
    const n = await db.profile(mine ? null : ticker).catch(() => null);
    if (!n?.player || !host.isConnected || JSON.stringify(n) === JSON.stringify(d)) return;
    d = n; draw();
  };
}

/* ---------- the page ---------- */
/* ---------- sections that open over time ----------
   The rules for when each section opens are kept on the server and never sent here: the server only says which
   sections are open for this player (d.open) and which opened in the last day (d.fresh). Closed sections send no data. */
const NEW = `<em class="pp-newtag">New</em>`;
function gate(k, d, make) {
  if (!(d.open ?? []).includes(k)) return "";
  const html = typeof make === "function" ? make() : make;
  if (!(d.fresh ?? []).includes(k)) return html;
  return html.replace('class="pp-card', 'class="pp-card pp-new').replace(/(<h2 class="pp-h">[^<]*)/, `$1${NEW}`);
}

function page(d, range, rival) {
  const p = d.player, x = d.index, chg = x.now - x.prev_close;
  const mine = p.me, beat = x.now - d.spx_now;
  return `
  <section class="pp-hero">
    <div class="pp-hero-top">
      <span class="pp-tick">${esc(p.ticker)}</span>
      <span class="pp-rank">${ordinal(p.rank)} of ${p.of}</span>${info("price", "About the share price")}
    </div>
    <div class="pp-price"><b class="num">${idx(x.now)}</b><span class="pp-chg ${tone(chg)}">${chg >= 0 ? "▲" : "▼"} ${Math.abs(chg).toFixed(2)} (${pct((chg / x.prev_close) * 100)}) today</span></div>
    <div class="pp-range" role="group">${[["week", "Week"], ["stage", "Stage"]].map(([k, l]) => `<button data-range="${k}" aria-pressed="${range === k}">${l}</button>`).join("")}</div>
    <div class="pp-chart" data-pp-chart></div>
    <div class="pp-legend">
      <span><i class="me"></i>${esc(p.ticker)}</span><span><i class="spx"></i>S&amp;P 500</span>${d.you ? `<span><i class="you"></i>You (${esc(d.you.ticker)})</span>` : ""}
      <span><i class="dot win"></i>Sold up</span><span><i class="dot loss"></i>Sold down</span>
    </div>
    <div class="pp-verdict ${beat >= 0 ? "up" : "down"}">${beat >= 0 ? "Beating" : "Behind"} the market by <b>${Math.abs(beat).toFixed(2)} points</b> this stage</div>
  </section>

  <section class="pp-card pp-fund">
    <h2 class="pp-h">Fundamentals${info("fund", "What these figures mean")}</h2>
    <div class="pp-nums">
      ${num("Worth", money(d.value))}
      ${num("Stage high", idx(x.high))}
      ${num("Stage low", idx(x.low))}
      ${num("Trades", String(d.numbers.trades))}
      ${num("Swings vs market", d.numbers.beta != null ? `${d.numbers.beta.toFixed(1)}×` : "–")}
      ${num("Biggest dip", `${d.numbers.drawdown.toFixed(1)}%`)}
    </div>
    ${d.numbers.fee_total ? `<div class="pp-fees"><div><span>Fees paid</span><em>${d.numbers.fee_total.trades ? `${d.numbers.fee_total.trades} trade${d.numbers.fee_total.trades === 1 ? "" : "s"} since 28 Dec` : "No trades since 28 Dec"}</em></div><b class="num">${money(d.numbers.fee_total.paid)}</b></div>` : ""}
  </section>

  ${gate("dna", d, () => `<section class="pp-card pp-dna">
    <h2 class="pp-h">Trading DNA${info("dna", "How Trading DNA is worked out")}</h2>
    ${style(d.dna)}
    <div class="pp-dna-row">
      ${ring(d.dna)}
      <div class="pp-wl">
        <div><span>Average win</span><b class="up">${signed(d.dna.avg_win)}</b></div>
        <div><span>Average loss</span><b class="down">${signed(-Math.abs(d.dna.avg_loss))}</b></div>
        <p>${d.dna.avg_win >= Math.abs(d.dna.avg_loss) ? `Wins are <b>${(d.dna.avg_win / Math.abs(d.dna.avg_loss || 1)).toFixed(1)}×</b> the size of losses.` : `Losses are bigger than wins, on average.`}</p>
      </div>
    </div>
    <div class="pp-traits">
      ${trait("Protected with a stop-loss", `${Math.round(d.dna.protected_pct)}%`, d.dna.protected_pct / 100)}
      ${trait("Cash kept", `${Math.round(d.dna.cash_pct)}%`, d.dna.cash_pct / 100)}
      ${trait("Profit locked by a stop-loss", String(d.dna.locks), Math.min(1, d.dna.locks / 5))}
    </div>
  </section>`)}

  ${gate("compare", d, () => compareCard(d, rival))}

  ${gate("hours", d, () => hoursCard(d))}

  ${gate("rhythm", d, () => `<section class="pp-card pp-rhythm">
    <h2 class="pp-h">Rhythm<span>${d.days.filter((x) => x.v > 0).length} of ${d.days.filter((x) => x.v != null).length} days green</span>${info("rhythm", "About the calendar")}</h2>
    ${calendar(d.days)}
    <div class="pp-best"><span>Best day <b class="up">${signed(Math.max(...d.days.map((x) => x.v ?? -1e9)))}</b></span><span>Best weekday <b>${esc(d.best_weekday)}</b></span><span>Streak <b>${d.streak} green</b></span></div>
  </section>`)}

  ${trophies(d)}

  <section class="pp-card">
    ${mine && d.sectors?.length ? `<h2 class="pp-h">Allocation<span>Only you see this</span></h2>
    <div class="pp-sect-bar">${d.sectors.map(([n, v], i) => `<i style="flex:${v};--k:${i}" title="${esc(n)}"></i>`).join("")}</div>
    <ul class="pp-sect">${d.sectors.map(([n, v], i) => `<li style="--k:${i}"><i></i>${esc(n)}<b>${Math.round(v)}%</b></li>`).join("")}</ul>`
    : `<h2 class="pp-h">Allocation</h2>
    <div class="pp-seal" role="img" aria-label="Private">
      <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" class="r1"/><circle cx="32" cy="32" r="25.5" class="r2"/>
        <rect x="22.5" y="29" width="19" height="14.5" rx="3" class="body"/><path d="M26.5 29v-4.2a5.5 5.5 0 0 1 11 0V29" class="shackle"/><circle cx="32" cy="36" r="1.8" class="hole"/></svg>
      <b>Private</b></div>`}
  </section>

  ${gate("notes", d, () => `<section class="pp-card pp-notes">
    <h2 class="pp-h">Analyst notes</h2>
    <ul class="pp-take">${d.takeaways.map((t) => `<li class="${t.kind}"><i>${t.kind === "good" ? "✓" : "!"}</i><p>${t.text}</p></li>`).join("")}</ul>
  </section>`)}
  ${mine && d.more ? `<p class="pp-more">More insights appear here as more of your trading is tracked.</p>` : ""}`;
}

const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
const num = (k, v, small = "") => `<div><span>${k}</span><b class="num">${v}</b>${small ? `<em>${small}</em>` : ""}</div>`;

/* where on the day-trader → investor line their average hold sits */
function style(dna) {
  // three equal zones that match the labels: under a day, 1 to 10 days, longer
  const h = Math.max(0.03, dna.avg_hold_days), lg = Math.log10(h);
  const x = Math.max(3, Math.min(97, h < 1 ? 33 * (lg + 1.5) / 1.5 : h < 10 ? 33 + 34 * lg : 67 + 33 * Math.min(1, lg - 1)));
  const label = h < 1 ? "Day trader" : h < 10 ? "Swing trader" : "Investor";
  const held = h < 1 ? `${Math.max(1, Math.round(h * 6.5))} hours` : `${h.toFixed(1)} days`;
  return `<div class="pp-style">
    <div class="pp-style-top"><b>${label}</b><span>Holds for about ${held} on average</span></div>
    <div class="pp-style-line"><i style="left:${x}%"></i></div>
    <div class="pp-style-l"><span>Day trader</span><span>Swing</span><span>Investor</span></div>
  </div>`;
}

function ring(dna) {
  const r = 36, c = 2 * Math.PI * r, f = dna.sells ? dna.wins / dna.sells : 0;
  return `<div class="pp-ring"><svg viewBox="0 0 90 90" aria-hidden="true">
      <circle cx="45" cy="45" r="${r}" class="bg"/><circle cx="45" cy="45" r="${r}" class="fg" style="stroke-dasharray:${c * f} ${c}"/></svg>
    <div><b>${Math.round(f * 100)}%</b><span>sold up</span></div><em>${dna.wins} of ${dna.sells} sells</em></div>`;
}

const trait = (k, v, f) => `<div class="pp-trait"><div><span>${k}</span><b>${v}</b></div><div class="pp-bar"><i style="width:${Math.max(3, f * 100)}%"></i></div></div>`;

/* one square per day of the stage; weekends only matter for coins, so they're smaller */
function calendar(days) {
  const max = Math.max(...days.map((x) => Math.abs(x.v ?? 0)), 1);
  const weeks = [];
  days.forEach((x, i) => { (weeks[Math.floor(i / 7)] ??= []).push(x); });
  return `<div class="pp-cal">
    <div class="pp-cal-days">${["M", "T", "W", "T", "F", "S", "S"].map((l) => `<span>${l}</span>`).join("")}</div>
    ${weeks.map((w, wi) => `<div class="pp-cal-w"><span class="pp-cal-wk">W${wi + 1}</span>${w.map((x) => {
      if (x.v == null) return `<i class="none" title="${x.d}"></i>`;
      const lvl = Math.max(1, Math.ceil(Math.min(1, Math.abs(x.v) / max) * 4));   // 1 small … 4 the biggest days
      return `<i class="${x.v > 0 ? `g${lvl}` : x.v < 0 ? `r${lvl}` : "flat"}" title="${x.d}: ${signed(x.v)}"></i>`;
    }).join("")}</div>`).join("")}
    <div class="pp-cal-key"><span>Big loss</span><i class="r4"></i><i class="r2"></i><i class="flat"></i><i class="g2"></i><i class="g4"></i><span>Big gain</span></div>
  </div>`;
}

/* ---------- Comparison: you and another player, side by side ---------- */

function compareCard(d, rivalTicker) {
  const p = d.player, mine = p.me;
  // on your page you pick a rival; on a friend's page it's always them against you
  const r = mine ? (d.rivals ?? []).find((x) => x.ticker === rivalTicker) ?? d.rivals?.[0] : d.vs_you;
  if (!r) return `<section class="pp-card pp-cmp"><h2 class="pp-h">Comparison</h2></section>`;
  // you are always on the left
  const L = mine ? { ticker: p.ticker, color: p.color } : { ticker: d.you?.ticker ?? "YOU", color: d.you_color };
  const R = mine ? { ticker: r.ticker, color: r.color } : { ticker: p.ticker, color: p.color };
  const left = d.cmp_self, right = r;
  const h2h = mine ? r.h2h : [r.h2h[1], r.h2h[0]];
  const shared = r.rows ?? [];   // from the server: only stats both players have open
  const key = { "Share price": "price", "Win rate": "win", "Payoff": "payoff", "Protected": "protected", "Green days": "green", "Biggest dip": "dip", "Avg hold": "hold" };
  const rows = [
    ["Share price", (x) => x.price.toFixed(2), "hi", null], ["Win rate", (x) => `${x.win}%`, "hi", "dna"], ["Payoff", (x) => `${x.payoff.toFixed(1)}×`, "hi", "dna"],
    ["Protected", (x) => `${x.protected}%`, "hi", "dna"], ["Green days", (x) => String(x.green), "hi", "rhythm"], ["Biggest dip", (x) => `${x.dip.toFixed(1)}%`, "hi", null],
    ["Avg hold", (x) => x.hold < 1 ? `${Math.max(1, Math.round(x.hold * 6.5))}h` : `${x.hold.toFixed(1)}d`, "", "dna"],
  ].filter((row) => shared.includes(key[row[0]]));
  const score = [0, 0];
  const body = rows.map(([label, f, rule]) => {
    const va = left[key[label]], vb = right[key[label]];
    const w = rule && va !== vb ? (va > vb ? 0 : 1) : -1;
    if (w >= 0) score[w]++;
    const share = rule ? Math.abs(va) / ((Math.abs(va) + Math.abs(vb)) || 1) : 0.5;
    // dips are negative, so the higher number is already the smaller (better) dip; the bar still leans to it
    const sa = label === "Biggest dip" ? 1 - share : share, win = w;
    return `<div class="pp-cmp-row">
      <b class="${win === 0 ? "won" : ""}">${f(left)}</b>
      <div class="pp-cmp-mid"><span>${label}</span><div class="pp-cmp-bar"><i style="width:${(sa * 100).toFixed(1)}%"></i></div></div>
      <b class="${win === 1 ? "won" : ""}">${f(right)}</b></div>`;
  }).join("");
  return `<section class="pp-card pp-cmp" style="--ca:${esc(L.color)};--cb:${esc(R.color)}">
    <h2 class="pp-h">Comparison${info("cmp", "How the comparison works")}</h2>
    ${mine && d.rivals.length > 1 ? `<div class="pp-cmp-pick" role="group">${d.rivals.map((x) => `<button data-rival="${esc(x.ticker)}" aria-pressed="${x.ticker === r.ticker}" style="--c:${esc(x.color)}">${esc(x.ticker)}</button>`).join("")}</div>` : ""}
    <div class="pp-cmp-head">
      <span class="pp-tick" style="--pc:${esc(L.color)}">${esc(L.ticker)}</span>
      <div class="pp-cmp-score"><b>${h2h[0]}</b><i>–</i><b>${h2h[1]}</b><span>days ahead</span></div>
      <span class="pp-tick" style="--pc:${esc(R.color)}">${esc(R.ticker)}</span>
    </div>
    <div class="pp-cmp-rows">${body}</div>
    <p class="pp-cmp-sum">${score[0] === score[1] ? "Level on the stats" : `${score[0] > score[1] ? esc(L.ticker) : esc(R.ticker)} leads ${Math.max(...score)} to ${Math.min(...score)} on the stats`}</p>
  </section>`;
}

/* ---------- When you trade best: the trading day as a vertical timeline ----------
   Open at the top, close at the bottom, ticks every 5 minutes. Down the middle a heat strip shows how often trades
   happen (10-minute blocks); each trade is a dot at its exact minute: wins to the right, losses to the left, further
   out and larger for bigger results. The best and worst are labelled. */
function hoursCard(d) {
  const h = d.hours; if (!h?.trades?.length) return "";
  const T = h.trades, W = 340, top = 22, span = 404, H = top + span + 20;
  const RUL = 44, cx = 196, lane = 112;              // ruler on the left, heat strip at cx, a lane each side of it
  const Y = (m) => top + (m / 390) * span;
  const local = (m) => { const t = h.open_local + m; return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
  let grid = "", ruler = "", flank = "";
  for (let m = 0; m <= 390; m += 5) {
    const major = m % 30 === 0, mid = m % 15 === 0, y = Y(m).toFixed(1);
    const len = major ? 10 : mid ? 6 : 3;
    ruler += `<line x1="${RUL - len}" x2="${RUL}" y1="${y}" y2="${y}" class="tk${major ? " mj" : mid ? " md" : ""}"/>`;
    flank += `<line x1="${cx - 9 - (major ? 5 : mid ? 3.5 : 2)}" x2="${cx - 9}" y1="${y}" y2="${y}" class="fk${major ? " mj" : ""}"/><line x1="${cx + 9}" x2="${cx + 9 + (major ? 5 : mid ? 3.5 : 2)}" y1="${y}" y2="${y}" class="fk${major ? " mj" : ""}"/>`;
    if (major) {
      ruler += `<text x="${RUL - 14}" y="${(+y + 3.5).toFixed(1)}" text-anchor="end" class="tl">${local(m)}</text>`;
      grid += `<line x1="${RUL + 4}" x2="${W - 2}" y1="${y}" y2="${y}" class="gl"/>`;
    }
  }
  // how often: 10-minute blocks down the strip
  const bins = Array(39).fill(0); T.forEach((t) => bins[Math.min(38, Math.floor(t.m / 10))]++);
  const maxB = Math.max(...bins, 1);
  const heat = bins.map((n, i) => `<rect x="${cx - 7}" y="${Y(i * 10).toFixed(1)}" width="14" height="${(Y(10) - top + 0.6).toFixed(1)}" style="opacity:${n ? (0.2 + 0.8 * n / maxB).toFixed(2) : 0.07}" class="hb"/>`).join("");
  let bi = 0, bn = -1; for (let i = 0; i < 37; i++) { const n = bins[i] + bins[i + 1] + bins[i + 2]; if (n > bn) { bn = n; bi = i; } }
  const busy = `<rect x="${cx - 10.5}" y="${Y(bi * 10).toFixed(1)}" width="21" height="${(Y(30) - top).toFixed(1)}" rx="5" class="busy"/>`;
  // each sell at its minute: wins to the right, losses to the left, further out and larger for bigger results
  const max = Math.max(...T.map((t) => Math.abs(t.gain)), 1);
  const lvl = (g) => Math.max(1, Math.ceil(Math.min(1, Math.abs(g) / max) * 4));
  const xOf = (t) => { const f = Math.abs(t.gain) / max; return t.gain >= 0 ? cx + 22 + f * (lane - 16) : cx - 22 - f * (lane - 16); };
  const dots = T.map((t) => `<circle cx="${xOf(t).toFixed(1)}" cy="${Y(t.m).toFixed(1)}" r="${(2.4 + (Math.abs(t.gain) / max) * 3.4).toFixed(1)}" class="${t.gain >= 0 ? `g${lvl(t.gain)}` : `r${lvl(t.gain)}`}"/>`).join("");
  const best = T.reduce((m, t) => (t.gain > m.gain ? t : m), T[0]), worst = T.reduce((m, t) => (t.gain < m.gain ? t : m), T[0]);
  const pin = (t) => {
    const x = xOf(t), y = Y(t.m), up = t.gain >= 0;
    return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${(y - 6).toFixed(1)}" y2="${(y - 13).toFixed(1)}" class="pl ${up ? "up" : "down"}"/>
      <text x="${x.toFixed(1)}" y="${(y - 16).toFixed(1)}" text-anchor="middle" class="pin ${up ? "up" : "down"}">${signed(t.gain)}</text>`;
  };
  return `<section class="pp-card pp-hours">
    <h2 class="pp-h">When ${d.player.me ? "you trade" : "they trade"} best${info("hours", "About this timeline")}</h2>
    <div class="pp-hours-key"><span><i class="l"></i>Losses</span><span><i class="h"></i>How often</span><span><i class="w"></i>Wins</span></div>
    <svg class="pp-time" viewBox="0 0 ${W} ${H}" aria-label="Trades through the trading day">
      ${grid}
      <text x="${cx}" y="12" text-anchor="middle" class="ed">Open</text>
      <line x1="${RUL}" x2="${RUL}" y1="${top}" y2="${top + span}" class="spine"/>
      ${ruler}${flank}${heat}${busy}${dots}${pin(best)}${worst.gain < 0 ? pin(worst) : ""}
      <text x="${cx}" y="${H - 4}" text-anchor="middle" class="ed">Close</text>
    </svg>
    <div class="pp-hours-f">
      <div><span>Busiest</span><b>${local(bi * 10)}–${local(bi * 10 + 30)}</b></div>
      <div><span>Best trade</span><b class="up">${signed(best.gain)}</b><em>at ${local(best.m)}</em></div>
      ${worst.gain < 0 ? `<div><span>Worst trade</span><b class="down">${signed(worst.gain)}</b><em>at ${local(worst.m)}</em></div>` : ""}
    </div>
    ${h.other ? `<p class="pp-hours-o">Plus ${h.other.n} coin trade${h.other.n === 1 ? "" : "s"} outside stock hours</p>` : ""}
  </section>`;
}

/* ---------- the trophy shelf ---------- */
const CUP = (c) => `<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M11 6h18v9a9 9 0 0 1-18 0z" class="cup ${c}"/><path d="M11 9H6a5 5 0 0 0 5 7M29 9h5a5 5 0 0 1-5 7" class="arm ${c}"/><path d="M17 24h6v6h-6z" class="stem ${c}"/><rect x="12" y="30" width="16" height="5" rx="2" class="base ${c}"/><path d="M15 9.5v4" class="shine"/></svg>`;
function trophies(d) {
  const t = d.trophies ?? [];
  const slots = [
    { kind: "day", label: "Day trader", c: "gold" }, { kind: "swing", label: "Swing trader", c: "silver" }, { kind: "podium", label: "Stage podium", c: "bronze" },
  ];
  return `<section class="pp-card pp-shelf">
    <h2 class="pp-h">Trophies<span>${t.length ? `${t.length} won` : "None yet"}</span></h2>
    <div class="pp-shelf-row">${slots.map((s) => {
      const won = t.filter((x) => x.kind === s.kind);
      return `<div class="pp-cup ${won.length ? "won" : "empty"}">${CUP(won.length ? s.c : "ghost")}${won.length > 1 ? `<em>×${won.length}</em>` : ""}
        <span>${s.label}</span><small>${won.length ? esc(won.map((x) => x.when).join(", ")) : "Not yet"}</small></div>`;
    }).join("")}</div>
    <div class="pp-shelf-plank" aria-hidden="true"></div>
  </section>`;
}

function rankSpark(hist, of) {
  const W = 90, H = 26, n = hist.length;
  const y = (r) => 3 + ((r - 1) / Math.max(1, of - 1)) * (H - 6);
  const d = hist.map((r, i) => `${i ? "L" : "M"}${((i / Math.max(1, n - 1)) * W).toFixed(1)},${y(r).toFixed(1)}`).join("");
  return `<svg class="pp-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}"/><circle cx="${W}" cy="${y(hist[n - 1])}" r="3"/></svg>`;
}

/* the price chart: their line, the S&P 500 (and you, on a friend's page), with each sell marked */
function chart(el, d, range) {
  const cut = range === "week" ? d.week_from : 0;
  const S = d.series.filter((q) => q[0] >= cut), M = d.spx.filter((q) => q[0] >= cut), Y = d.you ? d.you.series.filter((q) => q[0] >= cut) : [];
  const all = [...S, ...M, ...Y].map((q) => q[1]);
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo || 1) * 0.15, a = lo - pad, b = hi + pad;
  const t0 = S[0][0], t1 = S[S.length - 1][0];
  const W = 340, H = 170, X = (t) => ((t - t0) / (t1 - t0 || 1)) * W, Yp = (v) => 8 + (1 - (v - a) / (b - a)) * (H - 16);
  const line = (arr) => arr.map((q, i) => `${i ? "L" : "M"}${X(q[0]).toFixed(1)},${Yp(q[1]).toFixed(1)}`).join("");
  const area = `${line(S)} L${X(t1)},${H} L0,${H} Z`;
  const grid = [0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${f * H}" y2="${f * H}" class="g"/>`).join("");
  const base = 100 >= a && 100 <= b ? `<line x1="0" x2="${W}" y1="${Yp(100)}" y2="${Yp(100)}" class="base"/><text x="4" y="${Yp(100) - 4}" class="base-t">100</text>` : "";
  const marks = d.trades.filter((q) => q.t >= t0 && q.kind === "sell").map((q) => {
    const near = S.reduce((m, s) => Math.abs(s[0] - q.t) < Math.abs(m[0] - q.t) ? s : m, S[0]);
    return `<circle cx="${X(near[0])}" cy="${Yp(near[1])}" r="4.2" class="mk ${q.gain >= 0 ? "win" : "loss"}"/>`;
  }).join("");
  const last = S[S.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Price over the ${range}">
    <defs><linearGradient id="ppfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--pc)" stop-opacity=".32"/><stop offset="1" stop-color="var(--pc)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${base}
    <path d="${area}" fill="url(#ppfill)"/>
    <path d="${line(M)}" class="spx"/>
    ${Y.length ? `<path d="${line(Y)}" class="you"/>` : ""}
    <path d="${line(S)}" class="me"/>
    ${marks}
    <circle cx="${X(last[0])}" cy="${Yp(last[1])}" r="5" class="now"/>
  </svg>`;
}

/* ---------- the ⓘ helpers: every explanation lives here, so the page itself stays clean ---------- */
function explain(k, p) {
  const who = p.me ? "you" : p.name;
  const pages = {
    price: ["Share price", [
      ["Starts at 100", "Every player's stock starts each stage at 100.00. 106.40 means up 6.40% on everything put in."],
      ["Today", "The move since the last market close."],
      ["The market", "The dashed line is the S&P 500, the US market, also starting at 100."],
      ["Dots", "Each sell: green if it sold for more than it cost, red if less."]]],
    fund: ["Fundamentals", [
      ["Worth", "Cash plus everything held, at today's prices."],
      ["Stage high and low", "The highest and lowest the share price has been this stage."],
      ["Trades", "Buys and sells this stage."],
      ["Swings vs market", "How much the share price moves compared with the market. 1.0× moves like it; 1.6× swings 60% more."],
      ["Biggest dip", "The biggest drop from a high point this stage."],
      ["Fees paid", "Everything paid in trading fees since they began on 28 December: 20c for each buy and each sell."]]],
    dna: ["Trading DNA", [
      ["Style", "From how long positions are usually held: Day trader under a day, Swing trader 1 to 10 days, Investor longer."],
      ["Sold up", "How many sells came out ahead of what they cost."],
      ["Average win and loss", "The typical profit on a winning sell and the typical loss on a losing one."],
      ["Protected with a stop-loss", "How many positions had a stop-loss set."],
      ["Cash kept", "How much money, on average, wasn't invested."],
      ["Profit locked by a stop-loss", "Stop-losses that sold for more than the position cost."]]],
    cmp: ["Comparison", [
      ["Days ahead", "How many trading days each finished ahead of the other this stage."],
      ["Each row", "The bar leans towards whoever is ahead. The better figure is highlighted. A smaller dip is better."],
      ["Avg hold", "Shown for interest: holding longer or shorter isn't better or worse."]]],
    hours: ["When you trade best", [
      ["The line", "The US trading day from open (top) to close (bottom), in your time. Small ticks every 5 minutes, labels every half hour."],
      ["The strip", "How often trades happen in each 10-minute block: brighter means more. The outlined part is the busiest half hour."],
      ["The dots", "Each sell at the minute it happened: wins to the right, losses to the left. Further out and larger means a bigger result."],
      ["Coins", "Coin trades outside stock hours are counted underneath."]]],
    rhythm: ["Rhythm", [
      ["Each square", `One day of the stage: bright green for ${who === "you" ? "your" : `${who}'s`} best days, deep red for the worst, softer shades for smaller moves.`],
      ["Weekends", "Count only when coins are held, since stocks don't trade then."],
      ["Streak", "Green days in a row, up to today."]]],
  };
  const [title, rows] = pages[k];
  sheet((el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>${title}</h2>
      <ul class="info-list">${rows.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join("")}</ul>
      <button class="btn block" data-ok style="margin-top:16px">Got it</button>`;
    el.querySelector("[data-ok]").onclick = close;
  });
}
