// The Exchange: the ladder, designed like a trading floor where the players are the stocks.
//   week / stage: ticker tape, a race chart of everyone's earnings, and a trading board
//   season:       the season index, points per stage
import { db } from "./data.js";
import { esc, money, signed, pct, tone, dateShort } from "./fmt.js";
import { holdSelection, countUp, liveChange, sheet } from "./ui.js";
import { bigRace } from "./race-view.js";
import { state, refreshHome, inviteSheet, TROPHY, quickly } from "./views.js";

let timers = [];
const clearTimers = () => { timers.forEach(clearInterval); timers = []; };
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const SVGNS = "http://www.w3.org/2000/svg";

/* ── time: charts run on trading time, so nights and weekends don't stretch the lines ── */
const nyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
function ny(ts) {
  const p = Object.fromEntries(nyFmt.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
function bizDays(fromDate, toDate) { // weekdays from fromDate up to (not including) toDate
  let n = 0; const d = new Date(fromDate + "T12:00:00Z"), end = new Date(toDate + "T12:00:00Z");
  const sign = d <= end ? 1 : -1;
  while (sign > 0 ? d < end : d > end) { const w = d.getUTCDay(); if (w && w < 6) n += sign; d.setUTCDate(d.getUTCDate() + sign); }
  return n;
}
/** x in trading days since the window opened: 0 = first open, 1 = first close, ... */
function tx(ts, startDate) {
  const p = ny(ts), wd = new Date(p.date + "T12:00:00Z").getUTCDay();
  // coins still move at the weekend, but it has no width here: all of it sits on the line between Friday's close and Monday's open
  if (wd === 0 || wd === 6) return bizDays(startDate, p.date);
  return bizDays(startDate, p.date) + Math.max(0, Math.min(1, (p.min - 570) / 390));
}
/** One figure for each place on the chart (the latest), always left to right, so a line can never double back on itself. */
function tidy(pts) {
  const out = [];
  for (const [x, v] of pts) { const l = out.at(-1); if (l && x <= l[0] + 1e-6) { if (out.length > 1) l[1] = v; } else out.push([x, v]); }
  return out;
}
const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/* ── the model: lines, ranks, overtakes, streaks ── */
function model(race) {
  const NOW = race.now ? new Date(race.now).getTime() : Date.now();
  const start = ny(race.starts_at).date;
  const dayMode = !!race.day;   // the Today race: one session, x runs from the open (0) to the close (1)
  const t0 = new Date(race.starts_at).getTime(), t1 = new Date(race.ends_at).getTime();
  const xOf = dayMode ? (t) => Math.max(0, Math.min(1, (new Date(t).getTime() - t0) / (t1 - t0))) : (t) => tx(t, start);
  // the chart runs to Friday's close; the week itself (and the countdown) runs to Sunday midnight
  const days = dayMode ? 1 : Math.round(bizDays(start, ny(race.chart_end ?? race.ends_at).date)) + 1;
  const live = race.stage.status === "active" && NOW < t1 && (!dayMode || NOW >= t0);
  const nowX = live ? Math.min(days, Math.max(0, xOf(NOW))) : dayMode && NOW < t0 ? 0 : days;
  const players = race.players.map((p) => {
    const pts = tidy([[0, 0], ...p.series.map(([t, v]) => [xOf(t), Number(v)])].filter(([x]) => x <= days));
    if (live && nowX > (pts.at(-1)?.[0] ?? 0)) pts.push([nowX, Number(p.now)]);
    else if (pts.length) pts[pts.length - 1][1] = Number(p.now);  // the last point is always the live figure
    return { ...p, now: Number(p.now), prev: p.prev == null ? null : Number(p.prev), pts };
  });
  // rank now and before today
  const byNow = [...players].sort((a, b) => b.now - a.now);
  byNow.forEach((p, i) => (p.rank = i + 1));
  const withPrev = players.filter((p) => p.prev != null);
  if (withPrev.length === players.length && players.length > 1) {
    [...players].sort((a, b) => b.prev - a.prev).forEach((p, i) => (p.move = (i + 1) - p.rank));
  }
  // walk the merged timeline: overtakes and who led at each close
  const xs = [...new Set(players.flatMap((p) => p.pts.map(([x]) => x)))].sort((a, b) => a - b);
  const at = (p, x) => { let v = 0; for (const [px, pv] of p.pts) { if (px > x) break; v = pv; } return v; };
  const overtakes = [], dayLeaders = [];
  let prevOrder = null;
  for (const x of xs) {
    const order = [...players].sort((a, b) => at(b, x) - at(a, x)).map((p) => p.id);
    if (prevOrder && x > 0) {
      for (let i = 0; i < order.length; i++) {
        const was = prevOrder.indexOf(order[i]);
        if (was > i) {
          const passed = prevOrder[i] === order[i] ? null : players.find((p) => p.id === prevOrder[i]);
          const who = players.find((p) => p.id === order[i]);
          if (passed && passed.id !== who.id) overtakes.push({ x, who, passed, lead: i === 0, v: at(who, x) });
        }
      }
    }
    prevOrder = order;
    const d = Math.floor(x - 1e-9);
    if (x > 0) dayLeaders[d] = order[0];
  }
  // days on top: closes in a row the current leader has been first
  const leader = byNow[0];
  let streak = 0;
  for (let d = dayLeaders.length - 1; d >= 0; d--) { if (dayLeaders[d] === leader?.id) streak++; else break; }
  if (leader) leader.streak = streak;
  const mover = [...players].filter((p) => p.today_pct != null).sort((a, b) => Math.abs(b.today_pct) - Math.abs(a.today_pct))[0];
  if (mover && Math.abs(mover.today_pct) >= 0.5 && players.length > 1) mover.mover = true;
  return { start, days, live, nowX, players, ranked: byNow, overtakes, dayLeaders, weekNow: race.week_now, dayMode, t0, t1 };
}

/* ── the race chart ── */
const hourLabel = (ms) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: new Date(ms).getMinutes() ? "2-digit" : undefined });
function drawRace(host, m, { weekEnds = [], winners = [], quiet = false } = {}) {
  const W = Math.max(300, host.clientWidth), H = 218, L = 10, R = 46, T = 30, B = 24;
  const vals = m.players.flatMap((p) => p.pts.map(([, v]) => v));
  let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  if (hi - lo < 20) { hi += 10; lo -= 10; }
  const pad = (hi - lo) * 0.14; lo -= pad; hi += pad;
  const X = (x) => L + (x / m.days) * (W - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = document.createElementNS(SVGNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "race-svg");
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Race chart of everyone's earnings");
  const el = (tag, attrs, parent = svg) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  const defs = el("defs", {});
  const glow = el("filter", { id: "rglow", x: "-20%", y: "-50%", width: "140%", height: "200%" }, defs);
  el("feGaussianBlur", { stdDeviation: "3.2" }, glow);
  const hatch = el("pattern", { id: "rhatch", width: "6", height: "6", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("line", { x1: 0, y1: 0, x2: 0, y2: 6, class: "r-hatch" }, hatch);

  // day and week grid (the Today race has an hour grid in your own time)
  if (m.dayMode) {
    el("line", { x1: X(0), x2: X(0), y1: T - 6, y2: H - B, class: "r-grid major" });
    el("line", { x1: X(1), x2: X(1), y1: T - 6, y2: H - B, class: "r-grid major" });
    const first = Math.ceil(m.t0 / 3600e3) * 3600e3;
    for (let t = first; t < m.t1; t += 3600e3) {
      const x = (t - m.t0) / (m.t1 - m.t0);
      el("line", { x1: X(x), x2: X(x), y1: T - 6, y2: H - B, class: "r-grid" });
      if (x > 0.13 && x < 0.82) el("text", { x: X(x), y: H - 7, class: "r-axis", "text-anchor": "middle" }).textContent = hourLabel(t);
    }
    el("text", { x: X(0) + 2, y: H - 7, class: "r-axis", "text-anchor": "start" }).textContent = hourLabel(m.t0);
    el("text", { x: X(1), y: H - 7, class: "r-axis", "text-anchor": "end" }).textContent = hourLabel(m.t1);
  } else for (let d = 0; d <= m.days; d++) {
    const major = m.days > 5 ? d % 5 === 0 : true;
    el("line", { x1: X(d), x2: X(d), y1: T - 6, y2: H - B, class: major ? "r-grid major" : "r-grid" });
  }
  if (m.dayMode) { /* labelled above */ } else if (m.days <= 5) {
    for (let d = 0; d < m.days; d++) el("text", { x: X(d + 0.5), y: H - 7, class: "r-axis", "text-anchor": "middle" }).textContent = DAY[d] ?? "";
  } else {
    for (let w = 0; w < m.days / 5; w++) {
      el("text", { x: X(w * 5 + 2.5), y: H - 7, class: "r-axis", "text-anchor": "middle" }).textContent = `Week ${w + 1}`;
    }
  }
  // the future: hatched until the close
  if (m.live && m.nowX < m.days) {
    el("rect", { x: X(m.nowX), y: T - 6, width: X(m.days) - X(m.nowX), height: H - B - T + 6, fill: "url(#rhatch)", class: "r-future" });
  }
  // zero line
  el("line", { x1: L, x2: W - R, y1: Y(0), y2: Y(0), class: "r-zero" });
  el("text", { x: W - R + 6, y: Y(0) + 4, class: "r-axis" }).textContent = "$0";

  // week winners on the stage chart
  winners.forEach((w) => {
    const x = X(w.week * 5);
    const g = el("g", { class: "r-win" });
    el("line", { x1: x, x2: x, y1: T - 6, y2: H - B, class: "r-win-line" }, g);
    el("circle", { cx: x, cy: T - 14, r: 9, fill: w.color }, g);
    el("text", { x, y: T - 10.5, class: "r-win-t", "text-anchor": "middle" }, g).textContent = (w.ticker || "?")[0];
  });

  // lines: everyone else first, then the leader, then you on top
  const order = [...m.players].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0) || b.rank - a.rank);
  const paths = [];
  for (const p of order) {
    const d = p.pts.map(([x, v], i) => `${i ? "L" : "M"}${X(x).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    if (p.pts.length < 2) continue;
    el("path", { d, class: "r-glow", stroke: p.color, filter: "url(#rglow)" });
    const line = el("path", { d, class: `r-line ${p.me ? "me" : ""} ${p.rank === 1 ? "lead" : ""}`, stroke: p.color });
    paths.push(line);
  }
  // lead changes
  m.overtakes.filter((o) => o.lead).slice(-4).forEach((o) => {
    el("circle", { cx: X(o.x), cy: Y(o.v), r: 6, class: "r-ot", stroke: o.who.color });
  });
  // now marker
  if (m.live) {
    el("line", { x1: X(m.nowX), x2: X(m.nowX), y1: T - 6, y2: H - B, class: "r-now" });
    el("circle", { cx: X(m.nowX), cy: H - B, r: 3.5, class: "r-now-dot" });
  }
  // badges at the line tips, nudged apart so they never overlap
  const tips = m.players.map((p) => ({ p, x: X(p.pts.at(-1)?.[0] ?? 0), y: Y(p.now) })).sort((a, b) => a.y - b.y);
  for (let k = 0; k < 6; k++) for (let i = 1; i < tips.length; i++) {
    const gap = tips[i].y - tips[i - 1].y;
    if (gap < 24) { const push = (24 - gap) / 2; tips[i - 1].y -= push; tips[i].y += push; }
  }
  const badges = el("g", { class: "r-badges" });
  tips.forEach(({ p, x, y }, i) => {
    const g = el("g", { class: `r-badge ${p.me ? "me" : ""}`, style: `--d:${900 + i * 70}ms` }, badges);
    el("circle", { cx: x, cy: y, r: 12, fill: p.color }, g);
    el("text", { x, y: y + 4, "text-anchor": "middle", class: "r-badge-t" }, g).textContent = (p.ticker || "?")[0];
    if (p.rank === 1 && m.players.length > 1) el("path", { d: `M${x - 7},${y - 15} l2,-7 l3,4 l2,-6 l2,6 l3,-4 l2,7 z`, class: "r-crown" }, g);
  });

  host.innerHTML = ""; host.append(svg);
  if (quiet) svg.classList.add("quiet");
  if (!reduceMotion() && !quiet) {
    paths.forEach((pth, i) => {
      const len = pth.getTotalLength();
      pth.style.strokeDasharray = `${len}`; pth.style.strokeDashoffset = `${len}`;
      pth.getBoundingClientRect();
      pth.style.transition = `stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1) ${i * 90}ms`;
      pth.style.strokeDashoffset = "0";
    });
    svg.classList.add("drawing");
  }

  // scrub: drag across to replay the race
  const scrub = el("g", { class: "r-scrub hide" });
  const sl = el("line", { y1: T - 6, y2: H - B, class: "r-scrub-line" }, scrub);
  const dots = m.players.map((p) => el("circle", { r: 4, fill: p.color, class: "r-scrub-dot" }, scrub));
  const readout = host.parentElement.querySelector(".race-read");
  const at = (p, x) => { let v = 0; for (const [px, pv] of p.pts) { if (px > x) break; v = pv; } return v; };
  const show = (clientX) => {
    const r = svg.getBoundingClientRect();
    const x = Math.max(0, Math.min(m.live ? m.nowX : m.days, ((clientX - r.left) / r.width * W - L) / (W - L - R) * m.days));
    scrub.classList.remove("hide");
    sl.setAttribute("x1", X(x)); sl.setAttribute("x2", X(x));
    m.players.forEach((p, i) => { dots[i].setAttribute("cx", X(x)); dots[i].setAttribute("cy", Y(at(p, x))); });
    const d = Math.min(m.days - 1, Math.floor(x)), mins = 570 + Math.round((x - d) * 390);
    const when = m.dayMode ? new Date(m.t0 + x * (m.t1 - m.t0)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : m.days <= 5 ? `${DAY[d]} ${((Math.floor(mins / 60) + 11) % 12) + 1}:${String(mins % 60).padStart(2, "0")}${mins >= 720 ? "pm" : "am"} NY`
                    : `Week ${Math.floor(d / 5) + 1}, ${DAY[d % 5]}`;
    const rows = [...m.players].map((p) => ({ p, v: at(p, x) })).sort((a, b) => b.v - a.v);
    readout.innerHTML = `<span class="rr-when">${when}</span>${rows.map(({ p, v }) => `<span class="rr" style="--pc:${esc(p.color)}"><i></i>${esc(p.ticker)} <b class="${tone(v)}">${signed(v)}</b></span>`).join("")}`;
    readout.classList.add("on");
  };
  const hide = () => { scrub.classList.add("hide"); readout.classList.remove("on"); };
  svg.addEventListener("pointerdown", (e) => { holdSelection(); show(e.clientX); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "mouse") show(e.clientX); });
  svg.addEventListener("pointerup", hide); svg.addEventListener("pointercancel", hide); svg.addEventListener("pointerleave", hide);
}

/* ── pieces ── */
// Rank as a card tier: black (with hologram) for 1st, platinum for 2nd, gold for 3rd.
const TIER = ["Black", "Platinum", "Gold"];
function rankCard(rank, size = "") {
  if (rank > 3 || rank < 1) return `<span class="rc plain ${size}">${rank || "–"}</span>`;
  return `<span class="rc t${rank} ${size}" aria-label="${rank === 1 ? "1st" : rank === 2 ? "2nd" : "3rd"} place"><span class="rc-name">${TIER[rank - 1]}</span><i class="rc-chip"></i>${rank === 1 ? `<i class="rc-holo"></i>` : ""}<b>${rank}<small>${rank === 1 ? "st" : rank === 2 ? "nd" : "rd"}</small></b></span>`;
}
// Candles from a player's line: about 8 even slices of the time so far.
function candleData(p) {
  const pts = p.pts; if (pts.length < 2) return [];
  const end = pts.at(-1)[0], w = Math.max(end / 8, 1 / 6), out = [];
  let prev = 0, j = 0;
  for (let x0 = 0; x0 < end - 1e-9; x0 += w) {
    const x1 = Math.min(end, x0 + w), seg = [];
    while (j < pts.length && pts[j][0] <= x1 + 1e-9) { if (pts[j][0] > x0) seg.push(pts[j][1]); j++; }
    const o = prev, c = seg.length ? seg.at(-1) : prev;
    out.push({ o, c, h: Math.max(o, c, ...seg), l: Math.min(o, c, ...seg) }); prev = c;
  }
  return out.slice(-8);
}
function candles(p, W = 66, H = 30) {
  const k = candleData(p);
  if (!k.length) return `<svg class="cdl" width="${W}" height="${H}" aria-hidden="true"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="flatline"/></svg>`;
  const lo = Math.min(0, ...k.map((x) => x.l)), hi = Math.max(0, ...k.map((x) => x.h)), rng = hi - lo || 1;
  const y = (v) => 2 + (1 - (v - lo) / rng) * (H - 4), bw = W / 8, off = (8 - k.length) * bw;
  return `<svg class="cdl" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="cdl-zero"/>${k.map((x, i) => {
    const up = x.c >= x.o, cx = off + i * bw + bw / 2;
    return `<line x1="${cx}" x2="${cx}" y1="${y(x.h)}" y2="${y(x.l)}" class="${up ? "cu" : "cd"}"/><rect x="${(cx - bw * 0.32).toFixed(1)}" y="${Math.min(y(x.o), y(x.c)).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${Math.max(2, Math.abs(y(x.o) - y(x.c))).toFixed(1)}" rx="1.2" class="${up ? "cu" : "cd"}"/>`;
  }).join("")}</svg>`;
}
function countdown(el, ends, onTick) {
  const two = (n) => String(n).padStart(2, "0");
  const f = () => {
    if (!document.body.contains(el)) return clearTimers();
    let s = Math.max(0, Math.floor((ends - Date.now()) / 1000));
    onTick?.(s);
    const d = Math.floor(s / 86400); s %= 86400; const hh = Math.floor(s / 3600); s %= 3600; const mm = Math.floor(s / 60); s %= 60;
    el.innerHTML = `${d ? `${d}<small>d</small>` : ""}${two(hh)}<small>h</small>${two(mm)}<small>m</small>${two(s)}<small>s</small>`;
  };
  f(); timers.push(setInterval(f, 1000));
}
function tape(items) {
  if (!items.length) return "";
  const one = items.map((t) => `<span class="tp">${t}</span>`).join("");
  return `<div class="tape" aria-label="Latest moves"><div class="tape-run" style="--dur:${Math.max(18, items.length * 6)}s">${one}${one}</div></div>`;
}
const tick = (p) => `<b class="tk" style="--pc:${esc(p.color)}">${esc(p.ticker)}</b>`;

function headline(m) {
  const [a, b] = m.ranked, me = m.players.find((p) => p.me);
  if (!a) return "";
  if (m.players.length === 1) return "";
  if (me && me.rank === 1) return `You lead by <b>${money(a.now - b.now)}</b>`;
  if (me) { const ahead = m.ranked[me.rank - 2]; return `You're ${me.rank === 2 ? "2nd" : me.rank === 3 ? "3rd" : me.rank + "th"}, <b>${money(ahead.now - me.now)}</b> behind ${tick(ahead)}`; }
  return `${tick(a)} leads by <b>${money(a.now - b.now)}</b>`;
}

function trophies(p) {
  const d = p.trophies?.day ?? 0, s = p.trophies?.swing ?? 0;
  if (!d && !s) return "";
  const label = [d ? `${d} Day trader of the day` : "", s ? `${s} Swing trader of the week` : ""].filter(Boolean).join(", ");
  return `<span class="wl-tro" title="${label}" aria-label="${label}">${TROPHY}${d + s}</span>`;
}
// Week 1, 2 and 3 results side by side; they add up to the stage total shown larger on the right.
function weekParts(weeks, weekNow) {
  return `<div class="wl-weeks" aria-label="Weekly results">${weeks.map((v, i) => {
    const n = i + 1, state = v == null ? "next" : n === weekNow ? "cur" : "done";
    return `<span class="wk ${state}"><i>Week ${n}${state === "cur" ? `<em class="wk-dot" aria-label="in progress"></em>` : ""}</i>
      <b class="${v == null ? "" : tone(v)}">${v == null ? "Not started" : signed(v)}</b></span>`;
  }).join("")}</div>`;
}
function board(m, open, stageView) {
  return m.ranked.map((p, i) => {
    const ahead = m.ranked[i - 1], next = m.ranked[i + 1], lead = p.rank === 1 && m.ranked.length > 1;
    const move = p.move > 0 ? `<span class="xmove up">▲${p.move}</span>` : p.move < 0 ? `<span class="xmove down">▼${-p.move}</span>` : "";
    const tags = [p.streak >= 2 && !m.dayMode ? `${p.streak} days on top` : "", p.mover ? "Biggest mover today" : ""].filter(Boolean);
    const gap = ahead ? `<span class="wl-gap">${money(ahead.now - p.now + 0.01)} to catch ${esc(ahead.ticker)}</span>` : next ? `<span class="wl-gap lead">${money(p.now - next.now)} ahead</span>` : "";
    const day = !open ? `<span class="wl-day">Market closed</span>`
      : p.today_pct != null ? `<span class="wl-badge ${p.today_pct >= 0 ? "up" : "down"}">${p.today_pct >= 0 ? "▲" : "▼"} ${Math.abs(p.today_pct).toFixed(2)}%</span>` : "";
    return `<div class="wl r${p.rank} ${lead ? "lead" : ""} ${p.me ? "me" : ""}" data-id="${esc(p.id)}" role="link" tabindex="0" aria-label="${p.me ? "Your stock page" : `${esc(p.name)}'s stock page`}" style="--pc:${esc(p.color)};--i:${i}">
      ${lead ? `<span class="wl-ribbon">Leader</span>` : ""}
      ${rankCard(p.rank)}
      <div class="wl-id"><div class="wl-line"><span class="xtick">${esc(p.ticker)}</span>${lead ? `<span class="crown" aria-hidden="true"></span>` : ""}${move}${trophies(p)}</div>
        <div class="wl-sub"><b>${p.me ? "You" : esc(p.name)}</b>${gap}</div></div>
      ${candles(p)}
      <div class="wl-val"><button class="wl-tap" data-brk="${esc(p.id)}" aria-label="${p.me ? "Your" : esc(p.name) + "'s"} earnings breakdown"><b class="${tone(p.now)}" data-v="${p.now}">${signed(p.now)}</b></button>${day}</div>
      ${stageView && p.weeks ? weekParts(p.weeks, m.weekNow) : ""}
      ${tags.length ? `<div class="wl-tags">${tags.map((t) => `<span>${t}</span>`).join("")}</div>` : ""}
    </div>`;
  }).join("");
}

function tapeItems(m, closesLabel) {
  const items = [];
  m.overtakes.slice(-5).reverse().forEach((o) => items.push(`${tick(o.who)} passed ${tick(o.passed)}${o.lead ? " for the lead" : ""}`));
  [...m.players].filter((p) => p.today_pct != null).sort((a, b) => Math.abs(b.today_pct) - Math.abs(a.today_pct))
    .forEach((p) => items.push(`${tick(p)} <span class="${tone(p.today_pct)}">${p.today_pct >= 0 ? "▲" : "▼"} ${pct(Math.abs(p.today_pct)).replace("+", "")}</span> today`));
  if (m.ranked.length > 1) items.push(`${tick(m.ranked[0])} leads by ${money(m.ranked[0].now - m.ranked[1].now)}`);
  if (closesLabel) items.push(closesLabel);
  return items;
}

/* ── screens ── */
export async function ladderScreen(root, params = {}) {
  clearTimers();
  const stages = await db.stages();
  const active = stages.find((s) => s.status === "active");
  const want = params.view ?? state.ladderView ?? (active ? "week" : "stage");
  const view = !active && (want === "today" || want === "week") ? "stage" : want;
  state.ladderView = view;
  root.innerHTML = `<header class="bar"><h1>Ladder</h1><span class="fresh" data-livedot hidden></span></header>
    <div class="seg" role="group" aria-label="Choose a race">
      <button data-v="today" aria-pressed="${view === "today"}" ${active ? "" : "disabled"}>Today</button>
      <button data-v="week" aria-pressed="${view === "week"}" ${active ? "" : "disabled"}>This week</button>
      <button data-v="stage" aria-pressed="${view === "stage"}">Stage</button>
      <button data-v="season" aria-pressed="${view === "season"}">Season</button>
    </div><div class="ex-body"><div class="exhero skeleton" style="height:360px"></div></div>`;
  root.querySelectorAll(".seg button").forEach((b) => b.onclick = () => quickly(() => ladderScreen(root, { view: b.dataset.v })));
  const body = root.querySelector(".ex-body");
  const isHost = state.home?.me?.is_admin;
  const invite = (n) => isHost && n < 8 ? `<div class="invite-cta"><button class="btn alt block" data-invite>Invite a player</button></div>` : "";

  if (view === "season") return seasonView(body, stages, invite);

  let stage = active, week = null;
  if (view === "week") {
    const h = state.home ?? await refreshHome();
    week = h?.week?.n ?? 1;
  } else if (view === "stage") {
    const played = stages.filter((s) => s.status !== "upcoming");
    stage = played.find((s) => String(s.id) === params.stage) ?? active ?? played.at(-1) ?? stages[0];
  }
  const fetchRace = () => view === "today" ? db.raceDay(stage.id) : db.race(stage.id, week);
  const [race, weeks] = await Promise.all([fetchRace(), view === "stage" ? db.weekResults(stage.id).catch(() => []) : []]);
  if (!race) { body.innerHTML = `<div class="panel"><div class="empty"><b>No race yet</b>The ladder starts with the first stage.</div></div>`; return; }
  if (race.stage?.status === "upcoming") {
    const st0 = stages.find((s) => s.id === race.stage.id);
    const opens = race.starts_at ? new Date(race.starts_at) : null;
    body.innerHTML = `<div class="panel"><div class="empty"><b>Stage ${race.stage.number} starts ${opens ? opens.toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" }) : (st0?.starts_on ?? "")}</b>The race chart and standings appear once the market opens${opens ? ` at ${opens.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} your time` : ""}.</div></div>${invite(0)}`;
    body.querySelector("[data-invite]")?.addEventListener("click", inviteSheet);
    return;
  }
  let m = model(race);
  const finished = race.stage.status === "finished" || !m.live;
  const ends = new Date(race.ends_at), starts = new Date(race.starts_at);
  const nowMs = race.now ? new Date(race.now).getTime() : Date.now();
  const notYet = view === "today" && nowMs < starts.getTime();
  const isToday = view === "today" && ny(nowMs).date === race.day;
  const dayName = isToday ? "Today" : new Date(race.day + "T12:00:00").toLocaleDateString([], { weekday: "long" });
  const title = view === "today" ? dayName : view === "week" ? `Week ${week}` : `Stage ${stage.number}`;
  const span = view === "today" ? `${dateShort(race.day)}, ${starts.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} to ${ends.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${race.early ? " (early close)" : ""}`
    : `${dateShort(race.starts_at.slice(0, 10))} to ${dateShort(ny(race.ends_at).date)}`;
  const what = view === "today" ? "the day" : view === "week" ? "the week" : "the stage";
  const closesLabel = finished ? null : `${view === "today" ? "The market" : title} closes ${view === "today" ? "" : ends.toLocaleDateString([], { weekday: "long" }) + " "}at ${ends.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  const winners = weeks.filter((w) => w.rank === 1).map((w) => {
    const p = m.players.find((x) => x.id === w.player_id);
    return { week: w.week, color: p?.color ?? w.players?.color, ticker: p?.ticker ?? w.players?.display_name };
  });
  const played = stages.filter((s) => s.status !== "upcoming");
  const line = (mm) => notYet ? `The market opens at <b>${starts.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</b> your time`
    : finished && mm.ranked[0] && mm.players.length > 1 ? `${tick(mm.ranked[0])} ${view === "today" ? (isToday ? "won the day" : "won " + dayName) : "won " + what} with <b>${signed(mm.ranked[0].now)}</b>` : headline(mm);

  body.innerHTML = `
    ${view === "stage" && played.length > 1 ? `<div class="seg sub">${played.map((s) => `<button data-st="${s.id}" aria-pressed="${s.id === stage.id}">Stage ${s.number}</button>`).join("")}</div>` : ""}
    ${tape(tapeItems(m, closesLabel))}
    <section class="exhero">
      <div class="exh-top">
        <div><h2>${title}</h2><span>${span}</span></div>
        <div class="exh-cd"><span>${notYet ? "Opens in" : finished ? "Final" : "Closes in"}</span><b data-cd>${finished && !notYet ? "Closed" : ""}</b></div>
      </div>
      <p class="exh-line" data-line>${line(m)}</p>
      <div class="race-wrap"><div class="race-read" aria-live="polite"></div><div class="race-chart"></div></div>
      <p class="exh-hint">Drag across the chart to replay ${what}</p>
      ${notYet ? "" : `<button class="exh-big" type="button" data-big-race><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>See it in detail</button>`}
    </section>
    <section class="xboard wlist ${view === "stage" ? "stagev" : ""}">${board(m, state.home?.clock?.is_open, view === "stage")}</section>
    ${invite(m.players.length)}`;

  drawRace(body.querySelector(".race-chart"), m, { winners });
  body.querySelector("[data-big-race]")?.addEventListener("click", () => { navigator.vibrate?.(4); bigRace(m, { title, get: () => m }); });
  const scopeLabel = view === "today" ? (isToday ? "Today" : dayName) : view === "week" ? `Week ${week} so far` : `Stage ${stage.number}`;
  body.querySelector(".xboard").addEventListener("click", (e) => {
    const b = e.target.closest("[data-brk]");
    if (b) { const p = m.players.find((x) => String(x.id) === b.dataset.brk); if (p) breakdown(p, scopeLabel); return; }
    // anywhere else on a player's row opens their own stock page
    const row = e.target.closest(".wl[data-id]"); if (!row) return;
    const p = m.players.find((x) => String(x.id) === row.dataset.id); if (p?.ticker) { navigator.vibrate?.(4); location.hash = `#/player/${p.ticker}`; }
  });
  body.querySelectorAll(".wl-val b[data-v]").forEach((b) => { const v = Number(b.dataset.v); if (!reduceMotion()) countUp(b, v, signed, 1000); });
  body.querySelectorAll("[data-st]").forEach((b) => b.onclick = () => ladderScreen(root, { view: "stage", stage: b.dataset.st }));
  body.querySelector("[data-invite]")?.addEventListener("click", inviteSheet);
  if (notYet) countdown(body.querySelector("[data-cd]"), starts.getTime());
  else if (!finished) {
    const hero = body.querySelector(".exhero");
    countdown(body.querySelector("[data-cd]"), ends.getTime(), (s) => hero.classList.toggle("photo", view !== "stage" && s > 0 && s <= (view === "today" ? 900 : 3600)));
  }
  // the live dot: when the figures were last refreshed
  const dot = root.querySelector("[data-livedot]");
  const stamp = () => { dot.hidden = false; dot.classList.toggle("on", !!(state.clock?.is_open ?? state.home?.clock?.is_open)); dot.textContent = `${dot.classList.contains("on") ? "Live" : "Updated"} · ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`; };
  stamp();
  // redraw on rotation or resize
  let rw = body.querySelector(".race-chart").clientWidth;
  const ro = new ResizeObserver(() => { const c = body.querySelector(".race-chart"); if (!c) return ro.disconnect(); if (Math.abs(c.clientWidth - rw) > 8) { rw = c.clientWidth; drawRace(c, m, { winners, quiet: true }); } });
  ro.observe(body.querySelector(".race-chart"));

  // live minute: lines extend, values tick, rows slide to their new places
  if (!finished || notYet) state.onLive = async () => {
    if (!document.body.contains(body)) return;
    const r = await fetchRace().catch(() => null); if (!r || !r.players) return;
    const old = m; m = model(r);
    drawRace(body.querySelector(".race-chart"), m, { winners, quiet: true });
    body.querySelector("[data-line]").innerHTML = line(m);
    const boardEl = body.querySelector(".xboard");
    const before = new Map([...boardEl.querySelectorAll(".wl[data-id]")].map((el) => [el.dataset.id, el.getBoundingClientRect().top]));
    boardEl.innerHTML = board(m, state.clock?.is_open ?? state.home?.clock?.is_open, view === "stage");
    boardEl.classList.add("ticking");
    for (const el of boardEl.querySelectorAll(".wl[data-id]")) {
      const p = m.players.find((x) => String(x.id) === el.dataset.id), was = old.players.find((x) => String(x.id) === el.dataset.id);
      const b = el.querySelector(".wl-val b[data-v]");
      if (b && was) liveChange(b, was.now, p.now, signed);
      const top = before.get(el.dataset.id);
      if (top != null && !reduceMotion()) {
        const dy = top - el.getBoundingClientRect().top;
        if (Math.abs(dy) > 2) {
          el.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" });
          el.classList.add("moved"); setTimeout(() => el.classList.remove("moved"), 1600);
        }
      }
    }
    stamp();
  };
}

/** Tap a player's total: the same number split into stocks and crypto, and how they've been playing.
    What they hold is never shown. */
function breakdown(p, label) {
  const sp = p.split ?? { stocks: p.now, crypto: 0 }, st = p.stats;
  const tot = Math.abs(sp.stocks) + Math.abs(sp.crypto) || 1;
  const part = (k, name, v) => `<div class="bk-part ${k}">
      <div class="bk-ph"><span class="bk-dot"></span>${name}<b class="${tone(v)}">${signed(v)}</b></div>
      <div class="bk-track"><i style="--w:${Math.max(2, (Math.abs(v) / tot) * 100)}%"></i></div></div>`;
  const metric = (k, v, sub = "") => `<div class="bk-m"><span>${k}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  sheet((el, close) => {
    el.classList.add("bk-sheet");
    el.innerHTML = `<div class="grab"></div>
      <div class="bk-head" style="--pc:${esc(p.color)}">
        <span class="tk">${esc(p.ticker)}</span>
        <div><b>${p.me ? "You" : esc(p.name)}</b><small>${esc(label)}</small></div>
      </div>
      <div class="bk-total ${tone(p.now)}">${signed(p.now)}</div>
      <div class="bk-split">${part("s", "Stocks", sp.stocks)}${part("c", "Crypto", sp.crypto)}</div>
      ${st ? `<h3 class="bk-h">How ${p.me ? "you're" : "they're"} playing</h3>
      <div class="bk-grid">
        ${metric("Trades", st.trades)}
        ${metric("Sold at a gain", st.sells ? `${Math.round((st.wins / st.sells) * 100)}%` : "–", st.sells ? `${st.wins} of ${st.sells} sells` : "No sells yet")}
        ${metric("Best day", st.best_day != null ? signed(st.best_day) : "–")}
        ${metric("Best single trade", st.best_trade != null ? signed(st.best_trade) : "–", st.best_trade == null ? "Nothing sold yet" : "")}
        ${(st.daily ?? []).length ? `<div class="bk-m bk-wide"><span>Days in the green <em>${st.green_days} of ${st.daily.length}</em></span>
          <div class="bk-days">${st.daily.slice(-7).map(([d, v]) => `<i class="${v > 0.004 ? "up" : v < -0.004 ? "down" : ""}" title="${esc(d)}"><b>${esc(d.slice(0, 1))}</b></i>`).join("")}</div></div>` : ""}
        <div class="bk-m bk-mix"><span>Money in</span>
          <div class="bk-mixbar" aria-hidden="true"><i class="s" style="--w:${st.mix.stocks}%"></i><i class="c" style="--w:${st.mix.crypto}%"></i><i class="k" style="--w:${st.mix.cash}%"></i></div>
          <small>Stocks ${st.mix.stocks}% · Crypto ${st.mix.crypto}% · Cash ${st.mix.cash}%</small></div>
      </div>` : ""}
      <button class="btn alt block" data-close>Done</button>`;
    el.querySelector("[data-close]").onclick = close;
  });
}

const PTS = [10, 7, 5, 3, 1];
const ptsFor = (rank, weight = 1) => PTS[Math.min(rank, 5) - 1] * Number(weight || 1);
const ordinalOf = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");
const addDay = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

async function seasonView(body, stages, invite) {
  const last = stages.at(-1);
  const [table, results, roster, live, closeDays] = await Promise.all([
    db.seasonTable(), db.stageResults().catch(() => []), db.players().catch(() => []), db.ladder().catch(() => []),
    last ? db.marketDays(addDay(last.ends_on, -6), last.ends_on).catch(() => []) : [],
  ]);
  const season = stages[0]?.seasons;
  const tk = (id) => roster.find((p) => p.id === id)?.ticker ?? "";
  const active = stages.find((s) => s.status === "active");
  const remaining = stages.filter((s) => s.status !== "finished");
  const todayNY = ny(Date.now()).date;
  // the season ends at the close of the last stage's last trading day
  const endsAt = closeDays.length ? new Date(closeDays.at(-1).close_at)
    : last ? new Date(`${last.ends_on}T21:00:00Z`) : null;

  // "if the current stage ended now": live stage ranking turned into points
  const liveRank = [...live].sort((a, b) => Number(b.earnings) - Number(a.earnings));
  const projected = new Map(liveRank.map((r, i) => [r.player_id, active ? ptsFor(i + 1, active.points_weight) : 0]));
  const stillToPlay = remaining.reduce((t, s) => t + ptsFor(1, s.points_weight), 0);   // the most a player can still win
  const rows = table.map((r) => ({ ...r, points: Number(r.points), proj: projected.get(r.player_id) ?? 0 }))
    .sort((a, b) => b.points - a.points || b.proj - a.proj || Number(b.earnings) - Number(a.earnings));
  const top = rows[0]?.points ?? 0;
  const anyDone = results.length > 0;
  const scale = Math.max(10, ...rows.map((r) => r.points + r.proj));
  const STAGE_TONE = ["#8a7dff", "#20c997", "#f0b232", "#e15fd0"];

  const track = stages.map((s, i) => {
    const n = bizDays(s.starts_on, s.ends_on) + 1;
    const p = s.status === "finished" ? 100 : s.status === "active" ? Math.min(100, Math.max(4, (bizDays(s.starts_on, todayNY) / n) * 100)) : 0;
    const win = results.find((r) => r.stage_id === s.id && Number(r.rank) === 1);
    const wp = win && rows.find((t) => t.player_id === win.player_id);
    const sub = wp ? `<b class="tk" style="--pc:${esc(wp.color)}">${esc(tk(wp.player_id))}</b>&nbsp;won`
      : s.status === "active" ? "Racing now" : `Starts ${dateShort(s.starts_on)}`;
    return `<div class="st2 ${s.status}" style="--sc:${STAGE_TONE[i % 4]}"><div class="st2-bar"><i style="width:${p}%"></i></div>
      <b>Stage ${s.number}</b><span>${sub}</span></div>`;
  }).join("");

  const placeChips = (r) => stages.map((s, i) => {
    const x = results.find((z) => z.stage_id === s.id && z.player_id === r.player_id);
    if (x) return `<span class="pc done" style="--sc:${STAGE_TONE[i % 4]}">S${s.number} ${ordinalOf(Number(x.rank))}<b>+${Number(x.points)}</b></span>`;
    if (s.status === "active") return `<span class="pc now" style="--sc:${STAGE_TONE[i % 4]}">S${s.number} now<b>+${r.proj}</b></span>`;
    return `<span class="pc next">S${s.number}</span>`;
  }).join("");

  const board = rows.map((r, i) => {
    const rank = i + 1, maxPossible = r.points + stillToPlay;
    const inIt = maxPossible >= top;
    const segs = stages.map((s, k) => {
      const x = results.find((z) => z.stage_id === s.id && z.player_id === r.player_id);
      return x ? `<i style="width:${Number(x.points) / scale * 100}%;--sc:${STAGE_TONE[k % 4]}"></i>` : "";
    }).join("");
    return `<div class="sx ${r.is_me ? "me" : ""} ${rank === 1 && anyDone ? "lead" : ""}" style="--pc:${esc(r.color)};--i:${i}">
      ${anyDone ? rankCard(rank, "sm") : `<span class="rc plain sm">${rank}</span>`}
      <div class="sx-id"><div class="wl-line"><span class="xtick">${esc(tk(r.player_id))}</span><span class="xname">${r.is_me ? "You" : esc(r.display_name)}</span></div>
        <div class="sx-bar" aria-hidden="true">${segs}${r.proj ? `<i class="proj" style="width:${r.proj / scale * 100}%"></i>` : ""}</div>
        <div class="sx-chips">${placeChips(r)}</div></div>
      <div class="sx-val"><b>${r.points}</b><span>points</span>${!inIt ? `<em class="out">Out of reach</em>` : ""}</div>
    </div>`;
  }).join("");

  const champ = anyDone ? rows[0] : null;
  body.innerHTML = `
    <section class="exhero season2">
      <div class="exh-top">
        <div><h2>${esc(season?.name ?? "Season")}</h2><span>${season ? `${dateShort(season.starts_on)} to ${dateShort(season.ends_on)}` : ""}</span></div>
        ${endsAt ? `<div class="sz-cd"><b data-days>–</b><span data-days-l>days left</span></div>` : ""}
      </div>
      <div class="champ ${champ ? "" : "empty"}">
        ${champ ? `<span class="champ-badge" style="--pc:${esc(champ.color)}">${esc(tk(champ.player_id))}</span>
          <div><span class="champ-l">Season leader</span><b>${champ.is_me ? "You" : esc(champ.display_name)}</b></div>
          <div class="champ-pts"><b>${champ.points}</b><span>points</span></div>`
        : `<div class="champ-seat" aria-hidden="true"></div><div><span class="champ-l">Season leader</span><b>To be decided</b><span class="champ-s">The first stage result decides it</span></div>`}
      </div>
      <div class="stages2">${track}</div>
      ${endsAt ? `<p class="sz-end">The season ends ${endsAt.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })} at ${endsAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. ${stillToPlay} points still to play for.</p>` : ""}
    </section>
    <div class="pts-key" aria-label="Points for each stage finish">${PTS.map((p, i) => `<span><i>${ordinalOf(i + 1)}${i === 4 ? "+" : ""}</i><b>${p}</b></span>`).join("")}</div>
    <section class="xboard sxboard">
      <div class="sx-head"><span>Title race</span>${active ? `<span><i class="proj-key"></i>If Stage ${active.number} ended now</span>` : ""}</div>
      ${board}
    </section>
    ${invite(table.length)}`;
  body.querySelector("[data-invite]")?.addEventListener("click", inviteSheet);

  if (endsAt) {
    const d = body.querySelector("[data-days]"), l = body.querySelector("[data-days-l]");
    const tickDays = () => {
      if (!document.body.contains(d)) return clearTimers();
      const ms = endsAt - Date.now();
      if (ms <= 0) { d.textContent = "Ended"; l.textContent = ""; return; }
      const days = Math.floor(ms / 86400e3), hrs = Math.floor((ms % 86400e3) / 3600e3);
      d.textContent = days >= 2 ? days : days === 1 ? `1d ${hrs}h` : `${hrs}h`;
      l.textContent = days >= 2 ? "days left" : "left";
    };
    tickDays(); timers.push(setInterval(tickDays, 60000));
  }
}
