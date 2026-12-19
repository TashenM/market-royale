// Insights for the stock page: what a first look at a stock should tell you.
// Built from free data, cached per stock in `insights_cache`, and only ever fetched when someone opens a stock:
//   daily (trend, past year, performance, bumpiness, key numbers, analysts, earnings)  refreshed every 6 hours
//   volume (today against a normal day by this time)                                   every 5 min while open
//   news (3 latest headlines)                                                          every 15 minutes
// Every source is optional: if one fails, that part is simply left out.
import { admin, AH, CRYPTO_API, FKEY, getJSON } from "./market.ts";

const DATA = "https://data.alpaca.markets";
const FH = "https://finnhub.io/api/v1";
const DAY = 864e5;
const fh = (path: string) => getJSON(`${FH}${path}${path.includes("?") ? "&" : "?"}token=${FKEY}`);
const nyParts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}).formatToParts(d).map((p) => [p.type, p.value]));
const nyDate = (d: Date) => { const p = nyParts(d); return `${p.year}-${p.month}-${p.day}`; };
const nyMinute = (d: Date) => { const p = nyParts(d); return Number(p.hour) * 60 + Number(p.minute) - 570; };   // minutes after 9:30
const mean = (a: number[]) => a.length ? a.reduce((t, x) => t + x, 0) / a.length : null;
const r2 = (n: number | null) => n == null || !Number.isFinite(n) ? null : Math.round(n * 100) / 100;
const delayedEnd = () => new Date(Date.now() - 16 * 60e3).toISOString();   // full-market data is free once 15+ min old

type Bar = { t: string; o: number; h: number; l: number; c: number; v: number };

/** Daily bars for a stock (with SPY to compare against) or a coin, about 14 months back. */
async function dailyBars(symbol: string, pair: string | null): Promise<{ bars: Bar[]; spy: Bar[] }> {
  const start = new Date(Date.now() - 430 * DAY).toISOString();
  if (pair) {
    const j = await getJSON(`${CRYPTO_API}/bars?symbols=${encodeURIComponent(pair)}&timeframe=1Day&start=${start}&limit=10000`, AH);
    return { bars: j?.bars?.[pair] ?? [], spy: [] };
  }
  const syms = symbol === "SPY" ? "SPY" : `${symbol},SPY`;
  const out: Record<string, Bar[]> = {};
  let token = "";
  for (let i = 0; i < 4; i++) {   // the multi-stock endpoint pages its results
    const j = await getJSON(`${DATA}/v2/stocks/bars?symbols=${encodeURIComponent(syms)}&timeframe=1Day&start=${start}&end=${delayedEnd()}&feed=sip&adjustment=all&limit=10000${token ? `&page_token=${token}` : ""}`, AH);
    for (const [k, v] of Object.entries(j?.bars ?? {})) (out[k] ??= []).push(...(v as Bar[]));
    token = j?.next_page_token ?? ""; if (!token) break;
  }
  return { bars: out[symbol] ?? [], spy: out["SPY"] ?? [] };
}

const dailyMove = (b: Bar[], n = 30) => {
  const c = b.slice(-(n + 1)).map((x) => x.c);
  return mean(c.slice(1).map((x, i) => Math.abs(x / c[i] - 1) * 100));
};

export async function daily(symbol: string, pair: string | null) {
  const crypto = !!pair;
  const { bars: b, spy } = await dailyBars(symbol, pair).catch(() => ({ bars: [] as Bar[], spy: [] as Bar[] }));
  const out: Record<string, unknown> = {};
  if (b.length >= 20) {
    const closes = b.map((x) => x.c);
    const ma = (n: number) => closes.length >= n ? mean(closes.slice(-n)) : null;
    const back = (n: number) => closes.length > n ? closes[closes.length - 1 - n] : null;
    // performance is worked out on the phone against the live price, from these reference closes
    const thisYear = nyDate(new Date()).slice(0, 4);
    const ytd = [...b].reverse().find((x) => nyDate(new Date(x.t)).slice(0, 4) < thisYear)?.c ?? null;
    const steps = crypto ? { "1W": 7, "1M": 30, "3M": 91, "1Y": 365 } : { "1W": 5, "1M": 21, "3M": 63, "1Y": 252 };
    out.trend = { ma50: r2(ma(50)), ma200: r2(ma(200)),
      refs: { "1W": back(steps["1W"]), "1M": back(steps["1M"]), "3M": back(steps["3M"]), "YTD": ytd, "1Y": back(steps["1Y"]) } };
    const year = b.slice(crypto ? -365 : -252);
    out.range52 = { low: Math.min(...year.map((x) => x.l)), high: Math.max(...year.map((x) => x.h)) };
    const mv = dailyMove(b), mk = spy.length ? dailyMove(spy) : null;
    if (mv != null) out.bumpy = { daily: Math.round(mv * 10) / 10, vs_market: mk ? Math.round((mv / mk) * 10) / 10 : null };
    if (!crypto) out.avg_day = Math.round(mean(b.slice(-21, -1).map((x) => x.v)) ?? 0) || null;
  }
  if (crypto) return out;

  const today = nyDate(new Date());
  const [metric, rec, cal, earn] = await Promise.all([
    fh(`/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all`).catch(() => null),
    fh(`/stock/recommendation?symbol=${encodeURIComponent(symbol)}`).catch(() => null),
    fh(`/calendar/earnings?symbol=${encodeURIComponent(symbol)}&from=${today}&to=${nyDate(new Date(Date.now() + 100 * DAY))}`).catch(() => null),
    fh(`/stock/earnings?symbol=${encodeURIComponent(symbol)}&limit=4`).catch(() => null),
  ]);
  const m = metric?.metric;
  if (m) {
    const num = (x: unknown) => typeof x === "number" && Number.isFinite(x) ? x : null;
    const cap = num(m.marketCapitalization);
    out.numbers = { market_cap: cap != null ? cap * 1e6 : null, pe: num(m.peTTM ?? m.peBasicExclExtraTTM),
      dividend: num(m.dividendYieldIndicatedAnnual ?? m.currentDividendYieldTTM), beta: num(m.beta) };
  }
  const r = Array.isArray(rec) && rec.length ? rec[0] : null;
  if (r && (r.buy + r.strongBuy + r.hold + r.sell + r.strongSell) > 0) {
    out.analysts = { buy: (r.buy ?? 0) + (r.strongBuy ?? 0), hold: r.hold ?? 0, sell: (r.sell ?? 0) + (r.strongSell ?? 0), period: r.period ?? null };
  }
  const next = (cal?.earningsCalendar ?? []).filter((e: any) => e.date >= today).sort((a: any, b: any) => a.date.localeCompare(b.date))[0];
  const last = Array.isArray(earn) ? earn.filter((e: any) => e.actual != null && e.estimate != null).slice(0, 4).reverse()
    .map((e: any) => ({ q: `Q${e.quarter} '${String(e.year).slice(2)}`, beat: e.actual >= e.estimate })) : [];
  if (next || last.length) out.earnings = { next: next ? { date: next.date, when: next.hour || null } : null, last };
  return out;
}

/** Today's volume against the average of the last 10 trading days, at the same time of day (15-minute steps). */
export async function volume(symbol: string, avgDay: number | null) {
  const start = new Date(Date.now() - 18 * DAY).toISOString();
  let bars: Bar[] = [], token = "";
  for (let i = 0; i < 3; i++) {
    const j = await getJSON(`${DATA}/v2/stocks/${encodeURIComponent(symbol)}/bars?timeframe=15Min&start=${start}&end=${delayedEnd()}&feed=sip&limit=10000${token ? `&page_token=${token}` : ""}`, AH);
    bars.push(...(j?.bars ?? [])); token = j?.next_page_token ?? ""; if (!token) break;
  }
  // regular hours only, grouped by New York trading day
  const days = new Map<string, number[]>();
  for (const b of bars) {
    const d = new Date(b.t), m = nyMinute(d);
    if (m < 0 || m >= 390) continue;
    const k = nyDate(d), slot = Math.floor(m / 15);
    const arr = days.get(k) ?? Array(26).fill(0); arr[slot] += b.v; days.set(k, arr);
  }
  const keys = [...days.keys()].sort();
  if (keys.length < 3) return null;
  const todayKey = keys[keys.length - 1], past = keys.slice(-11, -1);
  const cum = (a: number[]) => a.reduce((acc: number[], v, i) => (acc.push((acc[i - 1] ?? 0) + v), acc), []);
  const avgCum = Array.from({ length: 26 }, (_, i) => mean(past.map((k) => cum(days.get(k)!)[i])) ?? 0);
  const t = days.get(todayKey)!, tc = cum(t);
  // only count 15-minute blocks that have fully finished (the newest one may still be filling in)
  const endIso = delayedEnd(), done = todayKey === nyDate(new Date(endIso)) ? Math.floor(nyMinute(new Date(endIso)) / 15) : 26;
  const lastSlot = Math.min(t.reduce((li, v, i) => v > 0 ? i : li, -1), done - 1);
  if (lastSlot < 0) return null;
  const soFar = tc[lastSlot], usual = avgCum[lastSlot] || 1;
  const live = todayKey === nyDate(new Date()) && lastSlot < 25;
  return {
    so_far: soFar, usual_by_now: Math.round(usual), ratio: Math.round((soFar / usual) * 100) / 100, live, session: todayKey,
    avg_day: Math.round(avgCum[25]) || avgDay,   // regular hours, the same as the chart
    today: [[0, 0], ...tc.slice(0, lastSlot + 1).map((v, i) => [(i + 1) * 15, v])],
    avg: [[0, 0], ...avgCum.map((v, i) => [(i + 1) * 15, Math.round(v)])],
  };
}

export async function news(symbol: string, pair: string | null) {
  const s = pair ? pair.replace("/", "") : symbol;
  const j = await getJSON(`${DATA}/v1beta1/news?symbols=${encodeURIComponent(s)}&limit=3&exclude_contentless=true`, AH);
  // show the website the article is on ("marketscreener.com"): the feed's own source field names the service that
  // gathers the articles (e.g. "fiscal.ai"), not who published them
  const site = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "News"; } };
  return (j?.news ?? []).slice(0, 3).map((n: any) => ({ headline: n.headline, source: site(n.url ?? ""), at: n.created_at, url: n.url }))
    .filter((n: any) => n.headline && /^https:\/\//.test(n.url ?? ""));
}

export async function insights(symbol: string, pair: string | null, marketOpen: boolean) {
  const { data: row } = await admin.from("insights_cache").select("*").eq("symbol", symbol).maybeSingle();
  const now = Date.now(), age = (at: string | null) => at ? now - new Date(at).getTime() : Infinity;
  const c: any = row ?? { symbol };
  const jobs: Promise<void>[] = [];
  let changed = false;
  const stamp = () => new Date().toISOString();
  if (age(c.daily_at) > 6 * 3600e3) jobs.push(daily(symbol, pair).then((d) => { c.daily = d; c.daily_at = stamp(); }).catch(() => {}));
  if (age(c.news_at) > 15 * 60e3) jobs.push(news(symbol, pair).then((n) => { c.news = n; c.news_at = stamp(); }).catch(() => {}));
  await Promise.all(jobs);
  if (!pair && age(c.volume_at) > (marketOpen ? 5 * 60e3 : 60 * 60e3)) {
    c.volume = await volume(symbol, c.daily?.avg_day ?? null).catch(() => c.volume ?? null); c.volume_at = stamp(); changed = true;
  }
  if (jobs.length || changed) await admin.from("insights_cache").upsert(c);
  const d = c.daily ?? {};
  return {
    updated_at: [c.daily_at, c.volume_at, c.news_at].filter(Boolean).sort().pop() ?? null,
    volume: pair ? null : c.volume ?? null,
    trend: d.trend ?? null, range52: d.range52 ?? null, bumpy: d.bumpy ?? null,
    earnings: d.earnings ?? null, analysts: d.analysts ?? null, numbers: d.numbers ?? null,
    news: c.news ?? [],
  };
}
