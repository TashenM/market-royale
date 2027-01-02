// The welcome guide: "Welcome to the market, rookie", then a short spotlight tour on each tab
// the first time a player opens it, plus tours for the trade deck and its protection options.
import { db } from "./data.js";
import { esc, whenOpens } from "./fmt.js";
import { state, refreshHome, feeAt } from "./views.js";

const SVGNS = "http://www.w3.org/2000/svg";
let busy = false, queued = null;

/* ── what's been seen ── */
async function me() { return (state.home ?? await refreshHome().catch(() => null))?.me ?? null; }
function seen(m, key) { const g = m?.guide ?? {}; return !!(g.all || g[key]); }
async function mark(key) {
  const m = await me(); if (!m) return;
  m.guide = { ...(m.guide ?? {}), [key]: true };
  try { await db.saveGuide(m.id, m.guide); } catch { /* try again next time */ }
}
export async function replayGuide() {
  const m = await me(); if (!m) return;
  m.guide = {};
  await db.saveGuide(m.id, {});
}

/* ── the tours ── */
function opensLine() {
  const c = state.home?.clock;
  if (c?.is_open) return "The market is open now.";
  return `The market opens ${whenOpens(c?.next_open)}.`;
}
const TOURS = {
  home: () => [
    { sel: ".arena .big", title: "Your earnings", text: "How much you've made or lost from trading. Weekly top-ups aren't counted." },
    { sel: ".split2", title: "Stocks and crypto", text: "The same total, split between stocks and crypto." },
    { sel: ".weekstrip", title: "This week", text: "Stocks trade Monday to Friday. Market holidays and early closes are marked here." },
    { sel: "[data-hours]", title: "Trading hours", text: "When stocks and crypto trade, and when the week ends." },
    { sel: "[data-rankcard] .radar", title: "Where you stand", text: "How much you need to move up a rank, and how close the player behind you is." },
    { sel: ".pospre", title: "Positions", text: "Your biggest positions. Tap Manage to see them all and act on them." },
    { sel: '.tabs a[href="#/trade"]', title: "Trade", text: "Search for a stock and buy it here." },
    { title: "You're ready", text: opensLine(), done: "Done" },
  ],
  positions: () => [
    { sel: ".hsum", title: "At a glance", text: "What you've put in, what it's worth now, your profit and today's move." },
    { sel: ".hbar", title: "Sort and filter", text: "Sort by value, profit or today's move." },
    { sel: ".hlist .hrow", title: "Tap one to manage it", text: "See today's chart, your numbers and your stop-loss, then buy more, sell or protect it right here.", done: "Done" },
  ],
  ladder: () => [
    { sel: ".race-chart", title: "The race", text: "Everyone's earnings over the week. Drag across the chart to see any moment." },
    { sel: ".xboard .wl, .xboard .xrow", title: "Rankings", text: "1st place holds the black card, 2nd platinum and 3rd gold. Trophies show awards won." },
    { sel: ".xboard [data-brk]", title: "Breakdown", text: "Tap anyone's total to see it split into stocks and crypto, and how they're playing." },
    { sel: ".screen > .seg", title: "Today, week, stage and season", text: "Switch between today, this week, the whole stage and the season standings." },
  ],
  trade: () => [
    { sel: ".search", title: "Search", text: "Type a company, a brand or a product, like “iPhone” or “Coke”." },
    { sel: ".cats", title: "Browse", text: "Not sure what to look for? Pick a category." },
    { sel: '[data-cat="crypto"]', title: "Crypto", text: "Coins like Bitcoin trade 24/7, weekends included." },
    { sel: ".results .rows .row", parts: [".tile", ".min .t1", ".min .t2"], title: "Stock details", text: "Tap a stock to see its price and chart." },
  ],
  stock: () => [
    { sel: ".screen .chart", title: "Price chart", text: "How the price has moved. Choose a time range below it." },
    { sel: '[data-act="buy"]', title: "Buy", text: "Tap Buy to choose how much to spend." },
  ],
  player: () => [
    { sel: ".pp-price", title: "Share price", text: "Every player starts each stage at 100, and it moves with their returns. The chart shows it against the S&P 500." },
    { sel: ".pp-fund", title: "Fundamentals", text: "The key figures. Tap ⓘ on any section to see what each one means." },
    { sel: ".pp-dna", title: "Trading DNA", text: "A trading style worked out from real trades: how long positions are held, how often sells come out ahead, and how carefully risk is handled." },
    { sel: ".pp-cmp", title: "Comparison", text: "Side by side with another player, and how many days each finished ahead." },
    { sel: ".pp-notes", title: "Analyst notes", text: "Strengths and things to watch, in plain words.", done: "Done" },
  ],
  insights: () => [
    { sel: ".insights .ins", title: "Insights", text: "Volume, trend and the past year at a glance, each with a line on what it means. Scroll down for earnings, analysts and news.", done: "Got it" },
  ],
  deck: () => [
    { sel: ".deck .amount", title: "Amount", text: "Choose how much you want to spend on this company's shares. You can buy part of a share." },
    { sel: ".deck .gauge", title: "Your cash", text: "Shows how much of your cash this uses." },
    { sel: ".deck .price-row", title: "Now or at a price", text: "Buy at the live price, or set a price and the order waits until the stock gets there." },
    { sel: ".deck .protect-row:not(.price-row)", title: "Stop-loss and take-profit", text: "Optional automatic sells: one if the price falls to a level you set, one if it rises to a level you set." },
    { sel: ".deck .go", title: "Confirm", text: "Slide all the way across to place the order. If the market is closed, it goes through when the market opens.", done: "Done" },
  ],
  fee: () => [
    { sel: ".deck .go", title: `${Math.round(feeAt() * 100)}c per trade`, text: "Every buy and every sell costs this, and the amounts here already include it. Fewer, better trades keep more of your profit.", done: "Got it" },
  ],
  protect: () => [
    { sel: ".rail", title: "Set your levels", text: "Drag the red marker for your stop-loss and the green marker for your take-profit." },
    { sel: ".exitcards", title: "What happens", text: "Each side shows the price it sells at and roughly what you'd gain or lose. Use the switch to turn either one off.", done: "Done" },
  ],
  profit: () => [
    feeAt() ? { sel: ".rail-paid", title: "Break even", text: "Sell above this line and you're in profit, fees included." }
      : { sel: ".rail-paid", title: "What you paid", text: "This line is your buy price. Everything between it and Now is profit." },
    { sel: ".exitcard.stop", title: "Lock in a gain", text: `Put your stop-loss in the green and it only sells if the price drops back to it, so you keep that profit. ${feeAt() ? "Break even gets back what you paid, fees included." : "Break even puts it right at what you paid."}`, done: "Done" },
  ],
  limit: () => [
    { sel: ".limit .lp-price", title: "Your price", text: "Tap it to type a price, or nudge it with − and +. Below the live price waits for a dip; above waits for a climb." },
    { sel: ".limit .lp-rail", title: "Now and yours", text: "Where your price sits against the live price. Drag the dot to move it." },
    { sel: ".limit .lp-chips", title: "Quick picks", text: "Jump a few percent either way. Now buys at the live price instead." },
    { sel: ".limit .lp-note", title: "What happens", text: "The order waits until the stock reaches your price, or until you cancel it.", done: "Done" },
  ],
  activity: () => [
    { sel: ".screen > .seg", title: "Group", text: "Trades from everyone in the game. You see the amount and the result, not the stock." },
    { sel: ".fi .reacts", title: "Reactions", text: "Tap + to react to a trade." },
    { sel: '[data-tab="mine"]', title: "Mine", text: "Your own trade history.", done: "Done" },
  ],
};

/** Called after each screen renders. Shows the welcome first, then that screen's tour once. */
export async function runGuide(key) {
  if (busy) { queued = key; return; }
  const m = await me(); if (!m || m.guide?.all) return;
  if (!seen(m, "welcome")) {
    busy = true;
    const go = await welcome(m);
    await mark("welcome");
    busy = false;
    if (!go) { await mark(key); return; }
  }
  if (!TOURS[key] || seen(m, key)) return;
  // Wait for the real screen: before a stage is running, home and ladder show placeholders the tour would misread.
  if (NEEDS[key] && !document.querySelector(NEEDS[key])) return;
  await tour(key);
}
const NEEDS = { home: ".weekstrip", ladder: ".race-chart", player: ".pp-hero" };
/** Tours inside sheets: the trade deck and its protect panel. */
export async function runSheetGuide(key) {
  if (busy) return;
  const m = await me(); if (!m || seen(m, key) || !seen(m, "welcome")) return;
  await new Promise((r) => setTimeout(r, 420));   // let the sheet finish sliding up
  await tour(key);
  return true;
}

async function tour(key) {
  // two callers can arrive together (a screen starting its own tour and the router): only one guide at a time
  if (busy || document.querySelector(".gd")) return;
  const steps = TOURS[key]().filter((s) => !s.sel || document.querySelector(s.sel));
  if (!steps.length) return;
  busy = true;
  await coach(steps);
  await mark(key);
  busy = false;
  if (queued) { const k = queued; queued = null; setTimeout(() => runGuide(k), 200); }
}

/* ── the welcome ── */
function welcome(m) {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "gw";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "gw-t");
    el.innerHTML = `<div class="gw-card">
      <svg class="gw-chart" viewBox="0 0 360 150" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="gwf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3df0b0" stop-opacity=".35"/><stop offset="1" stop-color="#3df0b0" stop-opacity="0"/></linearGradient></defs>
        <path class="gw-area" d="M0,130 L40,118 L80,124 L120,96 L160,104 L200,70 L240,78 L280,40 L320,46 L360,12 L360,150 L0,150Z" fill="url(#gwf)"/>
        <path class="gw-line" d="M0,130 L40,118 L80,124 L120,96 L160,104 L200,70 L240,78 L280,40 L320,46 L360,12"/>
      </svg>
      <div class="gw-cards" aria-hidden="true">
        <span class="rc t3"><span class="rc-name">Gold</span><i class="rc-chip"></i><b>3<small>rd</small></b></span>
        <span class="rc t2"><span class="rc-name">Platinum</span><i class="rc-chip"></i><b>2<small>nd</small></b></span>
        <span class="rc t1"><span class="rc-name">Black</span><i class="rc-chip"></i><i class="rc-holo"></i><b>1<small>st</small></b></span>
      </div>
      <div class="gw-pages">
        <section class="gw-page p1" aria-label="Welcome">
          <h1 id="gw-t">Welcome to the market, rookie</h1>
          <ul class="gw-beats">
            <li style="--i:0"><span class="gw-ic">$</span><div><b>Trade real US stocks and crypto</b>Buy and sell shares in any US company, and crypto any time of day, at real market prices with game money.</div></li>
            <li style="--i:1"><span class="gw-ic gold">♛</span><div><b>Compete with your friends</b>Everyone starts each stage with the same $1,000. The biggest profit tops the leaderboard.</div></li>
            <li style="--i:2"><span class="gw-ic up">▲</span><div><b>Win weeks, stages and the season</b>Every week and every stage has a winner, and stage results earn points toward the season title.</div></li>
          </ul>
          <button class="btn block gw-go" data-next>Next</button>
        </section>
        <section class="gw-page p2" aria-label="How the competition works" aria-hidden="true">
          <h1 class="gw-h2">How the competition works</h1>
          <div class="cg" aria-hidden="true">
            <div class="cg-season"><span class="crown"></span><b>Season</b><span>4 stages. Most points wins.</span></div>
            <div class="cg-stages">${[1, 2, 3, 4].map((n) => `<span class="${n === 1 ? "on" : ""}">Stage ${n}</span>`).join("")}</div>
            <svg class="cg-fan" viewBox="0 0 300 26" preserveAspectRatio="none"><path d="M38 0 C38 14, 50 14, 50 26 M38 0 C38 14, 150 12, 150 26 M38 0 C38 14, 250 12, 250 26"/></svg>
            <div class="cg-weeks"><span><i>Week 1</i><b class="dn">−$80</b></span><span><i>Week 2</i><b class="up">+$125</b></span><span><i>Week 3</i><b class="up">+$40</b></span></div>
            <div class="cg-sum"><span class="cg-plus">Added together</span><span class="cg-total"><i>Stage total</i><b>+$85</b></span><span class="cg-arrow">→</span><span class="cg-pts"><i>1st place</i><b>+10 pts</b></span></div>
          </div>
          <ul class="cg-rules">
            <li><b>Week</b>Your profit from Monday to Sunday. Top-ups don't count, losses do.</li>
            <li><b>Stage</b>Your 3 weeks added together. Everyone resets to $1,000 when a new stage starts.</li>
            <li><b>Season</b>Each stage pays points by place: 10, 7, 5, 3, 1. Most points after 4 stages wins.</li>
          </ul>
          <button class="btn block gw-go" data-tour>Show me around</button>
          <button class="gw-skip" type="button">Skip the tour</button>
        </section>
      </div>
      <div class="gw-dots" aria-hidden="true"><i class="on"></i><i></i></div>
    </div>`;
    document.body.append(el);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => el.classList.add("on"));
    navigator.vibrate?.([10, 40, 10]);
    const finish = (go) => {
      el.classList.remove("on"); el.classList.add("off");
      setTimeout(() => { el.remove(); document.body.style.overflow = ""; resolve(go); }, 320);
    };
    const card = el.querySelector(".gw-card");
    el.querySelector("[data-next]").onclick = () => {
      card.classList.add("page2");
      el.querySelector(".p1").setAttribute("aria-hidden", "true"); el.querySelector(".p2").removeAttribute("aria-hidden");
      el.querySelectorAll(".gw-dots i").forEach((d, k) => d.classList.toggle("on", k === 1));
      card.scrollTop = 0; navigator.vibrate?.(6);
      el.querySelector("[data-tour]").focus({ preventScroll: true });
    };
    el.querySelector("[data-tour]").onclick = () => finish(true);
    el.querySelector(".gw-skip").onclick = () => finish(false);
    el.querySelector("[data-next]").focus({ preventScroll: true });
  });
}

/* ── the coach: spotlight, curved arrow, bubble ── */
function coach(steps) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "gd";
    ov.innerHTML = `<div class="gd-spot"></div><svg class="gd-arrow" aria-hidden="true"></svg>
      <div class="gd-bub" role="dialog" aria-modal="true" aria-live="polite"><div class="gd-in"></div></div>`;
    document.body.append(ov);
    const spot = ov.querySelector(".gd-spot"), svg = ov.querySelector(".gd-arrow"), bub = ov.querySelector(".gd-bub"), inner = ov.querySelector(".gd-in");
    let i = 0, target = null;
    requestAnimationFrame(() => ov.classList.add("on"));

    // while the guide is open the page behind it can't be scrolled by hand, so highlights stay where they belong
    const inBubble = (e) => bub.contains(e.target);
    const stopTouch = (e) => { e.preventDefault(); };   // swipes on the bubble itself mustn't scroll the page either (taps still work)
    const stopKeys = (e) => { if ([" ", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key) && !inBubble(e)) e.preventDefault(); };
    window.addEventListener("touchmove", stopTouch, { passive: false });
    window.addEventListener("wheel", stopTouch, { passive: false });
    window.addEventListener("keydown", stopKeys);
    // screens redraw (live prices, data arriving): keep the highlight on the current element and in step with it
    let raf = 0;
    const follow = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => place(false)); };
    window.addEventListener("scroll", follow, { passive: true });
    const keep = setInterval(() => place(false), 300);

    const close = () => {
      ov.classList.remove("on");
      window.removeEventListener("resize", place);
      window.removeEventListener("touchmove", stopTouch); window.removeEventListener("wheel", stopTouch);
      window.removeEventListener("keydown", stopKeys); window.removeEventListener("scroll", follow);
      clearInterval(keep); cancelAnimationFrame(raf);
      setTimeout(() => { ov.remove(); resolve(); }, 260);
    };
    const show = async () => {
      const s = steps[i];
      target = s.sel ? document.querySelector(s.sel) : null;
      if (target) {
        target.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        // wait until the scroll has settled, so the highlight is measured where the target ends up
        // (smooth scrolling can start a beat late, so it must be still for a few checks in a row)
        let last = null, still = 0;
        for (let k = 0; k < 60; k++) {
          await new Promise((r) => setTimeout(r, 40));
          const t = target.getBoundingClientRect().top;
          still = last != null && Math.abs(t - last) < 0.5 ? still + 1 : 0;
          if (still >= 4 && k >= 6) break;
          last = t;
        }
      }
      const last = i === steps.length - 1;
      inner.innerHTML = `<div class="gd-head"><b>${esc(s.title)}</b>${steps.length > 1 ? `<span>${i + 1} of ${steps.length}</span>` : ""}</div>
        <p>${s.text}</p>
        <div class="gd-foot"><div class="gd-dots">${steps.map((_, k) => `<i class="${k === i ? "on" : k < i ? "done" : ""}"></i>`).join("")}</div>
          ${last ? "" : `<button class="gd-skip" type="button">Skip</button>`}
          <button class="gd-next" type="button">${last ? esc(s.done ?? "Got it") : "Next"}</button></div>`;
      bub.classList.remove("pop"); void bub.offsetWidth; bub.classList.add("pop");
      inner.querySelector(".gd-next").onclick = () => { navigator.vibrate?.(6); if (last) close(); else { i++; show(); } };
      inner.querySelector(".gd-skip")?.addEventListener("click", close);
      place();
      inner.querySelector(".gd-next").focus({ preventScroll: true });
    };
    let lastKey = "";
    function place(animate = true) {
      // the element may have been redrawn since this step started: find it again
      const sel = steps[i]?.sel;
      if (sel && (!target || !target.isConnected)) target = document.querySelector(sel);
      const vw = innerWidth, vh = innerHeight, pad = 8;
      const bw = Math.min(330, vw - 32);
      bub.style.width = bw + "px";
      if (!target) {
        ov.classList.add("center");
        spot.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`;
        bub.style.left = (vw - bw) / 2 + "px"; bub.style.top = Math.max(24, vh / 2 - bub.offsetHeight / 2) + "px";
        svg.innerHTML = "";
        return;
      }
      ov.classList.remove("center");
      // a step can highlight just some parts of its target (e.g. a stock's logo and name, not the whole row)
      const s = steps[i], parts = s.parts ? s.parts.map((q) => target.querySelector(q)).filter(Boolean) : [];
      // text parts are measured by the text itself, not their full-width box
      const box = (p) => {
        const b = p.getBoundingClientRect();
        if (p.classList.contains("tile")) return b;
        const rg = document.createRange(); rg.selectNodeContents(p);
        const t = rg.getBoundingClientRect();
        return { left: b.left, top: b.top, bottom: b.bottom, right: Math.min(b.right, t.right) };
      };
      const rects = parts.length ? parts.map(box) : [target.getBoundingClientRect()];
      const r = { left: Math.min(...rects.map((x) => x.left)), top: Math.min(...rects.map((x) => x.top)) };
      r.width = Math.max(...rects.map((x) => x.right)) - r.left; r.height = Math.max(...rects.map((x) => x.bottom)) - r.top;
      const sx = Math.max(6, r.left - pad), sy = Math.max(6, r.top - pad);
      const sw = Math.min(vw - 12, r.width + pad * 2), sh = Math.min(vh - 12, r.height + pad * 2);
      const key = [i, sx, sy, sw, sh, vw, vh].map(Math.round).join(",");
      if (!animate && key === lastKey) return;   // nothing moved
      lastKey = key;
      spot.style.cssText = `left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px;border-radius:${Math.min(22, sh / 2)}px`;
      // bubble above or below, whichever has more room, with space left for the arrow
      const bh = bub.offsetHeight, gap = 64;
      const below = vh - (sy + sh) > sy;
      let by = below ? sy + sh + gap : sy - gap - bh;
      by = Math.max(16, Math.min(vh - bh - 16, by));
      const cx = sx + sw / 2;
      let bx = Math.max(16, Math.min(vw - bw - 16, cx - bw / 2 + (cx < vw / 2 ? 40 : -40)));
      bub.style.left = bx + "px"; bub.style.top = by + "px";
      // a hand-drawn curve from the bubble to the target
      const start = { x: bx + bw * (cx < vw / 2 ? 0.28 : 0.72), y: below ? by - 6 : by + bh + 6 };
      const end = { x: Math.max(sx + 14, Math.min(sx + sw - 14, cx + (cx < vw / 2 ? 18 : -18))), y: below ? sy + sh + 8 : sy - 8 };
      const bend = (cx < vw / 2 ? -1 : 1) * Math.min(70, Math.abs(start.y - end.y) * 0.9 + 24);
      const c1 = { x: start.x + bend, y: start.y + (end.y - start.y) * 0.25 };
      const c2 = { x: end.x + bend * 0.6, y: end.y - (end.y - start.y) * 0.35 };
      const d = `M${start.x},${start.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${end.x},${end.y}`;
      // arrowhead along the final direction
      const ang = Math.atan2(end.y - c2.y, end.x - c2.x), L = 13;
      const h1 = `${end.x - L * Math.cos(ang - 0.5)},${end.y - L * Math.sin(ang - 0.5)}`;
      const h2 = `${end.x - L * Math.cos(ang + 0.5)},${end.y - L * Math.sin(ang + 0.5)}`;
      svg.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
      svg.innerHTML = `<path class="gd-a" d="${d}"/><path class="gd-h" d="M${h1} L${end.x},${end.y} L${h2}"/>`;
      const a = svg.querySelector(".gd-a");
      const len = a.getTotalLength();
      a.style.strokeDasharray = len;
      if (!animate) { a.style.strokeDashoffset = "0"; return; }   // following a moved element: no redraw animation
      a.style.strokeDashoffset = len;
      requestAnimationFrame(() => { a.style.transition = "stroke-dashoffset .5s cubic-bezier(.3,.7,.3,1) .12s"; a.style.strokeDashoffset = "0"; });
    }
    window.addEventListener("resize", place);
    show();
  });
}
