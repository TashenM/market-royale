// A player's own "stock" page, worked out on the server from what the game already records.
// Privacy: a friend's page never carries stock names or the sector split.
// Sections that open over time follow rules kept in a private server setting (UNLOCK_RULES); the app only ever
// learns which sections are open, never the rules or anyone's progress towards them.
import { admin, AH, getJSON } from "./market.ts";

const DATA = "https://data.alpaca.markets";
const DAY = 864e5;
type Row = Record<string, any>;
const num = (x: unknown) => Number(x ?? 0);
const mean = (a: number[]) => (a.length ? a.reduce((t, x) => t + x, 0) / a.length : 0);
const r2 = (n: number) => Math.round(n * 100) / 100;
const parts = (d: Date, tz: string) => Object.fromEntries(new Intl.DateTimeFormat("en-US", {
  timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
}).formatToParts(d).map((p) => [p.type, p.value]));
const nyDate = (d: Date) => { const p = parts(d, "America/New_York"); return `${p.year}-${p.month}-${p.day}`; };
const nyMin = (d: Date) => { const p = parts(d, "America/New_York"); return Number(p.hour) * 60 + Number(p.minute) - 570; };
const saDate = (d: Date) => { const p = parts(d, "Africa/Johannesburg"); return `${p.year}-${p.month}-${p.day}`; };

export const SECTIONS = ["rhythm", "compare", "dna", "notes", "hours"] as const;
type Rules = { from: string } & Partial<Record<(typeof SECTIONS)[number], { days?: number; sells?: number; trades?: number }>>;
function rules(): Rules | null {
  try { const r = JSON.parse(Deno.env.get("UNLOCK_RULES") ?? ""); return r?.from ? r : null; } catch { return null; }
}

/* ---------- per-account working-out ---------- */
type Acc = { id: number; player_id: string; name: string; color: string; ticker: string };
type Pt = [number, number];   // time, share price

function seriesOf(snaps: Row[]): { pts: Pt[]; last: Row | null } {
  const s = snaps.slice().sort((a, b) => +new Date(a.at) - +new Date(b.at));
  return { pts: s.map((x) => [+new Date(x.at), r2((num(x.equity) / Math.max(1, num(x.deposits))) * 100)] as Pt), last: s.at(-1) ?? null };
}

/* daily results (by trading day in New York; coin-only weekend days by South African date) */
function dailyOf(snaps: Row[]): Map<string, { pl: number; idx: number }> {
  const s = snaps.slice().sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const byDay = new Map<string, Row>();
  for (const x of s) byDay.set(saDate(new Date(x.at)), x);   // the last point of each day
  const out = new Map<string, { pl: number; idx: number }>();
  let prev: Row | null = null;
  for (const [d, x] of [...byDay.entries()].sort()) {
    const pl = prev ? num(x.equity) - num(prev.equity) - (num(x.deposits) - num(prev.deposits)) : num(x.equity) - num(x.deposits);
    const idxPrev = prev ? num(prev.equity) / Math.max(1, num(prev.deposits)) : 1;
    out.set(d, { pl: r2(pl), idx: (num(x.equity) / Math.max(1, num(x.deposits))) / idxPrev - 1 });
    prev = x;
  }
  return out;
}

/* holding time of each sell, matching it to the buys before it (first in, first out) */
function sellsOf(orders: Row[]) {
  const lots = new Map<string, { qty: number; at: number }[]>();
  const out: { t: number; symbol: string; gain: number; hold: number; source: string }[] = [];
  for (const o of orders.filter((x) => x.status === "filled").sort((a, b) => +new Date(a.filled_at) - +new Date(b.filled_at))) {
    const at = +new Date(o.filled_at), q = num(o.fill_qty);
    if (o.side === "buy") { (lots.get(o.symbol) ?? lots.set(o.symbol, []).get(o.symbol)!).push({ qty: q, at }); continue; }
    let left = q, w = 0, wsum = 0;
    const L = lots.get(o.symbol) ?? [];
    while (left > 1e-9 && L.length) { const take = Math.min(left, L[0].qty); w += take * (at - L[0].at); wsum += take; L[0].qty -= take; left -= take; if (L[0].qty <= 1e-9) L.shift(); }
    out.push({ t: at, symbol: o.symbol, gain: num(o.realized), hold: wsum ? w / wsum / DAY : 0, source: o.fill_source ?? "" });
  }
  return out;
}

/* was a stop-loss set at some point while each position was held? */
function protectedShare(orders: Row[], log: Row[]) {
  const buys = orders.filter((o) => o.status === "filled" && o.side === "buy");
  if (!buys.length) return 0;
  const sellsBySym = new Map<string, number[]>();
  for (const o of orders) if (o.status === "filled" && o.side === "sell") (sellsBySym.get(o.symbol) ?? sellsBySym.set(o.symbol, []).get(o.symbol)!).push(+new Date(o.filled_at));
  let prot = 0;
  for (const b of buys) {
    const t0 = +new Date(b.filled_at), t1 = (sellsBySym.get(b.symbol) ?? []).filter((t) => t > t0).sort((a, c) => a - c)[0] ?? Infinity;
    if (log.some((e) => e.symbol === b.symbol && e.stop_price != null && +new Date(e.at) >= t0 - 60e3 && +new Date(e.at) <= t1)) prot++;
  }
  return (prot / buys.length) * 100;
}

function drawdown(pts: Pt[]) { let peak = -Infinity, dd = 0; for (const [, v] of pts) { peak = Math.max(peak, v); dd = Math.min(dd, (v / peak - 1) * 100); } return r2(dd); }

/* ---------- the S&P 500 over the stage (hourly, cached for 30 minutes) ---------- */
async function spyHourly(fromIso: string): Promise<Pt[]> {
  const key = "_SPY_1H";
  const { data: row } = await admin.from("insights_cache").select("daily,daily_at").eq("symbol", key).maybeSingle();
  if (row?.daily?.from === fromIso && row.daily_at && Date.now() - +new Date(row.daily_at) < 30 * 60e3) return row.daily.pts;
  const end = new Date(Date.now() - 16 * 60e3).toISOString();
  const j = await getJSON(`${DATA}/v2/stocks/SPY/bars?timeframe=1Hour&start=${fromIso}&end=${end}&feed=sip&limit=10000`, AH).catch(() => null);
  const pts: Pt[] = (j?.bars ?? []).map((b: Row) => [+new Date(b.t), num(b.c)]);
  if (pts.length) await admin.from("insights_cache").upsert({ symbol: key, daily: { from: fromIso, pts }, daily_at: new Date().toISOString() });
  return pts.length ? pts : row?.daily?.pts ?? [];
}
const at = (pts: Pt[], t: number) => { let v: number | null = null; for (const [x, y] of pts) { if (x <= t) v = y; else break; } return v ?? pts[0]?.[1] ?? null; };

/* ---------- the page ---------- */
// player pages open at midnight on 21 Dec 2026, South African time; until then everyone sees "Coming soon"
const OPENS = Date.parse("2026-12-20T22:00:00Z");

export async function profile(callerId: string, ticker: string | null) {
  if (Date.now() < OPENS) return { soon: true };
  const { data: stage } = await admin.from("stages").select("id,number,starts_on,ends_on,status").eq("status", "active").maybeSingle();
  if (!stage) return { error: "Player pages open while a stage is running." };
  const { data: accRows } = await admin.from("accounts").select("id,player_id,cash,deposits,players(display_name,color,ticker)").eq("stage_id", stage.id);
  const accs = (accRows ?? []).map((a: Row) => ({ ...a, id: a.id as number, player_id: a.player_id as string, name: a.players?.display_name, color: a.players?.color, ticker: a.players?.ticker })) as (Acc & Row)[];
  const me = accs.find((a) => a.player_id === callerId);
  const who = ticker ? accs.find((a) => a.ticker === ticker) : me;
  if (!who) return { error: "That player isn't in this stage." };
  const mine = who.player_id === callerId;
  const ids = accs.map((a) => a.id);

  const [{ data: snaps }, { data: orders }, { data: log }, { data: secRows }, { data: awards }, { data: podium }] = await Promise.all([
    admin.rpc("mr_profile_series", { p_stage: stage.id }),
    admin.from("orders").select("account_id,symbol,side,status,fill_qty,fill_value,realized,fee,fill_source,filled_at").in("account_id", ids).eq("status", "filled"),
    admin.from("exit_log").select("account_id,symbol,stop_price,at").in("account_id", ids),
    admin.from("player_sections").select("player_id,section,opened_at").in("player_id", accs.map((a) => a.player_id)),
    admin.from("awards").select("kind,period,player_id").eq("player_id", who.player_id),
    admin.from("stage_results").select("stage_id,rank,stages(number)").eq("player_id", who.player_id).lte("rank", 3),
  ]);
  const snapsOf = (id: number) => (snaps ?? []).filter((s: Row) => s.account_id === id);
  const ordersOf = (id: number) => (orders ?? []).filter((o: Row) => o.account_id === id);
  const logOf = (id: number) => (log ?? []).filter((e: Row) => e.account_id === id);
  const stageStart = new Date(`${stage.starts_on}T00:00:00+02:00`).toISOString();
  const spy = await spyHourly(stageStart);
  const spyBase = spy[0]?.[1] ?? null;
  const spyIdx = (t: number) => (spyBase && at(spy, t) ? r2((at(spy, t)! / spyBase) * 100) : 100);

  /* sections that are open: progress counted silently from the start in the private rules */
  const R = rules();
  const opened = new Map<string, Set<string>>();
  for (const r of secRows ?? []) (opened.get(r.player_id) ?? opened.set(r.player_id, new Set()).get(r.player_id)!).add(r.section);
  const fromT = R ? +new Date(R.from) : Infinity;
  const progress = async (a: Acc) => {
    // the whole season counts, so look across every stage the player has played since the start
    const { data: allAcc } = await admin.from("accounts").select("id").eq("player_id", a.player_id);
    const aids = (allAcc ?? []).map((x: Row) => x.id);
    const { data: o } = await admin.from("orders").select("side,filled_at").in("account_id", aids).eq("status", "filled").gte("filled_at", new Date(fromT).toISOString());
    // days are days the player actually traded, not days their account existed
    return { trades: (o ?? []).length, sells: (o ?? []).filter((x: Row) => x.side === "sell").length,
      days: new Set((o ?? []).map((x: Row) => saDate(new Date(x.filled_at)))).size };
  };
  const justOpened = new Set<string>();
  const openFor = async (a: Acc): Promise<string[]> => {
    const have = opened.get(a.player_id) ?? new Set<string>();
    if (R && Number.isFinite(fromT) && Date.now() >= fromT && SECTIONS.some((k) => !have.has(k) && R[k])) {
      const p = await progress(a);
      const fresh = SECTIONS.filter((k) => !have.has(k) && R[k] && Object.entries(R[k]!).every(([f, n]) => (p as Row)[f] >= (n as number)));
      if (fresh.length) {
        await admin.from("player_sections").upsert(fresh.map((section) => ({ player_id: a.player_id, section })), { onConflict: "player_id,section", ignoreDuplicates: true });
        fresh.forEach((k) => have.add(k));
        if (a.player_id === callerId) fresh.forEach((k) => justOpened.add(k));
      }
    }
    return SECTIONS.filter((k) => have.has(k));
  };

  /* the stats used on the page and in comparisons */
  const stats = (a: Acc) => {
    const { pts, last } = seriesOf(snapsOf(a.id));
    const sells = sellsOf(ordersOf(a.id));
    const wins = sells.filter((s) => s.gain > 0), losses = sells.filter((s) => s.gain < 0);
    const daily = dailyOf(snapsOf(a.id));
    return {
      pts, last, sells, wins, losses, daily,
      price: pts.at(-1)?.[1] ?? 100,
      win: sells.length ? Math.round((wins.length / sells.length) * 100) : 0,
      payoff: r2(mean(wins.map((s) => s.gain)) / Math.max(0.01, Math.abs(mean(losses.map((s) => s.gain))) || 1)),
      protected: Math.round(protectedShare(ordersOf(a.id), logOf(a.id))),
      green: [...daily.values()].filter((x) => x.pl > 0).length,
      dip: drawdown(pts),
      hold: r2(mean(sells.map((s) => s.hold))),
    };
  };
  const S = stats(who);
  const ROWS: Record<string, string[]> = { dna: ["win", "payoff", "protected", "hold"], rhythm: ["green"] };
  const shared = (a: string[], b: string[]) => ["price", "dip", ...Object.entries(ROWS).filter(([k]) => a.includes(k) && b.includes(k)).flatMap(([, v]) => v)];
  const h2h = (x: ReturnType<typeof stats>, y: ReturnType<typeof stats>) => {
    let ahead = 0, behind = 0;
    for (const [d, v] of x.daily) { const w = y.daily.get(d); if (!w) continue; if (v.idx > w.idx + 1e-9) ahead++; else if (w.idx > v.idx + 1e-9) behind++; }
    return [ahead, behind];
  };
  const pick = (s: ReturnType<typeof stats>) => ({ price: s.price, win: s.win, payoff: s.payoff, protected: s.protected, green: s.green, dip: s.dip, hold: s.hold });

  const open = await openFor(who);
  const fresh = mine ? [...new Set([...(secRows ?? []).filter((r: Row) => r.player_id === who.player_id && Date.now() - +new Date(r.opened_at) < DAY).map((r: Row) => r.section), ...justOpened])] : [];

  /* standings: earnings this stage */
  const earn = (a: Acc) => { const l = seriesOf(snapsOf(a.id)).last; return l ? num(l.equity) - num(l.deposits) : 0; };
  const ranked = accs.slice().sort((a, b) => earn(b) - earn(a));
  const rank = ranked.findIndex((a) => a.id === who.id) + 1;

  /* the chart: share price every half hour, the S&P 500 at the same times, and sells */
  const series = S.pts;
  const spxSeries = series.map(([t]) => [t, spyIdx(t)] as Pt);
  const lastPt = series.at(-1), now = lastPt?.[1] ?? 100;
  const prevDay = [...S.daily.keys()].sort().at(-2);
  const prevClose = prevDay ? (series.filter(([t]) => saDate(new Date(t)) <= prevDay).at(-1)?.[1] ?? 100) : 100;

  /* rhythm: every day of the stage */
  const days: { d: string; v: number | null }[] = [];
  const startD = new Date(`${stage.starts_on}T12:00:00Z`), endD = new Date(`${stage.ends_on}T12:00:00Z`);
  for (let d = startD; d <= endD; d = new Date(+d + DAY)) { const k = d.toISOString().slice(0, 10); days.push({ d: k, v: S.daily.get(k)?.pl ?? null }); }
  let streak = 0; for (const x of [...days].reverse()) { if (x.v == null) continue; if (x.v > 0) streak++; else break; }
  const wd = new Map<number, number[]>();
  for (const x of days) if (x.v != null) { const w = new Date(`${x.d}T12:00:00Z`).getUTCDay(); if (w % 6) (wd.get(w) ?? wd.set(w, []).get(w)!).push(x.v); }
  const bestW = [...wd.entries()].sort((a, b) => mean(b[1]) - mean(a[1]))[0]?.[0];

  /* beta: daily moves against the S&P 500 (needs a few days) */
  const pairs: [number, number][] = [];
  for (const [d, v] of S.daily) {
    const t = +new Date(`${d}T21:00:00Z`), t0 = t - DAY;
    const a1 = at(spy, t), a0 = at(spy, t0);
    if (a1 && a0 && a0 !== a1) pairs.push([v.idx, a1 / a0 - 1]);
  }
  let beta: number | null = null;
  if (pairs.length >= 5) {
    const mx = mean(pairs.map((p) => p[1])), my = mean(pairs.map((p) => p[0]));
    const cov = mean(pairs.map(([y, x]) => (x - mx) * (y - my))), vr = mean(pairs.map(([, x]) => (x - mx) ** 2));
    beta = vr > 0 ? r2(cov / vr) : null;
  }

  /* trading day timeline: each stock sell at its minute after the open; coin sells outside hours counted */
  const hoursTrades: { m: number; gain: number }[] = [];
  let other = 0;
  for (const s of S.sells) { const m = nyMin(new Date(s.t)), w = new Date(s.t).getUTCDay(); if (m >= 0 && m <= 390 && w % 6) hoursTrades.push({ m, gain: r2(s.gain) }); else other++; }
  const openLocal = (() => { const d = new Date(); const ny = parts(d, "America/New_York"), sa = parts(d, "Africa/Johannesburg"); const off = (Number(sa.hour) - Number(ny.hour) + 24) % 24; return (9 * 60 + 30 + off * 60) % 1440; })();

  /* trophies across the season */
  const trophies = [
    ...(awards ?? []).map((a: Row) => ({ kind: a.kind, when: a.kind === "day"
      ? new Date(`${a.period}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
      : `Week of ${new Date(`${a.period}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` })),
    ...(podium ?? []).map((p: Row) => ({ kind: "podium", when: `Stage ${p.stages?.number ?? ""}` })),
  ];

  /* allocation: only on your own page */
  let sectors: [string, number][] | null = null;
  if (mine) {
    const { data: pos } = await admin.from("positions").select("symbol,qty").eq("account_id", who.id);
    const syms = (pos ?? []).map((p: Row) => p.symbol);
    const [{ data: ast }, { data: px }] = syms.length
      ? await Promise.all([admin.from("assets").select("symbol,industry,kind").in("symbol", syms), admin.from("prices").select("symbol,last").in("symbol", syms)])
      : [{ data: [] }, { data: [] }];
    const parts2 = new Map<string, number>();
    for (const p of pos ?? []) {
      const a = (ast ?? []).find((x: Row) => x.symbol === p.symbol), pr = (px ?? []).find((x: Row) => x.symbol === p.symbol);
      const v = num(p.qty) * num(pr?.last);
      const k = a?.kind === "crypto" ? "Crypto" : (a?.industry || "Other");
      parts2.set(k, (parts2.get(k) ?? 0) + v);
    }
    const cash = num((who as Row).cash);
    if (cash > 0) parts2.set("Cash", cash);
    const tot = [...parts2.values()].reduce((t, x) => t + x, 0) || 1;
    sectors = [...parts2.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => [k, r2((v / tot) * 100)]);
  }

  /* analyst notes: simple, honest rules */
  const notes: { kind: "good" | "watch"; text: string }[] = [];
  const you = mine ? "your" : "their";
  if (S.wins.length >= 2 && S.losses.length >= 2) {
    const hw = mean(S.wins.map((s) => s.hold)), hl = mean(S.losses.map((s) => s.hold));
    notes.push(hw >= hl
      ? { kind: "good", text: `${mine ? "Your" : "Their"} winners run longer than ${you} losers (<b>${hw.toFixed(1)} days</b> vs <b>${hl.toFixed(1)}</b>). Cutting losses early is what good traders do.` }
      : { kind: "watch", text: `${mine ? "You hold" : "They hold"} losers longer than winners (<b>${hl.toFixed(1)} days</b> vs <b>${hw.toFixed(1)}</b>). Letting losses run is a common trap.` });
  }
  // fees eating into profit: compared with what the sells would have made without them
  const feesPaid = r2(ordersOf(who.id).reduce((t: number, o: Row) => t + num(o.fee), 0));
  const beforeFees = S.sells.reduce((t, s) => t + s.gain, 0) + feesPaid;
  if (feesPaid >= 1 && beforeFees > 0 && feesPaid / beforeFees >= 0.15) {
    const share = Math.round((feesPaid / beforeFees) * 100);
    notes.push({ kind: "watch", text: share >= 100 ? `Fees have taken all of ${you} profit this stage. Fewer, bigger moves would keep more of it.`
      : `Fees have taken <b>${share}%</b> of ${you} profit this stage. Fewer, better trades would keep more of it.` });
  }
  const recentLoss = S.losses.slice(-4);
  if (recentLoss.length >= 2) {
    const unprotected = recentLoss.filter((s) => !logOf(who.id).some((e) => e.symbol === s.symbol && e.stop_price != null && +new Date(e.at) <= s.t)).length;
    if (unprotected >= 2) notes.push({ kind: "watch", text: `${unprotected === recentLoss.length ? `${mine ? "Your" : "Their"} last ${unprotected} losses` : `${unprotected} of ${mine ? "your" : "their"} last ${recentLoss.length} losses`} had no stop-loss.${mine ? " A stop could have limited them." : ""}` });
  }
  const beatDays = [...S.daily.entries()].filter(([d]) => new Date(`${d}T12:00:00Z`).getUTCDay() % 6).filter(([d, v]) => { const t = +new Date(`${d}T21:00:00Z`); const a1 = at(spy, t), a0 = at(spy, t - DAY); return a1 && a0 && v.idx > a1 / a0 - 1; }).length;
  const tradingDays = [...S.daily.keys()].filter((d) => new Date(`${d}T12:00:00Z`).getUTCDay() % 6).length;
  if (tradingDays >= 2) notes.push({ kind: beatDays * 2 >= tradingDays ? "good" : "watch", text: `${mine ? "You've" : "They've"} beaten the S&P 500 on ${beatDays} of ${tradingDays} days so far.` });
  if (mine) {
    const bySym = new Map<string, number>(); for (const s of S.sells) bySym.set(s.symbol, (bySym.get(s.symbol) ?? 0) + s.gain);
    const totalWin = [...bySym.values()].filter((v) => v > 0).reduce((t, v) => t + v, 0);
    const top = [...bySym.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && totalWin > 0 && top[1] / totalWin > 0.5 && bySym.size > 1) notes.push({ kind: "watch", text: `${Math.round((top[1] / totalWin) * 100)}% of your profit came from one stock (${top[0].replace(/-USD$/, "")}). One bad day there would hit you hard.` });
  }

  /* comparisons: you on the left; only the stats both players have open */
  const rivals = mine ? await Promise.all(accs.filter((a) => a.id !== who.id).map(async (a) => {
    const st = stats(a), theirOpen = await openFor(a);
    return { ticker: a.ticker, color: a.color, rows: shared(open, theirOpen), ...pick(st), h2h: h2h(S, st) };
  })) : null;
  let vs_you = null, youSeries = null, cmpSelf = pick(S);
  if (!mine && me) {
    const MS = stats(me), myOpen = await openFor(me);
    vs_you = { ticker: who.ticker, color: who.color, rows: shared(myOpen, open), ...pick(S), h2h: h2h(S, MS) };
    youSeries = { ticker: me.ticker, series: MS.pts };
    cmpSelf = pick(MS);
  }
  const sorted = rivals?.sort((a, b) => Math.abs(a.price - S.price) - Math.abs(b.price - S.price)) ?? null;

  const lastSnap = S.last;
  const weekStart = (() => { const d = new Date(); const sa = parts(d, "Africa/Johannesburg"); const wdN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(sa.weekday); const back = (wdN + 6) % 7; return +new Date(`${sa.year}-${sa.month}-${sa.day}T00:00:00+02:00`) - back * DAY; })();

  return {
    player: { id: who.player_id, name: who.name, ticker: who.ticker, color: who.color, me: mine, rank, of: accs.length },
    index: { now, prev_close: prevClose, high: series.length ? Math.max(...series.map((p) => p[1])) : 100, low: series.length ? Math.min(...series.map((p) => p[1])) : 100 },
    spx_now: spxSeries.at(-1)?.[1] ?? 100, series: series.length ? series : [[Date.now(), 100]], spx: spxSeries.length ? spxSeries : [[Date.now(), 100]],
    you: youSeries, you_color: me?.color ?? null,
    trades: S.sells.map((s) => ({ t: s.t, kind: "sell", gain: r2(s.gain) })),
    week_from: weekStart,
    value: lastSnap ? num(lastSnap.equity) : num((who as Row).cash), topups: Math.max(0, num((who as Row).deposits) - 1000),
    numbers: { trades: ordersOf(who.id).length, fees: feesPaid, beta, drawdown: S.dip },
    // detail for sections that aren't open is left out entirely
    dna: open.includes("dna") ? { avg_hold_days: S.hold, wins: S.wins.length, sells: S.sells.length, avg_win: r2(mean(S.wins.map((s) => s.gain))),
      avg_loss: r2(Math.abs(mean(S.losses.map((s) => s.gain)))), protected_pct: S.protected,
      cash_pct: lastSnap ? r2((num((who as Row).cash) / Math.max(1, num(lastSnap.equity))) * 100) : 100,
      locks: S.sells.filter((s) => s.source === "stop" && s.gain > 0).length } : null,
    days: open.includes("rhythm") ? days : [], streak, best_weekday: bestW != null ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][bestW] : "–",
    sectors, takeaways: open.includes("notes") ? notes.slice(0, 4) : [],
    hours: open.includes("hours") ? { open_local: openLocal, trades: hoursTrades, other: other ? { n: other } : null } : null,
    trophies,
    open, fresh, more: mine && open.length < SECTIONS.length,
    cmp_self: cmpSelf, rivals: open.includes("compare") ? sorted : null, vs_you: open.includes("compare") ? vs_you : null,
  };
}
