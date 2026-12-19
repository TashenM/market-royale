// A player's own "stock": every player's share price starts at 100.00 each stage and moves with their returns.
// Your page shows everything; a friend's page hides what they hold (no stock names, no sector mix).
import { db } from "./data.js";
import { esc, money, signed, pct, tone } from "./fmt.js";
import { state } from "./views.js";
import { icon } from "./ui.js";

const go = (h) => { location.hash = h; };
const pts = (n) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}`;
const idx = (n) => n.toFixed(2);

export async function playerPage(root, { ticker, mine } = {}) {
  root.innerHTML = `<header class="bar pp-bar"><button class="back" aria-label="Back">${icon.back}</button><h1 style="font-size:20px">${mine ? "Your stock" : "Player"}</h1></header>
    <div class="pp"><div class="skeleton" style="height:420px;border-radius:26px"></div></div>`;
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
  const draw = () => { host.innerHTML = page(d, range); wire(); };
  const wire = () => {
    host.querySelectorAll("[data-range]").forEach((b) => b.onclick = () => { range = b.dataset.range; navigator.vibrate?.(4); draw(); });
    host.querySelector("[data-pp-chart]") && chart(host.querySelector("[data-pp-chart]"), d, range);
  };
  draw();
}

/* ---------- the page ---------- */
function page(d, range) {
  const p = d.player, x = d.index, chg = x.now - x.prev_close, gain = x.now - 100;
  const mine = p.me, beat = x.now - d.spx_now;
  return `
  <section class="pp-hero">
    <div class="pp-hero-top">
      <span class="pp-tick">${esc(p.ticker)}</span>
      <span class="pp-rank">${ordinal(p.rank)} of ${p.of}</span>
    </div>
    <div class="pp-name">${mine ? `${esc(p.name)}, this is you` : esc(p.name)}</div>
    <div class="pp-price"><b class="num">${idx(x.now)}</b><span class="pp-chg ${tone(chg)}">${chg >= 0 ? "▲" : "▼"} ${Math.abs(chg).toFixed(2)} (${pct((chg / x.prev_close) * 100)}) today</span></div>
    <p class="pp-explain">Starts at 100 each stage. ${idx(x.now)} means ${mine ? "you're" : `${esc(p.name)} is`} ${gain >= 0 ? "up" : "down"} ${Math.abs(gain).toFixed(2)}% on everything put in.</p>
    <div class="pp-range" role="group">${[["week", "Week"], ["stage", "Stage"]].map(([k, l]) => `<button data-range="${k}" aria-pressed="${range === k}">${l}</button>`).join("")}</div>
    <div class="pp-chart" data-pp-chart></div>
    <div class="pp-legend">
      <span><i class="me"></i>${esc(p.ticker)}</span><span><i class="spx"></i>S&amp;P 500</span>${d.you ? `<span><i class="you"></i>You (${esc(d.you.ticker)})</span>` : ""}
      <span><i class="dot win"></i>Sold up</span><span><i class="dot loss"></i>Sold down</span>
    </div>
    <div class="pp-verdict ${beat >= 0 ? "up" : "down"}">${beat >= 0 ? "Beating" : "Behind"} the market by <b>${Math.abs(beat).toFixed(2)} points</b> this stage</div>
  </section>

  <section class="pp-card">
    <h2 class="pp-h">The numbers</h2>
    <div class="pp-nums">
      ${num("Worth", money(d.value), "cash and holdings")}
      ${num("Stage high", idx(x.high), `low ${idx(x.low)}`)}
      ${num("Trades", String(d.numbers.trades), `${d.numbers.trades_week} this week`)}
      ${num("Swings vs market", `${d.numbers.beta.toFixed(1)}×`, d.numbers.beta >= 1.3 ? "bolder than the market" : d.numbers.beta <= 0.8 ? "calmer than the market" : "about like the market")}
      ${num("Biggest dip", `${d.numbers.drawdown.toFixed(1)}%`, "from its high")}
      ${num("Top-ups", money(d.topups), "the game's dividends")}
    </div>
  </section>

  <section class="pp-card pp-dna">
    <h2 class="pp-h">Trading DNA</h2>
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
      ${trait("Protected", `${Math.round(d.dna.protected_pct)}%`, "of positions had a stop-loss", d.dna.protected_pct / 100)}
      ${trait("Cash kept", `${Math.round(d.dna.cash_pct)}%`, "of money, on average, not invested", d.dna.cash_pct / 100)}
      ${trait("Profit locked", String(d.dna.locks), d.dna.locks === 1 ? "stop-loss sold in profit" : "stop-losses sold in profit", Math.min(1, d.dna.locks / 5))}
    </div>
  </section>

  <section class="pp-card">
    <h2 class="pp-h">Rhythm<span>${d.days.filter((x) => x.v > 0).length} green days of ${d.days.filter((x) => x.v != null).length}</span></h2>
    ${calendar(d.days)}
    <div class="pp-best"><span>Best day <b class="up">${signed(Math.max(...d.days.map((x) => x.v ?? -1e9)))}</b></span><span>Best weekday <b>${esc(d.best_weekday)}</b></span><span>Streak <b>${d.streak} green</b></span></div>
  </section>

  ${mine && d.sectors?.length ? `<section class="pp-card">
    <h2 class="pp-h">Where your money goes<span>Only you see this</span></h2>
    <div class="pp-sect-bar">${d.sectors.map(([n, v], i) => `<i style="flex:${v};--k:${i}" title="${esc(n)}"></i>`).join("")}</div>
    <ul class="pp-sect">${d.sectors.map(([n, v], i) => `<li style="--k:${i}"><i></i>${esc(n)}<b>${Math.round(v)}%</b></li>`).join("")}</ul>
  </section>` : ""}

  <section class="pp-card">
    <h2 class="pp-h">${mine ? "What your trading says" : `What ${esc(p.name)}'s trading says`}</h2>
    <ul class="pp-take">${d.takeaways.map((t) => `<li class="${t.kind}"><i>${t.kind === "good" ? "✓" : "!"}</i><p>${t.text}</p></li>`).join("")}</ul>
    <div class="pp-rankline"><span>Rank this stage</span>${rankSpark(d.rank_hist, p.of)}<b>${d.rank_hist.join(" → ")}</b></div>
  </section>
  ${mine ? "" : `<p class="pp-private">What ${esc(p.name)} holds stays private.</p>`}`;
}

const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
const num = (k, v, sub) => `<div><span>${k}</span><b class="num">${v}</b><em>${sub}</em></div>`;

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

const trait = (k, v, sub, f) => `<div class="pp-trait"><div><span>${k}</span><b>${v}</b></div><div class="pp-bar"><i style="width:${Math.max(3, f * 100)}%"></i></div><em>${sub}</em></div>`;

/* one square per day of the stage; weekends only matter for coins, so they're smaller */
function calendar(days) {
  const max = Math.max(...days.map((x) => Math.abs(x.v ?? 0)), 1);
  const weeks = [];
  days.forEach((x, i) => { (weeks[Math.floor(i / 7)] ??= []).push(x); });
  return `<div class="pp-cal">
    <div class="pp-cal-days">${["M", "T", "W", "T", "F", "S", "S"].map((l) => `<span>${l}</span>`).join("")}</div>
    ${weeks.map((w, wi) => `<div class="pp-cal-w"><span class="pp-cal-wk">W${wi + 1}</span>${w.map((x) => {
      if (x.v == null) return `<i class="none" title="${x.d}"></i>`;
      const a = 0.18 + 0.82 * Math.min(1, Math.abs(x.v) / max);
      return `<i class="${x.v > 0 ? "up" : x.v < 0 ? "down" : "flat"}" style="--a:${a.toFixed(2)}" title="${x.d}: ${signed(x.v)}"></i>`;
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
