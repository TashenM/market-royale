// Formatting helpers. Money is US dollars; times show in the player's own time zone.
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export const money = (n) => (n == null || isNaN(n) ? "—" : usd.format(Number(n)).replace("-", "−"));
// a price: under $1 it keeps 4 decimals, and a 5th when that matters (Dogecoin is about $0.05)
export const pxMoney = (n) => (n != null && Number(n) > 0 && Number(n) < 1 ? "$" + (Number(n) < 0.1 ? Number(n).toFixed(5).replace(/0$/, "") : Number(n).toFixed(4)) : money(n));
export const roundPx = (n) => (n < 1 ? Math.round(n * 1e4) / 1e4 : Math.round(n * 100) / 100);
export const money0 = (n) => usd0.format(Math.round(Number(n) || 0));
export const signed = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) < 0.005) return usd.format(0);
  return (v > 0 ? "+" : "−") + usd.format(Math.abs(v));
};
export const pct = (n) => {
  const v = Number(n) || 0;
  return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%";
};
export const tone = (n) => (Number(n) > 0.004 ? "up" : Number(n) < -0.004 ? "down" : "flat");
export const shares = (q) => {
  const v = Number(q) || 0;
  const s = v >= 100 ? v.toFixed(2) : v >= 1 ? v.toFixed(4) : v.toFixed(6);
  return s.replace(/\.?0+$/, "") || "0";
};
export const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
export const suffix = (n) => ordinal(n).replace(String(n), "");

export const time = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(" ", " ").toLowerCase();
export const day = (iso) => {
  const d = new Date(iso), now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
};
export const dateShort = (iso) => new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString([], { day: "numeric", month: "short" });

/** "Opens 4:30 pm" / "Opens Monday at 4:30 pm" in the player's time zone. */
export function whenOpens(iso) {
  if (!iso) return "";
  const d = new Date(iso), now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  if (sameDay) return `at ${time(iso)}`;
  if (d.toDateString() === tomorrow.toDateString()) return `tomorrow at ${time(iso)}`;
  return `${d.toLocaleDateString([], { weekday: "long" })} at ${time(iso)}`;
}

export const initials = (name = "") =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
