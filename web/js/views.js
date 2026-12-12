// Screens.
import { db } from "./data.js";
import { CONFIG } from "./config.js";
import { esc, money, signed, pct, tone, shares, ordinal, suffix, time, day, dateShort, whenOpens, initials } from "./fmt.js";
import { icon, toast, sheet, chart, countUp, burst, slider, symColor, theme } from "./ui.js";

export const state = { home: null, user: null, counted: false, scope: "week" };
const POPULAR = ["AAPL", "NVDA", "TSLA", "MSFT", "AMZN", "META", "GOOGL", "AMD", "PLTR", "NFLX", "SPY", "QQQ", "KO", "DIS"];
const SWATCHES = ["#5b5bff", "#ff5f82", "#20c997", "#f2b632", "#8a4dff", "#1fa2ff", "#ff8a3d", "#d14dd6"];

const tile = (s) => `<span class="tile" data-sym="${esc(s)}" style="--c:${symColor(s)}" aria-hidden="true">${esc(s.slice(0, 4))}</span>`;
const face = (p, cls = "face") => `<span class="${cls}" style="background:${esc(p?.color || "#555")}">${esc(initials(p?.display_name))}</span>`;
const avatar = (p) => `<span class="avatar" style="background:${esc(p?.color || "#555")}">${esc(initials(p?.display_name))}</span>`;
const go = (h) => { location.hash = h; };

export async function refreshHome() { state.home = await db.home(); return state.home; }

/** A New York wall-clock time on a given date, as a real Date. */
function nyTime(dateStr, h, m) {
  const guess = new Date(`${dateStr}T12:00:00Z`);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" })
    .formatToParts(guess).find((p) => p.type === "timeZoneName")?.value ?? "GMT-5";
  const hrs = Number(off.replace("GMT", "") || -5);
  return new Date(Date.UTC(guess.getUTCFullYear(), guess.getUTCMonth(), guess.getUTCDate(), h - hrs, m));
}

function liveBadge(clock) {
  if (!clock || clock.is_open == null) return `<span class="live"><i></i>Checking market</span>`;
  return clock.is_open
    ? `<span class="live open"><i></i>Open until ${time(clock.next_close)}</span>`
    : `<span class="live"><i></i>Opens ${whenOpens(clock.next_open).replace(/^at /, "")}</span>`;
}

const avatarBtn = (me) => `<button class="avatar-btn" aria-label="Your profile">${avatar(me)}</button>`;
function bindAvatar(root, me) { root.querySelector(".avatar-btn")?.addEventListener("click", () => profileSheet(me)); }
const medalClass = (r) => (r === 1 ? "m-1" : r === 2 ? "m-2" : r === 3 ? "m-3" : "m-n");

/* ───────────────────────── sign in / join ───────────────────────── */
export function signIn(root, mode = "in") {
  const head = `<div class="hero"><span class="crown" aria-hidden="true"></span><h1 class="mark">Market<span>Royale</span></h1>${mode === "in" ? `<p class="lede">A private stock race between friends. Real prices, play money.</p>` : `<p class="lede">Enter the invite code you were sent, then set up your player.</p>`}</div>`;
  if (mode === "in") {
    root.innerHTML = `<div class="signin">${head}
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
  root.innerHTML = `<div class="signin">${head}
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
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** "3d 07h", "7h 12m", "12m" until a time. */
function left(ts) {
  let s = Math.max(0, Math.floor((new Date(ts) - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60);
  return d ? `${d}d ${String(h).padStart(2, "0")}h` : h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}
/** Day of the trading week in New York, 0 = Monday … 4 = Friday (weekends count as Friday). */
function nyWeekday() {
  const d = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" });
  return Math.min(4, Math.max(0, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(d)));
}

export async function home(root) {
  clearInterval(homeTimer);
  if (!state.home) root.innerHTML = `<div class="topline"><span class="wordmark">Market <i>Royale</i></span></div><div class="arena skeleton" style="height:430px"></div>`;
  const [h, ladder] = await Promise.all([refreshHome(), db.ladder().catch(() => [])]);
  const st = h.stage, a = h.account, wk = h.week;
  const top = `<div class="topline"><span class="wordmark">Market <i>Royale</i></span>${avatarBtn(h.me)}</div>`;

  if (!st || !a) {
    const next = (await db.stages()).find((s) => s.status === "upcoming");
    root.innerHTML = `${top}<section class="arena">
        <div class="arena-top"><span>${st ? "Race in progress" : "Next race"}</span>${liveBadge(h.clock)}</div>
        <p class="label">${st ? "You'll join from the next stage" : "Starts soon"}</p>
        <div class="big" style="font-size:44px">${next ? `Monday ${dateShort(next.starts_on)}` : "Nothing scheduled"}</div>
      </section>`;
    bindAvatar(root, h.me);
    return;
  }

  let scope = state.scope ?? "week";
  const today = h.positions.reduce((s, p) => s + (p.prev_close ? Number(p.qty) * (Number(p.price) - Number(p.prev_close)) : 0), 0);
  const invested = h.positions.reduce((s, p) => s + Number(p.value), 0);
  const total = invested + Number(a.cash) + Number(a.reserved || 0);
  const wd = nyWeekday();

  // ticker of what you hold
  let tick = h.positions.map((p) => {
    const ch = p.prev_close ? ((p.price - p.prev_close) / p.prev_close) * 100 : 0;
    return `<span><b>${esc(p.symbol)}</b><em class="${tone(ch)}" style="font-style:normal">${pct(ch)}</em></span>`;
  });
  while (tick.length && tick.length < 6) tick = tick.concat(tick);

  // allocation
  const parts = h.positions.map((p) => ({ k: p.symbol, v: Number(p.value), c: symColor(p.symbol) }));
  if (Number(a.cash) + Number(a.reserved || 0) > 0.5) parts.push({ k: "Cash", v: Number(a.cash) + Number(a.reserved || 0), c: "var(--ink-3)" });

  const topup = wk?.next_topup;
  root.innerHTML = `${top}
    <section class="arena">
      <div class="arena-top">
        <div class="scope" role="group" aria-label="Show earnings for">
          <button data-scope="week" aria-pressed="${scope === "week"}">Week</button><button data-scope="stage" aria-pressed="${scope === "stage"}">Stage</button>
        </div>${liveBadge(h.clock)}</div>
      <div class="big" data-earn></div>
      <div class="today"><span data-sub></span><span class="dotsep"></span>Today <b class="${tone(today)}">${signed(today)}</b></div>
      <div class="chart" data-curve></div>
      <div class="arena-stats">
        <div><span>Portfolio</span><b>${money(a.equity)}</b></div>
        <div><span>Cash</span><b>${money(a.cash)}</b>${topup ? `<em class="hint">+${money(topup.amount).replace(".00", "")} ${new Date(topup.at).toLocaleDateString([], { weekday: "short" })}</em>` : ""}</div>
        <div><span data-ranklabel>Rank</span><b data-rank>–</b></div>
      </div>
      <div class="weekbar" aria-label="Trading days this week">
        ${DAYS.map((d, i) => `<span class="${i < wd ? "done" : i === wd ? "now" : ""}">${d}</span>`).join("")}
        <em data-left></em>
      </div>
    </section>
    ${tick.length ? `<div class="ticker" aria-hidden="true"><div class="ticker-track">${tick.join("")}${tick.join("")}</div></div>` : ""}
    <div data-rankcard></div>

    ${h.queued.length ? `<section class="panel"><div class="panel-h"><h2>Waiting for the open</h2><span>${h.queued.length}</span></div>
      <ul class="rows">${h.queued.map((o) => `<li><div class="row">${tile(o.symbol)}
        <div class="min"><div class="t1">${o.side === "buy" ? "Buy" : "Sell"} ${esc(o.symbol)}</div>
          <div class="t2">${o.side === "buy" ? money(o.amount) : o.sell_all ? "All shares" : o.qty ? shares(o.qty) + " shares" : money(o.amount)} at the opening price</div></div>
        <button class="btn small danger" data-cancel="${o.id}">Cancel</button></div></li>`).join("")}</ul></section>` : ""}

    <section class="panel">
      <div class="panel-h"><h2>Your money</h2><span class="num">${money(total)}</span></div>
      ${parts.length ? `<div class="alloc">${parts.map((p) => `<i style="--w:${(p.v / total) * 100}%;--c:${p.c}" title="${esc(p.k)}"></i>`).join("")}</div>
        <div class="legend">${parts.slice(0, 6).map((p) => `<span style="--c:${p.c}">${esc(p.k)} ${Math.round((p.v / total) * 100)}%</span>`).join("")}</div>` : ""}
      ${h.positions.length ? `<ul class="rows" style="margin-top:8px">${h.positions.map((p) => {
        const gain = Number(p.value) - Number(p.cost), gp = Number(p.cost) ? (gain / Number(p.cost)) * 100 : 0;
        return `<li><a class="row" href="#/stock/${esc(p.symbol)}">${tile(p.symbol)}
          <div class="min"><div class="t1">${esc(p.symbol)}</div><div class="t2">${shares(p.qty)} shares</div></div>
          <div><div class="r1">${money(p.value)}</div><div class="r2"><span class="chip ${tone(gain)}">${signed(gain)} ${pct(gp)}</span></div></div></a></li>`; }).join("")}</ul>`
        : `<div class="empty" style="margin-top:10px"><b>Nothing bought yet</b>You have ${money(a.cash)} to spend. Pick a stock and buy any amount from $1.</div>
           <a class="btn block" href="#/trade" style="margin-top:14px">Find a stock</a>`}
    </section>`;

  const earnEl = root.querySelector("[data-earn]"), subEl = root.querySelector("[data-sub]");
  const draw = (animate) => {
    const isWeek = scope === "week";
    const val = Number(isWeek ? wk.earnings : a.earnings);
    earnEl.className = `big ${tone(val)}`;
    if (animate) countUp(earnEl, val, signed); else earnEl.textContent = signed(val);
    subEl.innerHTML = isWeek ? `Stage <b class="${tone(a.earnings)}">${signed(a.earnings)}</b>` : `Week <b class="${tone(wk.earnings)}">${signed(wk.earnings)}</b>`;

    // chart: stage curve, or this week's part of it measured from Monday
    let curve = h.curve.map(([t, v]) => [t, Number(v)]);
    if (isWeek) curve = [[wk.starts_at, 0], ...curve.filter(([t]) => new Date(t) >= new Date(wk.starts_at)).map(([t, v]) => [t, v - Number(wk.base)])];
    if (curve.length < 2) curve = [[isWeek ? wk.starts_at : st.starts_on + "T14:30:00Z", 0], [new Date().toISOString(), val]];
    else curve.push([new Date().toISOString(), val]);
    chart(root.querySelector("[data-curve]"), curve, { base: 0, color: val >= 0 ? "#3df0b0" : "#ff6b8b", height: 120 });

    // ranks and the race card follow the chosen scope
    const key = isWeek ? "week_earnings" : "earnings";
    const ranked = [...ladder].filter((r) => r[key] != null).sort((x, y) => y[key] - x[key]);
    const me = ranked.find((r) => r.is_me), i = me ? ranked.indexOf(me) : -1;
    root.querySelector("[data-ranklabel]").textContent = isWeek ? "Week rank" : "Stage rank";
    root.querySelector("[data-rank]").innerHTML = me && ranked.length > 1 ? `${i + 1}<sup>${suffix(i + 1)}</sup> of ${ranked.length}` : me ? "1<sup>st</sup>" : "–";

    const card = root.querySelector("[data-rankcard]");
    if (ranked.length < 2 || !me) { card.innerHTML = ""; return; }
    const above = ranked[i - 1], below = ranked[i + 1];
    const text = i === 0
      ? `<b>${isWeek ? "Winning the week." : "Leading the stage."}</b> ${money(me[key] - below[key])} ahead of ${esc(below.display_name)}.`
      : `<b>${money(above[key] - me[key])} behind ${esc(above.display_name)}.</b> ${isWeek ? "Still time to catch up before Friday." : `Close the gap to move up to ${ordinal(i)}.`}`;
    const lo = Math.min(...ranked.map((r) => Number(r[key])), 0), hi = Math.max(...ranked.map((r) => Number(r[key])), 0.01);
    card.innerHTML = `<a class="panel rankcard" href="#/ladder" aria-label="Open the ladder">
      <div class="medal ${medalClass(i + 1)}">${i === 0 ? `<span class="crown"></span>` : ""}<b>${i + 1}<sup>${suffix(i + 1)}</sup></b></div>
      <div><p>${text}</p><div class="minirace">${ranked.slice(0, 5).map((r) => `<div>${face(r, "")}<i><em style="--c:${esc(r.color)};--w:${Math.max(6, ((r[key] - lo) / (hi - lo || 1)) * 100)}%"></em></i></div>`).join("")}</div></div></a>`;
  };
  const leftEl = root.querySelector("[data-left]");
  const tickLeft = () => { leftEl.textContent = `Closes in ${left(wk.ends_at)}`; };
  tickLeft(); homeTimer = setInterval(() => { if (!document.body.contains(leftEl)) return clearInterval(homeTimer); tickLeft(); }, 30000);

  draw(!state.counted); state.counted = true;
  root.querySelectorAll("[data-scope]").forEach((b) => b.onclick = () => {
    scope = state.scope = b.dataset.scope;
    root.querySelectorAll("[data-scope]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    draw(true);
  });

  bindAvatar(root, h.me);
  root.querySelectorAll("[data-cancel]").forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await db.cancel(Number(b.dataset.cancel)); toast("Order cancelled"); home(root); }
    catch (e) { toast(e.message); b.disabled = false; }
  });
}

/* ───────────────────────── ladder ───────────────────────── */
let countdownTimer;

/** Podium plus race lanes for rows ranked by `key`. */
function raceHTML(rows, key) {
  const ranked = rows.filter((r) => r[key] != null).map((r) => ({ ...r, v: Number(r[key]) })).sort((a, b) => b.v - a.v)
    .map((r, i) => ({ ...r, pos: i + 1 }));
  const seat = (n) => {
    const p = ranked[n - 1], h = { 1: 128, 2: 92, 3: 66 }[n];
    if (!p) return `<div class="plinth p${n} open"><span class="face">?</span><div class="name">Open seat</div><div class="earn muted">–</div><div class="block" style="--h:${h}px">${n}</div></div>`;
    return `<div class="plinth p${n} ${p.is_me ? "me" : ""}">${face(p)}<div class="name">${esc(p.display_name)}</div>
      <div class="earn ${tone(p.v)}">${signed(p.v)}</div><div class="block" style="--h:${h}px">${n}</div></div>`;
  };
  const vals = ranked.map((r) => r.v);
  const maxPos = Math.max(0, ...vals), maxNeg = Math.max(0, ...vals.map((v) => -v));
  const span = maxPos + maxNeg || 1, zero = (maxNeg / span) * 100;
  const prevOrder = key === "earnings" ? rows.filter((r) => r.earnings_prev != null).sort((a, b) => b.earnings_prev - a.earnings_prev).map((r) => r.player_id) : [];
  const lanes = ranked.map((r, i) => {
    const w = (Math.abs(r.v) / span) * 100;
    const fill = r.v >= 0 ? `left:${zero}%;width:${w}%;--origin:left` : `left:${zero - w}%;width:${w}%;--origin:right`;
    let move = "";
    const was = prevOrder.indexOf(r.player_id);
    if (was >= 0 && prevOrder.length === ranked.length && was !== i) move = was > i ? `<span class="move up">▲${was - i}</span>` : `<span class="move down">▼${i - was}</span>`;
    const ahead = ranked[i - 1];
    const sub = i === 0 ? (ranked[1] ? `Leading by ${money(r.v - ranked[1].v)}` : "Out in front") : `${money(ahead.v - r.v)} behind ${esc(ahead.display_name)}`;
    return `<div class="lane p${r.pos} ${r.is_me ? "me" : ""}">
      <span class="pos">${r.pos}</span>${face(r)}
      <div><div class="meta"><b>${esc(r.display_name)}${r.is_me ? " (you)" : ""}</b><strong class="${tone(r.v)}">${signed(r.v)}</strong></div>
        <div class="track" style="--zero:${zero}%"><span class="fill ${r.v >= 0 ? "up" : "down"}" style="${fill};animation-delay:${200 + i * 80}ms"></span></div>
        <div class="sub">${move}${sub}</div></div></div>`;
  }).join("");
  return `<div class="podium">${seat(2)}${seat(1)}${seat(3)}</div>
    <div class="race">${lanes || `<div class="empty" style="padding:14px 0"><b>No one on the ladder yet</b>Players appear once the race starts.</div>`}</div>`;
}

function startCountdown(el, ends) {
  clearInterval(countdownTimer);
  const two = (n) => String(n).padStart(2, "0");
  const tickCd = () => {
    if (!document.body.contains(el)) return clearInterval(countdownTimer);
    let s = Math.max(0, Math.floor((ends - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s %= 86400; const hh = Math.floor(s / 3600); s %= 3600; const mm = Math.floor(s / 60); s %= 60;
    el.innerHTML = `${d ? `${d}<small>d</small>` : ""}${two(hh)}<small>h</small>${two(mm)}<small>m</small>${two(s)}<small>s</small>`;
  };
  tickCd(); countdownTimer = setInterval(tickCd, 1000);
}

export async function ladderScreen(root, params) {
  clearInterval(countdownTimer);
  const stages = await db.stages();
  const active = stages.find((s) => s.status === "active");
  const view = params.view ?? (active ? "week" : "stage");
  root.innerHTML = `<header class="bar"><h1>Ladder</h1></header>
    <div class="seg" role="group" aria-label="Choose a race">
      <button data-v="week" aria-pressed="${view === "week"}" ${active ? "" : "disabled"}>This week</button>
      <button data-v="stage" aria-pressed="${view === "stage"}">Stage</button>
      <button data-v="season" aria-pressed="${view === "season"}">Season</button>
    </div><div class="ladder-body"><div class="panel skeleton" style="height:300px"></div></div>`;
  root.querySelectorAll(".seg button").forEach((b) => b.onclick = () => ladderScreen(root, { view: b.dataset.v }));
  const body = root.querySelector(".ladder-body");
  const isHost = state.home?.me?.is_admin;
  const invite = (rows) => isHost && rows.length < 8 ? `<div class="invite-cta"><button class="btn alt block" data-invite>Invite a player</button></div>` : "";
  const bindInvite = () => body.querySelector("[data-invite]")?.addEventListener("click", inviteSheet);

  if (view === "season") return seasonView(body, stages);

  if (view === "week") {
    const rows = await db.ladder(active.id);
    const h = state.home ?? await refreshHome();
    const wk = h.week;
    body.innerHTML = `
      <div class="countdown"><span>Week ${wk.n} closes in</span><b data-cd></b></div>
      ${raceHTML(rows, "week_earnings")}
      ${invite(rows)}`;
    startCountdown(body.querySelector("[data-cd]"), new Date(wk.ends_at));
    return bindInvite();
  }

  // stage view: pick a running or finished stage
  const played = stages.filter((s) => s.status !== "upcoming");
  const stage = played.find((s) => String(s.id) === params.stage) ?? active ?? played.at(-1) ?? stages[0];
  const [rows, weeks] = await Promise.all([db.ladder(stage.id), db.weekResults(stage.id).catch(() => [])]);
  const todayNY = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const timeline = [1, 2, 3].map((w) => {
    const s = new Date(stage.starts_on + "T12:00:00Z"); s.setUTCDate(s.getUTCDate() + (w - 1) * 7);
    const e = new Date(s); e.setUTCDate(e.getUTCDate() + 4);
    const si = s.toISOString().slice(0, 10), ei = e.toISOString().slice(0, 10);
    const now = stage.status === "active" && todayNY >= si && todayNY <= new Date(e.getTime() + 2 * 864e5).toISOString().slice(0, 10);
    const winner = weeks.find((r) => r.week === w && r.rank === 1);
    return `<div class="wk ${now ? "now" : ""}"><b>Week ${w}</b>${s.getUTCDate()} to ${dateShort(ei)}
      <span class="wk-foot">${winner ? `<span class="who"><i style="background:${esc(winner.players?.color)}">${esc(initials(winner.players?.display_name))}</i>Won</span>`
        : `<span class="up" style="font-weight:700">${w === 1 ? money(stage.starting_cash).replace(".00", "") : "+" + money(stage.weekly_topup).replace(".00", "")}</span>`}</span></div>`;
  }).join("");

  body.innerHTML = `
    ${played.length > 1 ? `<div class="seg" style="margin-top:12px">${played.map((s) => `<button data-st="${s.id}" aria-pressed="${s.id === stage.id}">Stage ${s.number}</button>`).join("")}</div>` : ""}
    <div class="countdown"><span>${stage.status === "finished" ? `Stage ${stage.number} result` : `Stage ${stage.number} ends in`}</span><b data-cd>${stage.status === "finished" ? "Final" : ""}</b></div>
    <section class="panel"><div class="weeks">${timeline}</div></section>
    ${raceHTML(rows, "earnings")}
    ${invite(rows)}`;
  body.querySelectorAll("[data-st]").forEach((b) => b.onclick = () => ladderScreen(root, { view: "stage", stage: b.dataset.st }));
  if (stage.status !== "finished") startCountdown(body.querySelector("[data-cd]"), nyTime(stage.ends_on, 16, 0));
  bindInvite();
}

async function seasonView(body, stages) {
  const [table, results] = await Promise.all([db.seasonTable(), db.stageResults().catch(() => [])]);
  const season = stages[0]?.seasons;
  const sIds = stages.map((s) => s.id);
  const todayNY = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const track = stages.map((s) => {
    if (s.status === "finished") return `<div class="done"></div>`;
    if (s.status === "active") {
      const p = Math.min(100, Math.max(4, ((new Date(todayNY) - new Date(s.starts_on)) / (new Date(s.ends_on) - new Date(s.starts_on))) * 100));
      return `<div class="now" style="--p:${p}%"></div>`;
    }
    return `<div></div>`;
  }).join("");
  const anyDone = results.length > 0;
  body.innerHTML = `
    <div class="countdown"><span>${esc(season?.name ?? "Season")}</span><b style="font-size:18px">${season ? `${dateShort(season.starts_on)} to ${dateShort(season.ends_on)}` : ""}</b></div>
    <section class="panel">
      <div class="season-track">${track}</div>
      <table class="table">
        <thead><tr><th>Player</th>${stages.map((s) => `<th>S${s.number}</th>`).join("")}<th>Points</th></tr></thead>
        <tbody>${table.map((r) => `<tr class="${r.is_me ? "me" : ""}">
          <td><span class="who"><i style="background:${esc(r.color)}">${esc(initials(r.display_name))}</i>${anyDone ? ordinal(r.rank) + " " : ""}${esc(r.display_name)}</span></td>
          ${sIds.map((id) => { const x = results.find((z) => z.stage_id === id && z.player_id === r.player_id); return `<td class="muted">${x ? Number(x.points) : "–"}</td>`; }).join("")}
          <td><b>${Number(r.points)}</b></td></tr>`).join("")}</tbody>
      </table>
    </section>`;
}

/* ───────────────────────── trade (search) ───────────────────────── */
export async function trade(root) {
  root.innerHTML = `<header class="bar"><h1>Trade</h1></header>
    <div class="search">${icon.search}<input type="search" placeholder="Search a company or ticker" aria-label="Search stocks" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
    <div class="results"></div>`;
  const input = root.querySelector("input"), out = root.querySelector(".results");
  const list = (items, title) => `<section class="panel"><div class="panel-h"><h2>${title}</h2></div><ul class="rows">${items.map((a) => `
    <li><a class="row" href="#/stock/${esc(a.symbol)}">${tile(a.symbol)}
      <div class="min"><div class="t1">${esc(a.symbol)}</div><div class="t2">${esc(a.name)}</div></div>
      <div data-px="${esc(a.symbol)}"></div></a></li>`).join("")}</ul></section>`;
  const fillPrices = async (symbols) => {
    try {
      const px = await db.prices(symbols);
      for (const p of px) {
        const el = out.querySelector(`[data-px="${p.symbol}"]`); if (!el || !p.last) continue;
        const ch = p.prev_close ? ((p.last - p.prev_close) / p.prev_close) * 100 : null;
        el.innerHTML = `<div class="r1">${money(p.last)}</div>${ch != null ? `<div class="r2"><span class="chip ${tone(ch)}">${pct(ch)}</span></div>` : ""}`;
      }
    } catch { /* prices are optional here */ }
  };
  const idle = async () => {
    const h = state.home ?? await refreshHome().catch(() => null);
    const mine = (h?.positions ?? []).map((p) => ({ symbol: p.symbol, name: p.name ?? p.symbol }));
    const pop = (await db.names(POPULAR)).sort((a, b) => POPULAR.indexOf(a.symbol) - POPULAR.indexOf(b.symbol)).filter((a) => !mine.some((m) => m.symbol === a.symbol));
    out.innerHTML = (mine.length ? list(mine, "Your stocks") : "") + list(pop, "Popular");
    fillPrices([...mine, ...pop].map((a) => a.symbol));
  };
  let t;
  input.oninput = () => {
    clearTimeout(t);
    const q = input.value;
    if (!q.trim()) return idle();
    t = setTimeout(async () => {
      const res = await db.search(q);
      if (input.value !== q) return;
      out.innerHTML = res.length ? list(res, "Results") : `<div class="panel"><div class="empty"><b>No matches for “${esc(q)}”</b>Try the company name or its ticker, like AAPL for Apple.</div></div>`;
      fillPrices(res.map((a) => a.symbol));
    }, 220);
  };
  idle();
}

/* ───────────────────────── stock ───────────────────────── */
export async function stock(root, { symbol }) {
  symbol = symbol.toUpperCase();
  root.innerHTML = `<header class="bar"><button class="back" aria-label="Back">${icon.back}</button><h1 style="font-size:22px">${esc(symbol)}</h1></header>
    <section class="stockhead"><div class="who">${tile(symbol)}<div class="name">&nbsp;</div></div>
      <div class="px skeleton" style="width:62%;height:56px"></div><div class="chg">&nbsp;</div></section>
    <div class="chart"></div>
    <div class="ranges" role="group" aria-label="Chart range">${["1D", "1W", "1M", "3M", "1Y"].map((r) => `<button data-r="${r}" aria-pressed="${r === "1D"}">${r}</button>`).join("")}</div>
    <div class="more"></div>
    <div class="dock"><button class="btn alt hide" data-act="sell">Sell</button><button class="btn" data-act="buy" disabled>Buy</button></div>`;
  root.querySelector(".back").onclick = () => (history.length > 1 ? history.back() : go("#/trade"));

  const [q, h, exits] = await Promise.all([db.quote(symbol).catch((e) => ({ error: e.message })), state.home ? Promise.resolve(state.home) : refreshHome(), db.exits(symbol).catch(() => null)]);
  const head = root.querySelector(".stockhead");
  if (q.error) { head.innerHTML = `<div class="panel"><div class="empty"><b>${esc(symbol)} isn't available</b>${esc(q.error)}</div></div>`; return; }
  const qt = q.quote;
  const pos = h?.positions?.find((p) => p.symbol === symbol);
  const price = qt?.c ?? pos?.price;
  const dayMove = qt ? qt.c - qt.pc : 0;
  head.style.setProperty("--tint", dayMove >= 0 ? "var(--gain)" : "var(--loss)");
  const showPrice = (p, label) => {
    const base = qt?.pc, d = p - base, dp = base ? (d / base) * 100 : 0;
    head.innerHTML = `<div class="who">${tile(symbol)}<div class="name">${esc(q.name)}<br><span style="color:var(--ink-3);font-size:13px">${esc(q.exchange ?? "")}</span></div></div>
      <div class="px">${money(p)}</div>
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
  loadRange("1D");

  const gain = pos ? Number(pos.value) - Number(pos.cost) : 0;
  const gp = pos && Number(pos.cost) ? (gain / Number(pos.cost)) * 100 : 0;
  root.querySelector(".more").innerHTML = `
    ${pos ? `<section class="panel"><div class="panel-h"><h2>Your position</h2><span class="chip ${tone(gain)}">${pct(gp)}</span></div>
      <div class="posgrid">
        <div><span>Worth now</span><b>${money(pos.value)}</b></div>
        <div><span>Gain or loss</span><b class="${tone(gain)}">${signed(gain)}</b></div>
        <div><span>Shares</span><b>${shares(pos.qty)}</b></div>
        <div><span>You paid</span><b>${money(pos.cost)}</b></div></div>
      <button class="protline ${exits ? "on" : ""}" data-act="protect"><span class="pr-ic">${SHIELD}</span>
        <span class="min">${exits ? `<b>Protected</b><span>${[exits.stop_price ? `Sells below ${money(exits.stop_price)}` : "", exits.target_price ? `or above ${money(exits.target_price)}` : ""].filter(Boolean).join(" ").replace(/^or a/, "A")}</span>`
          : `<b>Protect this position</b><span>Add a stop-loss or take-profit</span>`}</span>
        <span class="pr-state">${exits ? "Edit" : "Add"}</span></button></section>` : ""}
    ${qt ? `<section class="panel"><div class="panel-h"><h2>Today</h2></div><div class="facts">
      <div><span>Open</span><b>${money(qt.o)}</b></div><div><span>Previous close</span><b>${money(qt.pc)}</b></div>
      <div><span>High</span><b>${money(qt.h)}</b></div><div><span>Low</span><b>${money(qt.l)}</b></div></div></section>` : ""}
    <section class="panel" style="padding-top:4px;padding-bottom:4px">
      <details class="explain"><summary>How buying works here</summary>
        <p>You buy in dollars, not whole shares. ${price ? `$50 of ${esc(symbol)} at ${money(price)} gets you ${shares(50 / price)} of a share.` : ""}
        Your money rises and falls by the same percentage as the stock.</p></details>
      <details class="explain"><summary>When can I trade?</summary>
        <p>US markets are open ${marketHours()} your time, Monday to Friday. Orders placed while the market is closed wait and go through at the next opening price.</p></details>
    </section>
    <div style="height:96px"></div>`;

  const buyB = root.querySelector('[data-act="buy"]'), sellB = root.querySelector('[data-act="sell"]');
  buyB.disabled = !h?.account;
  if (pos) sellB.classList.remove("hide");
  const dayPct = qt?.pc ? ((price - qt.pc) / qt.pc) * 100 : null;
  const again = () => stock(root, { symbol });
  buyB.onclick = () => orderSheet({ side: "buy", symbol, name: q.name, price, dayMove: dayPct, pos, exits, after: again });
  sellB.onclick = () => orderSheet({ side: "sell", symbol, name: q.name, price, dayMove: dayPct, pos, exits, after: again });
  root.querySelector('[data-act="protect"]')?.addEventListener("click", () => protectSheet({ symbol, name: q.name, price, pos, exits, after: again }));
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
  const st = { stop: initial?.stop ?? null, target: initial?.target ?? null }; // percent moves from now, or null when off
  host.innerHTML = `
    <div class="rail" data-nodrag>
      <div class="rail-track"><i class="z-stop"></i><i class="z-target"></i></div>
      <div class="rail-now" style="left:50%"><span>Now</span><b>${money(price)}</b></div>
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
        <div class="ec-pre">${(k === "stop" ? [-5, -10, -20] : [10, 25, 50]).map((v) => `<button data-p="${v}">${v > 0 ? "+" : ""}${v}%</button>`).join("")}</div>
      </div>`).join("")}
    </div>
    <p class="rail-note">Checked every 5 minutes while the market is open. When the price reaches a level, all your ${esc(symbol)} sells at the price at that moment.</p>`;
  const rail = host.querySelector(".rail");
  const draw = () => {
    for (const k of ["stop", "target"]) {
      const on = st[k] != null, v = st[k] ?? (k === "stop" ? -10 : 20), px = price * (1 + v / 100);
      const h = rail.querySelector(`.rail-h.${k}`), card = host.querySelector(`.exitcard.${k}`);
      h.style.left = railX(v) + "%"; h.classList.toggle("off", !on);
      h.querySelector(".tag").textContent = money(px);
      rail.querySelector(`.z-${k}`).style.cssText = k === "stop" ? `left:${railX(v)}%;right:50%` : `left:50%;right:${100 - railX(v)}%`;
      rail.querySelector(`.z-${k}`).classList.toggle("off", !on);
      card.classList.toggle("off", !on);
      card.querySelector(".switch").setAttribute("aria-checked", on);
      card.querySelector(".ec-pct").textContent = on ? `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(v % 1 ? 1 : 0)}%` : "Off";
      card.querySelector(".ec-px").textContent = on ? `Sells at ${money(px)}` : k === "stop" ? "No floor" : "No target";
      const dollars = stake * v / 100;
      const vsPaid = paid ? stake * (1 + v / 100) - paid : null;
      card.querySelector(".ec-out").innerHTML = !on ? (k === "stop" ? "Limit how much you can lose" : "Lock in a gain automatically")
        : vsPaid != null ? `About <b>${signed(vsPaid)}</b> on what you paid`
        : `About <b>${signed(dollars)}</b> on this buy`;
      card.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", on && Number(b.dataset.p) === v));
    }
    onChange?.(get());
  };
  const get = () => ({
    stop: st.stop != null ? Math.round(price * (1 + st.stop / 100) * 100) / 100 : null,
    target: st.target != null ? Math.round(price * (1 + st.target / 100) * 100) / 100 : null,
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
        const v = railPct(x, k);
        if (v !== st[k]) { st[k] = v; navigator.vibrate?.(4); draw(); }
      };
      const up = () => { h.classList.remove("drag"); rail.classList.remove("dragging"); h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); };
      h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
      draw();
    });
    h.addEventListener("keydown", (e) => {
      const d = { ArrowLeft: -RAIL.step, ArrowRight: RAIL.step }[e.key]; if (!d) return;
      e.preventDefault(); st[k] = railPct(railX((st[k] ?? (k === "stop" ? -10 : 20)) + d), k); draw();
    });
  });
  host.querySelectorAll("[data-sw]").forEach((b) => b.onclick = () => { const k = b.dataset.sw; st[k] = st[k] == null ? (k === "stop" ? -10 : 20) : null; navigator.vibrate?.(8); draw(); });
  host.querySelectorAll("[data-p]").forEach((b) => b.onclick = () => { const k = b.closest(".exitcard").dataset.k; st[k] = Number(b.dataset.p); navigator.vibrate?.(6); draw(); });
  draw();
  return { get, set(stake2) { stake = stake2; draw(); } };
}

const pctOf = (level, price) => level ? Math.round(((level / price) - 1) * 100 / RAIL.step) * RAIL.step : null;

function orderSheet({ side: startSide, symbol, name, price, dayMove, pos, exits, after }) {
  const h = state.home, open = h?.clock?.is_open;
  const cash = Number(h?.account?.cash ?? 0);
  const posValue = Number(pos?.value ?? 0);
  let side = startSide, amt = "", mode = "amount", busy = false, view = "keys", prot = { stop: null, target: null };
  const initialExits = exits ? { stop: pctOf(Number(exits.stop_price), price), target: pctOf(Number(exits.target_price), price) } : null;

  sheet((el, close) => {
    el.classList.add("deck");
    el.innerHTML = `<div class="deck-glow" aria-hidden="true"></div><div class="grab"></div>
      <div class="deck-head">${tile(symbol)}
        <div class="min"><h2>${esc(symbol)}</h2><p class="sub">${esc(name ?? "")}</p></div>
        <div class="deck-px"><b class="num">${money(price)}</b><span class="${tone(dayMove)}"><i class="live-dot ${open ? "on" : ""}"></i>${dayMove != null ? pct(dayMove) : ""} today</span></div>
      </div>
      ${pos ? `<div class="sides" role="tablist" data-nodrag><span class="thumb"></span><button data-side="buy" role="tab">Buy</button><button data-side="sell" role="tab">Sell</button></div>` : ""}
      <div class="stage">
        <div class="amount num blank" aria-live="polite">$0</div>
        <div class="amount-note"></div>
        <div class="gauge" aria-hidden="true"><i></i><span class="g25"></span><span class="g50"></span><span class="g75"></span></div>
        <div class="gauge-l"><span class="gl-a"></span><span class="gl-b"></span></div>
      </div>
      <div class="toggle sellmode hide" role="group"><button data-m="amount" aria-pressed="true">An amount</button><button data-m="all" aria-pressed="false">Everything</button></div>
      <div class="quick"></div>
      <button class="protect-row" type="button">
        <span class="pr-ic">${SHIELD}</span>
        <span class="min"><b>Protect this trade</b><span class="pr-sub">Add a stop-loss or take-profit</span></span>
        <span class="pr-state">Off</span><span class="pr-chev">${icon.chev ?? "›"}</span>
      </button>
      <div class="panes">
        <div class="keys">${["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((k) => `<button data-k="${k}" aria-label="${k === "del" ? "Delete" : k}">${k === "del" ? icon.del : k}</button>`).join("")}</div>
        <div class="protect hide"></div>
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
      const row = el.querySelector(".protect-row"), on = prot.stop != null || prot.target != null;
      row.classList.toggle("on", on); row.classList.toggle("open", view === "protect");
      el.querySelector(".protect-row b").textContent = on ? "Protected" : "Protect this trade";
      el.querySelector(".pr-sub").textContent = !on ? "Add a stop-loss or take-profit"
        : prot.stop != null && prot.target != null ? "Stop-loss and take-profit set" : prot.stop != null ? "Stop-loss set" : "Take-profit set";
      el.querySelector(".pr-state").textContent = view === "protect" ? "Done" : !on ? "Off"
        : [prot.stopPct != null ? `${prot.stopPct}%` : null, prot.targetPct != null ? `+${prot.targetPct}%` : null].filter(Boolean).join("  ");
    };
    const draw = () => {
      el.dataset.side = side;
      const n = Number(amt || 0), all = side === "sell" && mode === "all";
      let note = "", err = false;
      if (all) note = `${shares(pos.qty)} shares, worth about ${money(posValue)} now.`;
      else if (n > max() + 0.004) { note = side === "buy" ? `You have ${money(cash)} to spend.` : `You own ${money(posValue)} of ${symbol}.`; err = true; }
      else if (n > 0 && n < 1) { note = "The smallest order is $1."; err = true; }
      else if (n > 0 && price) note = `About ${Number((n / price).toFixed(n / price < 1 ? 4 : 3))} shares at ${money(price)}`;
      else note = side === "buy" ? `${money(cash)} available` : `You own ${money(posValue)}`;
      if (!open && !err && n > 0) note += `. Fills at the opening price ${whenOpens(h?.clock?.next_open)}.`;
      amountEl.textContent = all ? "Everything" : amt ? "$" + amt.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "$0";
      amountEl.classList.toggle("blank", !amt && !all);
      amountEl.classList.toggle("words", all);
      const ne = el.querySelector(".amount-note"); ne.textContent = note; ne.classList.toggle("err", err);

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
        if (view === "protect") showView("keys");
        navigator.vibrate?.(6); bump(); draw();
      });

      el.querySelector(".sellmode").classList.toggle("hide", side !== "sell");
      el.querySelector(".protect-row").classList.toggle("hide", side !== "buy");
      el.querySelector(".keys").classList.toggle("hide", all || view === "protect");
      el.querySelector(".quick").classList.toggle("hide", all);
      if (panel && side === "buy") panel.set(n || 100);
      el.querySelector(".go").classList.toggle("off", !valid());
      sl.label = side === "buy" ? (valid() ? `Slide to buy ${money(n)}` : "Slide to buy")
        : all ? `Slide to sell all ${symbol}` : valid() ? `Slide to sell ${money(n)}` : "Slide to sell";
      drawProtect();
    };
    const showView = (v) => {
      view = v;
      if (v === "protect") ensurePanel();
      protectEl.classList.toggle("hide", v !== "protect");
      el.querySelector(".panes").dataset.view = v;
      draw();
    };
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
      if (view === "protect") showView("keys");
      navigator.vibrate?.(10); draw();
    });
    el.querySelectorAll("[data-side]").forEach((x) => x.setAttribute("aria-selected", x.dataset.side === side));
    el.querySelector(".amount").onclick = () => view === "protect" && showView("keys");
    el.querySelector(".protect-row").onclick = () => { navigator.vibrate?.(8); showView(view === "protect" ? "keys" : "protect"); };
    if (initialExits && side === "buy") { ensurePanel(); prot = panel.get(); }

    async function submit() {
      if (busy || !valid()) { sl.reset(); return; }
      busy = true; sl.label = side === "buy" ? "Buying…" : "Selling…";
      el.classList.add("sending");
      try {
        const n = Math.round(Number(amt) * 100) / 100;
        const protOn = side === "buy" && (prot.stop != null || prot.target != null);
        const res = side === "buy" ? await db.buy(symbol, n, protOn ? { stop: prot.stop, target: prot.target } : {}) : await db.sell(symbol, mode === "all" ? { all: true } : { amount: n });
        const o = res.order, filled = o.status === "filled";
        const value = filled ? o.fill_value : o.amount;
        const opensAt = res.next_open || h?.clock?.next_open;
        const ex = res.exits && !res.exits.error ? res.exits : null;
        el.classList.remove("sending");
        el.innerHTML = `<div class="deck-glow" aria-hidden="true"></div><div class="grab"></div>
          <div class="ticket">
            <div class="tk-top">${tile(symbol)}<div><b>${filled ? (side === "buy" ? "Bought" : "Sold") : side === "buy" ? "Buy order" : "Sell order"} ${esc(symbol)}</b><span>${esc(name ?? symbol)}</span></div></div>
            <div class="stamp ${filled ? "" : "wait"}">${filled ? "Filled" : "Queued"}</div>
            <div class="tk-amt">${value != null ? money(value) : "All shares"}</div>
            <div class="perf"></div>
            <dl>${filled
              ? `<div><dt>Shares</dt><dd>${shares(o.fill_qty)}</dd></div><div><dt>Price</dt><dd>${money(o.fill_price)}</dd></div><div><dt>Time</dt><dd>${time(o.filled_at || new Date().toISOString())}</dd></div>`
              : `<div><dt>Fills at</dt><dd>Open price</dd></div><div><dt>When</dt><dd>${time(opensAt)}</dd></div><div><dt>Placed</dt><dd>${time(new Date().toISOString())}</dd></div>`}</dl>
            ${ex ? `<div class="tk-prot">${SHIELD}<div>${ex.stop_price ? `<span>Stop-loss <b>${money(ex.stop_price)}</b></span>` : ""}${ex.target_price ? `<span>Take-profit <b>${money(ex.target_price)}</b></span>` : ""}</div></div>` : ""}
          </div>
          <p class="done-note">${res.exits?.error ? `The buy went through, but the protection didn't: ${esc(res.exits.error)} You can add it from the stock page.`
            : filled ? (side === "buy" ? (ex ? "It's in your portfolio, protected." : "It's in your portfolio now.") : "The cash is back in your account.")
            : `It goes through when the market opens ${whenOpens(opensAt)}. You can cancel it from the home screen until then.`}</p>
          <button class="btn block">Done</button>`;
        if (filled) { burst(el.querySelector(".ticket")); navigator.vibrate?.([12, 40, 18]); }
        el.querySelector(".btn").onclick = close;
        await refreshHome().catch(() => {});
        after?.();
      } catch (e) {
        busy = false; el.classList.remove("sending"); sl.reset(); draw();
        const ne = el.querySelector(".amount-note"); ne.textContent = e.message; ne.classList.add("err");
      }
    }
    draw();
  });
}

/** Stop-loss / take-profit on a stock you already own. */
function protectSheet({ symbol, name, price, pos, exits, after }) {
  const initial = exits ? { stop: pctOf(Number(exits.stop_price), price), target: pctOf(Number(exits.target_price), price) } : { stop: -10, target: 20 };
  sheet((el, close) => {
    el.classList.add("deck"); el.dataset.side = "buy";
    el.innerHTML = `<div class="deck-glow" aria-hidden="true"></div><div class="grab"></div>
      <div class="deck-head">${tile(symbol)}<div class="min"><h2>Protect ${esc(symbol)}</h2><p class="sub">${money(pos.value)} worth, ${shares(pos.qty)} shares</p></div>
        <div class="deck-px"><b class="num">${money(price)}</b><span class="muted">now</span></div></div>
      <div class="protect"></div>
      <p class="amount-note err"></p>
      <div class="deck-actions">${exits ? `<button class="btn alt" data-a="remove">Remove</button>` : ""}<button class="btn" data-a="save">Save</button></div>`;
    const panel = protectPanel(el.querySelector(".protect"), { symbol, price, stake: Number(pos.value), paid: Number(pos.cost), initial });
    el.querySelector('[data-a="save"]').onclick = () => go(panel.get());
    el.querySelector('[data-a="remove"]')?.addEventListener("click", () => go({ stop: null, target: null }));
    async function go(p) {
      el.querySelectorAll(".deck-actions .btn").forEach((b) => b.disabled = true);
      try {
        await db.protect(symbol, p.stop, p.target);
        navigator.vibrate?.([10, 30, 10]);
        toast(p.stop == null && p.target == null ? `Protection removed from ${symbol}` : `${symbol} is protected`);
        close(); after?.();
      } catch (e) {
        el.querySelectorAll(".deck-actions .btn").forEach((b) => b.disabled = false);
        el.querySelector(".amount-note").textContent = e.message;
      }
    }
  });
}

/* ───────────────────────── activity ───────────────────────── */
const EMOJI = ["🔥", "👀", "😂", "💀", "👏"];
function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return dateShort(iso.slice(0, 10));
}

export async function activity(root, params) {
  const tab = params.tab ?? "group";
  root.innerHTML = `<header class="bar"><h1>Activity</h1></header>
    <div class="seg" role="group"><button data-tab="group" aria-pressed="${tab === "group"}">Group</button><button data-tab="mine" aria-pressed="${tab === "mine"}">Mine</button></div>
    <div class="act"><div class="panel skeleton" style="height:240px"></div></div>`;
  root.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => activity(root, { tab: b.dataset.tab }));
  if (tab === "group") return groupFeed(root.querySelector(".act"));
  return myActivity(root.querySelector(".act"), params.scope ?? "stage", (scope) => activity(root, { tab: "mine", scope }));
}

function feedItem(e) {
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

async function groupFeed(host) {
  let items;
  try { items = await db.feed(); } catch (e) { host.innerHTML = `<div class="panel"><div class="empty"><b>The feed didn't load</b>${esc(e.message)}</div></div>`; return; }
  if (!items.length) { host.innerHTML = `<div class="panel"><div class="empty"><b>Quiet so far</b>Trades from everyone in the game show up here.</div></div>`; return; }
  let lastDay = "", html = "";
  for (const e of items) { const d = day(e.at); if (d !== lastDay) { html += `<div class="day feed-day">${d}</div>`; lastDay = d; } html += feedItem(e); }
  host.innerHTML = `<div class="feed">${html}</div>`;

  host.onclick = async (ev) => {
    const art = ev.target.closest(".fi"); if (!art) return;
    const add = ev.target.closest(".add");
    if (add) {
      const pk = art.querySelector(".picker"); pk.classList.toggle("hide");
      add.setAttribute("aria-expanded", String(!pk.classList.contains("hide")));
      return;
    }
    const b = ev.target.closest("[data-e]"); if (!b) return;
    const key = art.dataset.key, em = b.dataset.e;
    const e = items.find((x) => x.key === key); e.reactions ??= {};
    const cur = e.reactions[em] ?? { n: 0, mine: false };
    e.reactions[em] = cur.mine ? { n: cur.n - 1, mine: false } : { n: cur.n + 1, mine: true };   // optimistic
    if (!e.reactions[em].n) delete e.reactions[em];
    art.outerHTML = feedItem(e);
    navigator.vibrate?.(8);
    try { await db.react(key, em); } catch (err) { toast(err.message); }
  };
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
}

function orderRow(o) {
  const verb = o.side === "buy" ? "Bought" : "Sold";
  const status = { queued: `<span class="pill wait">Waiting</span>`, cancelled: `<span class="pill">Cancelled</span>`, rejected: `<span class="pill">Didn't go through</span>` }[o.status];
  const title = o.status === "filled" ? `${verb} ${esc(o.symbol)}` : `${o.side === "buy" ? "Buy" : "Sell"} ${esc(o.symbol)}`;
  const via = { stop: "Stop-loss, ", target: "Take-profit, " }[o.fill_source] ?? "";
  const sub = o.status === "filled" ? `${via}${shares(o.fill_qty)} shares at ${money(o.fill_price)}` : esc(o.note ?? `Placed ${time(o.created_at)}`);
  const val = o.status === "filled" ? o.fill_value : o.amount;
  return `<a class="row" href="#/stock/${esc(o.symbol)}">${tile(o.symbol)}
    <div class="min"><div class="t1">${title}</div><div class="t2">${sub}</div></div>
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
      <label class="field"><span>Name on the ladder</span><input name="n" maxlength="20" value="${esc(me.display_name)}"></label>
      <div class="field"><span>Colour</span><div class="swatches">${SWATCHES.map((c) => `<button style="background:${c}" data-c="${c}" aria-label="Colour ${c}" aria-pressed="${c === color}"></button>`).join("")}</div></div>
      <div class="field"><span>Appearance</span><div class="toggle" style="margin:0" role="group">
        ${["system", "light", "dark"].map((k) => `<button data-t="${k}" aria-pressed="${t === k}">${k === "system" ? "Match phone" : k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div></div>
      <button class="btn block save" style="margin-top:22px">Save</button>
      ${me.is_admin ? `<button class="btn alt block invite" style="margin-top:10px">Invite a player</button>` : ""}
      <button class="btn alt block pw" style="margin-top:10px">Change password</button>
      <button class="btn alt block out" style="margin-top:10px">Sign out</button>
      <p class="sub" style="text-align:center;margin-top:16px;font-size:13px">Market Royale ${esc(CONFIG.version)}</p>`;
    el.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => {
      color = b.dataset.c;
      el.querySelectorAll("[data-c]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      el.querySelector(".order-head .avatar").style.background = color;
    });
    el.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => {
      theme(b.dataset.t);
      el.querySelectorAll("[data-t]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    });
    el.querySelector(".save").onclick = async () => {
      const name = el.querySelector("input").value.trim();
      if (!name) return toast("Enter a name");
      try { await db.saveProfile(me.id, { display_name: name, color }); Object.assign(me, { display_name: name, color }); toast("Profile saved"); close(); window.dispatchEvent(new HashChangeEvent("hashchange")); }
      catch (e) { toast(e.message); }
    };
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

function inviteSheet() {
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
