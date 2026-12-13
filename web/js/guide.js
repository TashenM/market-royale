// The welcome guide: "Welcome to the market, rookie", then a short spotlight tour on each tab
// the first time a player opens it, plus tours for the trade deck and its protection options.
import { db } from "./data.js";
import { esc, whenOpens } from "./fmt.js";
import { state, refreshHome } from "./views.js";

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
  if (c?.is_open) return "The market is open right now, and your rivals are already trading.";
  return `The market opens ${whenOpens(c?.next_open)}. Your rivals are already watching.`;
}
const TOURS = {
  home: () => [
    { sel: ".arena .big", title: "Your score", text: "What you've made from your trades. Top-ups never count. Only smart moves do." },
    { sel: ".weekbar", title: "Every week is a new race", text: "Monday to Friday. Win the week, then do it all again." },
    { sel: "[data-rankcard] .radar", title: "Your rival radar", text: "Exactly what it takes to climb, and who's coming for your spot." },
    { sel: '.tabs a[href="#/trade"]', title: "Make your first move", text: "Find a company you know and buy any amount, even $5." },
    { title: "The bell is waiting", text: opensLine(), done: "Let's go" },
  ],
  ladder: () => [
    { sel: ".race-chart", title: "The race, live", text: "Everyone's earnings as they happen. Drag across to replay every overtake." },
    { sel: ".xboard .wl, .xboard .xrow", title: "Chase the black card", text: "1st holds the black card. Platinum for 2nd, gold for 3rd." },
    { sel: ".screen > .seg", title: "Three races in one", text: "Win weeks and stages to earn points. Most points takes the season." },
  ],
  trade: () => [
    { sel: ".search", title: "13,000 stocks. Your pick.", text: "Search any US company by name or ticker." },
    { sel: ".results .row", title: "Tap for a closer look", text: "Price, chart and today's move, all live." },
  ],
  stock: () => [
    { sel: ".screen .chart", title: "Read the story", text: "How the price has moved. Up and to the right is the dream." },
    { sel: '[data-act="buy"]', title: "Spotted a winner?", text: "Tap Buy. You choose the dollars, we handle the shares." },
  ],
  deck: () => [
    { sel: ".deck .amount", title: "Name your amount", text: "Anything from $1. You get a slice of a share, so pricey stocks are fair game." },
    { sel: ".deck .gauge", title: "Your power meter", text: "How much of your cash goes in. Gold means you're all in." },
    { sel: ".deck .protect-row", title: "Your safety net", text: "Optional. Set an automatic sell to cap a loss or lock in a win." },
    { sel: ".deck .go", title: "Slide to send it", text: "Slide all the way to trade. If the market's closed, it fills at the open.", done: "Got it" },
  ],
  protect: () => [
    { sel: ".rail", title: "Drag your lines", text: "Red sells if the price drops this far. Green cashes out when it climbs here." },
    { sel: ".exitcards", title: "Know the stakes", text: "See roughly what you'd lose or lock in before you commit. This is how pros trade.", done: "Got it" },
  ],
  activity: () => [
    { sel: ".screen > .seg", title: "The trading floor", text: "Every move your rivals make: the amount and the result, never the stock." },
    { sel: ".fi .reacts", title: "Hype it or roast it", text: "React to any trade. 🔥 for a big win, 💀 for a brutal one." },
    { sel: '[data-tab="mine"]', title: "Your trading diary", text: "Every trade you make, kept forever. Your best teacher.", done: "Got it" },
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
  await tour(key);
}
/** Tours inside sheets: the trade deck and its protect panel. */
export async function runSheetGuide(key) {
  if (busy) return;
  const m = await me(); if (!m || seen(m, key) || !seen(m, "welcome")) return;
  await new Promise((r) => setTimeout(r, 420));   // let the sheet finish sliding up
  await tour(key);
}

async function tour(key) {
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
    const name = esc(m.display_name || "rookie");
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
      <p class="gw-hi">${name}, you're in.</p>
      <h1 id="gw-t">Welcome to the market, rookie</h1>
      <ul class="gw-beats">
        <li style="--i:0"><span class="gw-ic">$</span><div><b>$1,000 to play with</b>Real US stocks at real prices. The money's pretend, the market isn't.</div></li>
        <li style="--i:1"><span class="gw-ic gold">♛</span><div><b>Out-trade your friends</b>Biggest profit wins the week, the stage and the season.</div></li>
        <li style="--i:2"><span class="gw-ic up">▲</span><div><b>Learn how trading works</b>Every move here is real-world practice. Keep the skills forever.</div></li>
      </ul>
      <button class="btn block gw-go">Show me around</button>
      <button class="gw-skip" type="button">I'll explore on my own</button>
    </div>`;
    document.body.append(el);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => el.classList.add("on"));
    navigator.vibrate?.([10, 40, 10]);
    const finish = (go) => {
      el.classList.remove("on"); el.classList.add("off");
      setTimeout(() => { el.remove(); document.body.style.overflow = ""; resolve(go); }, 320);
    };
    el.querySelector(".gw-go").onclick = () => finish(true);
    el.querySelector(".gw-skip").onclick = () => finish(false);
    el.querySelector(".gw-go").focus({ preventScroll: true });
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

    const close = () => {
      ov.classList.remove("on");
      window.removeEventListener("resize", place);
      setTimeout(() => { ov.remove(); resolve(); }, 260);
    };
    const show = async () => {
      const s = steps[i];
      target = s.sel ? document.querySelector(s.sel) : null;
      if (target) {
        target.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        await new Promise((r) => setTimeout(r, 380));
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
    function place() {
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
      const r = target.getBoundingClientRect();
      const sx = Math.max(6, r.left - pad), sy = Math.max(6, r.top - pad);
      const sw = Math.min(vw - 12, r.width + pad * 2), sh = Math.min(vh - 12, r.height + pad * 2);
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
      a.style.strokeDasharray = len; a.style.strokeDashoffset = len;
      requestAnimationFrame(() => { a.style.transition = "stroke-dashoffset .5s cubic-bezier(.3,.7,.3,1) .12s"; a.style.strokeDashoffset = "0"; });
    }
    window.addEventListener("resize", place);
    show();
  });
}
