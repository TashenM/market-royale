// Boot and routing.
import { db } from "./data.js";
import { CONFIG } from "./config.js";
import { flickAway, icon, theme, startLogos, toast } from "./ui.js";
import { refreshHome, state, signIn, home, trade, stock, activity, positions } from "./views.js";
import { playerPage } from "./player.js";
import { has, more, setKit } from "./more.js";
import { quick, wipe } from "./fast.js";
import { early, earlyHere } from "./early.js";
import { ladderScreen } from "./exchange.js";
import { runGuide } from "./guide.js";
import { esc } from "./fmt.js";
import { brand } from "./brand.js";
import { PREVIEW } from "./data.js";
import { money, pct, pxMoney, signed, time, tone } from "./fmt.js";
import { holdSelection, sheet } from "./ui.js";
import { avatarBtn, bindAvatar, tile } from "./views.js";
import { session as sessionOf } from "./feed.js";

setKit({ db, early, esc, money, pct, pxMoney, signed, time, tone, avatarBtn, bindAvatar, refreshHome, state, tile, holdSelection, sheet, session: sessionOf });

const root = document.getElementById("app");
const routes = [
  [/^#?\/?$/, home, "home"],
  [/^#\/ladder$/, ladderScreen, "ladder"],
  [/^#\/trade$/, trade, "trade"],
  [/^#\/stock\/([A-Za-z.\-]+)$/, (el, p) => stock(el, p), "trade", (m) => ({ symbol: m[1] })],
  [/^#\/activity$/, activity, "activity"],
  [/^#\/positions(?:\/([A-Za-z.\-]+))?$/, (el, p) => positions(el, p), "home", (m) => ({ symbol: m[1] })],
  [/^#\/me$/, (el) => playerPage(el, { mine: true }), "you"],
  [/^#\/player\/([A-Za-z0-9]+)$/, (el, p) => playerPage(el, p), "ladder", (m) => ({ ticker: m[1].toUpperCase() })],
];

function tabs(current) {
  const t = [["#/", "Home", icon.home, "home"], ["#/ladder", "Ladder", icon.ladder, "ladder"], ["#/trade", "Trade", icon.trade, "trade"], ["#/activity", "Activity", icon.activity, "activity"]];
  if (earlyHere()) t.push(["#/me", "You", icon.you, "you"]);
  else if (current === "you") current = "home";
  return `<nav class="tabs${t.length > 4 ? " five" : ""}" aria-label="Main">${t.map(([h, l, i, k]) => `<a href="${h}" ${k === current ? 'aria-current="page"' : ""}>${i}<span>${l}</span></a>`).join("")}</nav>`;
}

// the tab bar is redrawn once if this player turns out to have a different set of tabs
window.addEventListener("mr-tabs", () => {
  const nav = document.querySelector(".tabs"), at = nav?.querySelector('[aria-current="page"]')?.getAttribute("href");
  if (nav) nav.outerHTML = tabs(state.tab === "you" ? "you" : { "#/": "home", "#/ladder": "ladder", "#/trade": "trade", "#/activity": "activity" }[at] ?? "home");
});

/** Figures from your last visit are on screen: say so if fresh ones take more than a moment. Never stays long;
    without a connection the figures stay faded until fresh ones arrive. */
function updating(from) {
  const at = new Date(from), day = at.toDateString() === new Date().toDateString(), root = document.documentElement;
  const was = `${day ? "" : at.toLocaleDateString([], { weekday: "short" }) + " "}${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  const el = document.createElement("div"); el.className = "upd"; el.setAttribute("role", "status");
  let t, over = false;
  const gone = () => { clearTimeout(t); el.remove(); };
  flickAway(el, gone);
  const fresh = () => { over = true; gone(); root.classList.remove("stale"); };
  const stuck = () => {
    if (over) return;
    over = true; root.classList.add("stale");
    el.innerHTML = `<i class="off"></i><span>No connection. Figures from ${was}</span>`;
    document.body.append(el); clearTimeout(t); t = setTimeout(gone, 4000);
  };
  t = setTimeout(() => {
    el.innerHTML = `<i></i><span>Updating, last seen ${was}</span>`; document.body.append(el);
    t = setTimeout(stuck, 8000);
  }, 700);
  addEventListener("mr-fresh", fresh, { once: true });
  return (ok) => (ok ? fresh() : stuck());
}

async function render() {
  document.querySelectorAll('.sheet,.scrim').forEach((e) => e.remove());
  document.body.style.overflow = '';
  const hash = location.hash || "#/";
  let list = routes;
  if (!routes.some(([re]) => re.test(hash)) && earlyHere()) {
    const p = has() ?? await more((state.home ?? await refreshHome().catch(() => null))?.me), v = p?.at(hash);
    if (v) list = [[null, v, "you"]];
  }
  for (const [re, view, tab, params] of list) {
    const m = re ? hash.match(re) : [hash];
    if (!m) continue;
    state.onLive = null;   // each screen sets its own live handler
    state.prevRoute = state.route; state.route = hash; state.tab = tab;
    root.innerHTML = `<main class="screen"></main>${hash.startsWith("#/stock/") ? "" : tabs(tab)}`;
    window.scrollTo(0, 0);
    try {
      const main = root.querySelector("main"), draw = () => view(main, params ? params(m) : {});
      // the stock screen is where money moves, so it always waits for the latest figures
      await (hash.startsWith("#/stock/") ? draw() : quick(draw, () => (main.isConnected && state.onLive ? state.onLive() : false), updating));
      if (re) runGuide(hash.startsWith("#/stock/") ? "stock" : hash.startsWith("#/positions") ? "positions" : hash.startsWith("#/me") || hash.startsWith("#/player/") ? "player" : tab);
    }
    catch (e) {
      console.error(e);
      root.querySelector("main").innerHTML = `<header class="bar"><h1>${brand(30, 20)}</h1></header>
        <div class="section"><div class="empty"><b>This screen didn't load</b>${esc(e.message || "Check your connection and try again.")}</div>
        <button class="btn" onclick="location.reload()" style="width:100%;margin-top:12px">Try again</button></div>`;
    }
    return;
  }
  location.hash = "#/";
}

async function start() {
  theme();
  startLogos((syms) => db.logos(syms));
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => theme());
  const session = await db.session();
  const preview = CONFIG.demo && /signin|invite/.test(location.search);
  if (!session || preview) {
    root.innerHTML = `<main class="screen bare"></main>`;
    signIn(root.querySelector("main"), /invite/.test(location.search) ? "join" : "in");
    return;
  }
  state.user = session.user;
  if (PREVIEW) {
    const b = document.createElement("div");
    b.className = "preview-bar";
    b.innerHTML = `<span>Preview with sample data. Nothing here is real.</span><button type="button">Exit</button>`;
    b.querySelector("button").onclick = () => { sessionStorage.removeItem("mr.preview"); sessionStorage.removeItem("mr.previewName"); sessionStorage.removeItem("mr.previewGuide"); location.hash = "#/"; location.reload(); };
    document.body.append(b);
  }
  db.onAuth((s) => { if (!s) { wipe(); location.reload(); } });
  window.addEventListener("hashchange", render);
  // Live: the server signals the end of every run (each minute while the market is open). The screen on show
  // refreshes in place. If the live connection drops, a slow check of the clock keeps things moving.
  let lastRun = "", exitsSince = new Date().toISOString(), busy = false;
  const live = async (row) => {
    if (!row || busy) return;
    if (row.updated_at && row.updated_at === lastRun) return;
    lastRun = row.updated_at ?? String(Date.now());
    state.clock = row;
    if (document.hidden) return;
    busy = true;
    try {
      // your stop-loss or take-profit went through: say so wherever you are
      const fired = await db.recentExits(exitsSince).catch(() => []);
      for (const o of fired) {
        const sym = String(o.symbol).replace(/-USD$/, ""), r = o.realized != null ? Number(o.realized) : null;
        const amt = r != null ? `$${Math.abs(r).toFixed(2)}` : "";
        toast(o.fill_source === "stop" && r != null && r > 0.004 ? `Your stop-loss sold ${sym} and locked in +${amt}`
          : `Your ${o.fill_source === "stop" ? "stop-loss" : "take-profit"} sold ${sym}${r != null ? ` (${r >= 0 ? "+" : "−"}${amt})` : ""}`);
        exitsSince = o.filled_at;
      }
      if (state.home) state.home.stale = true;
      if (!document.querySelector(".sheet")) { await state.onLive?.(row); dispatchEvent(new Event("mr-fresh")); }
    } catch (e) { console.warn("live", e); }
    finally { busy = false; }
  };
  db.live(live);
  setInterval(() => { if (!document.hidden) db.clock().then(live).catch(() => {}); }, 75000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) db.clock().then((r) => { lastRun = ""; live(r); }).catch(() => {}); });
  render();
}
start();
