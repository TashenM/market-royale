// The group's days. Every player gets one lane a day, however much they trade: buys are dots, sales are bars as tall as
// what they made or lost. Under it, the moments worth noticing. Which stock it was is never shown.
import { db } from "./data.js";
import { day, esc, money, signed, time, tone } from "./fmt.js";
import { EMOJI, face, feedItem, state } from "./views.js";
import { toast } from "./ui.js";

const D = 86400e3, ms = (t) => new Date(t).getTime();
const midnight = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const keyOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** Midnight n days back, your time. Whole days only, so the same request is asked for all day. */
export const feedFrom = (n) => { const d = midnight(); d.setDate(d.getDate() - n); return d.toISOString(); };
// the US session for a day, in real time: 9:30 to 16:00 in New York
export const session = (d0) => {
  const noon = new Date(ms(d0) + 12 * 3600e3), wd = noon.toLocaleDateString("en-US", { weekday: "short", timeZone: "America/New_York" });
  if (wd === "Sat" || wd === "Sun") return null;
  const off = ms(noon.toLocaleString("en-US", { timeZone: "America/New_York" }) + " UTC") - Math.floor(ms(noon) / 1000) * 1000;
  const ny0 = Date.parse(`${noon.toLocaleDateString("en-CA", { timeZone: "America/New_York" })}T00:00:00Z`) - off;
  return [ny0 + 9.5 * 3600e3, ny0 + 16 * 3600e3];
};
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** A day's trades as a lane. Market hours get most of the width, as that's when nearly everything happens. */
function strip(list, d0, color) {
  const W = 340, H = 46, M = H / 2, ses = session(d0), end = ms(d0) + D;
  const inside = ses && list.every((e) => ms(e.at) >= ses[0] - 60e3 && ms(e.at) <= ses[1] + 20 * 60e3);
  const [a, b] = !ses ? [0, 1] : inside ? [0, 1] : [0.18, 0.9];
  const x = (t) => { t = ms(t); if (!ses) return ((t - ms(d0)) / D) * W; const k = (t - ses[0]) / (ses[1] - ses[0]);
    return W * (t < ses[0] ? a * Math.max(0, (t - ms(d0)) / (ses[0] - ms(d0))) : t > ses[1] ? b + (1 - b) * Math.min(1, (t - ses[1]) / Math.max(1, end - ses[1])) : a + (b - a) * k); };
  const px = (t) => Math.max(4, Math.min(W - 4, x(t)));
  const big = Math.max(4, ...list.map((e) => Math.abs(Number(e.data.result) || 0)));
  const sells = list.filter((e) => e.data.side === "sell"), w = sells.length > 60 ? 2.4 : sells.length > 25 ? 3.2 : 4.5;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${ses ? `<rect class="ses" x="${W * a}" y="0" width="${W * (b - a)}" height="${H}" rx="8"/>` : ""}<line class="mid" x1="0" x2="${W}" y1="${M}" y2="${M}"/>
    ${list.filter((e) => e.data.side === "buy").map((e) => `<circle cx="${px(e.at).toFixed(1)}" cy="${M}" r="2.6" fill="${esc(color)}"/>`).join("")}
    ${sells.map((e) => { const r = Number(e.data.result) || 0, h = Math.abs(r) < 0.005 ? 3 : 4 + (M - 6) * Math.sqrt(Math.abs(r) / big); return `<rect x="${(px(e.at) - w / 2).toFixed(1)}" y="${(r >= 0 ? M - h : M).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" rx="${(w / 2).toFixed(1)}" class="${Math.abs(r) < 0.005 ? "e" : r > 0 ? "u" : "d"}"/>`; }).join("")}</svg>`;
}
const reacts = (e) => { const r = e.reactions ?? {}; return `<div class="reacts">${EMOJI.filter((x) => r[x]?.n).map((x) => `<button class="react ${r[x].mine ? "mine" : ""}" data-e="${x}" aria-label="${x} ${r[x].n}">${x}<span>${r[x].n}</span></button>`).join("")}`; };
const row = (e) => {
  const d = e.data, buy = d.side === "buy", has = Object.values(e.reactions ?? {}).some((r) => r.n);
  return `<div class="lane2-t fi-k" data-key="${esc(e.key)}"><time>${time(e.at)}</time><span>${buy ? "Bought" : d.via === "stop" ? "Stop-loss sold" : d.via === "target" ? "Take-profit sold" : "Sold"} <b>${money(d.amount)}</b></span>
    <span class="res ${tone(d.result)}">${!buy && d.result != null ? signed(d.result) : ""}</span>${has ? `${reacts(e)}</div>` : ""}</div>`;
};

/** What stood out: the best sale, and anyone on a run. Prizes and wins come with the feed itself. */
function moments(list, today) {
  const sells = list.filter((e) => e.kind === "trade" && e.data.side === "sell" && e.data.result != null), out = [];
  const best = [...sells].sort((a, b) => b.data.result - a.data.result)[0];
  if (sells.length >= 3 && best?.data.result >= 1) out.push({ ...best, note: today ? "had the best sale so far" : "had the best sale of the day" });
  const runs = new Map();
  for (const e of [...sells].sort((a, b) => ms(a.at) - ms(b.at))) { const r = runs.get(e.who.id) ?? { n: 0, top: 0 }; r.n = e.data.result > 0 ? r.n + 1 : 0; if (r.n > r.top) { r.top = r.n; r.e = e; } runs.set(e.who.id, r); }
  const run = [...runs.values()].sort((a, b) => b.top - a.top)[0];
  if (run?.top >= 5 && run.e.key !== best?.key) out.push({ ...run.e, note: `won ${run.top} sales in a row`, streak: true });
  return out;
}
const moment = (e) => `<article class="fi" data-key="${esc(e.key)}">${face({ display_name: e.who.name, color: e.who.color })}<div class="fi-body"><p><b>${e.who.me ? "You" : esc(e.who.name)}</b> ${e.note}</p>
    ${e.streak ? "" : `<div class="fi-meta"><span class="chip up">${signed(e.data.result)}${e.data.result_pct != null ? ` (${e.data.result_pct > 0 ? "+" : ""}${Number(e.data.result_pct).toFixed(1)}%)` : ""}</span><span>${time(e.at)}</span></div>`}
    ${reacts(e)}<button class="react add" aria-label="Add a reaction" aria-expanded="false">+</button><span class="picker hide">${EMOJI.map((x) => `<button data-e="${x}" aria-label="React ${x}">${x}</button>`).join("")}</span></div></div></article>`;

export async function groupFeed(host) {
  let span = 6, items, open = new Set(), more = new Set(), shownDays = new Set(), done = false;
  const load = (n = span) => db.days(feedFrom(n));
  try { items = await load(); } catch (e) { host.innerHTML = `<div class="panel"><div class="empty"><b>The feed didn't load</b>${esc(e.message)}</div></div>`; return; }

  const lane = (list, d0, k) => {
    const who = list[0].who, id = `${k}|${who.id}`, sells = list.filter((e) => e.data.side === "sell" && e.data.result != null), sum = sells.reduce((t, e) => t + Number(e.data.result), 0), won = sells.filter((e) => e.data.result > 0).length;
    const on = open.has(id), shown = more.has(id) ? list : list.slice(0, 8);
    return `<div class="lane2"><button class="lane2-row" data-lane="${esc(id)}" aria-expanded="${on}">${face({ display_name: who.name, color: who.color })}
      <span class="lane2-n"><b>${who.me ? "You" : esc(who.name)}</b><small>${plural(list.length, "trade")}</small></span>
      <span class="lane2-r">${sells.length ? `<b class="${tone(sum)}">${signed(sum)}</b><small>${won} of ${sells.length} won</small>` : `<small>Nothing sold</small>`}</span>${strip(list, d0, who.color)}</button>
      ${on ? `<div class="lane2-list"><p class="lane2-hid">Stocks are always hidden.</p>${shown.map(row).join("")}${shown.length < list.length ? `<button class="lane2-more" data-more="${esc(id)}">Show all ${list.length}</button>` : ""}</div>` : ""}</div>`;
  };
  const paint = () => {
    const days = new Map();
    for (const e of items) { const k = keyOf(e.at); if (!days.has(k)) days.set(k, []); days.get(k).push(e); }
    const today = keyOf(Date.now()); if (!days.has(today)) days.set(today, []);
    const busy = [...days.keys()].filter((x) => days.get(x).some((e) => e.kind === "trade")).sort().at(-1);   // the last day anyone traded stays open
    host.innerHTML = [...days].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([k, list]) => {
      const d0 = midnight(k + "T12:00:00"), by = new Map(), trades = list.filter((e) => e.kind === "trade");
      for (const e of trades) { if (!by.has(e.who.id)) by.set(e.who.id, []); by.get(e.who.id).push(e); }
      const sum = (l) => l.reduce((t, e) => t + (Number(e.data.result) || 0), 0), lanes = [...by.values()].sort((a, b) => sum(b) - sum(a));
      const wins = (e) => e.kind === "week_win" || e.kind === "stage_win";
      // earlier days fold down to one line of results each: tap to open
      if (k !== today && k !== busy && lanes.length) {
        const on = shownDays.has(k), head = `<button class="gfold" data-day="${k}" aria-expanded="${on}"><span class="gfold-h"><b>${day(d0.getTime() + D / 2)}</b><small>${plural(trades.length, "trade")}</small><i aria-hidden="true"></i></span>
          ${on ? "" : `<span class="gfold-r">${lanes.map((l) => { const w = l[0].who, sold = l.some((e) => e.data.side === "sell"); return `<span>${face({ display_name: w.name, color: w.color })}<b class="${sold ? tone(sum(l)) : ""}" aria-label="${w.me ? "You" : esc(w.name)}: ${sold ? signed(sum(l)) : "nothing sold"}">${sold ? signed(sum(l)) : "None sold"}</b></span>`; }).join("")}</span>`}</button>`;
        return `<section class="gday small"><div class="gday-p">${head}${on ? lanes.map((l) => lane(l, d0, k)).join("") : ""}</div>${list.filter((e) => e.kind !== "trade" && (on || wins(e))).map((e) => feedItem(e)).join("")}${on ? moments(list, false).map(moment).join("") : ""}</section>`;
      }
      const other = list.filter((e) => e.kind !== "trade").map((e) => feedItem(e)), star = moments(list, k === today).map(moment);
      return `<section class="gday"><div class="gday-h"><h2>${day(d0.getTime() + D / 2)}</h2>${trades.length ? `<span>${plural(trades.length, "trade")}</span>` : ""}</div>
        ${lanes.length ? `<div class="gday-p">${lanes.map((l) => lane(l, d0, k)).join("")}</div>${k === busy ? `<p class="gday-k"><span><i></i>Buy</span><span><i class="b"></i>Sale, taller means more</span></p>` : ""}`
          : k === today ? `<div class="gday-p gday-quiet">No trades yet today. They show up here about 15 minutes after they happen.</div>` : ""}
        ${other.join("")}${star.join("")}</section>`;
    }).join("") + (done ? "" : `<div class="gday-old"><button class="btn alt block" data-older>Show earlier days</button></div>`);
  };
  paint();

  // live minute: new trades appear without a reload (not while a reaction picker is open)
  state.onLive = async () => {
    if (!document.body.contains(host) || host.querySelector(".picker:not(.hide)")) return;
    const next = await load().catch(() => null), sig = (a) => JSON.stringify(a.map((x) => [x.key, x.reactions]));
    if (next && sig(next) !== sig(items)) { items = next; paint(); }
  };
  host.onclick = async (ev) => {
    const dy = ev.target.closest("[data-day]"), ln = ev.target.closest("[data-lane]"), mr = ev.target.closest("[data-more]"), old = ev.target.closest("[data-older]");
    if (dy) { const k = dy.dataset.day; shownDays.has(k) ? shownDays.delete(k) : shownDays.add(k); navigator.vibrate?.(4); return paint(); }
    if (ln) { const id = ln.dataset.lane; open.has(id) ? open.delete(id) : open.add(id); navigator.vibrate?.(4); return paint(); }
    if (mr) { more.add(mr.dataset.more); return paint(); }
    if (old) {
      old.disabled = true; old.textContent = "Loading"; const n = await load(span + 7).catch(() => null);
      if (!n) { old.disabled = false; old.textContent = "Show earlier days"; return; }
      done = n.length === items.length; span += 7; items = n; return paint();
    }
    const art = ev.target.closest("[data-key]"); if (!art) return;
    const add = ev.target.closest(".add");
    if (add) { const pk = art.querySelector(".picker"); pk.classList.toggle("hide"); add.setAttribute("aria-expanded", String(!pk.classList.contains("hide"))); return; }
    const b = ev.target.closest("[data-e]"); if (!b) return;
    const key = art.dataset.key, em = b.dataset.e, e = items.find((x) => x.key === key); e.reactions ??= {};
    const cur = e.reactions[em] ?? { n: 0, mine: false };
    e.reactions[em] = cur.mine ? { n: cur.n - 1, mine: false } : { n: cur.n + 1, mine: true };   // shown at once, saved behind it
    if (!e.reactions[em].n) delete e.reactions[em];
    navigator.vibrate?.(8); paint();
    try { await db.react(key, em); } catch (err) { toast(err.message); }
  };
}
