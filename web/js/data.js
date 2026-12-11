// Data access. Talks to Supabase; with CONFIG.demo it runs on built-in sample data instead.
import { CONFIG } from "./config.js";
import { demo } from "./demo.js";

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

export const db = CONFIG.demo ? demo : {
  async session() { return (await sb.auth.getSession()).data.session; },
  onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => cb(s)); },
  async sendCode(email) {
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (error) {
      if (/signups? not allowed|not found|user/i.test(error.message)) throw new Error("That email isn't on the player list. Ask the game's host for an invite.");
      if (/rate|seconds/i.test(error.message)) throw new Error("Too many codes requested. Wait a minute and try again.");
      throw new Error(error.message);
    }
  },
  async verify(email, token) {
    const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
    if (error) throw new Error(/expired|invalid/i.test(error.message) ? "That code didn't work. Check it, or send a new one." : error.message);
  },
  signOut: () => sb.auth.signOut(),

  home: async () => must(await sb.rpc("my_home")),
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
  names: async (symbols) => must(await sb.from("assets").select("symbol,name").in("symbol", symbols)),
  prices: async (symbols) => must(await sb.from("prices").select("*").in("symbol", symbols)),

  quote: (symbol) => api({ action: "quote", symbol }),
  bars: (symbol, range) => api({ action: "bars", symbol, range }),
  buy: (symbol, amount) => api({ action: "buy", symbol, amount }),
  sell: (symbol, opts) => api({ action: "sell", symbol, ...opts }),
  cancel: async (id) => must(await sb.rpc("cancel_order", { p_order: id })),

  async activity() {
    const [orders, cash] = await Promise.all([
      sb.from("orders").select("*, accounts(stage_id)").order("created_at", { ascending: false }).limit(300),
      sb.from("cash_events").select("*, accounts(stage_id)").in("kind", ["start", "topup"]).order("at", { ascending: false }).limit(100),
    ]);
    return { orders: must(orders), cash: must(cash) };
  },
  async saveProfile(id, patch) { must(await sb.from("players").update(patch).eq("id", id)); },
};
