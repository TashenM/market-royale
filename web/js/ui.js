// Small UI building blocks: icons, toast, bottom sheet, line chart.
import { money, time } from "./fmt.js";

const P = (d, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const icon = {
  home: P('<path d="M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1H15v-6h-6v6H4.5a1 1 0 0 1-1-1z"/>'),
  ladder: P('<path d="M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10"/>'),
  trade: P('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  activity: P('<path d="M4 6h16M4 12h10M4 18h13"/>'),
  back: P('<path d="M15 5l-7 7 7 7"/>'),
  chev: P('<path d="m9 5 7 7-7 7"/>'),
  search: P('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 'stroke-width="2.6"'),
  clock: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', 'stroke-width="2.4"'),
  del: P('<path d="M20 6H9l-6 6 6 6h11a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1zM12 9.5l5 5M17 9.5l-5 5"/>', 'stroke-width="1.8"'),
};

let toastEl, toastT;
export function toast(text) {
  if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.append(toastEl); }
  toastEl.textContent = text;
  requestAnimationFrame(() => toastEl.classList.add("on"));
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove("on"), 2600);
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
  el.addEventListener("touchstart", (e) => { if (el.scrollTop <= 0) y0 = e.touches[0].clientY; }, { passive: true });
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
        <stop offset="0" stop-color="${color}" stop-opacity=".16"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${base != null ? `<line x1="0" x2="${W}" y1="${y(base)}" y2="${y(base)}" stroke="var(--ink-3)" stroke-width="1" stroke-dasharray="2 4"/>` : ""}
      <path d="${area}" fill="url(#${id})"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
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
  host.onpointerdown = (e) => { host.setPointerCapture(e.pointerId); at(e.clientX); };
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
