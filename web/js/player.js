// A player's own "stock": every player's share price starts at 100.00 each stage and moves with their returns.
// Your page shows everything; a friend's page keeps what they hold private (no stock names, no allocation).
import { db } from "./data.js";
import { esc, money, signed, pct, tone } from "./fmt.js";
import { state } from "./views.js";
import { icon, sheet } from "./ui.js";
import { runGuide } from "./guide.js";

const go = (h) => { location.hash = h; };
const idx = (n) => n.toFixed(2);
const clamp = (n, a = 0, b = 100) => Math.max(a, Math.min(b, n));
const INFO = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6v.2"/></svg>`;
const info = (k, label) => `<button class="pp-i" type="button" data-ppinfo="${k}" aria-label="${label}">${INFO}</button>`;

export async function playerPage(root, { ticker, mine } = {}) {
  root.innerHTML = `<header class="bar pp-bar"><button class="back" aria-label="Back">${icon.back}</button><h1>${mine ? "Your stock" : ""}</h1></header>
    <div class="pp"><div class="skeleton" style="height:460px;border-radius:28px"></div></div>`;
  root.querySelector(".back").onclick = () => (history.length > 1 && state.prevRoute ? history.back() : go(mine ? "#/" : "#/ladder"));
  let d;
  try { d = await db.profile(mine ? null : ticker); }
  catch { root.querySelector(".pp").innerHTML = `<div class="empty"><b>Couldn't load this player</b>Try again in a moment.</div>`; return; }
  if (!root.isConnected) return;
  const p = d.player;
  root.querySelector(".bar h1").textContent = p.me ? "Your stock" : p.name;
  const host = root.querySelector(".pp");
  host.style.setProperty("--pc", p.color);
  let range = "stage";
  const draw = () => {
    host.innerHTML = page(d, range);
    host.querySelectorAll("[data-range]").forEach((b) => b.onclick = () => { range = b.dataset.range; navigator.vibrate?.(4); draw(); });
    host.querySelectorAll("[data-ppinfo]").forEach((b) => b.onclick = () => explain(b.dataset.ppinfo, p));
    chart(host.querySelector("[data-pp-chart]"), d, range);
  };
  draw();
  runGuide("player");   // the first visit, once the page is drawn
}

/* ---------- the page ---------- */
function page(d, range) {
  const p = d.player, x = d.index, chg = x.now - x.prev_close, mine = p.me, beat = x.now - d.spx_now;
  return `
  <section class="pp-hero">
    <span class="pp-mark" aria-hidden="true">${esc(p.ticker)}</span>
    <div class="pp-hero-top"><span class="pp-tick">${esc(p.ticker)}</span>
      <span class="pp-rank ${p.rank === 1 ? "first" : ""}">${ordinal(p.rank)} of ${p.of}</span>${info("price", "About the share price")}</div>
    <div class="pp-price"><b class="num">${idx(x.now)}</b>
      <span class="pp-chg ${tone(chg)}">${chg >= 0 ? "▲" : "▼"} ${Math.abs(chg).toFixed(2)} <em>${pct((chg / x.prev_close) * 100)}</em></span></div>
    <div class="pp-range" role="group">${[["week", "Week"], ["stage", "Stage"]].map(([k, l]) => `<button data-range="${k}" aria-pressed="${range === k}">${l}</button>`).join("")}</div>
    <div class="pp-chart" data-pp-chart></div>
    <div class="pp-legend"><span><i class="me"></i>${esc(p.ticker)}</span><span><i class="spx"></i>S&amp;P 500</span>${d.you ? `<span><i class="you"></i>${esc(d.you.ticker)}</span>` : ""}<span><i class="dot win"></i>Sold up</span><span><i class="dot loss"></i>Sold down</span></div>
    <div class="pp-verdict ${beat >= 0 ? "up" : "down"}"><span>vs S&amp;P 500</span><b>${beat >= 0 ? "+" : "−"}${Math.abs(beat).toFixed(2)} pts</b></div>
  </section>

  <section class="pp-card pp-fund">
    <h2 class="pp-h">Fundamentals${info("fund", "What these figures mean")}</h2>
    <div class="pp-nums">
      ${num("Worth", money(d.value))}
      ${num("Stage range", `${idx(x.low)}<i>–</i>${idx(x.high)}`)}
      ${num("Trades", `${d.numbers.trades}<small>${d.numbers.trades_week} this week</small>`)}
      ${num("Beta", `${d.numbers.beta.toFixed(2)}`)}
      ${num("Max drawdown", `${d.numbers.drawdown.toFixed(1)}%`, "down")}
      ${num("Top-ups", money(d.topups))}
    </div>
  </section>

  ${dnaCard(d)}

  <section class="pp-card pp-rhythm">
    <h2 class="pp-h">Rhythm<span>${d.days.filter((q) => q.v > 0).length} of ${d.days.filter((q) => q.v != null).length} days green</span>${info("rhythm", "About the calendar")}</h2>
    ${calendar(d.days)}
    <div class="pp-best"><div><span>Best day</span><b class="up">${signed(Math.max(...d.days.map((q) => q.v ?? -1e9)))}</b></div><div><span>Best weekday</span><b>${esc(d.best_weekday)}</b></div><div><span>Streak</span><b>${d.streak} green</b></div></div>
  </section>

  <section class="pp-card pp-alloc">
    <h2 class="pp-h">Allocation</h2>
    ${mine && d.sectors?.length ? `
      <div class="pp-sect-bar">${d.sectors.map(([n, v], i) => `<i style="flex:${v};--k:${i}" title="${esc(n)}"></i>`).join("")}</div>
      <ul class="pp-sect">${d.sectors.map(([n, v], i) => `<li style="--k:${i}"><i></i>${esc(n)}<b>${Math.round(v)}%</b></li>`).join("")}</ul>
      <p class="pp-only">Visible only to you</p>`
    : `<div class="pp-seal" role="img" aria-label="Private">
        <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" class="r1"/><circle cx="32" cy="32" r="25.5" class="r2"/>
          <rect x="22.5" y="29" width="19" height="14.5" rx="3" class="body"/><path d="M26.5 29v-4.2a5.5 5.5 0 0 1 11 0V29" class="shackle"/><circle cx="32" cy="36" r="1.8" class="hole"/></svg>
        <b>Private</b></div>`}
  </section>

  <section class="pp-card pp-take">
    <h2 class="pp-h">Analyst notes</h2>
    <ul>${d.takeaways.map((t) => `<li class="${t.kind}"><i>${t.kind === "good" ? "✓" : "!"}</i><p>${t.text}</p></li>`).join("")}</ul>
    <div class="pp-rankline"><span>Rank this stage</span>${rankSpark(d.rank_hist, p.of)}<b>${d.rank_hist.join(" → ")}</b></div>
  </section>`;
}

const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
const num = (k, v, cls = "") => `<div><span>${k}</span><b class="num ${cls}">${v}</b></div>`;

/* ---------- Trading DNA: a helix of their sells and a six-trait profile ---------- */
export function dnaScores(dna, n) {
  return {
    Patience: clamp((Math.log10(Math.max(0.04, dna.avg_hold_days)) + 1.4) / 2.9 * 100),
    Accuracy: clamp(dna.sells ? (dna.wins / dna.sells) * 100 : 0),
    Payoff: clamp((dna.avg_win / Math.max(0.01, Math.abs(dna.avg_loss)) - 0.5) / 2.5 * 100),
    Discipline: clamp(dna.protected_pct),
    Activity: clamp((n.trades_week / 25) * 100),
    Steadiness: clamp(100 + n.drawdown * 10),
  };
}
function archetype(dna, sc) {
  const h = dna.avg_hold_days, base = h < 1 ? "Day Trader" : h < 10 ? "Swing Trader" : "Investor";
  const top = Object.entries(sc).filter(([k]) => k !== "Patience").sort((a, b) => b[1] - a[1])[0];
  const word = { Accuracy: "Sharp", Payoff: "Clinical", Discipline: "Disciplined", Activity: "Active", Steadiness: "Steady" }[top[0]];
  return top[1] >= 55 ? `${word} ${base}` : base;
}

function dnaCard(d) {
  const sc = dnaScores(d.dna, d.numbers), you = d.you_dna ? dnaScores(d.you_dna, d.you_numbers) : null;
  const sells = d.trades.filter((q) => q.kind === "sell").slice(-18);
  return `<section class="pp-card pp-dna">
    <h2 class="pp-h">Trading DNA${info("dna", "How Trading DNA is worked out")}</h2>
    <div class="pp-arch"><b>${archetype(d.dna, sc)}</b></div>
    ${helix(sells)}
    ${radar(sc, you)}
    <div class="pp-dna-stats">
      <div><span>Win rate</span><b>${d.dna.sells ? Math.round((d.dna.wins / d.dna.sells) * 100) : 0}%</b><em>${d.dna.wins} of ${d.dna.sells}</em></div>
      <div><span>Payoff</span><b>${(d.dna.avg_win / Math.max(0.01, Math.abs(d.dna.avg_loss))).toFixed(1)}×</b><em><span class="up">${signed(d.dna.avg_win)}</span> / <span class="down">${signed(-Math.abs(d.dna.avg_loss)).replace(".00", "")}</span></em></div>
      <div><span>Avg hold</span><b>${d.dna.avg_hold_days < 1 ? `${Math.max(1, Math.round(d.dna.avg_hold_days * 6.5))}h` : `${d.dna.avg_hold_days.toFixed(1)}d`}</b><em>${d.dna.locks} profit lock${d.dna.locks === 1 ? "" : "s"}</em></div>
    </div>
  </section>`;
}

/* two strands in the player's colour; each rung is one sell, green for up and red for down, stronger for bigger */
function helix(sells) {
  const W = 320, H = 78, mid = H / 2, A = 24, n = Math.max(2, sells.length), k = (Math.PI * 2 * 2.2) / W;
  const strand = (ph) => { let d = ""; for (let x = 0; x <= W; x += 4) d += `${x ? "L" : "M"}${x},${(mid + A * Math.sin(k * x + ph)).toFixed(1)}`; return d; };
  const big = Math.max(...sells.map((q) => Math.abs(q.gain)), 1);
  const rungs = sells.map((q, i) => {
    const x = 10 + (i * (W - 20)) / (n - 1), y1 = mid + A * Math.sin(k * x), y2 = mid + A * Math.sin(k * x + Math.PI);
    const front = Math.cos(k * x) > 0, a = 0.45 + 0.55 * (Math.abs(q.gain) / big);
    return `<line x1="${x}" x2="${x}" y1="${y1}" y2="${y2}" class="${q.gain >= 0 ? "win" : "loss"}" style="opacity:${(front ? a : a * 0.5).toFixed(2)}"/>
      <circle cx="${x}" cy="${y1}" r="2.6" class="n"/><circle cx="${x}" cy="${y2}" r="2.6" class="n"/>`;
  }).join("");
  return `<div class="pp-helix"><svg viewBox="0 0 ${W} ${H}" aria-label="Recent sells: green up, red down">
      <path d="${strand(Math.PI)}" class="s back"/>${rungs}<path d="${strand(0)}" class="s front"/></svg>
    <span>Last ${sells.length} sells</span></div>`;
}

/* six traits on a hexagon; on a friend's page your own shape is drawn over theirs */
function radar(sc, you) {
  const keys = Object.keys(sc), R = 74, cx = 120, cy = 104;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / keys.length; return [cx + Math.cos(a) * R * v / 100, cy + Math.sin(a) * R * v / 100]; };
  const poly = (vals) => vals.map((v, i) => pt(i, Math.max(6, v)).map((n) => n.toFixed(1)).join(",")).join(" ");
  const rings = [25, 50, 75, 100].map((r) => `<polygon points="${poly(keys.map(() => r))}" class="ring${r === 100 ? " out" : ""}"/>`).join("");
  const spokes = keys.map((_, i) => { const [x, y] = pt(i, 100); return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="spoke"/>`; }).join("");
  const labels = keys.map((k, i) => {
    const [x, y] = pt(i, 128), anchor = Math.abs(x - cx) < 4 ? "middle" : x > cx ? "start" : "end";
    return `<text x="${x}" y="${y + 4}" text-anchor="${anchor}" class="lb">${k}</text><text x="${x}" y="${y + 17}" text-anchor="${anchor}" class="vl">${Math.round(sc[k])}</text>`;
  }).join("");
  const dots = keys.map((k, i) => { const [x, y] = pt(i, Math.max(6, sc[k])); return `<circle cx="${x}" cy="${y}" r="3.2" class="vx"/>`; }).join("");
  return `<div class="pp-radar"><svg viewBox="0 0 240 216" aria-label="Six trading traits">
      ${rings}${spokes}
      ${you ? `<polygon points="${poly(keys.map((k) => you[k]))}" class="you"/>` : ""}
      <polygon points="${poly(keys.map((k) => sc[k]))}" class="shape"/>${dots}${labels}</svg>
    ${you ? `<div class="pp-radar-key"><span><i class="me"></i>Them</span><span><i class="you"></i>You</span></div>` : ""}</div>`;
}

/* one square per day of the stage; weekends only matter for coins */
function calendar(days) {
  const max = Math.max(...days.map((q) => Math.abs(q.v ?? 0)), 1);
  const weeks = [];
  days.forEach((q, i) => { (weeks[Math.floor(i / 7)] ??= []).push(q); });
  return `<div class="pp-cal">
    <div class="pp-cal-days">${["M", "T", "W", "T", "F", "S", "S"].map((l) => `<span>${l}</span>`).join("")}</div>
    ${weeks.map((w, wi) => `<div class="pp-cal-w"><span class="pp-cal-wk">W${wi + 1}</span>${w.map((q) => {
      if (q.v == null) return `<i class="none" title="${q.d}"></i>`;
      const a = 0.22 + 0.78 * Math.min(1, Math.abs(q.v) / max);
      return `<i class="${q.v > 0 ? "up" : q.v < 0 ? "down" : "flat"}" style="--a:${a.toFixed(2)}" title="${q.d}: ${signed(q.v)}"></i>`;
    }).join("")}</div>`).join("")}
  </div>`;
}

function rankSpark(hist, of) {
  const W = 90, H = 26, n = hist.length;
  const y = (r) => 3 + ((r - 1) / Math.max(1, of - 1)) * (H - 6);
  const d = hist.map((r, i) => `${i ? "L" : "M"}${((i / Math.max(1, n - 1)) * W).toFixed(1)},${y(r).toFixed(1)}`).join("");
  return `<svg class="pp-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}"/><circle cx="${W}" cy="${y(hist[n - 1])}" r="3"/></svg>`;
}

/* the price chart: their line, the S&P 500 (and you, on a friend's page), with each sell marked */
function chart(el, d, range) {
  if (!el) return;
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
    return `<circle cx="${X(near[0])}" cy="${Yp(near[1])}" r="4" class="mk ${q.gain >= 0 ? "win" : "loss"}"/>`;
  }).join("");
  const last = S[S.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Share price over the ${range}">
    <defs><linearGradient id="ppfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--pc)" stop-opacity=".30"/><stop offset="1" stop-color="var(--pc)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${base}<path d="${area}" fill="url(#ppfill)"/><path d="${line(M)}" class="spx"/>
    ${Y.length ? `<path d="${line(Y)}" class="you"/>` : ""}<path d="${line(S)}" class="me"/>${marks}
    <circle cx="${X(last[0])}" cy="${Yp(last[1])}" r="5" class="now"/></svg>`;
}

/* ---------- the ⓘ helpers: every explanation lives here, so the page itself stays clean ---------- */
function explain(k, p) {
  const who = p.me ? "you" : p.name;
  const pages = {
    price: ["Share price", [
      ["Starts at 100", "Every player's stock starts each stage at 100.00. 106.40 means up 6.40% on everything put in."],
      ["Today", "The move since the last market close."],
      ["vs S&P 500", "How many points ahead of (or behind) the US market over the same time. Both start at 100."],
      ["Dots", "Each sell: green if it sold for more than it cost, red if less."]]],
    fund: ["Fundamentals", [
      ["Worth", "Cash plus everything held, at today's prices."],
      ["Stage range", "The lowest and highest the share price has been this stage."],
      ["Trades", "Buys and sells this stage, and how many this week."],
      ["Beta", "How much the share price swings compared with the market. 1.00 moves like it; 1.60 swings 60% more."],
      ["Max drawdown", "The biggest drop from a high point this stage."],
      ["Top-ups", "Cash the game added this stage. Think of it as a dividend."]]],
    dna: ["Trading DNA", [
      ["The helix", "Each rung is one of the most recent sells: green sold up, red sold down. Stronger colour means a bigger result."],
      ["Patience", "How long positions are usually held."],
      ["Accuracy", "How often sells come out ahead."],
      ["Payoff", "How big the average win is compared with the average loss."],
      ["Discipline", "How often positions were protected with a stop-loss."],
      ["Activity", "How many trades in a week."],
      ["Steadiness", "How small the drops from a high point have been."],
      ["Style", "Day Trader holds under a day, Swing Trader 1 to 10 days, Investor longer. The word in front is the strongest trait."]]],
    rhythm: ["Rhythm", [
      ["Each square", `One day of the stage: green when ${who} finished up, red when down. Stronger colour means a bigger day.`],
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
