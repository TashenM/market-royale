// Small UI building blocks: icons, toast, bottom sheet, line chart.
import { money, time } from "./fmt.js";

const P = (d, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const icon = {
  home: P('<path d="M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1H15v-6h-6v6H4.5a1 1 0 0 1-1-1z"/>'),
  ladder: P('<path d="M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10"/>'),
  trade: P('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  activity: P('<path d="M4 6h16M4 12h10M4 18h13"/>'),
  you: P('<circle cx="12" cy="8.2" r="4"/><path d="M4.5 20.5c.8-3.9 3.7-6 7.5-6s6.7 2.1 7.5 6"/>'),
  back: P('<path d="M15 5l-7 7 7 7"/>'),
  chev: P('<path d="m9 5 7 7-7 7"/>'),
  search: P('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 'stroke-width="2.6"'),
  clock: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', 'stroke-width="2.4"'),
  lock: P('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>', 'stroke-width="2.4"'),
  del: P('<path d="M20 6H9l-6 6 6 6h11a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1zM12 9.5l5 5M17 9.5l-5 5"/>', 'stroke-width="1.8"'),
};

/** Lets a message at the top be flicked up (or tapped) away. */
export function flickAway(el, hide) {
  let y0 = null, dy = 0;
  const end = () => { if (y0 == null) return; y0 = null; el.classList.remove("held"); el.style.removeProperty("--dy"); if (dy < -14 || Math.abs(dy) < 4) hide(); };
  el.addEventListener("pointerdown", (e) => { y0 = e.clientY; dy = 0; el.classList.add("held"); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  el.addEventListener("pointermove", (e) => { if (y0 == null) return; dy = e.clientY - y0; el.style.setProperty("--dy", `${Math.min(6, dy)}px`); });
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", () => { dy = -99; end(); });
}

let toastEl, toastT;
const toastOff = () => { clearTimeout(toastT); toastEl?.classList.remove("on"); };
export function toast(text) {
  if (!toastEl) {
    toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.append(toastEl);
    flickAway(toastEl, toastOff);
    // a phone stops its timers in the background, so a message could still be there on the way back
    document.addEventListener("visibilitychange", () => { if (document.hidden) toastOff(); });
  }
  toastEl.textContent = text;
  requestAnimationFrame(() => toastEl.classList.add("on"));
  clearTimeout(toastT);
  toastT = setTimeout(toastOff, text.length > 45 ? 4000 : 2600);
}

/** Opens a bottom sheet. render(el, close) fills it. Returns close(). */
export function sheet(render, { onClose } = {}) {
  const scrim = document.createElement("div"); scrim.className = "scrim";
  const el = document.createElement("div"); el.className = "sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  document.body.append(scrim, el);
  document.body.style.overflow = "hidden";
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    scrim.classList.remove("on"); el.classList.remove("on");
    document.body.style.overflow = "";
    setTimeout(() => { scrim.remove(); el.remove(); onClose?.(); }, 280);
  };
  scrim.onclick = close;
  document.addEventListener("keydown", function k(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", k); } });
  // drag down to dismiss
  let y0 = null;
  el.addEventListener("touchstart", (e) => { if (el.scrollTop <= 0 && !e.target.closest("[data-nodrag]")) y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchmove", (e) => { if (y0 == null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) el.style.transform = `translateY(${dy}px)`; }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; el.style.transform = "";
    if (dy > 110) close();
  });
  render(el, close);
  requestAnimationFrame(() => { scrim.classList.add("on"); el.classList.add("on"); });
  return close;
}

/**
 * Line chart with press-and-drag readout.
 * points: [[isoTime, value], ...]; base: reference value drawn as a dashed line.
 */
/** While a finger is dragging across a chart, nothing on the page can be selected (iPhones highlight text on a long press). */
export function holdSelection() {
  const root = document.documentElement;
  root.classList.add("scrubbing");
  const off = () => { root.classList.remove("scrubbing"); for (const k of ["pointerup", "pointercancel", "blur"]) window.removeEventListener(k, off, true); };
  for (const k of ["pointerup", "pointercancel", "blur"]) window.addEventListener(k, off, true);
}

export function chart(host, points, { base, color, onScrub, height = 220, money: isMoney = true } = {}) {
  host.innerHTML = "";
  if (!points?.length) { host.innerHTML = `<div class="empty" style="padding:80px 0;text-align:center">No chart data yet.</div>`; return; }
  const W = host.clientWidth || 360, H = height, padT = 26, padB = 10;
  const vals = points.map((p) => p[1]);
  let lo = Math.min(...vals, base ?? Infinity), hi = Math.max(...vals, base ?? -Infinity);
  if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  const x = (i) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * W);
  const y = (v) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const area = `${d}L${W},${H}L0,${H}Z`;
  const id = "g" + Math.random().toString(36).slice(2, 7);
  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Price chart">
      <defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${base != null ? `<line x1="0" x2="${W}" y1="${y(base)}" y2="${y(base)}" stroke="var(--ink-3)" stroke-width="1" stroke-dasharray="2 4"/>` : ""}
      <filter id="${id}f" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
      <path d="${area}" fill="url(#${id})"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="5" opacity=".35" filter="url(#${id}f)" vector-effect="non-scaling-stroke"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${x(points.length - 1)}" cy="${y(points[points.length - 1][1])}" r="4" fill="${color}"/>
      <line class="cur" x1="0" x2="0" y1="${padT - 6}" y2="${H}" stroke="var(--ink-3)" stroke-width="1" visibility="hidden"/>
      <circle class="dot" r="5" fill="${color}" stroke="var(--bg)" stroke-width="2.5" visibility="hidden"/>
    </svg><div class="tip hide"></div>`;
  const svg = host.querySelector("svg"), cur = svg.querySelector(".cur"), dot = svg.querySelector(".dot"), tip = host.querySelector(".tip");
  const at = (clientX) => {
    const r = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(points.length - 1, Math.round(((clientX - r.left) / r.width) * (points.length - 1))));
    const px = x(i);
    cur.setAttribute("x1", px); cur.setAttribute("x2", px); cur.setAttribute("visibility", "visible");
    dot.setAttribute("cx", px); dot.setAttribute("cy", y(points[i][1])); dot.setAttribute("visibility", "visible");
    tip.classList.remove("hide");
    tip.style.left = Math.max(46, Math.min(r.width - 46, (px / W) * r.width)) + "px";
    tip.textContent = new Date(points[i][0]).toLocaleString([], { day: "numeric", month: "short", hour: points.length > 30 ? "numeric" : undefined, minute: points.length > 30 ? "2-digit" : undefined });
    onScrub?.(points[i]);
  };
  const end = () => { cur.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); tip.classList.add("hide"); onScrub?.(null); };
  host.onpointerdown = (e) => { holdSelection(); host.setPointerCapture(e.pointerId); at(e.clientX); };
  host.onpointermove = (e) => { if (e.pressure > 0 || e.pointerType === "mouse" && e.buttons) at(e.clientX); };
  host.onpointerup = host.onpointercancel = end;
}

/** Tiny sparkline path for the home band. */
export function spark(points, w = 240, h = 90) {
  if (!points || points.length < 2) return "";
  const v = points.map((p) => p[1]); const lo = Math.min(...v), hi = Math.max(...v) || 1;
  const d = v.map((n, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * w).toFixed(1)},${(8 + (1 - (n - lo) / (hi - lo || 1)) * (h - 16)).toFixed(1)}`).join("");
  return `<svg class="curve" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Counts a number up into el using fmt, once. */
export function countUp(el, to, fmt, ms = 1100, from = 0) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 4);
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Small celebratory burst inside host. */
export function burst(host, colors = ["#3df0b0", "#f6c34e", "#8a4dff", "#5b8cff", "#ffffff"]) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const b = document.createElement("div"); b.className = "burst";
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 140;
    const el = document.createElement("i");
    el.style.cssText = `--c:${colors[i % colors.length]};--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r - 40}px;--r:${Math.random() * 540 - 270}deg;animation-delay:${Math.random() * 120}ms`;
    b.append(el);
  }
  host.append(b);
  setTimeout(() => b.remove(), 1500);
}

/** Slide-to-confirm control. Calls onConfirm when the knob reaches the end. */
export function slider(host, label, onConfirm) {
  host.classList.add("slide");
  host.innerHTML = `<div class="fillbar"></div><div class="label"><span>${label}</span></div>
    <button class="knob" aria-label="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button>`;
  const knob = host.querySelector(".knob"), fill = host.querySelector(".fillbar");
  let x0 = null, dx = 0, max = 0, done = false;
  const set = (v) => { knob.style.transform = `translateX(${v}px)`; fill.style.width = v + 30 + "px"; };
  knob.addEventListener("pointerdown", (e) => { if (done) return; x0 = e.clientX; max = host.clientWidth - knob.offsetWidth - 10; host.classList.add("drag"); knob.setPointerCapture(e.pointerId); });
  knob.addEventListener("pointermove", (e) => { if (x0 == null) return; dx = Math.max(0, Math.min(max, e.clientX - x0)); set(dx); });
  const end = () => {
    if (x0 == null) return; x0 = null; host.classList.remove("drag");
    if (dx >= max * 0.9) { done = true; set(max); navigator.vibrate?.(18); onConfirm(); } else { dx = 0; set(0); fill.style.width = "0"; }
  };
  knob.addEventListener("pointerup", end); knob.addEventListener("pointercancel", end);
  // keyboard and assistive tech: a press confirms
  knob.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !done) { e.preventDefault(); done = true; onConfirm(); } });
  return { reset() { done = false; dx = 0; set(0); fill.style.width = "0"; }, set label(t) { host.querySelector(".label span").textContent = t; knob.setAttribute("aria-label", t); } };
}

/** A stable, rich colour for a ticker symbol. */
const HUES = ["#5b5bff", "#8a4dff", "#ff5f82", "#ff8a3d", "#f2b632", "#20c997", "#1fa2ff", "#d14dd6", "#3d7bff", "#12b886", "#ff6b4a", "#7c5cff"];
export function symColor(sym = "") {
  let h = 0; for (const c of sym) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

/** Theme: "system" | "light" | "dark", remembered on this device. */
export function theme(set) {
  if (set) { try { localStorage.setItem("mr-theme", set); } catch {} }
  let t = "system"; try { t = localStorage.getItem("mr-theme") || "system"; } catch {}
  if (t === "system") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", t);
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#070a20" : "#f1f2fa");
  return t;
}

/* Stock logos: any .tile[data-sym] on the page gets its company logo once we know it.
   The letter tile stays underneath, so a missing or broken logo simply shows the letters. */
const LOGO_KEY = "mr.logos.v1";
let logoCache = {};
try { logoCache = JSON.parse(localStorage.getItem(LOGO_KEY) || "{}"); } catch { /* private mode */ }
const pending = new Set();
let timer = 0;

function paint(el) {
  const url = logoCache[el.dataset.sym];
  if (!url || el.dataset.logo) return;
  el.dataset.logo = "1";
  const img = new Image();
  img.alt = ""; img.decoding = "async"; img.referrerPolicy = "no-referrer";
  img.onload = () => el.classList.add("has-logo");
  img.onerror = () => { img.remove(); el.classList.remove("has-logo"); };
  img.src = url;
  el.append(img);
}

export function startLogos(getLogos) {
  const scan = (root) => {
    root.querySelectorAll?.(".tile[data-sym]").forEach((el) => {
      const sym = el.dataset.sym;
      if (sym in logoCache) paint(el); else pending.add(sym);
    });
    if (pending.size && !timer) timer = setTimeout(flush, 60);
  };
  async function flush() {
    const syms = [...pending]; pending.clear(); timer = 0;
    try {
      const rows = await getLogos(syms);
      for (const r of rows) if (r.logo_known) logoCache[r.symbol] = r.logo || "";
      try { localStorage.setItem(LOGO_KEY, JSON.stringify(logoCache)); } catch { /* full or private */ }
    } catch { return; }
    document.querySelectorAll(".tile[data-sym]").forEach(paint);
  }
  new MutationObserver((muts) => { for (const m of muts) m.addedNodes.forEach((n) => n.nodeType === 1 && scan(n)); })
    .observe(document.body, { childList: true, subtree: true });
  scan(document);
}

/** A live value changed: tick it to the new figure and flash green or red. */
export function liveChange(el, from, to, fmt) {
  if (!el) return;
  if (from == null || Math.abs(to - from) < 0.005) { el.textContent = fmt(to); return; }
  countUp(el, to, fmt, 700, from);
  el.classList.remove("flash-up", "flash-dn"); void el.offsetWidth;
  el.classList.add(to > from ? "flash-up" : "flash-dn");
}
