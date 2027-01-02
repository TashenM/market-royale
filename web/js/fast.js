// Screens open at once from what was last loaded, then refresh themselves a moment later.
// Only for looking: anything that moves money clears what's kept, and the buy and sell screens never use it.
const KEEP = 15 * 60e3;   // older than this is loaded fresh, not shown
const READS = ["home", "race", "raceDay", "ladder", "players", "stages", "weekResults", "stageResults", "seasonTable", "prices", "marketDays", "feed", "days", "activity", "awards", "profile"];
const WRITES = ["buy", "sell", "cancel", "protect", "react", "saveProfile", "saveGuide", "watch", "signIn", "signOut", "join"];

const DISK = "mr-kept", SAVE = ["home", "race", "raceDay", "ladder", "players", "stages", "marketDays", "prices"], OLD = 12 * 3600e3;
const who = () => { try { return JSON.parse(localStorage.getItem("mr-auth"))?.user?.id ?? null; } catch { return null; } };
// what the last visit ended with, so opening the app shows your figures at once; they're refreshed straight after
function fromDisk() {
  try {
    const d = JSON.parse(localStorage.getItem(DISK));
    return d && d.who && d.who === who() ? d.items.filter(([, v]) => Date.now() - v.at < OLD).map(([k, v]) => [k, { ...v, old: true }]) : [];
  } catch { return []; }
}
let saving = 0;
function toDisk() {
  clearTimeout(saving);
  saving = setTimeout(() => {
    try {
      const id = who(), items = [...kept].filter(([k]) => SAVE.includes(k.slice(0, k.indexOf("[")))).slice(-24), text = JSON.stringify({ who: id, items });
      if (id && text.length < 1.5e6) localStorage.setItem(DISK, text);
    } catch { /* full or private */ }
  }, 800);
}
/** Nothing stays on the phone after a sign-out. */
export const wipe = () => { clearTimeout(saving); try { localStorage.removeItem(DISK); } catch { /* private */ } };

const kept = new Map(fromDisk()), going = new Map();
let gen = 0, quickly = 0, served = [], oldest = null;
const forget = () => { gen++; kept.clear(); going.clear(); wipe(); };
const copy = (x) => (x && typeof x === "object" ? structuredClone(x) : x);

export function faster(db) {
  const out = Object.create(db);
  const also = (name, load) => {
    out[name] = async (...args) => {
      const key = name + JSON.stringify(args), hit = kept.get(key);
      if (quickly && hit && Date.now() - hit.at < (hit.old ? OLD : KEEP)) {
        served.push(() => out[name](...args));
        if (hit.old) oldest = Math.min(oldest ?? Infinity, hit.at);
        const c = copy(hit.data); if (name === "home" && c) c.stale = true;   // fine to look at, never to trade on
        return c;
      }
      if (going.has(key)) return copy(await going.get(key));   // the same thing is already on its way
      const g = gen, p = load(...args);
      going.set(key, p);
      try {
        const data = await p;
        if (g === gen) { kept.set(key, { at: Date.now(), data: copy(data) }); toDisk(); }
        return data;
      } finally { if (going.get(key) === p) going.delete(key); }
    };
  };
  for (const name of READS) if (typeof db[name] === "function") also(name, (...args) => db[name](...args));
  out.also = also;
  for (const name of WRITES) {
    if (typeof db[name] !== "function") continue;
    out[name] = async (...args) => { try { return await db[name](...args); } finally { forget(); } };
  }
  return out;
}

/** Draws a screen from what's kept. If anything was, `refresh` then brings it up to date in the background
    (it returns false if this screen can't refresh itself). */
export async function quick(draw, refresh, onOld) {
  const n = served.length; quickly++; oldest = null;
  try { await draw(); } finally { quickly--; }
  const used = served.slice(n);
  if (!quickly) served = [];
  if (!used.length) return;
  const from = oldest, over = from ? onOld?.(from) : null;
  Promise.resolve().then(refresh).then((r) => { over?.(true); return r; }, () => { over?.(false); return null; }).then((r) => {
    if (r === false) for (const again of used) again().catch(() => {});   // at least right for next time
  });
}

/** Loads what the other tabs open with, one at a time, so the first tap on them is instant too. */
let warmed = 0;
export async function warm(jobs) {
  if (Date.now() - warmed < KEEP) return;
  warmed = Date.now();
  for (const job of jobs) { if (document.hidden) { warmed = 0; return; } await Promise.resolve().then(job).catch(() => {}); }
}
