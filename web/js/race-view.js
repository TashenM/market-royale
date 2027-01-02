// The race chart, full screen: zoom into a week or a day, pinch for anything in between, drag to read it.
import { esc, signed, tone } from "./fmt.js";
import { icon, holdSelection } from "./ui.js";

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const nice = (range, n) => { const raw = range / n, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= raw); };

/** m: the race model. get(): the newest model, so it stays live while open. */
export function bigRace(m0, { title, get }) {
  let m = m0, hidden = new Set(), scrub = null;
  const end = () => (m.live ? Math.min(m.days, Math.max(m.nowX, m.dayMode ? 0.05 : 0.4)) : m.days), weeks = m.days > 5;
  const all = () => [0, end()], per = weeks ? 5 : 1;
  const parts = m.dayMode ? [] : Array.from({ length: Math.ceil(end() / per - 1e-9) }, (_, i) => ({ k: i, label: weeks ? `Week ${i + 1}` : DAY[i], v: () => [i * per, Math.min(end(), (i + 1) * per)] }));
  let v = all(), chosen = "all", anim = 0;

  const el = document.createElement("div"); el.className = "br"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", `${title} race, full screen`);
  el.innerHTML = `<header><div><h2>${esc(title)}</h2><p data-when></p></div><button class="br-x" aria-label="Close">${icon.close ?? "✕"}</button></header>
    ${parts.length > 1 ? `<div class="br-chips">${[{ k: "all", label: weeks ? "Whole stage" : "Whole week" }, ...parts].map((p) => `<button data-p="${p.k}" aria-pressed="${p.k === "all"}">${p.label}</button>`).join("")}</div>` : ""}
    <div class="br-main"><div class="br-plot"><svg></svg></div><div class="br-rows"></div></div>`;
  document.body.append(el); document.body.style.overflow = "hidden"; requestAnimationFrame(() => el.classList.add("on"));
  const svg = el.querySelector("svg"), plot = el.querySelector(".br-plot"), rows = el.querySelector(".br-rows");
  const at = (p, x) => { const a = p.pts; let lo = 0, hi = a.length - 1; if (x >= a[hi][0]) return a[hi][1]; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (a[k][0] <= x) lo = k; else hi = k; } return a[lo][1]; };
  const when = (x) => {
    if (m.dayMode) return new Date(m.t0 + x * (m.t1 - m.t0)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const d = Math.min(m.days - 1, Math.floor(x)); return `${weeks ? `Week ${Math.floor(d / 5) + 1}, ` : ""}${DAY[d % 5]}`;
  };
  const L = 12, R = 14, T = 14, B = 26; let geo = null;

  const draw = () => {
    const W = plot.clientWidth, H = plot.clientHeight; if (!W || !H) return;
    const [a, b] = v, on = m.players.filter((p) => !hidden.has(p.id)), X = (x) => L + ((x - a) / (b - a)) * (W - L - R);
    // up and down, the scale fits only what's in view: that's what makes the detail show
    let lo = Infinity, hi = -Infinity;
    for (const p of on) for (const y of [at(p, a), at(p, b), ...p.pts.filter(([x]) => x >= a && x <= b).map((q) => q[1])]) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (!on.length) { lo = -5; hi = 5; }
    if (hi - lo < 4) { const c = (hi + lo) / 2; lo = c - 2; hi = c + 2; }
    const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    const Y = (y) => T + (1 - (y - lo) / (hi - lo)) * (H - T - B), st = nice(hi - lo, Math.max(4, Math.round(H / 72)));
    geo = { X, W };
    let g = "";
    for (let y = Math.ceil(lo / st) * st; y <= hi; y += st) { const z = Math.abs(y) < st / 1e3; g += `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" class="${z ? "z" : "g"}"/><text x="${L}" y="${Y(y) - 5}">${z ? "$0" : `${y < 0 ? "−" : "+"}$${Math.abs(+y.toFixed(2))}`}</text>`; }
    if (m.dayMode) { const hr = 3600e3; for (let t = Math.ceil((m.t0 + a * (m.t1 - m.t0)) / hr) * hr; t <= m.t0 + b * (m.t1 - m.t0); t += hr) { const x = X((t - m.t0) / (m.t1 - m.t0)); g += `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - B}" class="g"/>${x > 24 && x < W - 24 ? `<text x="${x}" y="${H - 8}" text-anchor="middle">${new Date(t).toLocaleTimeString([], { hour: "numeric" })}</text>` : ""}`; } }
    else for (let d = Math.floor(a); d < b; d++) {
      const x = X(d), mid = X(d + 0.5), wide = (W - L - R) / (b - a);
      if (x >= L - 1) g += `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - B}" class="${weeks && d % 5 === 0 ? "w" : "g"}"/>`;
      if (wide > 34 && mid > 16 && mid < W - 16) g += `<text x="${mid}" y="${H - 8}" text-anchor="middle">${DAY[d % 5]}</text>`;
      else if (wide <= 34 && weeks && d % 5 === 0) { const c = X(Math.min(b, d + 5) / 2 + d / 2); if (c > 30 && c < W - 30) g += `<text x="${c}" y="${H - 8}" text-anchor="middle">Week ${d / 5 + 1}</text>`; }
    }
    const order = [...on].sort((p, q) => (p.me ? 1 : 0) - (q.me ? 1 : 0) || q.rank - p.rank);
    const path = (p) => { const k = p.pts.filter(([x]) => x > a && x < b); return [[a, at(p, a)], ...k, [Math.min(b, p.pts.at(-1)[0]), at(p, b)]].map(([x, y], i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join(""); };
    for (const p of order) { const d = path(p); g += `<path d="${d}" stroke="${esc(p.color)}" class="gl"/><path d="${d}" stroke="${esc(p.color)}" class="ln ${p.me ? "me" : ""}"/>`; }
    const x = scrub ?? b;
    if (scrub != null) g += `<line x1="${X(x)}" x2="${X(x)}" y1="4" y2="${H - B}" class="cu"/>`;
    for (const p of order) g += `<circle cx="${X(Math.min(x, p.pts.at(-1)[0]))}" cy="${Y(at(p, x))}" r="${scrub != null ? 5 : 5.5}" fill="${esc(p.color)}" class="dt"/>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.innerHTML = g;
    const full = chosen === "all";
    el.querySelector("[data-when]").textContent = scrub != null ? when(x) : full ? "Drag to read it, pinch to zoom" : m.dayMode ? `${when(a)} to ${when(b)}` : b - a <= 1.01 ? when(a) : `${when(a)} to ${when(b - 0.01)}`;
    const ranked = m.players.map((p) => ({ p, now: at(p, x), by: at(p, x) - at(p, a) })).sort((p, q) => q.now - p.now);
    rows.innerHTML = ranked.map(({ p, now, by }, i) => `<button data-id="${esc(p.id)}" aria-pressed="${!hidden.has(p.id)}" style="--pc:${esc(p.color)}"><i>${i + 1}</i><span class="tk">${esc(p.ticker)}</span>
      ${a > 0.001 ? `<small class="${tone(by)}">${signed(by)} in view</small>` : `<small></small>`}<b class="${tone(now)}">${signed(now)}</b></button>`).join("");
  };
  const go = (to) => {
    cancelAnimationFrame(anim); const from = v, t0 = performance.now(), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const f = (t) => { const k = calm ? 1 : Math.min(1, (t - t0) / 320), e = 1 - (1 - k) ** 3; v = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]; draw(); if (k < 1) anim = requestAnimationFrame(f); }; f(t0);
  };
  const mark = (k) => { chosen = k; el.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.p === String(k))); };
  el.querySelectorAll("[data-p]").forEach((b) => b.onclick = () => { navigator.vibrate?.(4); const k = b.dataset.p; mark(k); go(k === "all" ? all() : parts[Number(k)].v()); });
  rows.onclick = (e) => { const b = e.target.closest("[data-id]"); if (!b) return; const id = m.players.find((p) => String(p.id) === b.dataset.id).id; hidden.has(id) ? hidden.delete(id) : hidden.size < m.players.length - 1 && hidden.add(id); draw(); };

  // one finger reads, two fingers zoom and slide
  const pts = new Map(); let pinch = null;
  const least = () => Math.min(end(), m.dayMode ? 0.08 : weeks ? 0.5 : 0.25);
  const fit = (a, b) => { const e = end(); let w = Math.min(e, Math.max(least(), b - a)); a = Math.max(0, Math.min(e - w, a)); return [a, a + w]; };
  const X2 = (px) => v[0] + ((px - L) / (geo.W - L - R)) * (v[1] - v[0]);
  const read = (e) => { scrub = Math.max(v[0], Math.min(v[1], X2(e.clientX - plot.getBoundingClientRect().left))); draw(); };
  plot.onpointerdown = (e) => {
    holdSelection(); plot.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, e.clientX);
    if (pts.size === 2) { cancelAnimationFrame(anim); scrub = null; const [p, q] = [...pts.values()], r = plot.getBoundingClientRect().left; pinch = { a: X2(Math.min(p, q) - r), b: X2(Math.max(p, q) - r) }; }
    else if (pts.size === 1) read(e);
  };
  plot.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e.clientX);
    if (pinch && pts.size === 2) {   // the two spots you grabbed stay under your fingers
      const r = plot.getBoundingClientRect().left, [p, q] = [...pts.values()].map((x) => (x - r - L) / (geo.W - L - R)).sort((x, y) => x - y), span = Math.max(0.08, q - p), w = (pinch.b - pinch.a) / span;
      v = fit(pinch.a - p * w, pinch.a - p * w + w); mark(v[1] - v[0] >= end() - 1e-6 ? "all" : ""); draw();
    } else if (!pinch) read(e);
  };
  const up = (e) => { pts.delete(e.pointerId); if (!pts.size) { pinch = null; scrub = null; draw(); } };
  plot.onpointerup = plot.onpointercancel = up;
  plot.onwheel = (e) => { e.preventDefault(); const c = X2(e.clientX - plot.getBoundingClientRect().left), k = Math.exp(e.deltaY * 0.0016); v = fit(c - (c - v[0]) * k, c + (v[1] - c) * k); mark(v[1] - v[0] >= end() - 1e-6 ? "all" : ""); draw(); };

  const ro = new ResizeObserver(draw); ro.observe(plot);
  const live = setInterval(() => { const n = get?.(); if (n && n !== m && !pts.size) { const was = end(); m = n; if (Math.abs(v[1] - was) < 1e-6) v = [v[0], end()]; draw(); } }, 1500);
  const close = () => { clearInterval(live); ro.disconnect(); document.removeEventListener("keydown", key); window.removeEventListener("hashchange", close); document.body.style.overflow = ""; el.classList.remove("on"); setTimeout(() => el.remove(), 220); };
  const key = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", key); window.addEventListener("hashchange", close); el.querySelector(".br-x").onclick = close; el.querySelector(".br-x").focus({ preventScroll: true });
}
