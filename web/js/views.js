// Screens.
import { db } from "./data.js";
import { CONFIG } from "./config.js";
import { esc, money, signed, pct, tone, shares, ordinal, suffix, time, day, dateShort, whenOpens, initials } from "./fmt.js";
import { icon, toast, sheet, chart, spark } from "./ui.js";

export const state = { home: null, user: null };
const POPULAR = ["AAPL", "NVDA", "TSLA", "MSFT", "AMZN", "META", "GOOGL", "AMD", "PLTR", "NFLX", "SPY", "QQQ", "KO", "DIS"];
const SWATCHES = ["#2f3beb", "#d6531f", "#0d8f7a", "#8a3fd1", "#c2185b", "#1f7a3a", "#b8860b", "#37474f"];

const tile = (s) => `<span class="tile" aria-hidden="true">${esc(s.slice(0, 4))}</span>`;
const avatar = (p) => `<span class="avatar" style="background:${esc(p?.color || "#555")}">${esc(initials(p?.display_name))}</span>`;
const go = (h) => { location.hash = h; };

export async function refreshHome() { state.home = await db.home(); return state.home; }

function marketLine(clock) {
  if (!clock || clock.is_open == null) return `<div class="status"><i></i>Checking the market…</div>`;
  return clock.is_open
    ? `<div class="status open"><i></i>Market open, closes ${whenOpens(clock.next_close)}</div>`
    : `<div class="status"><i></i>Market closed, opens ${whenOpens(clock.next_open)}</div>`;
}

/* ───────────────────────── sign in / join ───────────────────────── */
export function signIn(root, mode = "in") {
  const head = `<h1 class="mark">Market<span>Royale</span></h1>`;
  if (mode === "in") {
    root.innerHTML = `<div class="signin">${head}
      <p class="lede">A private stock race between friends. Real prices, play money.</p>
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
    <p class="lede">Enter the invite code you were sent, then set up your player.</p>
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
export async function home(root) {
  if (!state.home) root.innerHTML = `<div class="band" style="height:270px"></div>`;
  const [h, ladder] = await Promise.all([refreshHome(), db.ladder().catch(() => [])]);
  const st = h.stage, a = h.account;
  if (!st || !a) {
    const next = (await db.stages()).find((s) => s.status === "upcoming");
    root.innerHTML = `<section class="band"><div class="band-top"><span class="wordmark">Market Royale</span>${avatarBtn(h.me)}</div>
      <p class="label">${st ? "You're not in this stage yet" : "Between stages"}</p>
      <div class="big" style="font-size:40px">${next ? `Stage ${next.number} starts ${dateShort(next.starts_on)}` : "No stage scheduled"}</div></section>
      ${marketLine(h.clock)}`;
    bindAvatar(root, h.me);
    return;
  }
  const me = ladder.find((r) => r.is_me);
  const above = me && ladder.find((r) => r.rank === me.rank - 1);
  const below = me && ladder.find((r) => r.rank === me.rank + 1);
  let standing = "You're the only player so far.";
  if (ladder.length > 1 && me) {
    standing = me.rank === 1
      ? `of ${ladder.length} players. <b>${money(me.earnings - (below?.earnings ?? me.earnings))} ahead of ${esc(below?.display_name)}</b>`
      : `of ${ladder.length} players. <b>${money(above.earnings - me.earnings)} behind ${esc(above.display_name)}</b>`;
  }
  const invested = h.positions.reduce((s, p) => s + Number(p.value), 0);
  root.innerHTML = `
    <section class="band">
      <div class="band-top">
        <span class="stage-tag"><b>Stage ${st.number}</b>, week ${st.week} of 3</span>
        ${avatarBtn(h.me)}
      </div>
      <p class="label">Earned this stage</p>
      <div class="big">${signed(a.earnings)}</div>
      <div class="split">
        <span>Portfolio<b>${money(a.equity)}</b></span>
        <span>Cash<b>${money(a.cash)}</b></span>
      </div>
      ${spark(h.curve)}
    </section>
    ${marketLine(h.clock)}
    <a class="standing" href="#/ladder">
      <span class="place">${me ? me.rank : "–"}<sup>${me ? suffix(me.rank) : ""}</sup></span>
      <p>${standing}</p>${icon.chev}
    </a>
    ${h.queued.length ? `<section class="section"><div class="section-h"><h2>Waiting for the open</h2></div>
      <ul class="rows">${h.queued.map((o) => `<li><div class="row">
        ${tile(o.symbol)}
        <div class="min"><div class="t1">${o.side === "buy" ? "Buy" : "Sell"} ${esc(o.symbol)}</div>
          <div class="t2">${o.side === "buy" ? money(o.amount) : o.sell_all ? "All shares" : o.qty ? shares(o.qty) + " shares" : money(o.amount)}, at the opening price</div></div>
        <button class="btn small danger" data-cancel="${o.id}">Cancel</button>
      </div></li>`).join("")}</ul></section>` : ""}
    <section class="section">
      <div class="section-h"><h2>Your stocks</h2>${h.positions.length ? `<span class="muted num" style="font-size:14px">${money(invested)}</span>` : ""}</div>
      ${h.positions.length ? `<ul class="rows">${h.positions.map((p) => {
        const gain = Number(p.value) - Number(p.cost);
        return `<li><a class="row" href="#/stock/${esc(p.symbol)}">
          ${tile(p.symbol)}
          <div class="min"><div class="t1">${esc(p.symbol)}</div><div class="t2">${shares(p.qty)} shares</div></div>
          <div><div class="r1">${money(p.value)}</div><div class="r2 ${tone(gain)}">${signed(gain)}</div></div>
        </a></li>`; }).join("")}</ul>`
      : `<div class="empty"><b>Nothing bought yet</b>You have ${money(a.cash)} to spend. Pick a stock and buy any amount, from $1 up.</div>
         <a class="btn" href="#/trade" style="margin-top:10px;text-decoration:none">Find a stock</a>`}
    </section>`;
  bindAvatar(root, h.me);
  root.querySelectorAll("[data-cancel]").forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await db.cancel(Number(b.dataset.cancel)); toast("Order cancelled"); home(root); }
    catch (e) { toast(e.message); b.disabled = false; }
  });
}

const avatarBtn = (me) => `<button class="avatar-btn" aria-label="Your profile">${avatar(me)}</button>`;
function bindAvatar(root, me) { root.querySelector(".avatar-btn")?.addEventListener("click", () => profileSheet(me)); }

/* ───────────────────────── ladder ───────────────────────── */
export async function ladderScreen(root, params) {
  const stages = await db.stages();
  const active = stages.find((s) => s.status === "active") ?? [...stages].reverse().find((s) => s.status === "finished") ?? stages[0];
  const view = params.view ?? (active ? String(active.id) : "season");
  root.innerHTML = `<header class="bar"><h1>Ladder</h1></header>
    <div class="seg" role="group" aria-label="Choose a stage">
      ${stages.map((s) => `<button aria-pressed="${view === String(s.id)}" data-v="${s.id}" ${s.status === "upcoming" ? "disabled" : ""}>Stage ${s.number}</button>`).join("")}
      <button aria-pressed="${view === "season"}" data-v="season">Season</button>
    </div><div class="ladder-body"></div>`;
  root.querySelectorAll(".seg button").forEach((b) => b.onclick = () => ladderScreen(root, { view: b.dataset.v }));
  const body = root.querySelector(".ladder-body");
  body.innerHTML = `<div class="ladder"><div class="skeleton" style="height:220px"></div></div>`;

  if (view === "season") return seasonView(body, stages);
  const stage = stages.find((s) => String(s.id) === view);
  const [rows, weeks] = await Promise.all([db.ladder(stage.id), db.weekResults(stage.id).catch(() => [])]);
  body.innerHTML = `${ladderHTML(rows)}
    <p class="note">${stage.status === "finished" ? "Final earnings for this stage." : "Earnings this stage, top-ups not counted. Updates every 15 minutes while the market is open."}
      ${dateShort(stage.starts_on)} to ${dateShort(stage.ends_on)}.</p>
    ${[1, 2, 3].map((w) => {
      const wr = weeks.filter((r) => r.week === w);
      return wr.length ? `<section class="section"><div class="section-h"><h2>Week ${w}</h2></div>
        <table class="table" style="margin:0;width:100%"><tbody>${wr.map((r) => `<tr class="${r.player_id === state.user?.id ? "me" : ""}">
          <td>${ordinal(r.rank)}&nbsp;&nbsp;${esc(r.players?.display_name)}</td><td class="${tone(r.earnings)}">${signed(r.earnings)}</td></tr>`).join("")}</tbody></table></section>` : "";
    }).join("")}`;
}

function ladderHTML(rows) {
  if (!rows.length) return `<div class="ladder"><div class="empty"><b>No one on the ladder yet</b>Players appear here once the stage starts.</div></div>`;
  // previous ranks, from about a day ago, for the movement marks
  const prevOrder = rows.filter((r) => r.earnings_prev != null).sort((a, b) => b.earnings_prev - a.earnings_prev).map((r) => r.player_id);
  const diffs = rows.slice(1).map((r, i) => rows[i].earnings - r.earnings);
  const maxDiff = Math.max(...diffs, 1);
  let html = `<div class="ladder"><div class="rail"></div>`;
  rows.forEach((r, i) => {
    let move = "";
    const was = prevOrder.indexOf(r.player_id);
    if (was >= 0 && prevOrder.length === rows.length) {
      const d = was - i;
      if (d > 0) move = `<span class="move up">▲${d}</span>`; else if (d < 0) move = `<span class="move down">▼${-d}</span>`;
    }
    if (i > 0) {
      const gap = Math.round(10 + (diffs[i - 1] / maxDiff) * 70);
      html += `<div class="gap" style="height:${gap}px">${diffs[i - 1] >= 0.01 ? money(diffs[i - 1]) : "Level"}</div>`;
    }
    html += `<div class="rung ${r.rank === 1 && rows.length > 1 ? "lead" : ""} ${r.is_me ? "me" : ""}">
      <span class="node" style="background:${esc(r.color)}">${esc(initials(r.display_name))}</span>
      <div class="who"><b>${esc(r.display_name)}</b><span>${ordinal(r.rank)}${move}</span></div>
      <div class="amt ${tone(r.earnings)}">${signed(r.earnings)}<small>${money(r.equity)}</small></div></div>`;
  });
  return html + `</div>`;
}

async function seasonView(body, stages) {
  const [table, results] = await Promise.all([db.seasonTable(), db.stageResults().catch(() => [])]);
  const season = stages[0]?.seasons;
  const sIds = stages.map((s) => s.id);
  body.innerHTML = `
    <table class="table">
      <thead><tr><th>Player</th>${stages.map((s) => `<th>S${s.number}</th>`).join("")}<th>Points</th></tr></thead>
      <tbody>${table.map((r) => `<tr class="${r.is_me ? "me" : ""}">
        <td>${results.length ? ordinal(r.rank) + "&nbsp;&nbsp;" : ""}${esc(r.display_name)}</td>
        ${sIds.map((id) => { const x = results.find((z) => z.stage_id === id && z.player_id === r.player_id); return `<td class="muted">${x ? Number(x.points) : "–"}</td>`; }).join("")}
        <td><b>${Number(r.points)}</b></td></tr>`).join("")}</tbody>
    </table>
    <p class="note">${esc(season?.name ?? "Season")}, ${season ? `${dateShort(season.starts_on)} to ${dateShort(season.ends_on)}` : ""}.
      Each stage gives points by finishing place: 10 for 1st, then 7, 5, 3 and 1. Points are added when a stage ends.</p>`;
}

/* ───────────────────────── trade (search) ───────────────────────── */
export async function trade(root) {
  root.innerHTML = `<header class="bar"><h1>Trade</h1></header>
    <div class="search">${icon.search}<input type="search" placeholder="Search a company or ticker" aria-label="Search stocks" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
    <div class="results"></div>`;
  const input = root.querySelector("input"), out = root.querySelector(".results");
  const list = (items, title) => `<section class="section"><div class="section-h"><h2>${title}</h2></div><ul class="rows">${items.map((a) => `
    <li><a class="row" href="#/stock/${esc(a.symbol)}">${tile(a.symbol)}
      <div class="min"><div class="t1">${esc(a.symbol)}</div><div class="t2">${esc(a.name)}</div></div>
      <div data-px="${esc(a.symbol)}"></div></a></li>`).join("")}</ul></section>`;
  const fillPrices = async (symbols) => {
    try {
      const px = await db.prices(symbols);
      for (const p of px) {
        const el = out.querySelector(`[data-px="${p.symbol}"]`); if (!el || !p.last) continue;
        const ch = p.prev_close ? ((p.last - p.prev_close) / p.prev_close) * 100 : null;
        el.innerHTML = `<div class="r1">${money(p.last)}</div>${ch != null ? `<div class="r2 ${tone(ch)}">${pct(ch)}</div>` : ""}`;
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
      out.innerHTML = res.length ? list(res, "Results") : `<div class="section"><div class="empty"><b>No matches for “${esc(q)}”</b>Try the company name or its ticker, like AAPL for Apple.</div></div>`;
      fillPrices(res.map((a) => a.symbol));
    }, 220);
  };
  idle();
}

/* ───────────────────────── stock ───────────────────────── */
export async function stock(root, { symbol }) {
  symbol = symbol.toUpperCase();
  root.innerHTML = `<header class="bar"><button class="back" aria-label="Back">${icon.back}</button><h1>${esc(symbol)}</h1></header>
    <div class="quote"><div class="name">&nbsp;</div><div class="px skeleton" style="width:60%;height:52px"></div><div class="chg">&nbsp;</div></div>
    <div class="chart"></div>
    <div class="ranges" role="group" aria-label="Chart range">${["1D", "1W", "1M", "3M", "1Y"].map((r) => `<button data-r="${r}" aria-pressed="${r === "1D"}">${r}</button>`).join("")}</div>
    <div class="more"></div>
    <div class="dock"><button class="btn alt hide" data-act="sell">Sell</button><button class="btn" data-act="buy" disabled>Buy</button></div>`;
  root.querySelector(".back").onclick = () => (history.length > 1 ? history.back() : go("#/trade"));

  const [q, h] = await Promise.all([db.quote(symbol).catch((e) => ({ error: e.message })), state.home ? Promise.resolve(state.home) : refreshHome()]);
  if (q.error) { root.querySelector(".quote").innerHTML = `<div class="empty"><b>${esc(symbol)} isn't available</b>${esc(q.error)}</div>`; return; }
  const qt = q.quote;
  const pos = h?.positions?.find((p) => p.symbol === symbol);
  const price = qt?.c ?? pos?.price;
  const quoteEl = root.querySelector(".quote");
  const showPrice = (p, label) => {
    const base = qt?.pc;
    const d = p - base, dp = base ? (d / base) * 100 : 0;
    quoteEl.innerHTML = `<div class="name">${esc(q.name)}</div>
      <div class="px">${money(p)}</div>
      <div class="chg ${tone(d)}">${signed(d)} (${pct(dp)}) <span>${label}</span></div>`;
  };
  showPrice(price, "today");

  const chartEl = root.querySelector(".chart");
  const loadRange = async (r) => {
    root.querySelectorAll(".ranges button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.r === r));
    chartEl.innerHTML = `<div class="skeleton" style="height:100%;margin:0 20px"></div>`;
    try {
      const { points } = await db.bars(symbol, r);
      if (r === "1D" && price && points.length) points.push([new Date().toISOString(), price]);
      const first = points[0]?.[1];
      const base = r === "1D" ? qt?.pc : first;
      const up = (points.at(-1)?.[1] ?? 0) >= (base ?? 0);
      chart(chartEl, points, { base, color: up ? "var(--gain)" : "var(--loss)",
        onScrub: (pt) => pt ? showPrice(pt[1], new Date(pt[0]).toLocaleDateString([], { day: "numeric", month: "short" })) : showPrice(price, "today") });
    } catch { chartEl.innerHTML = `<div class="empty" style="padding:80px 20px;text-align:center">The chart couldn't load. Pull down to try again.</div>`; }
  };
  root.querySelectorAll(".ranges button").forEach((b) => b.onclick = () => loadRange(b.dataset.r));
  loadRange("1D");

  const gain = pos ? Number(pos.value) - Number(pos.cost) : 0;
  root.querySelector(".more").innerHTML = `
    ${pos ? `<section class="holding"><h3>Your shares</h3><dl>
      <div><dt>Shares</dt><dd>${shares(pos.qty)}</dd></div>
      <div><dt>Worth now</dt><dd>${money(pos.value)}</dd></div>
      <div><dt>You paid</dt><dd>${money(pos.cost)}</dd></div>
      <div><dt>Gain or loss</dt><dd class="${tone(gain)}">${signed(gain)}</dd></div></dl></section>` : ""}
    ${qt ? `<div class="facts">
      <div><span>Open</span><b>${money(qt.o)}</b></div><div><span>Prev. close</span><b>${money(qt.pc)}</b></div>
      <div><span>Day high</span><b>${money(qt.h)}</b></div><div><span>Day low</span><b>${money(qt.l)}</b></div></div>` : ""}
    <details class="explain"><summary>How buying works here</summary>
      <p>You buy in dollars, not whole shares. ${price ? `$50 of ${esc(symbol)} at ${money(price)} gets you ${shares(50 / price)} of a share.` : ""}
      Your money rises and falls by the same percentage as the stock.</p></details>
    <details class="explain"><summary>When can I trade?</summary>
      <p>US markets are open ${marketHours()} your time, Monday to Friday. Orders placed while the market is closed wait and go through at the next opening price.</p></details>
    <div style="height:90px"></div>`;

  const buyB = root.querySelector('[data-act="buy"]'), sellB = root.querySelector('[data-act="sell"]');
  buyB.disabled = !h?.account;
  if (pos) sellB.classList.remove("hide");
  buyB.onclick = () => orderSheet({ side: "buy", symbol, name: q.name, price, after: () => stock(root, { symbol }) });
  sellB.onclick = () => orderSheet({ side: "sell", symbol, name: q.name, price, pos, after: () => stock(root, { symbol }) });
}

/** 9:30 am to 4 pm New York, shown in the player's own time. */
function marketHours() {
  const d = new Date();
  const ny = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? "GMT-5";
  const off = Number(ny.replace("GMT", "") || -5);
  const at = (h, m) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h - off, m)); return time(x.toISOString()); };
  return `${at(9, 30)} to ${at(16, 0)}`;
}

/* ───────────────────────── order sheet ───────────────────────── */
function orderSheet({ side, symbol, name, price, pos, after }) {
  const h = state.home, open = h?.clock?.is_open;
  const cash = Number(h?.account?.cash ?? 0);
  const posValue = Number(pos?.value ?? 0);
  let amt = "", mode = "amount";
  sheet((el, close) => {
    const draw = () => {
      const n = Number(amt || 0);
      const max = side === "buy" ? cash : posValue;
      const all = side === "sell" && mode === "all";
      let note = "", err = false;
      if (all) note = `${shares(pos.qty)} shares, worth about ${money(posValue)} now.`;
      else if (n > max + 0.004) { note = side === "buy" ? `You have ${money(cash)} to spend.` : `You own ${money(posValue)} of ${symbol}.`; err = true; }
      else if (n > 0 && n < 1) { note = "The smallest order is $1."; err = true; }
      else if (n > 0 && price) note = `About ${shares(n / price)} shares at ${money(price)}.`;
      if (!open && !err) note += `${note ? " " : ""}Market closed: this goes through at the opening price, ${whenOpens(h?.clock?.next_open)}.`;
      const ok = all || (n >= 1 && n <= max + 0.004);
      el.querySelector(".amount").textContent = all ? "Everything" : amt ? "$" + Number(amt).toLocaleString("en-US", { maximumFractionDigits: 2 }) + (amt.endsWith(".") ? "." : amt.match(/\.\d$/) ? "" : "") : "$0";
      el.querySelector(".amount").classList.toggle("blank", !amt && !all);
      const ne = el.querySelector(".amount-note"); ne.textContent = note; ne.classList.toggle("err", err);
      const go = el.querySelector(".go");
      go.disabled = !ok;
      go.textContent = side === "buy" ? (ok ? `Buy ${money(n)} of ${symbol}` : "Buy") : all ? `Sell all ${symbol}` : ok ? `Sell ${money(n)} of ${symbol}` : "Sell";
      el.querySelector(".keys").classList.toggle("hide", all);
      el.querySelector(".quick").classList.toggle("hide", all);
    };
    el.innerHTML = `<div class="grab"></div>
      <h2>${side === "buy" ? "Buy" : "Sell"} ${esc(name ?? symbol)}</h2>
      <p class="sub">${side === "buy" ? `You have ${money(cash)} to spend` : `You own ${money(posValue)}, ${shares(pos.qty)} shares`}</p>
      ${side === "sell" ? `<div class="toggle" role="group"><button data-m="amount" aria-pressed="true">An amount</button><button data-m="all" aria-pressed="false">Everything</button></div>` : ""}
      <div class="amount num blank" aria-live="polite">$0</div>
      <div class="amount-note"></div>
      <div class="quick">${(side === "buy" ? [25, 50, 100] : [25, 50]).map((v) => `<button data-q="${v}">$${v}</button>`).join("")}<button data-q="max">${side === "buy" ? "All cash" : "Half"}</button></div>
      <div class="keys">${["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((k) => `<button data-k="${k}" aria-label="${k === "del" ? "Delete" : k}">${k === "del" ? icon.del : k}</button>`).join("")}</div>
      <button class="btn go" disabled>${side === "buy" ? "Buy" : "Sell"}</button>`;
    el.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      if (k === "del") amt = amt.slice(0, -1);
      else if (k === ".") { if (!amt.includes(".")) amt = (amt || "0") + "."; }
      else if (!(amt.includes(".") && amt.split(".")[1].length >= 2) && amt.replace(".", "").length < 7) amt = amt === "0" ? k : amt + k;
      draw();
    });
    el.querySelectorAll("[data-q]").forEach((b) => b.onclick = () => {
      const v = b.dataset.q;
      amt = v === "max" ? (side === "buy" ? Math.floor(cash * 100) / 100 : Math.floor(posValue * 50) / 100).toFixed(2) : String(v);
      draw();
    });
    el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
      mode = b.dataset.m;
      el.querySelectorAll("[data-m]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      draw();
    });
    el.querySelector(".go").onclick = async () => {
      const b = el.querySelector(".go"); b.disabled = true; b.textContent = side === "buy" ? "Buying…" : "Selling…";
      try {
        const n = Math.round(Number(amt) * 100) / 100;
        const res = side === "buy" ? await db.buy(symbol, n) : await db.sell(symbol, mode === "all" ? { all: true } : { amount: n });
        const o = res.order;
        const filled = o.status === "filled";
        el.innerHTML = `<div class="grab"></div><div class="done">
          <div class="tick ${filled ? "" : "wait"}">${filled ? icon.check : icon.clock}</div>
          <h2>${filled ? `${side === "buy" ? "Bought" : "Sold"} ${money(o.fill_value)} of ${esc(symbol)}` : "Order placed"}</h2>
          <p>${filled ? `${shares(o.fill_qty)} shares at ${money(o.fill_price)}.`
            : `It goes through at the opening price, ${whenOpens(res.next_open || h?.clock?.next_open)}. You can cancel it from the home screen until then.`}</p>
          <button class="btn" style="width:100%">Done</button></div>`;
        el.querySelector(".done .btn").onclick = close;
        await refreshHome().catch(() => {});
        after?.();
      } catch (e) {
        const ne = el.querySelector(".amount-note"); ne.textContent = e.message; ne.classList.add("err");
        b.disabled = false; b.textContent = side === "buy" ? "Buy" : "Sell";
      }
    };
    draw();
  });
}

/* ───────────────────────── activity ───────────────────────── */
export async function activity(root, params) {
  const scope = params.scope ?? "stage";
  root.innerHTML = `<header class="bar"><h1>Activity</h1></header>
    <div class="seg" role="group"><button data-s="stage" aria-pressed="${scope === "stage"}">This stage</button><button data-s="all" aria-pressed="${scope === "all"}">All time</button></div>
    <div class="act"><div class="section"><div class="skeleton" style="height:200px"></div></div></div>`;
  root.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => activity(root, { scope: b.dataset.s }));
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
    ...cs.map((c) => ({ at: c.at, html: `<div class="row">${tile("$")}<div class="min"><div class="t1">${c.kind === "start" ? "Starting money" : "Weekly top-up"}</div>
      <div class="t2">${c.kind === "start" ? "Stage cash" : `Week ${c.week}`}</div></div><div><div class="r1 up">${signed(c.amount)}</div></div></div>` })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  let lastDay = "", list = "";
  for (const it of items) { const d = day(it.at); if (d !== lastDay) { list += `<div class="day">${d}</div>`; lastDay = d; } list += it.html; }

  root.querySelector(".act").innerHTML = `
    <div class="stat-line">
      <div class="stat"><span>Trades</span><b>${done}</b><small>${scope === "stage" ? "this stage" : "all time"}</small></div>
      <div class="stat"><span>Best sale</span><b class="${best ? tone(best.realized) : ""}">${best ? signed(best.realized) : "–"}</b><small>${best ? esc(best.symbol) : "No sales yet"}</small></div>
      <div class="stat"><span>Worst sale</span><b class="${worst ? tone(worst.realized) : ""}">${worst ? signed(worst.realized) : "–"}</b><small>${worst ? esc(worst.symbol) : sells.length ? "Needs two sales" : "No sales yet"}</small></div>
    </div>
    <section class="section">${items.length ? list : `<div class="empty"><b>No activity yet</b>Your buys, sales and top-ups will show here.</div>`}</section>`;
}

function orderRow(o) {
  const verb = o.side === "buy" ? "Bought" : "Sold";
  const status = { queued: `<span class="pill wait">Waiting</span>`, cancelled: `<span class="pill">Cancelled</span>`, rejected: `<span class="pill">Didn't go through</span>` }[o.status];
  const title = o.status === "filled" ? `${verb} ${esc(o.symbol)}` : `${o.side === "buy" ? "Buy" : "Sell"} ${esc(o.symbol)}`;
  const sub = o.status === "filled" ? `${shares(o.fill_qty)} shares at ${money(o.fill_price)}, ${time(o.filled_at)}` : esc(o.note ?? time(o.created_at));
  const val = o.status === "filled" ? o.fill_value : o.amount;
  return `<a class="row" href="#/stock/${esc(o.symbol)}">${tile(o.symbol)}
    <div class="min"><div class="t1">${title}</div><div class="t2">${sub}</div></div>
    <div><div class="r1">${val != null ? money(val) : o.sell_all ? "All" : ""}</div>
      <div class="r2">${status ?? (o.side === "sell" && o.realized != null ? `<span class="${tone(o.realized)}">${signed(o.realized)}</span>` : "")}</div></div></a>`;
}

/* ───────────────────────── profile ───────────────────────── */
function profileSheet(me) {
  if (!me) return;
  let color = me.color;
  sheet((el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>Your profile</h2>
      <p class="sub">This is how other players see you on the ladder.</p>
      <label class="field"><span>Name</span><input name="n" maxlength="20" value="${esc(me.display_name)}"></label>
      <div class="field"><span>Colour</span><div class="swatches">${SWATCHES.map((c) => `<button style="background:${c}" data-c="${c}" aria-label="Colour ${c}" aria-pressed="${c === color}"></button>`).join("")}</div></div>
      <button class="btn save" style="width:100%;margin-top:22px">Save</button>
      ${me.is_admin ? `<button class="btn alt invite" style="width:100%;margin-top:10px">Invite a player</button>` : ""}
      <button class="btn alt pw" style="width:100%;margin-top:10px">Change password</button>
      <button class="btn alt out" style="width:100%;margin-top:10px">Sign out</button>
      <p class="sub" style="text-align:center;margin-top:16px;font-size:13px">Market Royale ${esc(CONFIG.version)}</p>`;
    el.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => { color = b.dataset.c; el.querySelectorAll("[data-c]").forEach((x) => x.setAttribute("aria-pressed", x === b)); });
    el.querySelector(".save").onclick = async () => {
      const name = el.querySelector("input").value.trim();
      if (!name) return toast("Enter a name");
      try { await db.saveProfile(me.id, { display_name: name, color }); Object.assign(me, { display_name: name, color }); toast("Profile saved"); close(); window.dispatchEvent(new HashChangeEvent("hashchange")); }
      catch (e) { toast(e.message); }
    };
    el.querySelector(".out").onclick = async () => { await db.signOut(); location.hash = "#/"; location.reload(); };
    el.querySelector(".pw").onclick = () => { close(); setTimeout(passwordSheet, 300); };
    el.querySelector(".invite")?.addEventListener("click", () => { close(); setTimeout(inviteSheet, 300); });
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
