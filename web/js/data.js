// Data access. Talks to Supabase; with CONFIG.demo it runs on built-in sample data instead.
import { CONFIG } from "./config.js";
import { demo } from "./demo.js";
import { catalogMatches, INFO } from "./catalog.js";
import { faster } from "./fast.js";

// Preview: the master code plays the first-time experience on sample data. Nothing real is touched.
// Sample-data preview exists only in local test builds; the live game never uses it.
export const PREVIEW = (() => { try { if (!CONFIG.demo) { sessionStorage.removeItem("mr.preview"); return false; } return sessionStorage.getItem("mr.preview") === "1"; } catch { return false; } })();
const useDemo = CONFIG.demo || PREVIEW;

let sb = null;
if (!CONFIG.demo) {
  sb = window.supabase.createClient(CONFIG.url, CONFIG.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "mr-auth" },
  });
}

const must = ({ data, error }) => {
  if (error) throw new Error(error.message || "Something went wrong.");
  return data;
};

async function api(body) {
  const { data, error } = await sb.functions.invoke("api", { body });
  if (error) {
    let msg = "Something went wrong. Try again.", said = false;
    try { const j = await error.context.json(); if (j.error) { msg = j.error; said = true; } } catch { /* keep default */ }
    const e = new Error(msg), status = error.context?.status;
    e.lost = !status || (status >= 500 && !(said && status === 503));   // no clear answer: it may or may not have gone through
    throw e;
  }
  return data;
}

/** Sends an order until there's a clear answer. The key makes every try the same order, so a lost reply can never buy twice. */
async function order(body, onSlow) {
  const t0 = Date.now(), key = body.key ?? newKey();
  for (let i = 0; ; i++) {
    try {
      return await Promise.race([api({ ...body, key }), pause(i ? 12000 : 8000).then(() => { throw Object.assign(new Error("slow"), { lost: true }); })]);
    } catch (e) {
      if (!e.lost) throw e;
      if (Date.now() - t0 > 40000) throw Object.assign(new Error("No answer yet. Check your connection, then try again. It can't be placed twice."), { lost: true });
      onSlow?.();
      await pause([500, 1000, 2000, 3000][Math.min(i, 3)]);
    }
  }
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export const newKey = () => crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));

/** Who's signed in, from this phone alone, so the first screen doesn't wait for the network. The server still checks every request. */
function remembered() {
  try { const s = JSON.parse(localStorage.getItem("mr-auth")); return s?.refresh_token && s.user?.id ? s : null; } catch { return null; }
}

export const db = faster(useDemo ? demo : {
  async session() { return remembered() ?? (await sb.auth.getSession()).data.session; },
  // only a real sign-out counts: a dropped connection must not send anyone back to the sign-in page
  onAuth(cb) { sb.auth.onAuthStateChange((e, s) => { if (s) cb(s); else if (e === "SIGNED_OUT" || !remembered()) cb(null); }); },
  async signIn(email, password) {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(/invalid/i.test(error.message) ? "That email and password don't match." : error.message);
  },
  async join(fields) {
    const r = await fetch(`${CONFIG.url}/functions/v1/api`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: CONFIG.key, "x-mr-action": "join" },
      body: JSON.stringify(fields),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Couldn't join. Try again.");
    await this.signIn(fields.email, fields.password);
  },
  async changePassword(password) {
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw new Error(/same|different/i.test(error.message) ? "Pick a password you haven't used here before." : error.message);
  },
  createInvite: async () => must(await sb.rpc("create_invite")),
  signOut: () => sb.auth.signOut(),

  home: async () => must(await sb.rpc("my_home")),
  rpc: async (name, args) => must(await sb.rpc(name, args)),
  more: () => api({ action: "more" }),
  race: async (stageId, week) => must(await sb.rpc("race", { p_stage: stageId ?? null, p_week: week ?? null })),
  raceDay: async (stageId) => must(await sb.rpc("race_day", { p_stage: stageId ?? null })),

  // Live: the server updates one row (the market clock) at the end of every run; we hear that one change and
  // refresh what's on screen. One small message a minute per player.
  live(cb) {
    const ch = sb.channel("mr-live").on("postgres_changes", { event: "*", schema: "public", table: "market_clock" }, (p) => cb(p.new)).subscribe();
    return () => sb.removeChannel(ch);
  },
  clock: async () => (must(await sb.from("market_clock").select("*").eq("id", 1)))[0] ?? null,
  recentExits: async (since) => must(await sb.from("orders").select("symbol,fill_source,fill_value,realized,filled_at")
    .in("fill_source", ["stop", "target"]).gt("filled_at", since).order("filled_at")),

  watchlist: async () => (must(await sb.from("watchlist").select("symbol").order("added_at", { ascending: false }))).map((r) => r.symbol),
  watch: async (symbol, on) => must(on ? await sb.from("watchlist").insert({ symbol }) : await sb.from("watchlist").delete().eq("symbol", symbol)),
  awards: async (playerId) => must(await sb.from("awards").select("kind,period,amount,stage_id").eq("player_id", playerId)),
  marketDays: async (from, to) => must(await sb.from("market_days").select("day,open_at,close_at,early").gte("day", from).lte("day", to).order("day")),
  players: async () => must(await sb.from("players").select("id,display_name,color,ticker")),
  ladder: async (stageId) => must(await sb.rpc("stage_ladder", { p_stage: stageId ?? null })),
  seasonTable: async (seasonId) => must(await sb.rpc("season_table", { p_season: seasonId ?? null })),
  stages: async () => must(await sb.from("stages").select("*, seasons(*)").order("starts_on")),
  weekResults: async (stageId) => must(await sb.from("week_results").select("*, players(display_name,color)").eq("stage_id", stageId).order("week").order("rank")),
  stageResults: async () => must(await sb.from("stage_results").select("*")),

  async search(q) {
    q = q.trim();
    if (!q) return [];
    const up = q.toUpperCase().replace(/[^A-Z.\-]/g, "");
    const hints = catalogMatches(q);   // "iphone" → AAPL, "chips" → the chip companies
    const [bySym, byName, hinted] = await Promise.all([
      up ? sb.from("assets").select("symbol,name,industry").ilike("symbol", `${up}%`).order("symbol").limit(12) : { data: [] },
      sb.from("assets").select("symbol,name,industry").ilike("name", `%${q.replace(/[%_]/g, "")}%`).limit(20),
      hints.length ? sb.from("assets").select("symbol,name,industry").in("symbol", hints.map((h) => h.symbol)) : { data: [] },
    ]);
    const why = Object.fromEntries(hints.map((h) => [h.symbol, h.why]));
    const hintRows = hints.map((h) => (hinted.data ?? []).find((a) => a.symbol === h.symbol)).filter(Boolean);
    const seen = new Set(), out = [];
    const exact = (bySym.data ?? []).filter((a) => a.symbol === up);
    const named = (byName.data ?? []).sort((a, b) => (INFO[b.symbol] ? 1 : 0) - (INFO[a.symbol] ? 1 : 0));
    for (const a of [...exact, ...hintRows.filter((a) => why[a.symbol]), ...(bySym.data ?? []), ...named, ...hintRows])
      if (!seen.has(a.symbol)) { seen.add(a.symbol); out.push({ ...a, why: why[a.symbol] ?? null }); }
    return out.slice(0, 30);
  },
  logos: async (symbols) => must(await sb.from("assets").select("symbol,logo,logo_known").in("symbol", symbols)),
  names: async (symbols) => must(await sb.from("assets").select("symbol,name,industry").in("symbol", symbols)),
  prices: async (symbols) => must(await sb.from("prices").select("*").in("symbol", symbols)),

  quote: (symbol) => api({ action: "quote", symbol }),
  bars: (symbol, range) => api({ action: "bars", symbol, range }),
  // opts: stop / target (protection) and at (a price to wait for; the server works out which way)
  buy: (symbol, amount, { stop, target, at, key, onSlow } = {}) => order({ action: "buy", symbol, amount, stop: stop ?? null, target: target ?? null, at: at ?? null, key }, onSlow),
  protect: (symbol, stop, target) => api({ action: "protect", symbol, stop: stop ?? null, target: target ?? null }),
  profile: (ticker) => api({ action: "profile", ticker }),
  insights: (symbol) => api({ action: "insights", symbol }),
  allExits: async () => must(await sb.from("exits").select("symbol,stop_price,target_price,ref_price")),
  split: async (symbol) => must(await sb.rpc("my_split", { p_symbol: symbol })),
  exits: async (symbol) => (must(await sb.from("exits").select("symbol,stop_price,target_price,ref_price").eq("symbol", symbol)))[0] ?? null,
  sell: (symbol, { onSlow, ...opts }) => order({ action: "sell", symbol, ...opts }, onSlow),
  order: async (id) => (must(await sb.from("orders").select("*").eq("id", id)))[0] ?? null,
  px: (symbol) => api({ action: "px", symbol }),
  cancel: async (id) => (await api({ action: "cancel", order: id })).order,

  async activity() {
    const [orders, cash] = await Promise.all([
      sb.from("orders").select("*, accounts(stage_id)").order("created_at", { ascending: false }).limit(300),
      sb.from("cash_events").select("*, accounts(stage_id)").in("kind", ["start", "topup"]).order("at", { ascending: false }).limit(100),
    ]);
    return { orders: must(orders), cash: must(cash) };
  },
  days: async (from, to) => must(await sb.rpc("group_days", { p_from: from, p_to: to ?? null })),
  feed: async (before) => must(await sb.rpc("group_feed", { p_before: before ?? null, p_limit: 60 })),
  react: async (key, emoji) => must(await sb.rpc("react", { p_key: key, p_emoji: emoji })),
  async saveGuide(id, guide) { must(await sb.from("players").update({ guide }).eq("id", id)); },
  async saveProfile(id, patch) { must(await sb.from("players").update(patch).eq("id", id)); },
});
