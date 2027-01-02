// Optional parts of the app, fetched once after sign-in.
import { early } from "./early.js";
import { db } from "./data.js";

let kit = null, going = null, part = null;
export const setKit = (k) => { kit = k; };
export const more = (me) => (!early(me) || !kit ? Promise.resolve(null) : going ??= (async () => {
  try {
    const r = await db.more();
    if (!r?.js) return null;
    globalThis.__kit = kit;
    const url = URL.createObjectURL(new Blob([r.js], { type: "text/javascript" }));
    try { part = (await import(url)).default; } finally { URL.revokeObjectURL(url); }
    const s = document.createElement("style"); s.textContent = r.css ?? ""; document.head.append(s);
    dispatchEvent(new Event("mr-more"));
    return part;
  } catch (e) { console.error(e); going = null; return null; }
})());
export const has = () => part;
