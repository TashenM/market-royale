// Data access. Talks to Supabase; with CONFIG.demo it runs on built-in sample data instead.
import { CONFIG } from "./config.js";
import { demo } from "./demo.js";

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
    const [bySym, byName] = await Promise.all([
      up ? sb.from("assets").select("symbol,name").ilike("symbol", `${up}%`).order("symbol").limit(12) : { data: [] },
      sb.from("assets").select("symbol,name").ilike("name", `%${q.replace(/[%_]/g, "")}%`).limit(20),
    ]);
    const seen = new Set(), out = [];
    const exact = (bySym.data ?? []).filter((a) => a.symbol === up);
    for (const a of [...exact, ...(bySym.data ?? []), ...(byName.data ?? [])]) if (!seen.has(a.symbol)) { seen.add(a.symbol); out.push(a); }
    return out.slice(0, 25);
  },
  logos: async (symbols) => must(await sb.from("assets").select("symbol,logo,logo_checked").in("symbol", symbols)),
  names: async (symbols) => must(await sb.from("assets").select("symbol,name").in("symbol", symbols)),
  prices: async (symbols) => must(await sb.from("prices").select("*").in("symbol", symbols)),

  quote: (symbol) => api({ action: "quote", symbol }),
  bars: (symbol, range) => api({ action: "bars", symbol, range }),
  buy: (symbol, amount, exits = {}) => api({ action: "buy", symbol, amount, stop: exits.stop ?? null, target: exits.target ?? null }),
  protect: (symbol, stop, target) => api({ action: "protect", symbol, stop: stop ?? null, target: target ?? null }),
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
