// Boot and routing.
import { db } from "./data.js";
import { CONFIG } from "./config.js";
import { icon, theme, startLogos } from "./ui.js";
import { state, signIn, home, trade, stock, activity } from "./views.js";
import { ladderScreen } from "./exchange.js";
import { runGuide } from "./guide.js";
import { esc } from "./fmt.js";
import { brand } from "./brand.js";
import { PREVIEW } from "./data.js";

const root = document.getElementById("app");
const routes = [
  [/^#?\/?$/, home, "home"],
  [/^#\/ladder$/, ladderScreen, "ladder"],
  [/^#\/trade$/, trade, "trade"],
  [/^#\/stock\/([A-Za-z.\-]+)$/, (el, p) => stock(el, p), "trade", (m) => ({ symbol: m[1] })],
  [/^#\/activity$/, activity, "activity"],
];

function tabs(current) {
  const t = [["#/", "Home", icon.home, "home"], ["#/ladder", "Ladder", icon.ladder, "ladder"], ["#/trade", "Trade", icon.trade, "trade"], ["#/activity", "Activity", icon.activity, "activity"]];
  return `<nav class="tabs" aria-label="Main">${t.map(([h, l, i, k]) => `<a href="${h}" ${k === current ? 'aria-current="page"' : ""}>${i}<span>${l}</span></a>`).join("")}</nav>`;
}

async function render() {
  document.querySelectorAll('.sheet,.scrim').forEach((e) => e.remove());
  document.body.style.overflow = '';
  const hash = location.hash || "#/";
  for (const [re, view, tab, params] of routes) {
    const m = hash.match(re);
    if (!m) continue;
    root.innerHTML = `<main class="screen"></main>${hash.startsWith("#/stock/") ? "" : tabs(tab)}`;
    window.scrollTo(0, 0);
    try {
      await view(root.querySelector("main"), params ? params(m) : {});
      runGuide(hash.startsWith("#/stock/") ? "stock" : tab);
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
  db.onAuth((s) => { if (!s) location.reload(); });
  window.addEventListener("hashchange", render);
  // keep numbers fresh while the app is in front
  document.addEventListener("visibilitychange", () => { if (!document.hidden && /^#?\/?$/.test(location.hash || "#/")) render(); });
  setInterval(() => { if (!document.hidden && /^#?\/?$/.test(location.hash || "#/") && !document.querySelector(".sheet")) render(); }, 120000);
  render();
}
start();
