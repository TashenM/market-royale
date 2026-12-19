// Data access. Talks to Supabase; with CONFIG.demo it runs on built-in sample data instead.
import { CONFIG } from "./config.js";
import { demo } from "./demo.js";
import { catalogMatches, INFO } from "./catalog.js";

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
    let msg = "Something went wrong. Try again.";
    try { msg = (await error.context.json()).error || msg; } catch { /* keep default */ }
    throw new Error(msg);
  }
  return data;
}

export const db = useDemo ? demo : {
  async session() { return (await sb.auth.getSession()).data.session; },
  onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => cb(s)); },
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
  buy: (symbol, amount, opts = {}) => api({ action: "buy", symbol, amount, stop: opts.stop ?? null, target: opts.target ?? null, at: opts.at ?? null }),
  protect: (symbol, stop, target) => api({ action: "protect", symbol, stop: stop ?? null, target: target ?? null }),
  profile: (ticker) => api({ action: "profile", ticker }),
  insights: (symbol) => api({ action: "insights", symbol }),
  allExits: async () => must(await sb.from("exits").select("symbol,stop_price,target_price,ref_price")),
  exits: async (symbol) => (must(await sb.from("exits").select("symbol,stop_price,target_price,ref_price").eq("symbol", symbol)))[0] ?? null,
  sell: (symbol, opts) => api({ action: "sell", symbol, ...opts }),
  cancel: async (id) => must(await sb.rpc("cancel_order", { p_order: id })),

  async activity() {
    const [orders, cash] = await Promise.all([
      sb.from("orders").select("*, accounts(stage_id)").order("created_at", { ascending: false }).limit(300),
      sb.from("cash_events").select("*, accounts(stage_id)").in("kind", ["start", "topup"]).order("at", { ascending: false }).limit(100),
    ]);
    return { orders: must(orders), cash: must(cash) };
  },
  feed: async (before) => must(await sb.rpc("group_feed", { p_before: before ?? null, p_limit: 60 })),
  react: async (key, emoji) => must(await sb.rpc("react", { p_key: key, p_emoji: emoji })),
  async saveGuide(id, guide) { must(await sb.from("players").update({ guide }).eq("id", id)); },
  async saveProfile(id, patch) { must(await sb.from("players").update(patch).eq("id", id)); },
};
