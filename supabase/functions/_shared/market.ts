// Market data helpers shared by the api and tick functions.
// Alpaca (free plan): IEX real-time + all-exchange prices delayed 15 min, bars, asset list, market clock.
// Finnhub (free plan): real-time consolidated quote, used for fills and the opening price.
import { createClient } from "npm:@supabase/supabase-js@2";

export const AKEY = Deno.env.get("ALPACA_KEY_ID") ?? "";
const ASEC = Deno.env.get("ALPACA_SECRET_KEY") ?? "";
export const FKEY = Deno.env.get("FINNHUB_API_KEY") ?? "";
export const AH = { "APCA-API-KEY-ID": AKEY, "APCA-API-SECRET-KEY": ASEC };

function serviceKey() {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { return Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"))[0] as string; } catch { return ""; }
}
export const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false } });

export async function getJSON(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return await r.json();
}

export type Clock = { is_open: boolean; next_open: string; next_close: string; timestamp: string };
export const clock = (): Promise<Clock> => getJSON("https://paper-api.alpaca.markets/v2/clock", AH);

/** Official trading days (holidays left out, early closes shown by their close time). */
export const calendar = (start: string, end: string) =>
  getJSON(`https://paper-api.alpaca.markets/v2/calendar?start=${start}&end=${end}`, AH) as Promise<{ date: string; open: string; close: string }[]>;

export async function assets() {
  const list = await getJSON("https://paper-api.alpaca.markets/v2/assets?status=active&asset_class=us_equity", AH) as any[];
  return list.filter((a) => a.tradable && ["NYSE", "NASDAQ", "ARCA", "AMEX", "BATS"].includes(a.exchange));
}

/** Snapshots from both free Alpaca feeds; keeps whichever has the most recent trade. */
export async function snapshots(symbols: string[]) {
  const out: Record<string, any> = {};
  for (let i = 0; i < symbols.length; i += 200) {
    const s = encodeURIComponent(symbols.slice(i, i + 200).join(","));
    const [sip, iex] = await Promise.all([
      getJSON(`https://data.alpaca.markets/v2/stocks/snapshots?symbols=${s}&feed=delayed_sip`, AH).catch(() => ({})),
      getJSON(`https://data.alpaca.markets/v2/stocks/snapshots?symbols=${s}&feed=iex`, AH).catch(() => ({})),
    ]);
    for (const sym of new Set([...Object.keys(sip), ...Object.keys(iex)])) {
      const a = sip[sym], b = iex[sym];
      const ta = Date.parse(a?.latestTrade?.t ?? 0), tb = Date.parse(b?.latestTrade?.t ?? 0);
      out[sym] = { best: tb > ta ? b : a, sip: a, iex: b };
    }
  }
  return out;
}

export type Quote = { c: number; d: number; dp: number; h: number; l: number; o: number; pc: number; t: number };
export const finnhubQuote = (symbol: string): Promise<Quote> =>
  getJSON(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${FKEY}`);

/** A price fresh enough to trade on right now, or null. */
// Company logo URL ("" when Finnhub has none, e.g. most ETFs) and industry, from the company profile.
export async function finnhubProfile(symbol: string): Promise<{ logo: string; industry: string | null }> {
  const p = await getJSON(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${FKEY}`);
  return {
    logo: typeof p?.logo === "string" && p.logo.startsWith("https://") ? p.logo : "",
    industry: typeof p?.finnhubIndustry === "string" && p.finnhubIndustry ? p.finnhubIndustry.slice(0, 60) : null,
  };
}
export async function saveLogo(symbol: string): Promise<string | null> {
  try {
    const { logo, industry } = await finnhubProfile(symbol);
    await admin.from("assets").update({ logo: logo || null, industry, logo_checked: new Date().toISOString() }).eq("symbol", symbol);
    return logo || null;
  } catch { return null; }
}

export async function livePrice(symbol: string): Promise<{ price: number; source: string; at: number } | null> {
  const now = Date.now() / 1000;
  try {
    const q = await finnhubQuote(symbol);
    if (q?.c > 0 && q.t && now - q.t < 90) return { price: q.c, source: "finnhub", at: q.t };
  } catch { /* fall through */ }
  try {
    const s = await getJSON(`https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/trades/latest?feed=iex`, AH);
    const t = Date.parse(s?.trade?.t) / 1000;
    if (s?.trade?.p > 0 && now - t < 90) return { price: s.trade.p, source: "iex", at: t };
  } catch { /* none */ }
  return null;
}

/** The latest real trade in a stock if it happened after a given moment, or null. For orders waiting on a quiet stock. */
export async function tradeSince(symbol: string, since: number, iexTrade?: { p?: number; t?: string }): Promise<{ price: number; at: number } | null> {
  const seen: { price: number; at: number }[] = [];
  const t = Date.parse(iexTrade?.t ?? "");
  if (Number(iexTrade?.p) > 0 && t > since) seen.push({ price: Number(iexTrade!.p), at: t });
  const q = await finnhubQuote(symbol).catch(() => null);
  if (q && q.c > 0 && q.t * 1000 > since) seen.push({ price: q.c, at: q.t * 1000 });
  return seen.sort((a, b) => b.at - a.at)[0] ?? null;
}

const RANGES: Record<string, { tf: string; back: number }> = {
  "1D": { tf: "1Min", back: 1 }, "1W": { tf: "30Min", back: 7 }, "1M": { tf: "1Day", back: 31 },
  "3M": { tf: "1Day", back: 92 }, "1Y": { tf: "1Week", back: 366 },
};

export async function bars(symbol: string, range: string) {
  const r = RANGES[range] ?? RANGES["1M"];
  // intraday views start from the most recent session, which may be days ago
  const start = new Date(Date.now() - (r.back + (range === "1D" ? 4 : 0)) * 86400e3).toISOString();
  const end = new Date(Date.now() - 16 * 60e3).toISOString(); // free plan: all-exchange data older than 15 min
  const sip = `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/bars?timeframe=${r.tf}&start=${start}&end=${end}&feed=sip&adjustment=split&limit=10000`;
  let b: { t: string; c: number }[] = [];
  if (range === "1D") {
    // today's chart in real time from the free IEX feed (one exchange); fall back to the delayed feed if it's empty
    const iex = `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/bars?timeframe=1Min&start=${start}&feed=iex&adjustment=split&limit=10000`;
    b = ((await getJSON(iex, AH).catch(() => ({}))).bars ?? []);
  }
  if (b.length < 2) {
    const j = await getJSON(sip, AH).catch(async () => await getJSON(sip.replace("feed=sip", "feed=iex"), AH));
    b = (j.bars ?? []) as { t: string; c: number }[];
  }
  if (range === "1D" && b.length) {
    const lastDay = b[b.length - 1].t.slice(0, 10);
    b = b.filter((x) => x.t.slice(0, 10) === lastDay);
  }
  return b.map((x) => [x.t, x.c]);
}

/* ── crypto (Alpaca's free crypto data, around the clock) ── */
export const CRYPTO_API = "https://data.alpaca.markets/v1beta3/crypto/us";

/** Latest snapshot per pair ("BTC/USD"): last trade, latest quote, today's and yesterday's daily bars. */
export async function cryptoSnapshots(pairs: string[]): Promise<Record<string, any>> {
  if (!pairs.length) return {};
  const j = await getJSON(`${CRYPTO_API}/snapshots?symbols=${encodeURIComponent(pairs.join(","))}`, AH);
  return j?.snapshots ?? j ?? {};
}

/** A crypto price fresh enough to trade on: the last trade, or the middle of the current quote. */
export function cryptoPx(snap: any): { price: number; at: number } | null {
  const now = Date.now() / 1000;
  const t = snap?.latestTrade, q = snap?.latestQuote;
  const tt = Date.parse(t?.t ?? 0) / 1000, qt = Date.parse(q?.t ?? 0) / 1000;
  if (t?.p > 0 && now - tt < 90) return { price: Number(t.p), at: tt };
  if (q?.bp > 0 && q?.ap > 0 && now - qt < 90) return { price: (Number(q.bp) + Number(q.ap)) / 2, at: qt };
  return null;
}

export async function cryptoLive(pair: string) {
  const s = (await cryptoSnapshots([pair]))[pair];
  const p = cryptoPx(s);
  return p ? { ...p, source: "crypto", snap: s } : null;
}

/** A quote in the same shape as Finnhub's, for the stock page. */
export function cryptoQuote(snap: any) {
  const px = cryptoPx(snap)?.price ?? Number(snap?.latestTrade?.p ?? 0);
  const pc = Number(snap?.prevDailyBar?.c ?? 0);
  return px > 0 ? { c: px, pc, d: pc ? px - pc : 0, dp: pc ? ((px - pc) / pc) * 100 : 0, o: Number(snap?.dailyBar?.o ?? 0),
    h: Number(snap?.dailyBar?.h ?? 0), l: Number(snap?.dailyBar?.l ?? 0), t: Math.floor(Date.now() / 1000) } : null;
}

const CRANGES: Record<string, { tf: string; back: number }> = {
  "1D": { tf: "5Min", back: 1 }, "1W": { tf: "1Hour", back: 7 }, "1M": { tf: "1Day", back: 31 },
  "3M": { tf: "1Day", back: 92 }, "1Y": { tf: "1Week", back: 366 },
};
export async function cryptoBars(pair: string, range: string) {
  const r = CRANGES[range] ?? CRANGES["1M"];
  const start = new Date(Date.now() - r.back * 86400e3).toISOString();
  const j = await getJSON(`${CRYPTO_API}/bars?symbols=${encodeURIComponent(pair)}&timeframe=${r.tf}&start=${start}&limit=10000`, AH);
  return ((j?.bars?.[pair] ?? []) as { t: string; c: number }[]).map((x) => [x.t, x.c]);
}
