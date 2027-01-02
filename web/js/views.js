// Screens.
import { early, learnEarly } from "./early.js";
import { more } from "./more.js";
import { quick, warm } from "./fast.js";
import { feedFrom, groupFeed, session } from "./feed.js";
import { db, newKey } from "./data.js";
import { CATS, COLLECTIONS, INFO, ALL, CRYPTO_CAT, CRYPTO, label, isCrypto } from "./catalog.js";
const L = (s) => esc(label(s));
import { brand, markSVG, wordmarkSVG, heroChartSVG } from "./brand.js";
import { runSheetGuide, replayGuide } from "./guide.js";
import { CONFIG } from "./config.js";
import { esc, money, pxMoney, roundPx, signed, pct, tone, shares, ordinal, suffix, time, day, dateShort, whenOpens, initials } from "./fmt.js";
import { icon, toast, sheet, chart, countUp, liveChange, burst, slider, symColor, theme } from "./ui.js";

export const state = { home: null, user: null, counted: false, scope: "week" };
export const TROPHY = `<svg class="tro" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v1h3v2.2a3.6 3.6 0 0 1-3.3 3.6A5.2 5.2 0 0 1 13 13.6V16h3v2.2H8V16h3v-2.4a5.2 5.2 0 0 1-3.7-3.8A3.6 3.6 0 0 1 4 6.2V4h3V3zm10 3v2.3c.9-.2 1.5-1 1.5-1.9V6H17zM7 6H5.5v.4c0 .9.6 1.7 1.5 1.9V6zM6.5 19.5h11V21h-11z"/></svg>`;
const SWATCHES = ["#5b5bff", "#ff5f82", "#20c997", "#f2b632", "#8a4dff", "#1fa2ff", "#ff8a3d", "#d14dd6"];

export const tile = (s) => `<span class="tile" data-sym="${esc(s)}" style="--c:${symColor(s)}" aria-hidden="true">${esc(label(s).slice(0, 4))}</span>`;
export const face = (p, cls = "face") => `<span class="${cls}" style="background:${esc(p?.color || "#555")}">${esc(initials(p?.display_name))}</span>`;
const avatar = (p) => `<span class="avatar" style="background:${esc(p?.color || "#555")}">${esc(initials(p?.display_name))}</span>`;
const go = (h) => { location.hash = h; };

let PXS = {};   // list prices this phone has already seen

export async function refreshHome() {
  state.home = await db.home(); state.homeAt = Date.now();
  if (learnEarly(state.home?.me)) window.dispatchEvent(new Event("mr-tabs"));
  return state.home;
}


/** The short tag on Home, sized to fit beside Today / Week / Stage. "Closes in" sits right under it while open. */
function homeBadge(c) {
  if (!c || c.is_open == null) return `<span class="live"><i></i>Checking</span>`;
  if (c.is_open) return `<span class="live open"><i></i>Open</span>`;
  const d = new Date(c.next_open), today = d.toDateString() === new Date().toDateString();
  return `<span class="live"><i></i>Opens ${today ? time(c.next_open).replace(/\s/g, "") : d.toLocaleDateString([], { weekday: "short" })}</span>`;
}
function liveBadge(clock) {
  if (!clock || clock.is_open == null) return `<span class="live"><i></i>Checking market</span>`;
  return clock.is_open
    ? `<span class="live open"><i></i>Open until ${time(clock.next_close)}</span>`
    : `<span class="live"><i></i>Opens ${whenOpens(clock.next_open).replace(/^at /, "")}</span>`;
}

/* How current prices are: one sheet, opened from the (i) buttons next to prices. */
const INFO_BTN = `<button class="info-btn" type="button" data-priceinfo aria-label="How current are these prices?"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6v.2"/></svg></button>`;
export function priceInfo() {
  sheet((el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>About prices</h2>
      <ul class="info-list">
        <li><b>On a stock's page</b>The price is live when you open the page.</li>
        <li><b>In lists and your portfolio</b>Prices update every minute while the market is open.</li>
        <li><b>Charts</b>Today's chart is live. Longer ranges run about 15 minutes behind.</li>
        <li><b>When you buy or sell</b>Your order goes through at the next price, usually within seconds. You buy at what sellers are asking and sell at what buyers are paying. Quiet stocks and coins can take longer. If the market is closed, it goes through at the opening price.</li>
        <li><b>Stop-loss, take-profit and price orders</b>Checked against the live price: coins every few seconds, stocks every minute.</li>
        <li><b>Crypto</b>Prices move and update around the clock, weekends included.</li>
        <li><b>Outside market hours</b>Stock prices show the last trade of the day.</li>
      </ul>
      <button class="btn block">Done</button>`;
    el.querySelector(".btn").onclick = close;
  });
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-priceinfo]")) { e.preventDefault(); e.stopPropagation(); priceInfo(); } }, true);

export const avatarBtn = (me) => `<button class="avatar-btn" aria-label="Your profile">${avatar(me)}</button>`;
export function bindAvatar(root, me) { root.querySelector(".avatar-btn")?.addEventListener("click", () => profileSheet(me)); }
const medalClass = (r) => (r === 1 ? "m-1" : r === 2 ? "m-2" : r === 3 ? "m-3" : "m-n");

/* ───────────────────────── sign in / join ───────────────────────── */
export function signIn(root, mode = "in") {
  const head = `<div class="hero"><h1 class="mark">${markSVG(72, "hero-mark")}${wordmarkSVG(34)}</h1>${mode === "in" ? `<p class="lede">Trade US stocks and compete against your friends.</p>` : `<p class="lede">Enter the code you were sent to create your account.</p>`}${mode === "in" ? heroChartSVG() : ""}</div>`;
  if (mode === "in") {
    root.innerHTML = `<div class="signin signin-${mode}">${head}
      <form novalidate>
        <label class="field"><span>Email</span><input type="email" name="email" autocomplete="username" inputmode="email"></label>
        <label class="field"><span>Password</span><input type="password" name="password" autocomplete="current-password"></label>
        <p class="msg" aria-live="polite"></p>
        <button class="btn" type="submit">Sign in</button>
        <button class="link" type="button">I have an invite code</button>
      </form></div>`;
    const f = root.querySelector("form"), msg = f.querySelector(".msg");
    f.querySelector(".link").onclick = () => signIn(root, "join");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = f.querySelector(".btn"); b.disabled = true; b.textContent = "Signing in…";
      try { await db.signIn(f.email.value.trim().toLowerCase(), f.password.value); location.hash = "#/"; location.reload(); }
      catch (err) { msg.className = "msg err"; msg.textContent = err.message; b.disabled = false; b.textContent = "Sign in"; }
    };
    return;
  }
  const code = new URLSearchParams(location.search).get("invite") ?? "";
  root.innerHTML = `<div class="signin signin-${mode}">${head}
    <form novalidate>
      <label class="field"><span>Invite code</span><input name="code" class="code-input" style="letter-spacing:.18em" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="9" placeholder="XXXX-XXXX" value="${esc(code)}"></label>
      <label class="field"><span>Your name on the ladder</span><input name="name" maxlength="20" autocomplete="nickname"></label>
      <label class="field"><span>Email</span><input type="email" name="email" autocomplete="username" inputmode="email"></label>
      <label class="field"><span>Choose a password</span><input type="password" name="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters"></label>
      <p class="msg" aria-live="polite">Your email is only used to sign in. Market Royale never emails you.</p>
      <button class="btn" type="submit">Join the game</button>
      <button class="link" type="button">I already have an account</button>
    </form></div>`;
  const f = root.querySelector("form"), msg = f.querySelector(".msg");
  f.code.oninput = () => {
    const v = f.code.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    f.code.value = v.length > 4 ? v.slice(0, 4) + "-" + v.slice(4) : v;
  };
  f.querySelector(".link").onclick = () => signIn(root, "in");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = f.querySelector(".btn"); b.disabled = true; b.textContent = "Joining…";
    try {
      await db.join({ code: f.code.value, name: f.name.value.trim(), email: f.email.value.trim().toLowerCase(), password: f.password.value });
      history.replaceState(null, "", location.pathname + "#/"); location.reload();
    } catch (err) { msg.className = "msg err"; msg.textContent = err.message; b.disabled = false; b.textContent = "Join the game"; }
  };
}

/* ───────────────────────── home ───────────────────────── */
let homeTimer;
const nyToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const nyDate = (t) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
// what a holding made on its latest trading day: from the previous close, or from what you paid if you bought it that day
function dayGain(p) {
  const qty = Number(p.qty), price = Number(p.price), prev = Number(p.prev_close) || null;
  if (!prev) return 0;
  const boughtThatDay = p.since && p.price_at && nyDate(p.since) === nyDate(p.price_at) && Number(p.cost) > 0;
  return qty * (price - (boughtThatDay ? Number(p.cost) / qty : prev));
}
const dayWord = (d) => !d?.day || d.day === nyToday() ? "Today" : new Date(d.day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function nyMonday() { const t = nyToday(), w = new Date(t + "T12:00:00Z").getUTCDay(); return addDays(t, -((w + 6) % 7)); }
/** Seven cells, Monday to Sunday. With no calendar yet, weekdays are assumed open. */
function weekCells(days) {
  const mon = nyMonday(), today = nyToday();
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => {
    const date = addDays(mon, i), weekend = i > 4;
    const md = days?.find((d) => d.day === date);
    const holiday = !weekend && days && !md, early = md?.early;
    const cls = [weekend ? "wkend" : holiday ? "holiday" : "trade", date < today ? "past" : date === today ? "now" : "next", early ? "early" : ""].join(" ");
    const note = holiday ? "Closed" : early ? new Date(md.close_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(":00", "").replace(" ", "").toLowerCase() : "";
    const label = `${name} ${Number(date.slice(8))}${holiday ? ", market holiday" : weekend ? ", no trading" : early ? `, closes early at ${note}` : ""}`;
    return `<span class="${cls}" aria-label="${label}"><b>${name}</b><i>${Number(date.slice(8))}</i>${note ? `<em>${note}</em>` : ""}</span>`;
  }).join("");
}

/** "Sun, midnight" for a close at 00:00 your time, otherwise "Fri 11:00 PM". */
function closeLabel(ts) {
  const d = new Date(ts);
  return d.getHours() === 0 && d.getMinutes() === 0
    ? `${new Date(+d - 60e3).toLocaleDateString([], { weekday: "short" })}, midnight`
    : d.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
}

/** Trading hours: when stocks and crypto trade and when the week ends, in your own time. */
function hoursSheet(days) {
  const t = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const reg = days.find((d) => !d.early) ?? days[0];
  const open = reg ? new Date(reg.open_at) : null, close = reg ? new Date(reg.close_at) : null;
  // the week ends at midnight on Sunday, South Africa time (22:00 UTC), shown in your time
  const now = new Date(), end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 22));
  while (end.getUTCDay() !== 0 || end <= now) end.setUTCDate(end.getUTCDate() + 1);
  const local = end;
  const endLabel = local.getHours() === 0 && local.getMinutes() === 0
    ? `${new Date(+local - 60e3).toLocaleDateString([], { weekday: "long" })}, midnight`
    : `${local.toLocaleDateString([], { weekday: "long" })}, ${t(local)}`;
  sheet((el, close_) => {
    el.innerHTML = `<div class="grab"></div><h2 class="sheet-title">Trading hours</h2>
      <dl class="hours">
        <div><dt>Stocks</dt><dd>Mon–Fri${open ? `<span>${t(open)}–${t(close)}</span>` : ""}</dd></div>
        <div><dt>Crypto</dt><dd>Every day<span>24 hours</span></dd></div>
        <div><dt>Week ends</dt><dd>${endLabel}</dd></div>
        <div><dt>Top-ups</dt><dd>Monday</dd></div>
      </dl>
      <button class="btn alt block" data-close>Done</button>`;
    el.querySelector("[data-close]").onclick = close_;
  });
}

/** "3d 07h", "7h 12m", "12m" until a time. */
function left(ts) {
  let s = Math.max(0, Math.floor((new Date(ts) - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60);
  return d ? `${d}d ${String(h).padStart(2, "0")}h` : h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}
/** Day of the trading week in New York, 0 = Monday … 4 = Friday (weekends count as Friday). */

// Heads-up before trading fees start: shown until "Got it", or until they begin
const FEES_FROM = Date.parse("2026-12-27T22:00:00Z");   // Monday 28 December, midnight South African time
const FEENOTE_KEY = "mr-feenote-seen";
function feeNote() {
  if (Date.now() >= FEES_FROM) return "";
  try { if (localStorage.getItem(FEENOTE_KEY)) return ""; } catch { /* private mode: just show it */ }
  if (state.feeNoteSeen) return "";
  return `<section class="feenote" data-feenote><span class="coin" aria-hidden="true"><span class="coin-in">${[-2, -1, 0, 1, 2].map((z) => `<i style="--z:${z}px"></i>`).join("")}<b class="coin-f">20c</b><b class="coin-f tails"><svg viewBox="0 0 24 24"><path d="M6 8v11M12 4v13M18 7v12"/><rect x="4" y="11" width="4" height="5" rx="1"/><rect x="10" y="7" width="4" height="7" rx="1"/><rect x="16" y="10" width="4" height="6" rx="1"/></svg></b></span></span>
    <div class="min"><b>Fees start Monday 28 Dec</b><span>Each buy and sell will cost 20c. Trades are free until then.</span></div>
    <button type="button" data-gotit>Got it</button></section>`;
}
function bindFeeNote(root) {
  const card = root.querySelector("[data-feenote]");
  if (!card) return;
  card.querySelector("[data-gotit]").onclick = () => {
    state.feeNoteSeen = true;
    try { localStorage.setItem(FEENOTE_KEY, "1"); } catch { /* fine */ }
    card.style.height = card.offsetHeight + "px"; card.offsetHeight;   // fix the height so it can fold away
    card.classList.add("bye");
    setTimeout(() => card.remove(), 320);
  };
}

export async function home(root, opts = {}) {
  clearInterval(homeTimer);
  if (!state.home) root.innerHTML = `<div class="topline">${brand(30, 19)}</div><div class="arena skeleton" style="height:430px"></div>`;
  let scope = state.scope ?? "week";
  const [h, ladder, roster, spy, day] = await Promise.all([
    refreshHome(), db.ladder().catch(() => []), state.roster ?? db.players().catch(() => []),
    db.prices(["SPY"]).then((r) => r[0] ?? null).catch(() => null),
    db.raceDay().catch(() => null),   // the day's figure, shown on every tab
  ]);
  state.roster = roster;
  const tickerOf = (id) => roster.find((p) => p.id === id)?.ticker ?? "";
  const st = h.stage, a = h.account, wk = h.week, nu = early(h.me);
  const top = `<div class="topline">${brand(30, 19)}${avatarBtn(h.me)}</div>`;

  if (!st || !a) {
    const stages = await db.stages().catch(() => []);
    const next = stages.find((s) => s.status === "upcoming");
    const first = next && stages.every((s) => s.status === "upcoming");
    const opens = next ? (await db.marketDays(next.starts_on, next.ends_on).catch(() => []))[0] : null;
    const at = opens?.open_at;
    const localTime = at ? time(at) : "";
    root.innerHTML = `${top}<section class="arena pre">
        <div class="arena-top"><span>${st ? "Race in progress" : first ? "Season 1" : "Next stage"}</span>${liveBadge(h.clock)}</div>
        <p class="label">${st ? "You'll join from the next stage" : first ? "The season starts" : `Stage ${next?.number ?? ""} starts`}</p>
        <div class="big" style="font-size:40px">${next ? `${new Date(next.starts_on + "T12:00:00").toLocaleDateString([], { weekday: "long" })} ${dateShort(next.starts_on)}` : "Nothing scheduled"}</div>
        ${at ? `<p class="pre-open">Market opens at ${localTime} your time · <b class="pre-left" data-at="${at}">${left(at)}</b> to go</p>` : ""}
        ${next && !st ? `<ul class="pre-facts"><li><b>$1,000</b><span>to trade each stage</span></li><li><b>+$100</b><span>at the start of weeks 2 and 3</span></li><li><b>4 stages</b><span>of 3 weeks each</span></li></ul>` : ""}
      </section>`;
    bindAvatar(root, h.me);
    const el = root.querySelector(".pre-left");
    if (el) homeTimer = setInterval(() => { el.textContent = left(el.dataset.at); }, 30000);
    return;
  }


  // Live minute: if the screen still shows the same things, update the numbers in place.
  const sig = [st.id, wk?.n, h.positions.map((p) => p.symbol).join(","), !!h.clock?.is_open].join("|");
  const view = state.homeView;
  if (opts.live && view && view.root === root && view.sig === sig && document.body.contains(view.el)) {
    view.update({ h, ladder, spy, day });
    return;
  }

  const unrealizedOf = (hh) => hh.positions.reduce((t, p) => t + Number(p.value) - Number(p.cost), 0);
  const todayOf = (hh) => hh.positions.reduce((s, p) => s + dayGain(p), 0);
  const totalOf = (hh) => hh.positions.reduce((s, p) => s + Number(p.value), 0) + Number(hh.account.cash) + Number(hh.account.reserved || 0);
  const posPct = (p) => p.prev_close ? ((p.price - p.prev_close) / p.prev_close) * 100 : 0;

  // ticker of what you hold
  let tick = h.positions.map((p) => `<span><b>${L(p.symbol)}</b><em class="${tone(posPct(p))}" style="font-style:normal">${pct(posPct(p))}</em></span>`);
  while (tick.length && tick.length < 6) tick = tick.concat(tick);

  // allocation
  const total = totalOf(h);
  const parts = h.positions.map((p) => ({ k: p.symbol, v: Number(p.value), c: symColor(p.symbol) }));
  if (Number(a.cash) + Number(a.reserved || 0) > 0.5) parts.push({ k: "Cash", v: Number(a.cash) + Number(a.reserved || 0), c: "var(--ink-3)" });

  const topup = wk?.next_topup;
  const unrealized = unrealizedOf(h), realized = Number(a.earnings) - unrealized, today = todayOf(h);
  root.classList.toggle("mkt-open", !!h.clock?.is_open);
  root.classList.toggle("mkt-closed", !h.clock?.is_open);
  root.innerHTML = `${top}${feeNote()}
    <section class="arena ${nu ? "nu" : ""}">
      <div class="arena-top">
        <div class="scope" role="group" aria-label="Show earnings for">
          <button data-scope="today" aria-pressed="${scope === "today"}">Today</button><button data-scope="week" aria-pressed="${scope === "week"}">Week</button><button data-scope="stage" aria-pressed="${scope === "stage"}">Stage</button>
        </div>${nu ? "" : homeBadge(h.clock)}</div>
      ${nu ? `<div class="mkt-line" data-pulse></div>` : h.clock?.is_open ? `<div class="pulse" data-pulse></div>` : ""}
      <div class="big" data-earn></div>
      <div class="today"><span data-sub></span></div>
      <div class="split2" data-split hidden></div>
      <div class="chart" data-curve></div>
      <div class="arena-stats">
        <div><span>Portfolio</span><b data-port>${money(a.equity)}</b></div>
        <div><span>Cash</span><b data-cash>${money(a.cash)}</b>${topup ? `<em class="hint">+${money(topup.amount).replace(".00", "")} ${new Date(topup.at).toLocaleDateString([], { weekday: "short" })}</em>` : ""}</div>
        <div><span data-ranklabel>Rank</span><b data-rank>–</b><em class="hint" data-gap></em></div>
      </div>
      ${nu ? "" : `<a class="mystock" href="#/me" style="--pc:${esc(h.me?.color ?? "#5b5bff")}"><span class="pp-tick sm">${esc(h.me?.ticker ?? "YOU")}</span><span>Your stock: stats and trading style</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>`}
      <div class="pl-split" aria-label="Where your stage earnings come from">
        <div><span>Realized</span><b class="${tone(realized)}" data-real>${signed(realized)}</b><small>From stocks you've sold</small></div>
        <div><span>Unrealized</span><b class="${tone(unrealized)}" data-unreal>${signed(unrealized)}</b><small>On stocks you still hold</small></div>
      </div>
      <div class="weekstrip" data-week aria-label="This week's trading days">${weekCells(null)}</div>
      <div class="weeknote-row"><p class="weeknote" data-left></p><button class="hours-btn" data-hours aria-label="Trading hours"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg></button></div>
    </section>
    ${!nu && tick.length ? `<div class="ticker" aria-hidden="true"><div class="ticker-track">${tick.join("")}${tick.join("")}</div></div>` : ""}
    <div data-rankcard></div>

    <div data-orders></div>

    <section class="panel">
      <div class="panel-h"><h2>Your money ${INFO_BTN}</h2><span class="num" data-total>${money(total)}</span></div>
      ${parts.length ? `<div class="alloc">${parts.map((p) => `<i style="--w:${(p.v / total) * 100}%;--c:${p.c}" title="${esc(p.k)}"></i>`).join("")}</div>
        <div class="legend">${parts.slice(0, 6).map((p) => `<span style="--c:${p.c}">${esc(p.k)} ${Math.round((p.v / total) * 100)}%</span>`).join("")}</div>` : ""}
      ${h.positions.length ? "" : `<div class="empty" style="margin-top:10px"><b>Nothing bought yet</b>You have ${money(a.cash)} to spend. Pick a stock and buy any amount from $1.</div>
           <a class="btn block" href="#/trade" style="margin-top:14px">Find a stock</a>`}
    </section>
    ${h.positions.length ? positionsPreview(h) : ""}`;

  const earnEl = root.querySelector("[data-earn]"), subEl = root.querySelector("[data-sub]");
  let cur = { h, ladder, spy, day }, shown = null, lastPlace = null;
  let marketDays = [];

  // one line for the market: open or closed and until when, and how the S&P 500 is doing.
  const drawMarket = (el) => {
    const s = cur.spy, c = cur.h.clock, open = !!c?.is_open, sp = s?.last && s?.prev_close ? ((s.last - s.prev_close) / s.prev_close) * 100 : null;
    const td = marketDays.find((d) => d.day === nyToday()), close = td?.close_at ?? c?.next_close;
    el.innerHTML = `<span class="mkt-st ${open ? "open" : ""}"><i></i><span>${c?.is_open == null ? "Checking market" : open ? `Open${close ? `, closes in <b>${left(close)}</b>` : ""}` : `Closed, opens ${whenOpens(c.next_open).replace(/^at /, "")}`}</span></span>
      ${open && sp != null ? `<span class="mkt-spy">S&amp;P 500 <b class="${tone(sp)}">${pct(sp)}</b></span>` : ""}`;
  };
  // the market strip while open: how the whole market is doing, and how much of the session is left
  const drawPulse = () => {
    const el = root.querySelector("[data-pulse]"); if (!el) return;
    if (nu) return drawMarket(el);
    const s = cur.spy, sp = s?.last && s?.prev_close ? ((s.last - s.prev_close) / s.prev_close) * 100 : null;
    const td = marketDays.find((d) => d.day === nyToday());
    const close = td ? new Date(td.close_at) : cur.h.clock?.next_close ? new Date(cur.h.clock.next_close) : null;
    const open = td ? new Date(td.open_at) : null;
    const prog = open && close ? Math.max(0, Math.min(1, (Date.now() - open) / (close - open))) : null;
    el.innerHTML = `${sp != null ? `<span class="pl-mkt">S&amp;P 500 <b class="${tone(sp)}">${sp >= 0 ? "▲" : "▼"} ${Math.abs(sp).toFixed(2)}%</b></span>` : ""}
      ${close ? `<span class="pl-close">Closes in <b>${left(close.toISOString())}</b></span>` : ""}
      ${prog != null ? `<i class="pl-bar" style="--p:${(prog * 100).toFixed(1)}%" aria-hidden="true"></i>` : ""}`;
  };

  const draw = (animate, from) => {
    const { h: hh, ladder: lad } = cur, aa = hh.account, ww = hh.week;
    const meDay = cur.day?.players?.find((p) => p.me);
    const dayVal = Number(meDay?.now ?? todayOf(hh));
    const val = Number(scope === "today" ? (meDay?.now ?? todayOf(hh)) : scope === "week" ? ww.earnings : aa.earnings);
    earnEl.className = `big ${tone(val)}`;
    if (from != null) liveChange(earnEl, from, val, signed);
    else if (animate) countUp(earnEl, val, signed); else earnEl.textContent = signed(val);
    shown = val;
    // the same total, broken into stocks and crypto
    const sp = scope === "today" ? cur.day?.players?.find((p) => p.me)?.split : hh.split?.[scope];
    const spEl = root.querySelector("[data-split]");
    if (sp && spEl) {
      const tot = Math.abs(sp.stocks) + Math.abs(sp.crypto) || 1;
      spEl.hidden = false;
      // while stocks are closed, crypto keeps moving: its half stays lit if you hold any
      spEl.classList.toggle("crypto-live", !!hh.crypto_held);
      spEl.innerHTML = `<div class="sp-bar" aria-hidden="true"><i class="sp-s" style="--w:${(Math.abs(sp.stocks) / tot) * 100}%"></i><i class="sp-c" style="--w:${(Math.abs(sp.crypto) / tot) * 100}%"></i></div>
        <div class="sp-keys"><span class="sp-k s">Stocks <b class="${tone(sp.stocks)}">${signed(sp.stocks)}</b></span><span class="sp-k c">Crypto <b class="${tone(sp.crypto)}">${signed(sp.crypto)}</b></span></div>`;
    }
    subEl.innerHTML = scope === "today" ? `Week <b class="${tone(ww.earnings)}">${signed(ww.earnings)}</b><span class="dotsep"></span>Stage <b class="${tone(aa.earnings)}">${signed(aa.earnings)}</b>`
      : `${scope === "week" ? `Stage <b class="${tone(aa.earnings)}">${signed(aa.earnings)}</b>` : `Week <b class="${tone(ww.earnings)}">${signed(ww.earnings)}</b>`}<span class="dotsep"></span>${dayWord(cur.day)} <b class="${tone(dayVal)}">${signed(dayVal)}</b>`;

    // chart: today's line minute by minute, this week from Monday, or the whole stage
    let curve;
    if (scope === "today") {
      curve = (meDay?.series ?? []).map(([t, v]) => [t, Number(v)]);
      const t0 = cur.day?.starts_at;
      if (t0) curve.unshift([t0, 0]);
      if (curve.length < 2) curve = [[t0 ?? new Date(Date.now() - 3600e3).toISOString(), 0], [new Date().toISOString(), val]];
      else if (hh.clock?.is_open) curve.push([new Date().toISOString(), val]);
    } else {
      curve = hh.curve.map(([t, v]) => [t, Number(v)]);
      if (scope === "week") curve = [[ww.starts_at, 0], ...curve.filter(([t]) => new Date(t) >= new Date(ww.starts_at)).map(([t, v]) => [t, v - Number(ww.base)])];
      if (curve.length < 2) curve = [[scope === "week" ? ww.starts_at : st.starts_on + "T14:30:00Z", 0], [new Date().toISOString(), val]];
      else curve.push([new Date().toISOString(), val]);
    }
    chart(root.querySelector("[data-curve]"), curve, { base: 0, color: val >= 0 ? "#3df0b0" : "#ff6b8b", height: 120 });

    // ranks and the race card follow the chosen scope
    let ranked, key;
    if (scope === "today" && cur.day) {
      ranked = cur.day.players.map((p) => ({ player_id: p.id, display_name: p.name, color: p.color, is_me: p.me, v: Number(p.now) })).sort((x, y) => y.v - x.v);
    } else {
      key = scope === "week" ? "week_earnings" : "earnings";
      ranked = [...lad].filter((r) => r[key] != null).map((r) => ({ ...r, v: Number(r[key]) })).sort((x, y) => y.v - x.v);
    }
    const me = ranked.find((r) => r.is_me), i = me ? ranked.indexOf(me) : -1;
    const above = ranked[i - 1], below = ranked[i + 1];
    const tk = (r) => `<span class="tk" style="--pc:${esc(r.color)}">${esc(tickerOf(r.player_id) || r.display_name)}</span>`;
    root.querySelector("[data-ranklabel]").textContent = scope === "today" ? "Today's rank" : scope === "week" ? "Week rank" : "Stage rank";
    root.querySelector("[data-rank]").innerHTML = me && ranked.length > 1 ? `${i + 1}<sup>${suffix(i + 1)}</sup> of ${ranked.length}` : me ? "1<sup>st</sup>" : "–";
    root.querySelector("[data-gap]").innerHTML = !me || ranked.length < 2 ? ""
      : above ? `${money(above.v - me.v)} behind ${tk(above)}` : `${money(me.v - below.v)} ahead`;

    // a pop-up when a place changes during a live minute
    if (me && lastPlace && lastPlace.scope === scope && ranked.length > 1) {
      if (i < lastPlace.i) toast(i === 0 ? "You moved up to 1st" : `You moved up to ${ordinal(i + 1)}`);
      else if (i > lastPlace.i && above) toast(`${tickerOf(above.player_id) || above.display_name} just passed you`);
    }
    lastPlace = me ? { scope, i } : null;

    const card = root.querySelector("[data-rankcard]");
    if (ranked.length < 2 || !me) { card.innerHTML = ""; return; }
    const up = above ? above.v - me.v + 0.01 : null;      // what it takes to pass the player above
    const down = below ? me.v - below.v : null;            // how far the player behind is
    const vals = ranked.map((r) => r.v), span = Math.max(20, Math.max(...vals) - Math.min(...vals));
    const near = (gap) => Math.max(6, Math.min(100, (1 - gap / span) * 100));
    const scopeWord = scope === "today" ? "today" : scope === "week" ? "this week" : "this stage";
    const title = i === 0 ? "Defend the lead" : down != null && down < up ? "Watch your back" : "Within reach";
    const close = down != null && down < Math.max(5, span * 0.15);
    const lines = [];
    if (i === 0) {
      lines.push(`<div class="rr-row"><span class="rr-ic gold" aria-hidden="true"><span class="crown"></span></span><div class="rr-t">You hold <b>1st</b> ${scopeWord}. ${tk(below)} is <b>${money(down)}</b> behind you.
        <div class="rr-meter"><i class="lead" style="width:${near(down)}%"></i></div>${close ? `<div class="rr-warn">Your lead is small.</div>` : ""}</div></div>`);
    } else {
      lines.push(`<div class="rr-row"><span class="rr-ic up" aria-hidden="true">▲</span><div class="rr-t">Gain <b>${money(up)}</b> to pass ${tk(above)} and take <b>${ordinal(i)}</b>
        <div class="rr-meter"><i class="up" style="width:${near(up)}%"></i></div></div></div>`);
      if (below) lines.push(`<div class="rr-row"><span class="rr-ic dn" aria-hidden="true">▼</span><div class="rr-t">${tk(below)} is <b>${money(down)}</b> behind you. Drop that much and you're ${ordinal(i + 2)}.
        <div class="rr-meter"><i class="dn" style="width:${near(down)}%"></i></div></div></div>`);
    }
    card.innerHTML = `<a class="radar ${title === "Defend the lead" ? "lead" : ""} ${close ? "close" : ""}" href="#/ladder" aria-label="${title}. Open the ladder">
      <div class="rr-hd"><b>${title}</b><span>${ordinal(i + 1)} of ${ranked.length}</span></div>${lines.join("")}</a>`;
  };

  // the live minute: new figures tick in place, holdings show which way they moved
  const update = (next) => {
    const prev = cur; cur = { ...next, day: next.day ?? prev.day };
    ordersPanel(root, cur.h);
    const ph = prev.h, nh = cur.h;
    const set = (sel, from, to, fmt = money, toned = false) => {
      const el = root.querySelector(sel); if (!el) return;
      if (toned) el.className = tone(to);
      liveChange(el, from, to, fmt);
    };
    set("[data-port]", Number(ph.account.equity), Number(nh.account.equity));
    set("[data-cash]", Number(ph.account.cash), Number(nh.account.cash));
    set("[data-total]", totalOf(ph), totalOf(nh));
    const pu = unrealizedOf(ph), nu = unrealizedOf(nh);
    set("[data-unreal]", pu, nu, signed, true);
    set("[data-real]", Number(ph.account.earnings) - pu, Number(nh.account.earnings) - nu, signed, true);
    for (const p of nh.positions) {
      const row = root.querySelector(`[data-pos="${CSS.escape(p.symbol)}"]`); if (!row) continue;
      const old = ph.positions.find((x) => x.symbol === p.symbol);
      liveChange(row.querySelector("[data-v]"), old ? Number(old.value) : null, Number(p.value), money);
      const gain = Number(p.value) - Number(p.cost), gp = Number(p.cost) ? (gain / Number(p.cost)) * 100 : 0;
      const g = row.querySelector("[data-g]"); g.className = `chip ${tone(gain)}`; g.textContent = `${signed(gain)} ${pct(gp)}`;
      const td = row.querySelector("[data-today]");
      if (td && p.prev_close) { const tp = (Number(p.price) / Number(p.prev_close) - 1) * 100; td.className = tone(tp); td.textContent = `${pct(tp)} today`; }
      const t = row.querySelector(".pos-tick"), d = old ? Number(p.price) - Number(old.price) : 0;
      if (Math.abs(d) > 0.0001) { t.textContent = d > 0 ? "▲" : "▼"; t.className = `pos-tick show ${d > 0 ? "up" : "down"}`; }
    }
    const hs = root.querySelector("[data-hsum]");
    if (hs) hs.outerHTML = holdSummary(nh);
    draw(false, shown);
    drawPulse();
  };

  const leftEl = root.querySelector("[data-left]");
  const tickLeft = () => {
    if (!leftEl) return drawPulse();
    leftEl.textContent = new Date(wk.ends_at) > Date.now()
      ? `Week ${wk.n} closes in ${left(wk.ends_at)}, ${closeLabel(wk.ends_at)}`
      : `Week ${wk.n} is closed. Trading opens ${whenOpens(h.clock?.next_open)}.`;
    drawPulse();
  };
  // the week, Monday to Sunday, from the official trading calendar
  const mon = nyMonday();
  db.marketDays(mon, addDays(mon, 6)).then((days) => {
    marketDays = days;
    const el = root.querySelector("[data-week]"); if (el) el.innerHTML = weekCells(days);
    drawPulse();
  }).catch(() => {});
  tickLeft(); homeTimer = setInterval(() => { if (!document.body.contains(earnEl)) return clearInterval(homeTimer); tickLeft(); }, 30000);

  // a live refresh that had to rebuild the screen still ticks from the figure shown before
  draw(!state.counted && !opts.live, opts.live ? state.homeShown : null); state.counted = true;
  root.querySelector("[data-hours]")?.addEventListener("click", () => hoursSheet(marketDays));
  root.querySelectorAll("[data-scope]").forEach((b) => b.onclick = async () => {
    scope = state.scope = b.dataset.scope;
    root.querySelectorAll("[data-scope]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    if (scope === "today" && !cur.day) cur.day = await db.raceDay().catch(() => null);
    lastPlace = null;
    draw(true);
  });

  state.homeView = { root, sig, el: root.querySelector(".arena"), update: (n) => { update(n); state.homeShown = shown; } };
  state.homeShown = shown;
  state.onLive = () => home(root, { live: true });

  bindFeeNote(root);
  bindAvatar(root, h.me);
  if (nu) more(h.me).then((p) => p?.dot(h));
  // have the other tabs ready before they're tapped
  setTimeout(() => warm([() => db.profile(null), () => db.stages(), () => db.race(st.id, wk?.n ?? 1), () => db.days(feedFrom(6)), () => db.prices([...ALL, ...CRYPTO]), () => db.activity()]), 500);
  ordersPanel(root, h);
}

/* ---------- Orders on their way, on Home ---------- */
const sending = new Map();   // slid, but the answer hasn't come back yet
const ordersChanged = () => { const v = state.homeView; if (v?.el?.isConnected && state.home) ordersPanel(v.root, state.home); };
let allOrders = false;

const orderSize = (o) => (o.side === "buy" || (o.amount && !o.qty) ? money(o.amount) : o.qty ? `${shares(o.qty)} ${isCrypto(o.symbol) ? label(o.symbol) : "shares"}` : "All of it");
/** What an order is waiting for, in a few words. */
const atOpenNow = (o, clock) => { const s = session(new Date())?.[0]; return !!s && !o.at_price && !isCrypto(o.symbol) && !!clock?.is_open && new Date(o.created_at) < s && Date.now() < s + 60 * 60e3; };
const orderWaits = (o, clock) => (o.cancel_at ? `<i class="od-dot"></i>Cancelling` : o.at_price ? `At <b>${pxMoney(o.at_price)}</b> or ${o.at_dir === "down" ? "lower" : "higher"}`
  : atOpenNow(o, clock) ? `<i class="od-dot"></i>At the opening price`
  : clock?.is_open || isCrypto(o.symbol) ? `<i class="od-dot"></i>At the next price` : "At the opening price");

/** One quiet row per order, the ones about to happen first. Gone when there are none; tap a row to protect or cancel it. */
function ordersPanel(root, h) {
  const host = root.querySelector("[data-orders]"); if (!host) return;
  const going = [...sending.values()], wait = [...(h.queued ?? [])].sort((a, b) => !!a.at_price - !!b.at_price || new Date(b.created_at) - new Date(a.created_at));
  const n = going.length + wait.length;
  if (!n) { host.innerHTML = ""; allOrders = false; return; }
  const row = (o, sub, tag, attr = "") => `<li><${tag} class="row od-row"${attr}>${tile(o.symbol)}
      <div class="min"><div class="t1">${o.side === "buy" ? "Buy" : "Sell"} ${L(o.symbol)}</div><div class="t2">${sub}</div></div>
      <div class="od-r"><b class="num">${orderSize(o)}</b>${tag === "button" ? icon.chev : ""}</div></${tag}></li>`;
  const rows = [...going.map((o) => row(o, `<i class="od-dot"></i>Sending`, "div")), ...wait.map((o) => row(o, orderWaits(o, h.clock), "button", ` type="button" data-order="${esc(o.id)}"`))];
  const html = `<section class="panel"><div class="panel-h"><h2>Orders</h2><span>${n} waiting</span></div>
      <ul class="rows">${(allOrders ? rows : rows.slice(0, 3)).join("")}</ul>
      ${n > 3 ? `<button class="od-more" type="button" data-odmore>${allOrders ? "Show less" : `Show all ${n}`}</button>` : ""}</section>`;
  if (host.dataset.was === html && host.firstChild) return;   // nothing changed: leave it be
  host.dataset.was = html; host.innerHTML = html;
  host.querySelector("[data-odmore]")?.addEventListener("click", () => { allOrders = !allOrders; ordersPanel(root, state.home ?? h); });
  host.querySelectorAll("[data-order]").forEach((b) => b.onclick = () => waitingSheet(wait.find((o) => String(o.id) === b.dataset.order), h.clock, () => state.onLive?.()));
}

/** A waiting order: what it is, and the two things you can do with it. */
function waitingSheet(o, clock, after) {
  const buy = o.side === "buy", now = atOpenNow(o, clock);   // the market has just opened: this one is on its way
  sheet((el, close) => {
    el.innerHTML = `<div class="grab"></div><div class="confirm">${tile(o.symbol)}
      <h2>${buy ? "Buy" : "Sell"} ${L(o.symbol)}</h2><p>${orderSize(o)} ${orderWaits(o, clock).replace(/<i[^>]*><\/i>/, "").replace(/^A/, "a")}</p>${now ? `<p>The market has just opened, so this is going through now.</p>` : ""}<p class="amount-note err"></p></div>
      <div class="deck-actions">${buy ? `<button class="btn alt" data-guard>Protect</button>` : ""}${now ? `<button class="btn" data-ok>Done</button>` : `<button class="btn danger" data-go>Cancel order</button>`}</div>`;
    const say = (m) => { el.querySelector(".err").textContent = m; };
    el.querySelector("[data-guard]")?.addEventListener("click", async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      const [q, ex] = await Promise.all([o.at_price ? null : db.quote(o.symbol).catch(() => null), db.exits(o.symbol).catch(() => null)]);
      const price = o.at_price ? Number(o.at_price) : q?.quote?.c;
      b.disabled = false;
      if (!price) return say("Couldn't get a price for that. Try again in a minute.");
      close(); protectSheet({ symbol: o.symbol, name: q?.name, price, pos: null, exits: ex, order: o, after });
    });
    el.querySelector("[data-ok]")?.addEventListener("click", close);
    if (!now) el.querySelector("[data-go]").onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      const was = b.textContent; b.textContent = "Checking…";
      try {
        const r = await db.cancel(o.id); close();
        toast(r?.status === "filled" ? `Too late to cancel. ${buy ? "Bought" : "Sold"} ${money(r.fill_value)} of ${label(o.symbol)} at ${pxMoney(r.fill_price)}` : r?.status === "queued" ? "We'll cancel it once we've checked the price" : "Order cancelled");
      }
      catch (e) { b.disabled = false; b.textContent = was; say(e.message); }
      after();
    };
  });
}

/* ───────────────────────── trade (search) ───────────────────────── */
const RECENT_KEY = "mr.recent";
const recentList = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch { return []; } };
const remember = (sym) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([sym, ...recentList().filter((s) => s !== sym)].slice(0, 8))); } catch { /* fine */ } };
const FILTERS = [
  { id: "big", name: "Big today", note: "The biggest moves today, up or down" },
  { id: "cheap", name: "Under $20", note: "A share costs less than $20 (you can still buy any amount from $1)" },
  { id: "calm", name: "Calm today", note: "Barely moving today" },
];

export async function trade(root, params = {}) {
  // a fresh visit opens on the main page; coming back from a stock page keeps your place
  if (!params.keep && !(state.prevRoute ?? "").startsWith("#/stock/")) state.tradeView = { kind: "home" };
  const view = state.tradeView ?? { kind: "home" };
  state.tradeView = view;
  if (params.keep) window.scrollTo(0, 0);
  const isHome = view.kind === "home";
  const title = view.kind === "cat" ? [...CATS, CRYPTO_CAT].find((c) => c.id === view.id)?.name
    : view.kind === "col" ? COLLECTIONS.find((c) => c.name === view.id)?.name
    : view.kind === "filter" ? FILTERS.find((f) => f.id === view.id)?.name : "Trade";
  root.innerHTML = `<header class="bar">${isHome ? "" : `<button class="back" aria-label="Back to Trade">${icon.back}</button>`}<h1>${esc(title ?? "Trade")}</h1></header>
    ${isHome ? `<div class="search">${icon.search}<input type="search" placeholder="Search a company, brand or ticker" aria-label="Search stocks" autocomplete="off" autocapitalize="none" spellcheck="false"></div>` : ""}
    <div class="results"></div>`;
  root.querySelector(".back")?.addEventListener("click", () => { state.tradeView = { kind: "home" }; trade(root, { keep: true }); });
  const input = root.querySelector("input"), out = root.querySelector(".results");

  // every catalog price at once (refreshed by the server every minute while the market is open)
  const loadPrices = async () => {
    try {
      const px = await db.prices([...ALL, ...CRYPTO]);
      PXS = Object.fromEntries(px.filter((p) => p.last && Date.now() - new Date(p.updated_at) < 4 * 86400e3)
        .map((p) => [p.symbol, { last: Number(p.last), ch: p.prev_close ? ((p.last - p.prev_close) / p.prev_close) * 100 : null }]));
    } catch { /* prices are optional here */ }
  };
  const priceCell = (sym) => {
    const p = PXS[sym]; if (!p) return "";
    return `<div class="r1">${money(p.last)}</div>${p.ch != null ? `<div class="r2"><span class="chip ${tone(p.ch)}">${pct(p.ch)}</span></div>` : ""}`;
  };
  const sub = (a) => a.why ? `Matches “${esc(a.why)}” · ${esc(INFO[a.symbol]?.line ?? a.name)}`
    : esc(INFO[a.symbol]?.line ?? (a.industry ? `${a.name} · ${a.industry}` : a.name ?? ""));
  const row = (a) => `<li><a class="row" href="#/stock/${esc(a.symbol)}">${tile(a.symbol)}
      <div class="min"><div class="t1">${L(a.symbol)}${INFO[a.symbol]?.crypto ? `<span class="tag247">24/7</span>` : ""}</div><div class="t2">${sub(a)}</div></div>
      <div data-px="${esc(a.symbol)}">${priceCell(a.symbol)}</div></a></li>`;
  const list = (items, title, extra = "") => items.length ? `<section class="panel"><div class="panel-h"><h2>${title}</h2>${extra}</div><ul class="rows">${items.map(row).join("")}</ul></section>` : "";
  const fillPrices = async (symbols) => {   // stocks outside the catalog (search results, your holdings)
    const need = symbols.filter((s) => !PXS[s]); if (!need.length) return;
    try {
      for (const p of await db.prices(need)) {
        if (!p.last || Date.now() - new Date(p.updated_at) > 4 * 86400e3) continue;
        PXS[p.symbol] = { last: Number(p.last), ch: p.prev_close ? ((p.last - p.prev_close) / p.prev_close) * 100 : null };
        const el = out.querySelector(`[data-px="${CSS.escape(p.symbol)}"]`); if (el) el.innerHTML = priceCell(p.symbol);
      }
    } catch { /* optional */ }
  };
  const named = (syms, extra = {}) => syms.map((s) => ({ symbol: s, name: extra[s]?.name ?? s, industry: extra[s]?.industry }));
  const priced = () => ALL.filter((s) => PXS[s]?.ch != null);

  const showHome = async () => {
    const h = state.home ?? await refreshHome().catch(() => null);
    const mine = (h?.positions ?? []).map((p) => p.symbol);
    const [starred, names] = await Promise.all([db.watchlist().catch(() => []), db.names([...new Set([...mine, ...recentList()])]).catch(() => [])]);
    const byName = Object.fromEntries(names.map((n) => [n.symbol, n]));
    const recent = recentList().filter((s) => !mine.includes(s) && !starred.includes(s)).slice(0, 5);
    const ups = priced().sort((x, y) => PXS[y].ch - PXS[x].ch).slice(0, 3);
    const downs = priced().sort((x, y) => PXS[x].ch - PXS[y].ch).slice(0, 3);
    const mover = (s) => `<a class="mv ${tone(PXS[s].ch)}" href="#/stock/${esc(s)}">${tile(s)}<b>${L(s)}</b><span class="mv-ch">${pct(PXS[s].ch)}</span></a>`;
    out.innerHTML = `
      <div class="qf" role="group" aria-label="Quick filters">${FILTERS.map((f) => `<button data-filter="${f.id}">${f.name}</button>`).join("")}</div>
      ${ups.length ? `<section class="movers"><div class="panel-h"><h2>Today's movers ${INFO_BTN}</h2></div><div class="mv-row">${[...ups, ...downs].map(mover).join("")}</div></section>` : ""}
      ${list(named(mine, byName), "Your stocks")}
      ${list(named(starred, byName), "Starred")}
      ${list(named(recent, byName), "Recently viewed")}
      <section class="panel"><div class="panel-h"><h2>Browse</h2></div>
        <div class="cats">${[...CATS, CRYPTO_CAT].map((c) => `<button class="cat" data-cat="${c.id}"><span class="cat-ic" aria-hidden="true">${c.icon}</span><b>${esc(c.name)}</b><small>${c.crypto ? "Trades 24/7" : c.groups.map((g) => g.name).slice(0, 2).join(", ")}</small></button>`).join("")}</div>
      </section>
      <section class="panel"><div class="panel-h"><h2>Brands you know</h2></div>
        <div class="cols">${COLLECTIONS.map((c) => `<button class="col" data-col="${esc(c.name)}"><span aria-hidden="true">${c.icon}</span>${esc(c.name)}</button>`).join("")}</div>
      </section>`;
    // names for starred stocks outside what we fetched
    const missing = starred.filter((s) => !byName[s] && !INFO[s]);
    if (missing.length) db.names(missing).then((n) => n.forEach((x) => out.querySelectorAll(`[href="#/stock/${CSS.escape(x.symbol)}"] .t2`).forEach((el) => (el.textContent = x.name)))).catch(() => {});
    fillPrices([...mine, ...starred, ...recent]);
    out.querySelectorAll("[data-filter]").forEach((b) => b.onclick = () => { state.tradeView = { kind: "filter", id: b.dataset.filter }; trade(root, { keep: true }); });
    out.querySelectorAll("[data-cat]").forEach((b) => b.onclick = () => { state.tradeView = { kind: "cat", id: b.dataset.cat }; trade(root, { keep: true }); });
    out.querySelectorAll("[data-col]").forEach((b) => b.onclick = () => { state.tradeView = { kind: "col", id: b.dataset.col }; trade(root, { keep: true }); });
  };

  const showCat = () => {
    const c = [...CATS, CRYPTO_CAT].find((x) => x.id === view.id); if (!c) return showHome();
    out.innerHTML = (c.crypto ? `<p class="qf-note">Crypto trades 24/7, weekends included, and its price keeps moving overnight. It counts toward your total alongside stocks.</p>` : "")
      + c.groups.map((g) => list(g.items.map(([s]) => ({ symbol: s })), esc(g.name))).join("");
  };
  const showCol = () => {
    const c = COLLECTIONS.find((x) => x.name === view.id); if (!c) return showHome();
    out.innerHTML = list(c.symbols.map((s) => ({ symbol: s })), `${c.icon} ${esc(c.name)}`);
  };
  const showFilter = () => {
    const f = FILTERS.find((x) => x.id === view.id); if (!f) return showHome();
    let syms = priced();
    if (f.id === "big") syms = syms.sort((x, y) => Math.abs(PXS[y].ch) - Math.abs(PXS[x].ch)).slice(0, 20);
    if (f.id === "calm") syms = syms.sort((x, y) => Math.abs(PXS[x].ch) - Math.abs(PXS[y].ch)).slice(0, 20);
    if (f.id === "cheap") syms = ALL.filter((s) => PXS[s] && PXS[s].last < 20).sort((x, y) => PXS[x].last - PXS[y].last);
    out.innerHTML = `<p class="qf-note">${esc(f.note)}. From the ${ALL.length} well-known stocks in Browse.</p>` +
      (syms.length ? list(syms.map((s) => ({ symbol: s })), f.name) : `<div class="panel"><div class="empty"><b>Nothing here right now</b>Prices load once the market has been open today.</div></div>`);
  };

  await loadPrices();
  const show = () => view.kind === "cat" ? showCat() : view.kind === "col" ? showCol() : view.kind === "filter" ? showFilter() : showHome();
  let t;
  if (input) input.oninput = () => {
    clearTimeout(t);
    const q = input.value;
    if (!q.trim()) return show();
    t = setTimeout(async () => {
      const res = await db.search(q);
      if (input.value !== q) return;
      out.innerHTML = res.length ? list(res, "Results") : `<div class="panel"><div class="empty"><b>No matches for “${esc(q)}”</b>Try a company, a brand or a product, like “iPhone” or “Coke”. Or browse by category.</div></div>`;
      fillPrices(res.map((a) => a.symbol));
    }, 220);
  };
  await show();
  // live minute: prices move in place
  state.onLive = async () => {
    if (input?.value.trim()) return;
    await loadPrices();
    out.querySelectorAll("[data-px]").forEach((el) => { const s = el.dataset.px; if (PXS[s]) el.innerHTML = priceCell(s); });
  };
}

/** After a share split: why the share count looks different. Shown for a week to anyone who held through it. */
const splitNote = (s) => `<div class="split-note"><svg viewBox="0 0 24 24" aria-hidden="true">${s.new < s.old ? '<path d="M4 8h5l3 4-3 4H4M20 12h-8"/>' : '<path d="M4 12h6l4-4h6M10 12l4 4h6"/>'}</svg>
  <p><b>${s.new}-for-${s.old} share split on ${dateShort(s.day)}</b>${s.new < s.old ? "Fewer shares, each worth more." : "More shares, each worth less."} Your money didn't change.</p></div>`;

/* ───────────────────────── stock ───────────────────────── */
export async function stock(root, { symbol, again: soft }) {
  symbol = symbol.toUpperCase();
  remember(symbol);
  const seen = PXS[symbol];   // the price this phone already has, until the live one lands
  if (!soft) root.innerHTML = `<header class="bar"><button class="back" aria-label="Back">${icon.back}</button><h1 style="font-size:22px">${L(symbol)}</h1>
    <button class="star" aria-pressed="false" aria-label="Star ${L(symbol)}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg></button></header>
    <section class="stockhead"><div class="who">${tile(symbol)}<div class="name">&nbsp;</div></div>
      ${seen?.last ? `<div class="px px-old">${pxMoney(seen.last)}</div>` : `<div class="px skeleton" style="width:62%;height:56px"></div>`}<div class="chg">&nbsp;</div></section>
    <div class="chart"></div>
    <div class="ranges" role="group" aria-label="Chart range">${["1D", "1W", "1M", "3M", "1Y"].map((r) => `<button data-r="${r}" aria-pressed="${r === "1D"}">${r}</button>`).join("")}</div>
    <div class="more"></div>
    <div class="dock"><button class="btn alt hide" data-act="sell">Sell</button><button class="btn" data-act="buy" disabled>Buy</button></div>`;
  if (!soft) root.querySelector(".back").onclick = () => (history.length > 1 ? history.back() : go("#/trade"));
  if (!soft) db.watchlist().then((w) => {
    const b = root.querySelector(".star"); if (!b) return;
    b.hidden = false; b.setAttribute("aria-pressed", String(w.includes(symbol)));
    b.onclick = async () => {
      const on = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", String(on));
      try { await db.watch(symbol, on); toast(on ? `${label(symbol)} starred` : `${label(symbol)} unstarred`); }
      catch (e) { b.setAttribute("aria-pressed", String(!on)); toast(e.message); }
    };
  }).catch(() => {});

  const [q, h, exits, split] = await Promise.all([db.quote(symbol).catch((e) => ({ error: e.message })), state.home && !state.home.stale && Date.now() - state.homeAt < 60e3 ? state.home : refreshHome(), db.exits(symbol).catch(() => null), isCrypto(symbol) ? null : db.split(symbol).catch(() => null)]);
  const head = root.querySelector(".stockhead");
  if (soft && (q.error || !root.isConnected)) return;
  if (q.error) { head.innerHTML = `<div class="panel"><div class="empty"><b>${L(symbol)} isn't available</b>${esc(q.error)}</div></div>`; return; }
  const qt = q.quote;
  const pos = h?.positions?.find((p) => p.symbol === symbol);
  const price = qt?.c ?? pos?.price;
  const dayMove = qt ? qt.c - qt.pc : 0;
  head.style.setProperty("--tint", dayMove >= 0 ? "var(--gain)" : "var(--loss)");
  const showPrice = (p, label) => {
    const base = qt?.pc, d = p - base, dp = base ? (d / base) * 100 : 0;
    head.innerHTML = `<div class="who">${tile(symbol)}<div class="name">${esc(q.name)}<br><span style="color:var(--ink-3);font-size:13px">${isCrypto(symbol) ? "Crypto · trades 24/7" : esc(q.exchange ?? "")}</span></div></div>
      <div class="px">${pxMoney(p)}${INFO_BTN}</div>
      <div class="chg ${tone(d)}">${signed(d)} (${pct(dp)}) <span>${label}</span></div>`;
  };
  showPrice(price, "today");

  const chartEl = root.querySelector(".chart");
  const loadRange = async (r) => {
    root.querySelectorAll(".ranges button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.r === r));
    chartEl.innerHTML = `<div class="skeleton" style="height:100%;margin:0 14px"></div>`;
    try {
      const { points } = await db.bars(symbol, r);
      if (r === "1D" && price && points.length) points.push([new Date().toISOString(), price]);
      const base = r === "1D" ? qt?.pc : points[0]?.[1];
      const up = (points.at(-1)?.[1] ?? 0) >= (base ?? 0);
      chart(chartEl, points, { base, color: up ? "var(--gain)" : "var(--loss)",
        onScrub: (pt) => pt ? showPrice(pt[1], new Date(pt[0]).toLocaleDateString([], { day: "numeric", month: "short" })) : showPrice(price, "today") });
    } catch { chartEl.innerHTML = `<div class="empty" style="padding:80px 20px;text-align:center">The chart couldn't load. Try another range.</div>`; }
  };
  root.querySelectorAll(".ranges button").forEach((b) => b.onclick = () => loadRange(b.dataset.r));
  if (!soft) loadRange("1D");

  const waitBuy = !pos ? (h?.queued ?? []).filter((o) => o.symbol === symbol && o.side === "buy").at(-1) : null;
  const crypto = isCrypto(symbol), unit = crypto ? label(symbol) : "shares";
  const gain = pos ? Number(pos.value) - Number(pos.cost) : 0;
  const gp = pos && Number(pos.cost) ? (gain / Number(pos.cost)) * 100 : 0;
  root.querySelector(".more").innerHTML = `
    ${pos ? `<section class="panel"><div class="panel-h"><h2>Your position</h2><span class="chip ${tone(gain)}">${pct(gp)}</span></div>
      <div class="posgrid">
        <div><span>Worth now</span><b>${money(pos.value)}</b></div>
        <div><span>Gain or loss</span><b class="${tone(gain)}">${signed(gain)}</b></div>
        <div><span>${crypto ? "Amount" : "Shares"}</span><b>${shares(pos.qty)}${crypto ? ` ${L(symbol)}` : ""}</b></div>
        <div><span>You paid</span><b>${money(pos.cost)}</b></div></div>
      ${split ? splitNote(split) : ""}
      <button class="protline ${exits ? "on" : ""}" data-act="protect"><span class="pr-ic">${SHIELD}</span>
        <span class="min">${exits ? `<b>Protected</b><span>${[exits.stop_price ? `Sells below ${pxMoney(exits.stop_price)}` : "", exits.target_price ? `or above ${pxMoney(exits.target_price)}` : ""].filter(Boolean).join(" ").replace(/^or a/, "A")}</span>`
          : `<b>Protect this position</b><span>Add a stop-loss or take-profit</span>`}</span>
        <span class="pr-state">${exits ? "Edit" : "Add"}</span></button></section>`
      : waitBuy ? `<section class="panel"><div class="panel-h"><h2>Your waiting buy</h2><span>${money(waitBuy.amount)}</span></div>
      <p class="t2" style="margin:0 2px 10px;color:var(--ink-2)">${waitBuy.at_price ? `At ${pxMoney(waitBuy.at_price)} or ${waitBuy.at_dir === "down" ? "lower" : "higher"}` : waitsFor(state.home?.clock, symbol).replace(/^a/, "A")}</p>
      <button class="protline ${exits ? "on" : ""}" data-act="protect"><span class="pr-ic">${SHIELD}</span>
        <span class="min">${exits ? `<b>Protected</b><span>${[exits.stop_price ? `Sells below ${pxMoney(exits.stop_price)}` : "", exits.target_price ? `or above ${pxMoney(exits.target_price)}` : ""].filter(Boolean).join(" ")}</span>`
          : `<b>Protect this order</b><span>Add a stop-loss or take-profit for when it fills</span>`}</span>
        <span class="pr-state">${exits ? "Edit" : "Add"}</span></button></section>` : ""}
    ${qt ? `<section class="panel"><div class="panel-h"><h2>Today</h2></div><div class="facts">
      <div><span>Open</span><b>${pxMoney(qt.o)}</b></div><div><span>Previous close</span><b>${pxMoney(qt.pc)}</b></div>
      <div><span>High</span><b>${pxMoney(qt.h)}</b></div><div><span>Low</span><b>${pxMoney(qt.l)}</b></div></div></section>` : ""}
    <section class="panel insights" data-insights="${esc(symbol)}"><div class="panel-h"><h2>Insights</h2></div><div class="ins-wait"></div></section>
    <section class="panel" style="padding-top:4px;padding-bottom:4px">
      <details class="explain"><summary>How buying works here</summary>
        <p>You buy in dollars, not whole ${crypto ? "coins" : "shares"}. ${price ? `$50 of ${L(symbol)} at ${pxMoney(price)} gets you ${shares(50 / price)} ${crypto ? L(symbol) : "of a share"}.` : ""}
        Your money rises and falls by the same percentage as ${crypto ? "the coin" : "the stock"}.</p></details>
      <details class="explain"><summary>When can I trade?</summary>
        <p>${crypto ? "Crypto trades any time, day or night, weekends included. Orders go through straight away at the live price."
          : `US markets are open ${marketHours()} your time, Monday to Friday. Orders placed while the market is closed wait and go through at the next opening price.`}</p></details>
    </section>
    <div style="height:96px"></div>`;

  lazyInsights(root.querySelector("[data-insights]"), symbol, price);
  const buyB = root.querySelector('[data-act="buy"]'), sellB = root.querySelector('[data-act="sell"]');
  buyB.disabled = !h?.account;
  sellB.classList.toggle("hide", !pos);
  const dayPct = qt?.pc ? ((price - qt.pc) / qt.pc) * 100 : null;
  // after a trade: this page if it's still open, otherwise whatever is on screen
  const again = () => (root.isConnected ? stock(root, { symbol, again: true }) : state.onLive?.());
  buyB.onclick = () => orderSheet({ side: "buy", symbol, name: q.name, price, dayMove: dayPct, pos, exits, after: again });
  sellB.onclick = () => orderSheet({ side: "sell", symbol, name: q.name, price, dayMove: dayPct, pos, exits, after: again });
  root.querySelector('[data-act="protect"]')?.addEventListener("click", () => protectSheet({ symbol, name: q.name, price, pos, exits, after: again, order: waitBuy }));
}

/* ---------- Positions: everything you own, with what it's doing ---------- */

/** Dashboard card: your three biggest positions, and the way into the Positions screen. */
function positionsPreview(h) {
  const n = h.positions.length, top = [...h.positions].sort((a, b) => Number(b.value) - Number(a.value)).slice(0, 3);
  return `<section class="panel pospre">
    <a class="panel-h pospre-h" href="#/positions"><h2>Positions</h2><span class="muted">${n} open<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></span></a>
    <ul class="rows">${top.map((p) => {
      const s = holdStats(p, h);
      return `<li><a class="row" href="#/positions/${esc(p.symbol)}" data-pos="${esc(p.symbol)}">${tile(p.symbol)}
        <div class="min"><div class="t1">${L(p.symbol)}<span class="pos-tick" aria-hidden="true"></span></div>
          <div class="t2">${s.todayPct != null ? `<span class="${tone(s.todayPct)}" data-today>${pct(s.todayPct)} today</span>` : `${shares(s.qty)} ${isCrypto(p.symbol) ? L(p.symbol) : "shares"}`}</div></div>
        <div><div class="r1" data-v>${money(s.value)}</div><div class="r2"><span class="chip ${tone(s.gain)}" data-g>${signed(s.gain)} ${pct(s.gp)}</span></div></div></a></li>`;
    }).join("")}</ul>
    <a class="btn alt block pospre-go" href="#/positions">${n > 3 ? `Manage all ${n} positions` : "Manage positions"}</a>
  </section>`;
}

/** The Positions screen: the go-to place to watch and manage what you own. */
export async function positions(root, { symbol } = {}) {
  if (symbol) hold.open = symbol;
  root.innerHTML = `<header class="bar"><button class="back" aria-label="Back">${icon.back}</button><h1 style="font-size:22px">Positions</h1></header>
    <section class="panel holdings" data-holdings><div class="skeleton" style="height:240px"></div></section>
    <div style="height:24px"></div>`;
  root.querySelector(".back").onclick = () => (history.length > 1 && state.prevRoute ? history.back() : go("#/"));
  let h = await refreshHome();
  if (!root.isConnected) return;
  if (!h.account || !h.positions.length) {
    root.querySelector("[data-holdings]").innerHTML = `<div class="empty"><b>No positions yet</b>Anything you buy shows up here, with how it's doing and ways to manage it.</div>
      <a class="btn block" href="#/trade" style="margin-top:14px">Find a stock</a>`;
    return;
  }
  const reload = async () => { h = await refreshHome(); if (root.isConnected) redraw(h); };
  const redraw = wireHoldings(root, h, reload);
  if (symbol) requestAnimationFrame(() => root.querySelector(`[data-pos="${CSS.escape(symbol)}"]`)?.scrollIntoView({ block: "start" }));
  state.onLive = async () => {   // every minute: fresh prices, same sort, filter and open row
    const nh = await refreshHome(); if (!root.isConnected || !nh.account) return;
    h = nh; redraw(h);
  };
}
const hold = { sort: "value", filter: "all", open: null, exits: {} };   // kept across live refreshes

function holdStats(p, h) {
  const qty = Number(p.qty), cost = Number(p.cost), value = Number(p.value), price = Number(p.price);
  const gain = value - cost, gp = cost ? (gain / cost) * 100 : 0;
  const prev = Number(p.prev_close) || null;
  const today = prev ? dayGain(p) : null, todayPct = prev ? (price / prev - 1) * 100 : null;
  const all = h.positions.reduce((t, x) => t + Number(x.value), 0) + Number(h.account.cash) + Number(h.account.reserved || 0);
  return { qty, cost, value, price, gain, gp, avg: qty ? cost / qty : 0, today, todayPct, share: all ? (value / all) * 100 : 0 };
}

function holdSummary(h) {
  const cost = h.positions.reduce((t, p) => t + Number(p.cost), 0), value = h.positions.reduce((t, p) => t + Number(p.value), 0);
  const today = h.positions.reduce((t, p) => t + dayGain(p), 0);
  const gain = value - cost;
  return `<div class="hsum" data-hsum>
    <div><span>Invested</span><b class="num">${money(cost)}</b></div>
    <div><span>Worth now</span><b class="num">${money(value)}</b></div>
    <div><span>Profit</span><b class="num ${tone(gain)}">${signed(gain)}</b><em class="${tone(gain)}">${pct(cost ? (gain / cost) * 100 : 0)}</em></div>
    <div><span>Today</span><b class="num ${tone(today)}">${signed(today)}</b></div>
  </div>`;
}

const HB_STOP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z"/></svg>`;
const HB_TARGET = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/></svg>`;

function holdingsHtml(h, ex) {
  const kinds = new Set(h.positions.map((p) => isCrypto(p.symbol) ? "crypto" : "stock"));
  const list = h.positions
    .filter((p) => hold.filter === "all" || (hold.filter === "crypto") === isCrypto(p.symbol))
    .map((p) => ({ p, s: holdStats(p, h), e: ex[p.symbol] ?? null }))
    .sort((a, b) => hold.sort === "gain" ? b.s.gain - a.s.gain : hold.sort === "today" ? (b.s.today ?? -1e9) - (a.s.today ?? -1e9) : b.s.value - a.s.value);   // by the $ shown, like Profit
  const seg = (k, opts) => `<div class="hseg" role="group">${opts.map(([v, l]) => `<button data-h${k}="${v}" aria-pressed="${hold[k] === v}">${l}</button>`).join("")}</div>`;
  return `
    ${holdSummary(h)}
    ${h.positions.length > 1 ? `<div class="hbar">${kinds.size > 1 ? seg("filter", [["all", "All"], ["stock", "Stocks"], ["crypto", "Crypto"]]) : "<span></span>"}
      ${seg("sort", [["value", "Value"], ["gain", "Profit"], ["today", "Today"]])}</div>` : ""}
    <ul class="rows hlist">${list.map(({ p, s, e }) => holdRow(p, s, e)).join("")}</ul>`;
}

function holdRow(p, s, e) {
  const open = hold.open === p.symbol, crypto = isCrypto(p.symbol);
  const stop = e?.stop_price != null ? Number(e.stop_price) : null, target = e?.target_price != null ? Number(e.target_price) : null;
  const lock = stop != null && stop * s.qty - s.cost - feeAt() >= -0.005;
  return `<li class="hold${open ? " open" : ""}" data-pos="${esc(p.symbol)}">
    <button class="row hrow" data-hopen="${esc(p.symbol)}" aria-expanded="${open}">${tile(p.symbol)}
      <div class="min"><div class="t1">${L(p.symbol)}<span class="pos-tick" aria-hidden="true"></span>
          ${stop != null ? `<i class="hb ${lock ? "lock" : "stop"}" title="${lock ? "Stop-loss locks in profit" : "Stop-loss set"}">${HB_STOP}</i>` : ""}
          ${target != null ? `<i class="hb target" title="Take-profit set">${HB_TARGET}</i>` : ""}</div>
        <div class="t2">${hold.sort === "value"
          ? (s.todayPct != null ? `<span class="${tone(s.todayPct)}" data-today>${pct(s.todayPct)} today</span>` : `${shares(s.qty)} ${crypto ? L(p.symbol) : "shares"}`)
          : `Worth ${money(s.value)}`}</div></div>
      ${hold.sort === "gain" ? `<div><div class="r1 ${tone(s.gain)}">${signed(s.gain)}</div><div class="r2"><span class="chip ${tone(s.gain)}">${pct(s.gp)} profit</span></div></div>`
        : hold.sort === "today" ? `<div><div class="r1 ${tone(s.today ?? 0)}">${s.today != null ? signed(s.today) : "–"}</div><div class="r2"><span class="chip ${tone(s.todayPct ?? 0)}">${s.todayPct != null ? `${pct(s.todayPct)} today` : "No move yet"}</span></div></div>`
        : `<div><div class="r1" data-v>${money(s.value)}</div><div class="r2"><span class="chip ${tone(s.gain)}" data-g>${signed(s.gain)} ${pct(s.gp)}</span></div></div>`}
      <svg class="hchev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    ${open ? holdDetail(p, s, stop, target, lock) : ""}
  </li>`;
}

function holdDetail(p, s, stop, target, lock) {
  const crypto = isCrypto(p.symbol);
  const away = (lvl) => Math.abs((s.price / lvl - 1) * 100).toFixed(1);
  const stat = (k, v, cls = "") => `<div><span>${k}</span><b class="num ${cls}">${v}</b></div>`;
  const since = p.since ? new Date(p.since) : null;
  const days = since ? Math.max(0, Math.round((Date.now() - since) / 864e5)) : null;
  const fee = feeAt();
  return `<div class="hdetail">
    <div class="hchart" data-hchart="${esc(p.symbol)}"><div class="hchart-wait"></div></div>
    <div class="hstats">
      ${stat("Avg buy price", pxMoney(s.avg))}
      ${stat(crypto ? "Coins" : "Shares", shares(s.qty))}
      ${stat("You paid", money(s.cost))}
      ${stat("Worth now", money(s.value))}
      ${stat("Today", s.today != null ? signed(s.today) : "–", tone(s.today ?? 0))}
      ${stat("Of your money", `${Math.round(s.share)}%`)}
      ${fee ? stat("Break-even", pxMoney((s.cost + fee) / s.qty)) : ""}
      ${days != null ? stat("Held for", days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`) : ""}
    </div>
    <div class="hprot">
      ${stop != null
        ? `<div class="hp ${lock ? "lock" : "stop"}">${HB_STOP}<div><b>Stop-loss ${pxMoney(stop)}</b><span>${away(stop)}% below now, ${lock ? `locks in ${signed(stop * s.qty - s.cost - fee)}` : `limits the loss to ${money(Math.abs(stop * s.qty - s.cost - fee))}`}</span></div></div>`
        : `<div class="hp none">${HB_STOP}<div><b>No stop-loss</b><span>${s.gain > 0 ? "You're up. A stop-loss can lock some of it in." : "Nothing limits a drop yet."}</span></div></div>`}
      ${target != null
        ? `<div class="hp target">${HB_TARGET}<div><b>Take-profit ${pxMoney(target)}</b><span>${away(target)}% above now, takes ${signed(target * s.qty - s.cost - fee)}</span></div></div>`
        : ""}
    </div>
    <div class="hacts">
      <button class="btn" data-hact="buy">Buy more</button>
      <button class="btn alt" data-hact="sell">Sell</button>
      <button class="btn alt" data-hact="protect" aria-label="Protect">${HB_STOP}<span>Protect</span></button>
    </div>
    <a class="hfull" href="#/stock/${esc(p.symbol)}">Open ${L(p.symbol)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>
  </div>`;
}

/** Today's line for an open holding, with what you paid and your levels marked. */
async function holdChart(el, p, stop, target) {
  if (!el) return;   // the open holding is hidden by the filter
  const sym = p.symbol, avg = Number(p.cost) / Number(p.qty);
  let pts = [];
  try { pts = (await db.bars(sym, "1D"))?.points ?? []; } catch { /* drawn without a line */ }
  if (!el.isConnected) return;
  const v = pts.map((x) => Number(x[1])).filter((n) => Number.isFinite(n));
  if (v.length < 2) { el.innerHTML = `<p class="muted hchart-none">No chart yet today.</p>`; return; }
  const W = 320, H = 92, lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo || hi * 0.01) * 0.18;
  const a = lo - pad, b = hi + pad, y = (n) => 6 + (1 - (n - a) / (b - a)) * (H - 12);
  const d = v.map((n, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * W).toFixed(1)},${y(n).toFixed(1)}`).join("");
  const up = v[v.length - 1] >= v[0];
  // levels inside today's range get a dashed line; ones outside are listed at the top or bottom edge, stacked
  const edge = { top: 0, bottom: 0 };
  const level = (n, cls, label) => {
    if (n >= a && n <= b) return `<line x1="0" x2="${W}" y1="${y(n)}" y2="${y(n)}" class="${cls}"/><text x="${W - 4}" y="${y(n) - 4}" text-anchor="end" class="${cls}">${label}</text>`;
    const top = n > b, k = edge[top ? "top" : "bottom"]++;
    return `<text x="4" y="${top ? 11 + k * 13 : H - 3 - k * 13}" class="${cls} off">${top ? "↑" : "↓"} ${label}</text>`;
  };
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Today's price">
    <path d="${d}" fill="none" class="${up ? "up" : "down"}" stroke-width="2" vector-effect="non-scaling-stroke"/>
    ${level(avg, "paid", `Paid ${pxMoney(avg)}`)}
    ${stop != null ? level(stop, "lvl-stop", `Stop ${pxMoney(stop)}`) : ""}
    ${target != null ? level(target, "lvl-target", `Target ${pxMoney(target)}`) : ""}
  </svg>`;
}

function wireHoldings(root, h, after) {
  const host = root.querySelector("[data-holdings]"); if (!host) return () => {};
  const redraw = (fresh) => {
    if (fresh) h = fresh;
    host.innerHTML = holdingsHtml(h, hold.exits);
    const o = hold.open && h.positions.find((p) => p.symbol === hold.open);
    if (o) { const e = hold.exits[o.symbol]; holdChart(host.querySelector("[data-hchart]"), o, e?.stop_price != null ? Number(e.stop_price) : null, e?.target_price != null ? Number(e.target_price) : null); }
  };
  host.onclick = (ev) => {
    const t = ev.target.closest("button"); if (!t || !host.contains(t)) return;
    if (t.dataset.hsort) { hold.sort = t.dataset.hsort; navigator.vibrate?.(4); redraw(); return; }
    if (t.dataset.hfilter) { hold.filter = t.dataset.hfilter; navigator.vibrate?.(4); redraw(); return; }
    if (t.dataset.hopen) { hold.open = hold.open === t.dataset.hopen ? null : t.dataset.hopen; navigator.vibrate?.(4); redraw();
      if (hold.open) host.querySelector(`[data-pos="${CSS.escape(hold.open)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    if (t.dataset.hact) {
      const p = h.positions.find((x) => x.symbol === hold.open); if (!p) return;
      const price = Number(p.price), exits = hold.exits[p.symbol] ?? null;
      const dayMove = p.prev_close ? (price / Number(p.prev_close) - 1) * 100 : null, name = p.name ?? INFO[p.symbol]?.name ?? label(p.symbol);
      if (t.dataset.hact === "protect") protectSheet({ symbol: p.symbol, name, price, pos: p, exits, after });
      else orderSheet({ side: t.dataset.hact, symbol: p.symbol, name, price, dayMove, pos: p, exits, after });
    }
  };
  redraw();
  db.allExits().then((list) => { hold.exits = Object.fromEntries((list ?? []).map((e) => [e.symbol, e])); if (host.isConnected) redraw(); }).catch(() => {});
  return (fresh) => { redraw(fresh); db.allExits().then((list) => { hold.exits = Object.fromEntries((list ?? []).map((e) => [e.symbol, e])); if (host.isConnected) redraw(); }).catch(() => {}); };
}

/* ---------- Insights: what a first-time look at a stock should tell you ---------- */
const insCache = new Map();   // symbol -> { at, data }: one request per stock per 5 minutes

/** Loads only when the panel is about to scroll into view, so the stock page opens as fast as before. */
function lazyInsights(el, symbol, price) {
  if (!el) return;
  const load = async () => {
    let c = insCache.get(symbol);
    if (!c || Date.now() - c.at > 5 * 60e3) {
      try { c = { at: Date.now(), data: await db.insights(symbol) }; insCache.set(symbol, c); }
      catch { if (el.isConnected) el.querySelector(".ins-wait").outerHTML = `<p class="muted" style="margin:4px 0 0">Insights didn't load. They'll try again next time.</p>`; return; }
    }
    if (el.isConnected) {
      el.innerHTML = insightsHtml(c.data, symbol, price);
      // a one-step pointer the first time Insights appear (players who already did the stock tour see it too)
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) runSheetGuide("insights");
      else { const io2 = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io2.disconnect(); if (el.isConnected) runSheetGuide("insights"); } }, { threshold: 0.3 }); io2.observe(el); }
    }
  };
  if (!("IntersectionObserver" in window)) { load(); return; }
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: "300px" });
  io.observe(el);
}

const fmtBig = (n) => n >= 1e12 ? `${(n / 1e12).toFixed(2)}T` : n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : String(Math.round(n));
const IC_OK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`;
const IC_NO = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>`;

function insightsHtml(d, symbol, price) {
  const crypto = isCrypto(symbol), out = [];
  const card = (title, what, body, cls = "") => `<div class="ins ${cls}"><div class="ins-h"><b>${title}</b>${what ? `<span>${what}</span>` : ""}</div>${body}</div>`;

  // Volume: full market, compared with normal for this time of day
  const v = d.volume;
  if (v && !crypto) {
    const r = Math.round(v.ratio * 10) / 10, word = r >= 1.5 ? "Busy" : r <= 0.7 ? "Quiet" : "Normal", cls = r >= 1.5 ? "hot" : r <= 0.7 ? "cool" : "";
    const W = 320, H = 70, pts = v.today, avg = v.avg, max = Math.max(...avg.map((x) => x[1]), ...pts.map((x) => x[1])) * 1.08 || 1;
    const X = (m) => (m / 390) * W, Y = (n) => H - 4 - (n / max) * (H - 10);
    const line = (arr) => arr.map(([m, n], i) => `${i ? "L" : "M"}${X(m).toFixed(1)},${Y(n).toFixed(1)}`).join("");
    const last = pts[pts.length - 1];
    out.push(card("Volume", "How many shares changed hands today", `
      <div class="vol-top"><div><span class="vol-n num">${fmtBig(v.so_far)}</span><span class="muted"> ${v.live === false ? `shares ${v.session ? `on ${new Date(v.session + "T12:00:00").toLocaleDateString([], { weekday: "long" })}` : "last session"}` : "shares so far"}</span></div>
        <span class="vol-tag ${cls}">${word} · ${r.toFixed(1)}× usual</span></div>
      <svg class="vol-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <path d="${line(avg)}" class="vol-avg"/><path d="${line(pts)}" class="vol-today"/>
        ${last ? `<circle cx="${X(last[0])}" cy="${Y(last[1])}" r="3.5" class="vol-dot"/>` : ""}</svg>
      <div class="vol-axis"><span>9:30</span><span>${v.live === false ? `Usual day: ${fmtBig(v.usual_by_now)}` : `Usual by now: ${fmtBig(v.usual_by_now)}`}</span><span>4:00</span></div>
      <p class="ins-foot">${r >= 1.5 ? "Lots more trading than usual. Something may be going on: check the news below." : r <= 0.7 ? "Fewer trades than usual, so prices can jump more on small orders." : v.live === false ? "About as much trading as a normal day." : "About as much trading as a normal day by this time."}
        A whole day is usually ${fmtBig(v.avg_day)}. Counts every US exchange, about 15 minutes behind.</p>`));
  }

  // Coins: say why there's no volume, and where to find it
  if (crypto) {
    const tv = `https://www.tradingview.com/symbols/${encodeURIComponent(label(symbol))}USD/`;
    out.push(`<div class="ins ins-note">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.1"/></svg>
      <p><b>No volume for coins.</b> They trade on many exchanges worldwide and we only see one, so the number would mislead.
        <a href="${tv}" target="_blank" rel="noopener noreferrer">See ${L(symbol)} on TradingView<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4"/></svg></a></p>
    </div>`);
  }

  // Trend
  const t = d.trend;
  if (t && !t.perf && t.refs) t.perf = Object.entries(t.refs).filter(([, c]) => c > 0).map(([k, c]) => [k, (price / c - 1) * 100]);
  if (t && t.ma50 != null && t.ma200 != null) {
    const a50 = price > t.ma50, a200 = price > t.ma200;
    const verdict = a50 && a200 ? ["Uptrend", "up"] : !a50 && !a200 ? ["Downtrend", "down"] : ["Mixed", "mixed"];
    out.push(card("Trend", "Is it heading up or down over months?", `
      <div class="trend-v ${verdict[1]}">${verdict[0]}</div>
      <ul class="trend-l">
        <li class="${a50 ? "ok" : "no"}">${a50 ? IC_OK : IC_NO}<span>${a50 ? "Above" : "Below"} its 50-day average <b>${pxMoney(t.ma50)}</b></span></li>
        <li class="${a200 ? "ok" : "no"}">${a200 ? IC_OK : IC_NO}<span>${a200 ? "Above" : "Below"} its 200-day average <b>${pxMoney(t.ma200)}</b></span></li>
      </ul>
      ${t.perf?.length ? `<div class="perf">${t.perf.map(([k, p]) => `<div><span>${k}</span><b class="${tone(p)}">${pct(p)}</b></div>`).join("")}</div>` : ""}`));
  }

  // 52-week range
  const y = d.range52;
  if (y) {
    const at = Math.max(0, Math.min(100, ((price - y.low) / (y.high - y.low || 1)) * 100));
    const fromHigh = (1 - price / y.high) * 100;
    out.push(card("Past year", "Where today's price sits between the year's low and high", `
      <div class="r52"><i style="--x:${at}%"></i></div>
      <div class="r52-l"><span>Low <b>${pxMoney(y.low)}</b></span><span>High <b>${pxMoney(y.high)}</b></span></div>
      <p class="ins-foot">${fromHigh < 3 ? "Close to its highest price of the year." : `${fromHigh.toFixed(0)}% below its high of the year.`}</p>`));
  }

  // How bumpy
  const b = d.bumpy;
  if (b) {
    const lvl = b.daily < 1.2 ? ["Calm", 1] : b.daily < 2.2 ? ["Steady", 2] : b.daily < 3.5 ? ["Lively", 3] : ["Wild", 4];
    out.push(card("How bumpy", "How much it usually moves in a day", `
      <div class="bump"><div class="bump-m">${[1, 2, 3, 4].map((i) => `<i class="${i <= lvl[1] ? "on" : ""}"></i>`).join("")}</div><b>${lvl[0]}</b></div>
      <p class="ins-foot">Usually moves about <b>${b.daily.toFixed(1)}%</b> a day${crypto || b.vs_market == null ? "" : `, ${b.vs_market >= 1.3 ? `${b.vs_market.toFixed(1)}× more than the market as a whole` : b.vs_market <= 0.8 ? "less than the market as a whole" : "about as much as the market"}`}. A stop-loss closer than that can be set off on a normal day.</p>`));
  }

  // Earnings
  const e = d.earnings;
  if (e && !crypto) {
    const days = e.next ? Math.max(0, Math.round((new Date(e.next.date + "T12:00:00") - Date.now()) / 864e5)) : null;
    const beats = (e.last ?? []).filter((q) => q.beat).length;
    out.push(card("Earnings", "When it next reports results, and how the last ones went", `
      ${e.next ? `<div class="earn-next"><b>${days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`}</b><span>${new Date(e.next.date + "T12:00:00").toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}${e.next.when === "amc" ? ", after the market closes" : e.next.when === "bmo" ? ", before the market opens" : ""}</span></div>` : ""}
      ${e.last?.length ? `<div class="earn-q">${e.last.map((q) => `<div class="${q.beat ? "beat" : "miss"}"><i>${q.beat ? IC_OK : IC_NO}</i><span>${esc(q.q)}</span></div>`).join("")}</div>
        <p class="ins-foot">Beat what analysts expected ${beats} of the last ${e.last.length} times. Prices often jump on earnings day, up or down.</p>` : ""}`));
  }

  // Analysts
  const a = d.analysts;
  if (a && !crypto) {
    const n = a.buy + a.hold + a.sell || 1;
    out.push(card("Analysts", `What ${a.buy + a.hold + a.sell} professional analysts say`, `
      <div class="an-bar"><i class="buy" style="flex:${a.buy}"></i><i class="hold" style="flex:${a.hold}"></i><i class="sell" style="flex:${a.sell}"></i></div>
      <div class="an-l"><span class="buy">Buy <b>${Math.round((a.buy / n) * 100)}%</b></span><span class="hold">Hold <b>${Math.round((a.hold / n) * 100)}%</b></span><span class="sell">Sell <b>${Math.round((a.sell / n) * 100)}%</b></span></div>
      <p class="ins-foot">Opinions, not promises. Analysts are often wrong.</p>`));
  }

  // Key numbers
  const k = d.numbers;
  if (k) {
    const facts = [
      k.market_cap != null && k.market_cap > 0 && ["Company value", `$${fmtBig(k.market_cap)}`],
      k.pe != null && ["Price ÷ profit (P/E)", k.pe > 0 ? k.pe.toFixed(1) : "Losing money"],
      k.dividend != null && ["Dividend", k.dividend > 0 ? `${k.dividend.toFixed(2)}% a year` : "None"],
      k.beta != null && ["Swings vs market", `${k.beta.toFixed(1)}×`],
    ].filter(Boolean);
    if (facts.length) out.push(card("Key numbers", "", `<div class="facts ins-facts">${facts.map(([l, v2]) => `<div><span>${l}</span><b>${v2}</b></div>`).join("")}</div>`));
  }

  // News
  if (d.news?.length) {
    out.push(card("In the news", "", `<ul class="news">${d.news.slice(0, 3).map((n) => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(n.headline)}</b><span>${esc(n.source)}, ${ago(n.at)}</span></a></li>`).join("")}</ul>`));
  }

  return `<div class="panel-h"><h2>Insights</h2>${d.updated_at ? `<span class="muted">Updated ${time(d.updated_at)}</span>` : ""}</div>
    ${out.length ? out.join("") : `<p class="muted">Nothing to show for ${L(symbol)} yet.</p>`}`;
}

/** 9:30 am to 4 pm New York, shown in the player's own time. */
function marketHours() {
  const d = new Date();
  const ny = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? "GMT-5";
  const off = Number(ny.replace("GMT", "") || -5);
  const at = (h, m) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h - off, m)); return time(x.toISOString()); };
  return `${at(9, 30)} to ${at(16, 0)}`;
}

/* ───────────────────────── trade deck ───────────────────────── */
// Price rail for stop-loss / take-profit. Left half: 0.5% to 30% below now. Right half: 0.5% to 50% above.
const RAIL = { lo: 30, hi: 50, step: 0.5 };
const railX = (pctMove) => pctMove < 0 ? 50 - (Math.min(-pctMove, RAIL.lo) / RAIL.lo) * 46 : 50 + (Math.min(pctMove, RAIL.hi) / RAIL.hi) * 46;
const railPct = (x, side) => {
  const v = side === "stop" ? -((50 - Math.min(50, Math.max(4, x))) / 46) * RAIL.lo : ((Math.max(50, Math.min(96, x)) - 50) / 46) * RAIL.hi;
  const snapped = Math.round(v / RAIL.step) * RAIL.step;
  return side === "stop" ? Math.min(-RAIL.step, snapped) : Math.max(RAIL.step, snapped);
};
const SHIELD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 3v5.6c0 4.4-3.1 8.2-7.5 9.4-4.4-1.2-7.5-5-7.5-9.4V6L12 3z"/><path d="M8.8 12.2l2.2 2.2 4.4-4.6"/></svg>`;

/** The protect panel: a price rail with two handles and what each would mean in dollars. Returns get()/set(). */
function protectPanel(host, { symbol, price, stake, paid, initial, onChange }) {
  // percent moves from now, or null when off; a saved level the price has since passed comes back just inside "Now"
  const st = { stop: initial?.stop != null ? Math.min(initial.stop, -RAIL.step) : null,
               target: initial?.target != null ? Math.max(initial.target, RAIL.step) : null };
  // the price where selling gets back what you paid, fee included, as a move from today's price (negative = you're up)
  const fee = feeAt();
  if (paid) paid = Number(paid) + fee;
  const paidPct = paid && stake ? (paid / stake - 1) * 100 : null;
  const paidPx = paidPct != null ? price * (1 + paidPct / 100) : null;
  const up = paidPct != null && paidPct <= -RAIL.step;           // room for a stop that locks in profit
  const down = paidPct != null && paidPct > 0.05;
  const stopPicks = up ? [-5, -10, "even"] : [-5, -10, -20];
  const pickVal = (p) => p === "even" ? paidPct : p;
  // zoom the stop side in when your buy price is close to today's, so it doesn't hide under the handle
  const lo = up ? Math.min(RAIL.lo, Math.max(10, -paidPct * 2.2)) : RAIL.lo;
  // a curved scale: more room near today's price for fine tweaks, quicker further out.
  // Dragging follows your finger to the cent (4 decimals under $1); only the arrow keys move in 0.5% steps.
  const rx = (p) => p < 0 ? 50 - Math.sqrt(Math.min(-p, lo) / lo) * 46 : 50 + Math.sqrt(Math.min(p, RAIL.hi) / RAIL.hi) * 46;
  const rp = (x, side) => {
    const t = side === "stop" ? (50 - Math.min(50, Math.max(4, x))) / 46 : (Math.max(50, Math.min(96, x)) - 50) / 46;
    const raw = (side === "stop" ? -lo : RAIL.hi) * t * t;
    const v = (roundPx(price * (1 + raw / 100)) / price - 1) * 100;   // land on a real price
    return side === "stop" ? Math.min(-0.1, v) : Math.max(0.1, v);
  };
  const fmtP = (v) => String(Math.round(Math.abs(v) * 10) / 10);
  const paidX = paidPct != null ? rx(paidPct) : null;
  const paidLabel = paidX != null && Math.abs(paidX - 50) > 15;   // room for the label next to "Now"
  host.innerHTML = `
    <div class="rail${up ? " is-up" : ""}" data-nodrag>
      <div class="rail-track">${up ? `<i class="z-profit" style="left:${paidX}%;right:50%"></i><i class="z-lock"></i>` : ""}<i class="z-stop"></i><i class="z-target"></i></div>
      ${paidPct != null ? `<div class="rail-paid ${up ? "up" : down ? "down" : ""}" style="left:${paidX}%">${paidLabel ? `<span>${fee ? "Break even" : "You paid"}</span><b>${pxMoney(paidPx)}</b>` : ""}</div>` : ""}
      <div class="rail-now" style="left:50%"><span>Now</span><b>${pxMoney(price)}</b></div>
      <button class="rail-h stop" data-h="stop" aria-label="Stop-loss level"><span class="tag"></span></button>
      <button class="rail-h target" data-h="target" aria-label="Take-profit level"><span class="tag"></span></button>
    </div>
    <div class="exitcards">
      ${["stop", "target"].map((k) => `
      <div class="exitcard ${k}" data-k="${k}">
        <div class="ec-top"><b>${k === "stop" ? "Stop-loss" : "Take-profit"}</b>
          <button class="switch" role="switch" data-sw="${k}" aria-label="${k === "stop" ? "Stop-loss" : "Take-profit"}"><i></i></button></div>
        <div class="ec-pct num"></div>
        <div class="ec-px"></div>
        <div class="ec-out"></div>
        <div class="ec-pre">${(k === "stop" ? stopPicks : [10, 25, 50]).map((v) => v === "even"
          ? `<button data-p="even" class="even">Break even</button>`
          : `<button data-p="${v}">${v > 0 ? "+" : ""}${v}%</button>`).join("")}</div>
      </div>`).join("")}
    </div>
    ${up ? `<p class="rail-tip">You're in profit. Set your stop-loss in the green and it locks in a gain if the price drops back.</p>` : ""}
    ${down ? `<p class="rail-tip down">You're down on this one, so a stop-loss can only limit the loss. To get out now, use Sell.</p>` : ""}
    <div class="risk" role="note">
      <b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 22 20.5H2z"/><path d="M12 10v4.5M12 17.4v.1"/></svg>Your stop-loss price isn't guaranteed</b>
      <p>We check every minute and sell at the next price we see. If the price jumps past your level, it sells below it.</p>
      <p class="risk-tip"></p>
    </div>
    <p class="rail-note">Checked every minute${isCrypto(symbol) ? ", day and night" : " while the market is open"}. When the price reaches a level, all your ${L(symbol)} sells at the price at that moment.</p>`;
  const rail = host.querySelector(".rail");
  const draw = () => {
    for (const k of ["stop", "target"]) {
      const on = st[k] != null, v = st[k] ?? (k === "stop" ? -10 : 20), px = price * (1 + v / 100);
      const h = rail.querySelector(`.rail-h.${k}`), card = host.querySelector(`.exitcard.${k}`);
      const vsPaid = paid ? stake * (1 + v / 100) - paid : null;
      const even = vsPaid != null && Math.abs(vsPaid) < Math.max(0.01, stake * 0.0005);
      const lock = k === "stop" && on && vsPaid != null && (vsPaid > 0 || even);
      h.style.left = rx(v) + "%"; h.classList.toggle("off", !on); h.classList.toggle("lock", lock);
      card.classList.toggle("lock", lock);
      if (k === "stop") rail.classList.toggle("locked", lock);
      if (k === "stop" && up) rail.querySelector(".z-lock").style.cssText = lock ? `left:${paidX}%;right:${100 - rx(v)}%` : "opacity:0";
      h.querySelector(".tag").textContent = pxMoney(px);
      rail.querySelector(`.z-${k}`).style.cssText = k === "stop" ? `left:${rx(v)}%;right:50%` : `left:50%;right:${100 - rx(v)}%`;
      rail.querySelector(`.z-${k}`).classList.toggle("off", !on);
      card.classList.toggle("off", !on);
      card.querySelector(".switch").setAttribute("aria-checked", on);
      const fromNow = `${fmtP(v)}% ${v < 0 ? "below" : "above"} now`;
      const pctTxt = `${v > 0 ? "+" : "−"}${fmtP(v)}%`;
      const dollars = fee ? (stake - fee) * (1 + v / 100) - fee - stake : stake * v / 100;  // money, not a price; both fees included
      const pctEl = card.querySelector(".ec-pct");
      pctEl.classList.toggle("money", on && vsPaid != null);
      if (!on) {
        pctEl.textContent = "Off";
        card.querySelector(".ec-px").textContent = k === "stop" ? "No floor" : "No target";
        card.querySelector(".ec-out").innerHTML = k === "stop" ? (up ? "Lock in your profit, or limit a loss" : "Limit how much you can lose") : "Lock in a gain automatically";
      } else if (vsPaid != null) {
        // you own it: say what it means for your money
        pctEl.textContent = even ? "$0.00" : signed(vsPaid);
        card.querySelector(".ec-px").textContent = `Sells at ${pxMoney(px)}`;
        card.querySelector(".ec-out").innerHTML = `<b>${k === "target" ? "Takes your profit" : even ? "Break even" : lock ? "Locks in profit" : "Limits your loss"}</b><br>${fromNow}`;
      } else {
        pctEl.textContent = pctTxt;
        card.querySelector(".ec-px").textContent = `Sells at ${pxMoney(px)}`;
        card.querySelector(".ec-out").innerHTML = `About <b>${signed(dollars)}</b> on this buy`;
      }
      card.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", on && Math.abs(pickVal(b.dataset.p === "even" ? "even" : Number(b.dataset.p)) - v) < 0.001));
    }
    // the warning shows while a stop-loss is on, with a tip that fits the situation
    const risk = host.querySelector(".risk"), stopOn = st.stop != null;
    risk.hidden = !stopOn; host.querySelector(".rail-note").hidden = stopOn;
    if (stopOn) risk.querySelector(".risk-tip").innerHTML = `<b>Tip:</b> ${st.stop > -2
      ? "your stop is very close to today's price, so a normal dip could set it off. Give it more room."
      : isCrypto(symbol)
        ? `coins can drop fast at any hour. Holding less ${L(symbol)} limits what a sudden drop can cost you.`
        : "a stock can open well below the last close, after news overnight. If you can't risk that, sell some before the market closes."}`;
    onChange?.(get());
  };
  const get = () => ({
    stop: st.stop != null ? roundPx(price * (1 + st.stop / 100)) : null,
    target: st.target != null ? roundPx(price * (1 + st.target / 100)) : null,
    stopPct: st.stop, targetPct: st.target,
  });
  // dragging: snaps to half-percent steps with a light tick on each step
  rail.querySelectorAll(".rail-h").forEach((h) => {
    const k = h.dataset.h;
    h.addEventListener("pointerdown", (e) => {
      h.setPointerCapture(e.pointerId); h.classList.add("drag"); rail.classList.add("dragging");
      if (st[k] == null) { st[k] = k === "stop" ? -10 : 20; }
      const move = (ev) => {
        const r = rail.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * 100;
        let v = rp(x, k);
        const snap = k === "stop" && up && Math.abs(x - paidX) < 1.6;   // a small pull towards break even
        if (snap) v = paidPct;
        if (v === st[k]) return;
        // a light tick on each whole percent, a firmer one when it snaps to break even
        if (snap && st[k] !== paidPct) navigator.vibrate?.(14);
        else if (!snap && Math.trunc(v) !== Math.trunc(st[k] ?? v)) navigator.vibrate?.(3);
        st[k] = v; draw();
      };
      const up = () => { h.classList.remove("drag"); rail.classList.remove("dragging"); h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); };
      h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
      draw();
    });
    h.addEventListener("keydown", (e) => {
      const d = { ArrowLeft: -RAIL.step, ArrowRight: RAIL.step }[e.key]; if (!d) return;
      e.preventDefault(); st[k] = rp(rx((st[k] ?? (k === "stop" ? -10 : 20)) + d), k); draw();
    });
  });
  host.querySelectorAll("[data-sw]").forEach((b) => b.onclick = () => { const k = b.dataset.sw; st[k] = st[k] == null ? (k === "stop" ? -10 : 20) : null; navigator.vibrate?.(8); draw(); });
  host.querySelectorAll("[data-p]").forEach((b) => b.onclick = () => { const k = b.closest(".exitcard").dataset.k; st[k] = b.dataset.p === "even" ? paidPct : Number(b.dataset.p); navigator.vibrate?.(6); draw(); });
  draw();
  return { get, set(stake2) { stake = stake2; draw(); } };
}

// saved levels come back as a move from today's price (to 0.1%, so a break-even stop stays where it was set)
const pctOf = (level, price) => level ? Math.round(((level / price) - 1) * 1000) / 10 : null;

/** The trading fee for an order that fills at a given time (now, unless told otherwise). The server sets it. */
export function feeAt(t = Date.now()) {
  const f = state.home?.fee, n = f?.next;
  return Number((n && new Date(t) >= new Date(n.from) ? n.amount : f?.now) ?? 0);
}
// a plain waiting order: in market hours it fills at the stock's next trade, otherwise at the opening price
const waitsFor = (clock, symbol) => (clock?.is_open || isCrypto(symbol) ? "at the next price" : "at the opening price");
const feeWord = (f) => (f < 1 ? `${Math.round(f * 100)}c fee` : `${money(f)} fee`);

/** One order, from the slide to the fill. The ticket is there at once and every step lands on it in place.
    Close it whenever you like: the order carries on, and a short message says how it ended. */
function runOrder({ el, close, side, symbol, name, amount, all, opts, key, open, opensAt, fee, after, back }) {
  let buy = side === "buy";
  const cash = (v) => (v != null ? money(v) : "All of it");
  const wrap = document.createElement("div"); wrap.className = "tk-wrap";
  wrap.innerHTML = `<div class="ticket"><div class="tk-top">${tile(symbol)}<div><b data-t></b><span>${esc(name ?? symbol)}</span></div></div>
      <div class="stamp" data-s></div><div class="tk-amt" data-a>${cash(amount)}</div><div class="perf"></div><dl data-d></dl><div data-p></div></div>
    <p class="done-note" data-n aria-live="polite"></p><button class="btn block">Done</button>`;
  el.append(wrap); el.classList.add("placed"); el.scrollTop = 0;
  const $ = (k) => wrap.querySelector(`[data-${k}]`), here = () => el.isConnected && el.classList.contains("on");
  const cells = (list) => { $("d").className = list.length > 3 ? "four" : ""; $("d").innerHTML = list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v ?? `<i class="tk-wait"></i>`}</dd></div>`).join(""); };
  const stamp = (text, kind) => { const s = $("s"); if (s.textContent === text) return; s.textContent = text; s.className = "stamp " + kind; };
  const unit = isCrypto(symbol) ? "Amount" : "Shares", feeCell = (v) => (Number(v) ? [["Fee", money(v)]] : []);
  wrap.querySelector(".btn").onclick = close;

  const draw = (o, res) => {
    const filled = o?.status === "filled", market = res?.market_open, quiet = o && !filled && !o.at_price && market;
    $("t").textContent = `${filled ? (buy ? "Bought" : "Sold") : !o || quiet ? (buy ? "Buying" : "Selling") : buy ? "Buy order" : "Sell order"} ${label(symbol)}`;
    if (filled && o.fill_value != null) $("a").textContent = money(o.fill_value);
    if (!o) { stamp("Sending", "going"); cells(opts.at || !open ? [[unit, null], ["Price", null]] : [[unit, null], ["Price", null], ...feeCell(fee), ["Time", null]]); $("n").textContent = ""; }
    else if (filled) { stamp("Filled", "in"); cells([[unit, shares(o.fill_qty)], ["Price", pxMoney(o.fill_price)], ...feeCell(o.fee), ["Time", time(o.filled_at || new Date().toISOString())]]); }
    else if (o.at_price) { stamp("Waiting", "wait in"); cells([[buy ? "Buys" : "Sells", `At ${pxMoney(o.at_price)} or ${o.at_dir === "down" ? "lower" : "higher"}`], ["Until", "It fills or you cancel"], ["Placed", time(o.created_at ?? new Date().toISOString())]]); }
    else if (quiet) { stamp("Placed", "going in"); cells([[unit, null], ["Price", null], ...feeCell(fee), ["Placed", time(o.created_at ?? new Date().toISOString())]]); }
    else { stamp("Queued", "wait in"); cells([["Fills at", "Open price"], ["When", time(res?.next_open || opensAt)], ["Placed", time(o.created_at ?? new Date().toISOString())]]); }
    // what you chose shows from the start, so nothing jumps when the answer lands
    const ex = res ? (res.exits && !res.exits.error ? res.exits : null) : opts.stop != null || opts.target != null ? { stop_price: opts.stop, target_price: opts.target } : null;
    $("p").innerHTML = ex ? `<div class="tk-prot">${SHIELD}<div>${ex.stop_price ? `<span>Stop-loss <b>${pxMoney(ex.stop_price)}</b></span>` : ""}${ex.target_price ? `<span>Take-profit <b>${pxMoney(ex.target_price)}</b></span>` : ""}</div></div>` : "";
    if (o) $("n").textContent = res?.exits?.error ? `The ${filled ? "buy went through" : "order is in"}, but the protection isn't: ${res.exits.error} You can add it from the stock page.`
      : filled ? (buy ? `Added to your portfolio.${ex ? ` Your ${[ex.stop_price ? "stop-loss" : "", ex.target_price ? "take-profit" : ""].filter(Boolean).join(" and ")} ${ex.stop_price && ex.target_price ? "are" : "is"} set.` : ""}` : "The money is back in your cash.")
      : o.at_price ? `It ${buy ? "buys" : "sells"} as soon as ${label(symbol)} reaches your price. You can cancel it from Home until then.`
      : quiet ? (Date.now() - new Date(o.created_at ?? Date.now()) < 8000 ? "Getting the next price…" : "Waiting for the next price. You can close this, it carries on by itself.")
      : `It goes through when the market opens ${whenOpens(res?.next_open || opensAt)}. You can cancel it from Home until then.`;
  };
  const settle = async () => { await refreshHome().catch(() => {}); await after?.(); };
  const done = (o, res) => {
    if (here()) { draw(o, res); if (o.status === "filled") { burst(wrap.querySelector(".ticket")); navigator.vibrate?.([12, 40, 18]); } }
    else if (o.status === "filled") toast(`${buy ? "Bought" : "Sold"} ${money(o.fill_value)} of ${label(symbol)} at ${pxMoney(o.fill_price)}`);
    else toast(`${buy ? "Buy" : "Sell"} order placed for ${label(symbol)}`);
  };

  draw(null);
  sending.set(key, { symbol, side, amount, sell_all: all });
  const sent = () => { sending.delete(key); ordersChanged(); };
  (async () => {
    let res;
    const onSlow = () => { if (here()) $("n").textContent = "Your connection is slow. Still sending, and it can only go through once."; };
    try { res = buy ? await db.buy(symbol, amount, { ...opts, key, onSlow }) : await db.sell(symbol, { ...(all ? { all: true } : { amount }), ...opts, key, onSlow }); }
    catch (e) {
      sent();
      if (here()) { wrap.remove(); el.classList.remove("placed"); back(e); }
      else toast(e.lost ? `No answer about ${label(symbol)} yet. Check Activity before trying again.` : `${label(symbol)}: ${e.message}`);
      return settle();
    }
    let o = res.order;
    if (o.side) buy = o.side === "buy";
    const quiet = o.status === "queued" && !o.at_price && res.market_open;
    if (!quiet) { done(o, res); await settle(); return sent(); }   // the row stays until the new figures are in
    // in, with its next trade still to come: follow it until it fills
    if (here()) draw(o, res); else toast(`${label(symbol)} order is in`);
    settle().finally(sent);
    for (let t = 0; t < 180000;) {
      const gap = t < 3000 ? 350 : t < 25000 ? 900 : 4000; t += gap;
      await new Promise((r) => setTimeout(r, gap));
      const now = document.hidden ? null : await db.order(o.id).catch(() => null);
      if (!now || now.status === "queued") { if (here() && t > 8000) draw(o, res); continue; }
      o = now;
      if (o.status === "filled") done(o, res);
      else if (here()) { stamp("Cancelled", "wait in"); $("n").textContent = o.note || (buy ? "The money is back in your cash." : "Nothing was sold."); }
      return settle();
    }
  })();
}

function orderSheet({ side: startSide, symbol, name, price, dayMove, pos, exits, after }) {
  const h = state.home, open = isCrypto(symbol) || h?.clock?.is_open;   // crypto trades around the clock
  const unitWord = isCrypto(symbol) ? label(symbol) : "shares";
  const cash = Number(h?.account?.cash ?? 0);
  const close0 = dayMove != null && price ? price / (1 + dayMove / 100) : null;
  let posValue = Number(pos?.value ?? 0);
  let bid = null, ask = null;
  let side = startSide, amt = "", mode = "amount", busy = false, view = "keys", prot = { stop: null, target: null };
  let lim = { on: false, price: null };   // a limit order: buy only at this price or lower (sell: or higher)
  const initialExits = exits ? { stop: pctOf(Number(exits.stop_price), price), target: pctOf(Number(exits.target_price), price) } : null;

  sheet((el, close) => {
    el.classList.add("deck");
    el.innerHTML = `<div class="deck-glow" aria-hidden="true"></div><div class="grab"></div>
      <div class="deck-head">${tile(symbol)}
        <div class="min"><h2>${L(symbol)}</h2><p class="sub">${esc(name ?? "")}</p></div>
        <div class="deck-px"><b class="num">${INFO_BTN}${pxMoney(price)}</b><span class="${tone(dayMove)}"><i class="live-dot ${open ? "on" : ""}"></i>${dayMove != null ? pct(dayMove) : ""} today</span></div>
      </div>
      ${pos ? `<div class="sides" role="tablist" data-nodrag><span class="thumb"></span><button data-side="buy" role="tab">Buy</button><button data-side="sell" role="tab">Sell</button></div>` : ""}
      <div class="offers hide" data-nodrag></div>
      <div class="stage">
        <div class="amount num blank" aria-live="polite">$0</div>
        <div class="amount-note"></div>
        <div class="gauge" aria-hidden="true"><i></i><span class="g25"></span><span class="g50"></span><span class="g75"></span></div>
        <div class="gauge-l"><span class="gl-a"></span><span class="gl-b"></span></div>
      </div>
      <div class="toggle sellmode hide" role="group"><button data-m="amount" aria-pressed="true">An amount</button><button data-m="all" aria-pressed="false">Everything</button></div>
      <div class="quick"></div>
      <button class="protect-row price-row" type="button">
        <span class="pr-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/></svg></span>
        <span class="min"><b class="lr-t"></b><span class="pr-sub lr-sub"></span></span>
        <span class="pr-state lr-state"></span><span class="pr-chev">${icon.chev ?? "›"}</span>
      </button>
      <button class="protect-row" type="button">
        <span class="pr-ic">${SHIELD}</span>
        <span class="min"><b>Protect this trade</b><span class="pr-sub">Add a stop-loss or take-profit</span></span>
        <span class="pr-state">Off</span><span class="pr-chev">${icon.chev ?? "›"}</span>
      </button>
      <div class="panes">
        <div class="keys">${["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((k) => `<button data-k="${k}" aria-label="${k === "del" ? "Delete" : k}">${k === "del" ? icon.del : k}</button>`).join("")}</div>
        <div class="protect hide"></div>
        <div class="limit hide"></div>
      </div>
      <div class="go-wrap"><div class="go" data-nodrag></div></div>`;

    const sl = slider(el.querySelector(".go"), "Slide to buy", () => submit());
    const amountEl = el.querySelector(".amount"), protectEl = el.querySelector(".protect");
    const stake = () => side === "buy" ? Number(amt || 0) : 0;
    let panel = null;
    const ensurePanel = () => panel ??= protectPanel(protectEl, {
      symbol, price, stake: stake() || 100, paid: null, initial: initialExits ?? { stop: -10, target: 20 },
      onChange: (p) => { prot = p; drawProtect(); },
    });

    const max = () => side === "buy" ? cash : posValue;
    const valid = () => {
      if (side === "sell" && mode === "all") return true;
      const n = Number(amt || 0);
      return n >= 1 && n <= max() + 0.004;
    };
    const drawProtect = () => {
      const row = el.querySelector(".protect-row:not(.price-row)"), on = prot.stop != null || prot.target != null;
      row.classList.toggle("on", on); row.classList.toggle("open", view === "protect");
      el.querySelector(".protect-row:not(.price-row) b").textContent = on ? "Protected" : "Protect this trade";
      el.querySelector(".protect-row:not(.price-row) .pr-sub").textContent = !on ? "Add a stop-loss or take-profit"
        : prot.stop != null && prot.target != null ? "Stop-loss and take-profit set" : prot.stop != null ? "Stop-loss set" : "Take-profit set";
      el.querySelector(".protect-row:not(.price-row) .pr-state").textContent = view === "protect" ? "Done" : !on ? "Off"
        : [prot.stopPct != null ? `${prot.stopPct}%` : null, prot.targetPct != null ? `+${prot.targetPct}%` : null].filter(Boolean).join("  ");
    };
    const draw = () => {
      el.dataset.side = side;
      // the fee goes by when the order fills: now, or at the open when the market is closed
      const fee = feeAt(open || lim.on || !h?.clock?.next_open ? Date.now() : h.clock.next_open);
      const now_ = (side === "buy" ? ask : bid) ?? price, at_ = lim.on && lim.price ? lim.price : now_;
      drawOffers();
      const n = Number(amt || 0), all = side === "sell" && mode === "all";
      let note = "", err = false;
      const known = fee && at_ && (open || lim.on);   // at the open the price isn't known yet, so no break-even or profit to show
      const gainOn = (v) => v - fee - Number(pos?.cost ?? 0) * (v / at_ / Number(pos?.qty || 1));   // profit on the part sold, after the fee
      const allV = Number(pos?.qty ?? 0) * (at_ || 0);
      if (all) note = known ? `You get about ${money(allV - fee)} · ${signed(gainOn(allV))}` : `${shares(pos.qty)} shares, worth about ${money(posValue)} now.`;
      else if (n > max() + 0.004) { note = side === "buy" ? `You have ${money(cash)} to spend.` : `You own ${money(posValue)} of ${symbol}.`; err = true; }
      else if (n > 0 && n < 1) { note = "The smallest order is $1."; err = true; }
      else if (n > 0 && known && side === "buy") { const q = (n - fee) / at_; note = `${Number(q.toFixed(q < 1 ? 4 : 3))} ${unitWord} · profit above ${pxMoney((n + fee) / q)}`; }
      else if (n > 0 && known) note = `You get ${money(n - fee)} · ${signed(gainOn(n))}`;
      else if (n > 0 && lim.on && lim.price) note = `About ${Number((n / lim.price).toFixed(n / lim.price < 1 ? 5 : 3))} ${unitWord} if it ${side === "buy" ? "buys" : "sells"} at ${pxMoney(lim.price)}`;
      else if (n > 0 && price) note = `About ${Number((n / now_).toFixed(n / now_ < 1 ? 5 : 3))} ${unitWord} at ${pxMoney(now_)}`;
      else note = side === "buy" ? `${money(cash)} available` : `You own ${money(posValue)}`;
      if (!open && !err && n > 0 && !lim.on) note += `. Fills at the opening price ${whenOpens(h?.clock?.next_open)}.`;
      amountEl.textContent = all ? "Everything" : amt ? "$" + amt.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "$0";
      amountEl.classList.toggle("blank", !amt && !all);
      amountEl.classList.toggle("words", all);
      const ne = el.querySelector(".amount-note"); ne.textContent = note; ne.classList.toggle("err", err);
      if (known && side === "sell" && !err && note.includes(" · ")) {   // colour the profit, no extra words
        const [a, g] = note.split(" · "); ne.innerHTML = `${esc(a)} · <b class="${g.startsWith("-") || g.startsWith("−") ? "down" : "up"}">${esc(g)}</b>`;
      }

      // the gauge: how much of your cash (or of this holding) is going in
      const share = all ? 1 : Math.min(1, n / (max() || 1));
      const g = el.querySelector(".gauge");
      g.style.setProperty("--f", share);
      g.classList.toggle("allin", share >= 0.995 && n > 0 || all);
      g.classList.toggle("over", err && n > max());
      el.querySelector(".gl-a").textContent = all ? "All of it" : n > 0 ? `${Math.round(share * 100)}% of ${side === "buy" ? "your cash" : "this holding"}` : side === "buy" ? "Your cash" : "Your holding";
      el.querySelector(".gl-b").textContent = share >= 0.995 && n > 0 && side === "buy" ? "All in" : money(max());

      el.querySelector(".quick").innerHTML = (side === "buy" ? [["25", "$25"], ["50", "$50"], ["100", "$100"], ["max", "All cash"]] : [["25", "$25"], ["50", "$50"], ["half", "Half"]])
        .map(([v, l]) => `<button data-q="${v}">${l}</button>`).join("");
      el.querySelectorAll("[data-q]").forEach((b) => b.onclick = () => {
        const v = b.dataset.q;
        amt = v === "max" ? (Math.floor(cash * 100) / 100).toFixed(2) : v === "half" ? (Math.floor(posValue * 50) / 100).toFixed(2) : v;
        if (view !== "keys") showView("keys");
        navigator.vibrate?.(6); bump(); draw();
      });

      el.querySelector(".sellmode").classList.toggle("hide", side !== "sell");
      el.querySelector(".protect-row:not(.price-row)").classList.toggle("hide", side !== "buy");
      el.querySelector(".keys").classList.toggle("hide", all || view !== "keys");
      el.querySelector(".price-row").classList.toggle("hide", all);
      el.querySelector(".quick").classList.toggle("hide", all);
      if (panel && side === "buy") panel.set(n || 100);
      el.querySelector(".go").classList.toggle("off", !valid());
      const at = lim.on && lim.price && !fee ? ` at ${pxMoney(lim.price)}` : "";   // the price is right above; with a fee there's no room for both
      const fw = fee && valid() ? ` · ${feeWord(fee)}` : "";
      sl.label = side === "buy" ? (valid() ? `Slide to buy ${money(n)}${at}${fw}` : "Slide to buy")
        : all ? `Slide to sell all${fw}` : valid() ? `Slide to sell ${money(n)}${at}${fw}` : "Slide to sell";
      drawProtect(); drawPriceRow();
    };
    let gapOpen = false;
    const drawOffers = () => {
      const o = el.querySelector(".offers"), on = open && bid != null && ask != null;
      o.classList.toggle("hide", !on); if (!on) return;
      const gap = ask - bid, digits = Math.min(7, Math.max(ask < 1 ? 4 : 2, gap > 0 ? -Math.floor(Math.log10(gap * 1.0001)) : 2)), px = (v) => digits > 4 || (digits > 2 && v >= 1) ? `$${v.toFixed(digits)}` : pxMoney(v);
      const html = `<button type="button" class="of-row" aria-expanded="${gapOpen}"><span class="of ${side === "sell" ? "me" : ""}"><i>Sell</i><b class="num">${px(bid)}</b></span>
        <span class="of-gap"><i>gap</i><b class="num">$${gap.toFixed(digits)}</b></span><span class="of ${side === "buy" ? "me" : ""}"><i>Buy</i><b class="num">${px(ask)}</b></span></button>
        ${gapOpen ? `<p>These are real offers in the market. You buy at the lowest price a seller is asking and sell at the highest price a buyer is paying. Your order takes the first new price after you slide, so it can be slightly different.</p>` : ""}`;
      if (o.dataset.was === html) return; o.dataset.was = html; o.innerHTML = html;
      o.querySelector(".of-row").onclick = () => { gapOpen = !gapOpen; navigator.vibrate?.(4); drawOffers(); };
    };
    const showView = (v) => {
      view = v;
      if (v === "protect") { ensurePanel(); setTimeout(() => runSheetGuide("protect"), 100); }
      if (v === "limit") { if (!lim.on) lim.on = true; drawLimit(); setTimeout(() => runSheetGuide("limit"), 100); }
      else if (typing) { typing = false; typed = ""; el.classList.remove("typing-price"); }
      protectEl.classList.toggle("hide", v !== "protect");
      el.querySelector(".limit").classList.toggle("hide", v !== "limit");
      el.querySelector(".panes").dataset.view = v;
      draw();
    };
    const drawPriceRow = () => {
      const row = el.querySelector(".price-row"), buy = side === "buy";
      row.classList.toggle("on", lim.on); row.classList.toggle("open", view === "limit");
      el.querySelector(".lr-t").textContent = lim.on ? "At a price" : buy ? "Buy now" : "Sell now";
      el.querySelector(".lr-sub").textContent = lim.on ? atWords(lim.price)
        : open ? `At about ${pxMoney((side === "buy" ? ask : bid) ?? price)}` : "At the opening price";
      el.querySelector(".lr-state").textContent = view === "limit" ? "Done" : lim.on ? pct(((lim.price - price) / price) * 100) : "Now";
    };
    const cents = roundPx;   // to the cent, or 4 decimals for coins under $1
    // below the live price waits for a dip, above waits for a climb (buy or sell)
    const dirOf = (v) => { const p = roundPx((side === "buy" ? ask : bid) ?? price); return v < p ? "down" : v > p ? "up" : "same"; };
    const verb = () => (side === "buy" ? "Buys" : "Sells");
    const atWords = (v) => `${pxMoney(v)} or ${dirOf(v) === "down" ? "lower" : "higher"}`;
    const sentence = (v) => {
      const d = dirOf(v), buy = side === "buy", n = L(symbol);
      if (d === "same") return `That's the live price. To ${buy ? "buy" : "sell"} straight away, choose Now.`;
      const exact = (buy && d === "down") || (!buy && d === "up");   // the price or better
      return exact
        ? `${verb()} only if ${n} ${d === "down" ? "drops" : "rises"} to ${pxMoney(v)} or ${d === "down" ? "lower" : "higher"}. Waits until then, or until you cancel.`
        : `${verb()} once ${n} ${d === "down" ? "drops" : "rises"} to ${pxMoney(v)}, or a little ${d === "down" ? "lower" : "higher"} on a fast move. Waits until then, or until you cancel.`;
    };
    const tick = price < 1 ? 0.0001 : 0.01;
    const stepOf = () => Math.max(tick, cents(price * 0.0025));
    let typing = false, typed = "";
    const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];
    // ±15% across the rail, and back again (for dragging the dot)
    // ±15% around today's price on a curved scale: fine near the price, quicker further out
    const xOf = (v) => { const g = ((v - price) / price) * 100; return Math.max(4, Math.min(96, 50 + Math.sign(g) * Math.sqrt(Math.min(Math.abs(g), 15) / 15) * 46)); };
    const vOf = (x) => { const t = Math.max(-1, Math.min(1, (x - 50) / 46)); return roundPx(price * (1 + Math.sign(t) * 15 * t * t / 100)); };
    function drawLimit() {
      const buy = side === "buy", L = el.querySelector(".limit");
      el.classList.toggle("typing-price", typing);
      if (lim.on && lim.price == null) lim.price = cents(price * (buy ? 0.95 : 1.05));
      const shown = typing ? Number(typed || 0) : lim.price;
      const gap = shown ? ((shown - price) / price) * 100 : 0;
      const wrong = lim.on && shown > 0 && dirOf(shown) === "same";
      const hint = !shown ? "Type the price you want" : wrong ? "That's the live price. Choose Now to trade straight away"
        : `${pct(gap)} from the live price · waits for a ${dirOf(shown) === "down" ? "dip" : "climb"}`;
      const pick = (p) => `<button data-lp="${p}" aria-pressed="${lim.on && Math.abs(gap - p) < 0.05}">${p > 0 ? "+" : "−"}${Math.abs(p)}%</button>`;
      const chips = `<div class="lp-chips" role="group" aria-label="Quick prices">${[-5, -2].map(pick).join("")}<button data-lim="now" aria-pressed="${!lim.on}">Now</button>${[2, 5].map(pick).join("")}</div>`;
      if (!lim.on) {
        L.innerHTML = `${chips}<p class="lp-note">${buy ? "Buys" : "Sells"} straight away at the live price${open ? "" : " when the market opens"}. Pick a price above to wait for it instead.</p>`;
      } else if (typing) {
        // typing the price: same number pad as the amount
        L.innerHTML = `<div class="lp-price typing">
            <button class="lp-field" data-type aria-label="Your price, typing"><b class="num">$${typed ? typed.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : `<span class="ph">${lim.price.toFixed(2)}</span>`}</b><i class="caret" aria-hidden="true"></i></button></div>
          <p class="lp-hint ${wrong ? "err" : ""}">${hint}</p>
          <div class="keys lp-keys">${KEYS.map((k) => `<button data-pk="${k}" aria-label="${k === "del" ? "Delete" : k}">${k === "del" ? icon.del : k}</button>`).join("")}</div>
          <button class="btn block lp-set" data-set ${!typed || (shown > 0 && !wrong) ? "" : "disabled"}>${!typed ? `Keep ${pxMoney(lim.price)}` : shown > 0 && !wrong ? `Use ${pxMoney(shown)}` : "Use this price"}</button>`;
      } else {
        L.innerHTML = `<div class="lp-price"><button class="lp-step" data-step="-1" aria-label="Lower">−</button>
            <button class="lp-field" data-type aria-label="Your price ${pxMoney(lim.price)}. Tap to type"><b class="num">${pxMoney(lim.price)}</b><small>Tap to type</small></button>
            <button class="lp-step" data-step="1" aria-label="Higher">+</button></div>
          <div class="lp-rail" data-rail aria-hidden="true"><span class="lp-zone ${dirOf(lim.price) === "up" ? "sell" : "buy"}" style="--a:${dirOf(lim.price) === "up" ? xOf(lim.price) : 0}%;--b:${dirOf(lim.price) === "up" ? 100 : xOf(lim.price)}%"></span>
            <i class="lp-now" style="--x:${xOf(price)}%"><em>Now ${pxMoney(price)}</em></i><i class="lp-me" style="--x:${xOf(lim.price)}%"><em>${pct(gap)}</em></i></div>
          ${chips}
          <p class="lp-note ${wrong ? "err" : ""}">${sentence(lim.price)}</p>`;
      }
      L.querySelectorAll("[data-lim]").forEach((b) => b.onclick = () => { lim.on = false; lim.price = null; typing = false; navigator.vibrate?.(6); drawLimit(); draw(); });
      L.querySelectorAll("[data-lp]").forEach((b) => b.onclick = () => { lim.on = true; typing = false; lim.price = cents(price * (1 + Number(b.dataset.lp) / 100)); navigator.vibrate?.(6); drawLimit(); draw(); });
      L.querySelectorAll("[data-step]").forEach((b) => b.onclick = () => { lim.price = Math.max(tick, cents(lim.price + Number(b.dataset.step) * stepOf())); navigator.vibrate?.(3); drawLimit(); draw(); });
      L.querySelector("[data-type]")?.addEventListener("click", () => {
        if (typing) { commit(); return; }
        typing = true; typed = ""; navigator.vibrate?.(6); drawLimit();
      });
      L.querySelectorAll("[data-pk]").forEach((b) => b.onclick = () => {
        const k = b.dataset.pk;
        if (k === "del") typed = typed.slice(0, -1);
        else if (k === ".") { if (!typed.includes(".")) typed = (typed || "0") + "."; }
        else if (!(typed.includes(".") && typed.split(".")[1].length >= (price < 1 ? 4 : 2)) && typed.replace(".", "").length < 7) typed = typed === "0" ? k : typed + k;
        navigator.vibrate?.(3); drawLimit();
      });
      L.querySelector("[data-set]")?.addEventListener("click", commit);
      // drag the dot along the rail
      const rail = L.querySelector("[data-rail]");
      if (rail) rail.onpointerdown = (e) => {
        const r = rail.getBoundingClientRect(); let lastV = lim.price;
        const move = (ev) => {
          const v = Math.max(0.01, vOf(((ev.clientX - r.left) / r.width) * 100));
          if (v === lastV) return;
          if (Math.trunc(((v - price) / price) * 100) !== Math.trunc(((lastV - price) / price) * 100)) navigator.vibrate?.(3);   // a tick per whole %
          lastV = v; lim.price = v;
          const me = rail.querySelector(".lp-me"), z = rail.querySelector(".lp-zone"), g = ((v - price) / price) * 100;
          me.style.setProperty("--x", xOf(v) + "%"); me.querySelector("em").textContent = pct(g);
          const up = dirOf(v) === "up";
          z.className = `lp-zone ${up ? "sell" : "buy"}`;
          z.style.setProperty("--a", (up ? xOf(v) : 0) + "%"); z.style.setProperty("--b", (up ? 100 : xOf(v)) + "%");
          L.querySelector(".lp-note").textContent = sentence(v).replace(/&amp;/g, "&");
          L.querySelector(".lp-field b").textContent = pxMoney(v);
          draw();
        };
        rail.setPointerCapture(e.pointerId); rail.classList.add("dragging"); move(e);
        rail.onpointermove = move;
        rail.onpointerup = rail.onpointercancel = () => { rail.onpointermove = null; rail.classList.remove("dragging"); drawLimit(); };
      };
      function commit() {
        const v = cents(Number(typed || 0));
        if (typed && v > 0 && dirOf(v) !== "same") lim.price = v;
        typing = false; typed = ""; navigator.vibrate?.(8); drawLimit(); draw();
      }
    }
    const bump = () => { amountEl.classList.remove("bump"); void amountEl.offsetWidth; amountEl.classList.add("bump"); };

    el.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      if (k === "del") amt = amt.slice(0, -1);
      else if (k === ".") { if (!amt.includes(".")) amt = (amt || "0") + "."; }
      else if (!(amt.includes(".") && amt.split(".")[1].length >= 2) && amt.replace(".", "").length < 7) amt = amt === "0" ? k : amt + k;
      navigator.vibrate?.(3); bump(); draw();
    });
    el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
      mode = b.dataset.m;
      el.querySelectorAll("[data-m]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      draw();
    });
    el.querySelectorAll("[data-side]").forEach((b) => b.onclick = () => {
      if (side === b.dataset.side) return;
      side = b.dataset.side; amt = ""; mode = "amount";
      el.querySelectorAll("[data-side]").forEach((x) => x.setAttribute("aria-selected", x === b));
      if (view !== "keys") showView("keys");
      lim = { on: false, price: null };
      navigator.vibrate?.(10); draw();
    });
    el.querySelectorAll("[data-side]").forEach((x) => x.setAttribute("aria-selected", x.dataset.side === side));
    el.querySelector(".amount").onclick = () => view !== "keys" && showView("keys");
    el.querySelector(".price-row").onclick = () => { navigator.vibrate?.(8); showView(view === "limit" ? "keys" : "limit"); };
    el.querySelector(".protect-row:not(.price-row)").onclick = () => { navigator.vibrate?.(8); showView(view === "protect" ? "keys" : "protect"); };
    if (initialExits && side === "buy") { ensurePanel(); prot = panel.get(); }
    // first time here: the order screen's guide; once that's been seen, a single note about the fee
    (side === "buy" ? runSheetGuide("deck") : Promise.resolve()).then((ran) => { if (!ran && feeAt() && el.isConnected) runSheetGuide("fee"); });

    // the price stays live while you decide (it holds still once you're setting a price or protection against it)
    const look = async () => {
      if (!el.isConnected) return clearInterval(beat);
      if (!open || busy || document.hidden || lim.on || panel || view !== "keys") return;
      const r = await db.px(symbol).catch(() => null), p = r?.price;
      if (!p || busy || lim.on || panel || !el.isConnected) return;
      bid = r.bid ?? null; ask = r.ask ?? null;
      if (p === price) return draw();
      const b = el.querySelector(".deck-px b"), up = p > price;
      price = p;
      if (pos) posValue = Number(pos.qty) * p;
      b.lastChild.textContent = pxMoney(p); b.classList.remove("flash-up", "flash-dn"); void b.offsetWidth; b.classList.add(up ? "flash-up" : "flash-dn");
      if (close0) { const d = (p / close0 - 1) * 100, t = el.querySelector(".deck-px span"); t.className = tone(d); t.lastChild.textContent = `${pct(d)} today`; }
      draw();
    };
    const beat = setInterval(look, 4000); look();

    let key = null;
    function submit() {
      if (busy || !valid()) { sl.reset(); return; }
      busy = true;
      const n = Math.round(Number(amt) * 100) / 100, all = side === "sell" && mode === "all";
      const protOn = side === "buy" && (prot.stop != null || prot.target != null);
      const opts = { ...(lim.on && lim.price ? { at: lim.price } : {}), ...(protOn ? { stop: prot.stop, target: prot.target } : {}) };
      key ??= newKey();   // kept if there was no answer, so trying again is still the same order
      runOrder({ el, close, side, symbol, name, amount: all ? null : n, all, opts, key, open, opensAt: h?.clock?.next_open, after,
        fee: feeAt(open || lim.on || !h?.clock?.next_open ? Date.now() : h.clock.next_open),
        back: (e) => {   // it didn't go through: everything typed is still here
          if (!e.lost) key = null;
          busy = false; sl.reset(); draw();
          const ne = el.querySelector(".amount-note"); ne.textContent = e.message; ne.classList.add("err");
        } });
    }
    draw();
  });
}

/** Stop-loss / take-profit on a stock you already own. */
export function protectSheet({ symbol, name, price, pos, exits, after, order }) {
  // a waiting buy with a price is protected from that price; a plain waiting buy from the live price
  if (!pos && order?.at_price) price = Number(order.at_price);
  // when you're up, start the stop in the green: at break even, or 10% below now if that's still above what you paid
  const worth = pos ? Number(pos.qty) * price : 0;   // valued at this screen's price
  const upBy = pos && Number(pos.cost) > 0 ? ((Number(pos.cost) + feeAt()) / worth - 1) * 100 : 0;
  const initial = exits ? { stop: pctOf(Number(exits.stop_price), price), target: pctOf(Number(exits.target_price), price) }
    : { stop: upBy <= -RAIL.step ? Math.max(upBy, -10) : -10, target: 20 };
  const unit = isCrypto(symbol) ? label(symbol) : "shares";
  sheet((el, close) => {
    el.classList.add("deck"); el.dataset.side = "buy";
    el.innerHTML = `<div class="deck-glow" aria-hidden="true"></div><div class="grab"></div>
      <div class="deck-head">${tile(symbol)}<div class="min"><h2>Protect ${L(symbol)}</h2><p class="sub">${pos ? `${money(worth)} worth${Number(pos.cost) > 0 ? `, <span class="${tone(worth - pos.cost)}">${worth - pos.cost >= 0 ? "up" : "down"} ${money(Math.abs(worth - pos.cost))}</span> on what you paid` : `, ${shares(pos.qty)} ${unit}`}`
          : `Waiting buy of ${money(order?.amount)}. Starts once it fills.`}</p></div>
        <div class="deck-px"><b class="num">${pxMoney(price)}</b><span class="muted">${pos || !order?.at_price ? "now" : "your price"}</span></div></div>
      <div class="protect"></div>
      <p class="amount-note err"></p>
      <div class="deck-actions">${exits ? `<button class="btn alt" data-a="remove">Remove</button>` : ""}<button class="btn" data-a="save">Save</button></div>`;
    const panel = protectPanel(el.querySelector(".protect"), { symbol, price, stake: pos ? Number(pos.qty) * price : Number(order?.amount ?? 100), paid: pos ? Number(pos.cost) : null, initial });
    if (el.querySelector(".rail-paid.up")) setTimeout(() => runSheetGuide("profit"), 100);
    el.querySelector('[data-a="save"]').onclick = () => go(panel.get());
    el.querySelector('[data-a="remove"]')?.addEventListener("click", () => go({ stop: null, target: null }));
    async function go(p) {
      el.querySelectorAll(".deck-actions .btn").forEach((b) => b.disabled = true);
      try {
        await db.protect(symbol, p.stop, p.target);
        navigator.vibrate?.([10, 30, 10]);
        toast(p.stop == null && p.target == null ? `Protection removed from ${label(symbol)}` : `${label(symbol)} is protected`);
        close(); after?.();
      } catch (e) {
        el.querySelectorAll(".deck-actions .btn").forEach((b) => b.disabled = false);
        el.querySelector(".amount-note").textContent = e.message;
      }
    }
  });
}

/* ───────────────────────── activity ───────────────────────── */
export const EMOJI = ["🔥", "👀", "😂", "💀", "👏"];
function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return dateShort(iso.slice(0, 10));
}

/** Switching inside a screen: the same instant opening, then the same quiet refresh. */
export const quickly = (draw) => { state.onLive = null; return quick(draw, () => (state.onLive ? state.onLive() : false)); };

export async function activity(root, params) {
  const tab = params.tab ?? "group";
  root.innerHTML = `<header class="bar"><h1>Activity</h1></header>
    <div class="seg" role="group"><button data-tab="group" aria-pressed="${tab === "group"}">Group</button><button data-tab="mine" aria-pressed="${tab === "mine"}">Mine</button></div>
    <div class="act"><div class="panel skeleton" style="height:240px"></div></div>`;
  root.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => quickly(() => activity(root, { tab: b.dataset.tab })));
  if (tab === "group") return groupFeed(root.querySelector(".act"));
  return myActivity(root.querySelector(".act"), params.scope ?? "stage", (scope) => activity(root, { tab: "mine", scope }));
}

export function feedItem(e) {
  const who = `<b>${esc(e.who.me ? "You" : e.who.name)}</b>`;
  const av = face({ display_name: e.who.name, color: e.who.color });
  let body = "", cls = "";
  if (e.kind === "trade") {
    const d = e.data, buy = d.side === "buy";
    const amt = `<span class="amt">${money(d.amount)}</span>`;
    const how = d.via === "stop" ? "'s stop-loss sold" : d.via === "target" ? "'s take-profit sold" : null;
    const whoIs = how && e.who.me ? "<b>Your</b>" : who;
    body = `<p>${how ? `${whoIs}${e.who.me ? how.slice(2) : how}` : `${who} ${buy ? "bought" : d.all ? "cashed out" : "sold"}`} ${amt}</p>
      <div class="fi-meta"><span class="hidden-sym" aria-label="Stock hidden">${icon.lock}Stock hidden</span>${!buy && d.result != null ? `<span class="chip ${tone(d.result)}">${signed(d.result)}${d.result_pct != null ? ` (${pct(d.result_pct)})` : ""}</span>` : ""}<span>${ago(e.at)}</span></div>`;
  } else if (e.kind === "week_win") {
    cls = "win";
    body = `<p>${who} won week ${e.data.week}</p><div class="fi-meta"><span class="chip up">${signed(e.data.earnings)}</span><span>Stage ${e.data.stage}, ${ago(e.at)}</span></div>`;
  } else if (e.kind === "award") {
    const d = e.data, day = d.award === "day";
    const title = day ? "Day trader of the day" : "Swing trader of the week";
    const when = day ? new Date(d.period + "T12:00:00Z").toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
      : `week of ${new Date(d.period + "T12:00:00Z").toLocaleDateString([], { day: "numeric", month: "short", timeZone: "UTC" })}`;
    cls = "award";
    body = `<p>${e.who.me ? "<b>You're</b>" : `${who} is`} <span class="aw-t">${title}</span></p>
      <div class="fi-meta"><span class="chip up">${signed(d.amount)} on one trade</span><span>${when}</span></div>`;
  } else if (e.kind === "stage_win") {
    cls = "win big";
    body = `<p>${who} won Stage ${e.data.stage}</p><div class="fi-meta"><span class="chip up">${signed(e.data.earnings)}</span><span>+${Number(e.data.points)} points, ${ago(e.at)}</span></div>`;
  } else {
    cls = "quiet";
    body = `<p>${who} joined the game</p><div class="fi-meta"><span>${ago(e.at)}</span></div>`;
  }
  const r = e.reactions || {};
  const chips = EMOJI.filter((x) => r[x]?.n).map((x) => `<button class="react ${r[x].mine ? "mine" : ""}" data-e="${x}" aria-label="${x} ${r[x].n}">${x}<span>${r[x].n}</span></button>`).join("");
  return `<article class="fi ${cls}" data-key="${esc(e.key)}">${av}<div class="fi-body">${body}
    <div class="reacts">${chips}<button class="react add" aria-label="Add a reaction" aria-expanded="false">+</button>
      <span class="picker hide">${EMOJI.map((x) => `<button data-e="${x}" aria-label="React ${x}">${x}</button>`).join("")}</span></div></div></article>`;
}


async function myActivity(host, scope, rescope) {
  const [{ orders, cash }, h] = await Promise.all([db.activity(), state.home ? state.home : refreshHome()]);
  const sid = h?.stage?.id;
  const inScope = (x) => scope === "all" || x.accounts?.stage_id === sid;
  const os = orders.filter(inScope), cs = cash.filter(inScope);
  const sells = os.filter((o) => o.side === "sell" && o.status === "filled" && o.realized != null);
  const best = sells.reduce((m, o) => (!m || Number(o.realized) > Number(m.realized) ? o : m), null);
  const worst = sells.length < 2 ? null : sells.reduce((m, o) => (!m || Number(o.realized) < Number(m.realized) ? o : m), null);
  const done = os.filter((o) => o.status === "filled").length;

  const items = [
    ...os.map((o) => ({ at: o.filled_at ?? o.created_at, html: orderRow(o) })),
    ...cs.map((c) => ({ at: c.at, html: `<div class="row"><span class="tile" style="--c:var(--gold)" aria-hidden="true">$</span><div class="min"><div class="t1">${c.kind === "start" ? "Starting money" : "Weekly top-up"}</div>
      <div class="t2">${c.kind === "start" ? "Stage cash" : `Week ${c.week}`}</div></div><div><div class="r1 up">${signed(c.amount)}</div></div></div>` })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  let lastDay = "", list = "";
  for (const it of items) { const d = day(it.at); if (d !== lastDay) { list += `<div class="day">${d}</div>`; lastDay = d; } list += it.html; }

  host.innerHTML = `
    <div class="subseg"><button data-s="stage" aria-pressed="${scope === "stage"}">This stage</button><button data-s="all" aria-pressed="${scope === "all"}">All time</button></div>
    <div class="stats">
      <div class="stat"><span>Trades</span><b>${done}</b><small>${scope === "stage" ? "this stage" : "all time"}</small></div>
      <div class="stat"><span>Best sale</span><b class="${best ? tone(best.realized) : ""}">${best ? signed(best.realized) : "–"}</b><small>${best ? esc(best.symbol) : "No sales yet"}</small></div>
      <div class="stat"><span>Worst sale</span><b class="${worst ? tone(worst.realized) : ""}">${worst ? signed(worst.realized) : "–"}</b><small>${worst ? esc(worst.symbol) : sells.length ? "Needs two sales" : "No sales yet"}</small></div>
    </div>
    <section class="panel">${items.length ? list : `<div class="empty"><b>No activity yet</b>Your buys, sales and top-ups will show up here.</div>`}</section>`;
  host.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => rescope(b.dataset.s));
  // new trades, fills and cancellations show up without leaving the screen
  const sig = (a) => JSON.stringify([a.orders.map((o) => [o.id, o.status, o.filled_at]), a.cash.length]), was = sig({ orders, cash });
  state.onLive = async () => {
    const n = await db.activity().catch(() => null);
    if (n && document.body.contains(host) && sig(n) !== was) await quickly(() => myActivity(host, scope, rescope));
  };
}

function orderRow(o) {
  const verb = o.side === "buy" ? "Bought" : "Sold";
  const status = { queued: `<span class="pill wait">Waiting</span>`, cancelled: `<span class="pill">Cancelled</span>`, rejected: `<span class="pill">Didn't go through</span>` }[o.status];
  const title = o.status === "filled" ? `${verb} ${L(o.symbol)}` : `${o.side === "buy" ? "Buy" : "Sell"} ${L(o.symbol)}`;
  const via = { stop: "Stop-loss, ", target: "Take-profit, " }[o.fill_source] ?? "";
  const sub = o.status === "filled" ? `${via}${shares(o.fill_qty)} ${isCrypto(o.symbol) ? label(o.symbol) : "shares"} at ${pxMoney(o.fill_price)}${Number(o.fee) ? ` <span class="t2-fee">· ${feeWord(Number(o.fee))}</span>` : ""}` : esc(o.note ?? `Placed ${time(o.created_at)}`);
  const val = o.status === "filled" ? o.fill_value : o.amount;
  return `<a class="row" href="#/stock/${esc(o.symbol)}">${tile(o.symbol)}
    <div class="min"><div class="t1">${title}</div><div class="t2${Number(o.fee) ? " wrap" : ""}">${sub}</div></div>
    <div><div class="r1">${val != null ? money(val) : o.sell_all ? "All" : ""}</div>
      <div class="r2">${status ?? (o.side === "sell" && o.realized != null ? `<span class="chip ${tone(o.realized)}">${signed(o.realized)}</span>` : `<span class="muted" style="font-size:12.5px">${time(o.filled_at)}</span>`)}</div></div></a>`;
}

/* ───────────────────────── profile ───────────────────────── */
function profileSheet(me) {
  if (!me) return;
  let color = me.color;
  sheet((el, close) => {
    const t = theme();
    el.innerHTML = `<div class="grab"></div>
      <div class="order-head">${avatar({ ...me, color })}<div><h2>${esc(me.display_name)}</h2><p class="sub">${me.is_admin ? "Host" : "Player"}</p></div></div>
      <div class="shelf" aria-live="polite"></div>
      <label class="field"><span>Name on the ladder</span><input name="n" maxlength="20" value="${esc(me.display_name)}"></label>
      <label class="field"><span>Your ticker</span>
        <div class="tickfield"><input name="t" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(me.ticker ?? "")}" aria-describedby="tkhelp">
          <b class="tk big" style="--pc:${esc(color)}">${esc(me.ticker ?? "")}</b></div>
        <small id="tkhelp" class="help">2 to 5 letters. It's how you show up on the ladder.</small></label>
      <div class="field"><span>Colour</span><div class="swatches">${SWATCHES.map((c) => `<button style="background:${c}" data-c="${c}" aria-label="Colour ${c}" aria-pressed="${c === color}"></button>`).join("")}</div></div>
      <div class="field"><span>Appearance</span><div class="toggle" style="margin:0" role="group">
        ${["system", "light", "dark"].map((k) => `<button data-t="${k}" aria-pressed="${t === k}">${k === "system" ? "Match phone" : k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div></div>
      <button class="btn block save" style="margin-top:22px">Save</button>
      ${me.is_admin ? `<button class="btn alt block invite" style="margin-top:10px">Invite a player</button>` : ""}
      <button class="btn alt block replay" style="margin-top:10px">Replay the welcome guide</button>
      <button class="btn alt block pw" style="margin-top:10px">Change password</button>
      <button class="btn alt block out" style="margin-top:10px">Sign out</button>
      <p class="sub" style="text-align:center;margin-top:16px;font-size:13px">Market Royale ${esc(CONFIG.version)}</p>`;
    el.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => {
      color = b.dataset.c;
      el.querySelectorAll("[data-c]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      el.querySelector(".order-head .avatar").style.background = color;
      el.querySelector(".tickfield .tk").style.setProperty("--pc", color);
    });
    db.awards(me.id).then((list) => {
      const tile = (kind, label) => {
        const mine = list.filter((a) => a.kind === kind);
        const best = mine.reduce((m, a) => Math.max(m, Number(a.amount)), 0);
        return `<div class="trophy ${mine.length ? "" : "none"}">${TROPHY}<b>${mine.length}</b><span>${label}</span>
          <small>${mine.length ? `Best ${money(best)}` : "Not yet"}</small></div>`;
      };
      el.querySelector(".shelf").innerHTML = tile("day", "Day trader of the day") + tile("swing", "Swing trader of the week");
    }).catch(() => {});
    const tIn = el.querySelector('input[name="t"]');
    tIn.oninput = () => {
      tIn.value = tIn.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
      el.querySelector(".tickfield .tk").textContent = tIn.value || "?";
      el.querySelector(".help").classList.remove("err");
      el.querySelector(".help").textContent = "2 to 5 letters. It's how you show up on the ladder.";
    };
    el.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => {
      theme(b.dataset.t);
      el.querySelectorAll("[data-t]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    });
    el.querySelector(".save").onclick = async () => {
      const name = el.querySelector('input[name="n"]').value.trim();
      const ticker = tIn.value;
      const help = el.querySelector(".help");
      if (!name) return toast("Enter a name");
      if (!/^[A-Z]{2,5}$/.test(ticker)) { help.textContent = "Use 2 to 5 letters, A to Z."; help.classList.add("err"); return tIn.focus(); }
      try { await db.saveProfile(me.id, { display_name: name, color, ticker }); Object.assign(me, { display_name: name, color, ticker }); toast("Profile saved"); close(); window.dispatchEvent(new HashChangeEvent("hashchange")); }
      catch (e) {
        if (/ticker|duplicate|unique/i.test(e.message)) { help.textContent = `${ticker} is taken. Try another.`; help.classList.add("err"); return; }
        toast(e.message);
      }
    };
    el.querySelector(".replay").onclick = async () => { await replayGuide(); close(); location.hash = "#/"; window.dispatchEvent(new HashChangeEvent("hashchange")); };
    el.querySelector(".out").onclick = async () => { await db.signOut(); location.hash = "#/"; location.reload(); };
    el.querySelector(".pw").onclick = () => { close(); setTimeout(passwordSheet, 320); };
    el.querySelector(".invite")?.addEventListener("click", () => { close(); setTimeout(inviteSheet, 320); });
  });
}

function passwordSheet() {
  sheet((el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>Change password</h2>
      <label class="field"><span>New password</span><input type="password" name="p1" autocomplete="new-password" placeholder="At least 8 characters"></label>
      <label class="field"><span>Type it again</span><input type="password" name="p2" autocomplete="new-password"></label>
      <p class="msg" aria-live="polite"></p>
      <button class="btn" style="width:100%;margin-top:12px">Change password</button>`;
    const msg = el.querySelector(".msg");
    el.querySelector(".btn").onclick = async () => {
      const p1 = el.querySelector("[name=p1]").value, p2 = el.querySelector("[name=p2]").value;
      msg.className = "msg err";
      if (p1.length < 8) return (msg.textContent = "Use at least 8 characters.");
      if (p1 !== p2) return (msg.textContent = "The two passwords don't match.");
      try { await db.changePassword(p1); toast("Password changed"); close(); }
      catch (e) { msg.textContent = e.message; }
    };
  });
}

export function inviteSheet() {
  sheet(async (el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>Invite a player</h2>
      <p class="sub">Each code works once and expires in 14 days.</p>
      <div class="amount num" style="font-size:44px;letter-spacing:.06em">…</div>
      <p class="amount-note">Send them this code and the link to the game.</p>
      <button class="btn share" style="width:100%" disabled>Share invite</button>
      <button class="btn alt copy" style="width:100%;margin-top:10px" disabled>Copy invite</button>`;
    let code;
    try { code = await db.createInvite(); }
    catch (e) { el.querySelector(".amount").textContent = ""; el.querySelector(".amount-note").textContent = e.message; return; }
    const link = location.origin + location.pathname;
    const text = `Join me on Market Royale, a private stock race. Open ${link} and tap "I have an invite code". Your code: ${code}`;
    el.querySelector(".amount").textContent = code;
    const share = el.querySelector(".share"), copy = el.querySelector(".copy");
    share.disabled = copy.disabled = false;
    if (!navigator.share) share.classList.add("hide");
    share.onclick = () => navigator.share({ title: "Market Royale invite", text }).catch(() => {});
    copy.onclick = async () => { try { await navigator.clipboard.writeText(text); toast("Invite copied"); } catch { toast("Couldn't copy. Write the code down instead."); } };
  });
}
