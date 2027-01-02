import { ALL as CATALOG, CRYPTO } from "./catalog.js";
const PRE = location.search.includes("preseason");
// ?live: the sample game moves every few seconds, so live updates can be previewed
const LIVE = location.search.includes("live");
let drift = 0, liveTicks = 0;
const EARLY = location.search.includes("early");   // stage open, before its first trading minute
// Sample data for previewing the app without a backend (CONFIG.demo = true).
const ROOKIE = (() => { try { return sessionStorage.getItem("mr.preview") === "1"; } catch { return false; } })();
const me = { id: "me", display_name: "Tashen", color: "#5b5bff", is_admin: !location.search.includes("friend"), ticker: "TASH", guide: location.search.includes("guide") ? {} : { all: true } };
try {   // in preview, you play a brand-new rookie
  if (sessionStorage.getItem("mr.preview") === "1") {
    const n = sessionStorage.getItem("mr.previewName") || "Rookie";
    Object.assign(me, { display_name: n, ticker: (n.toUpperCase().replace(/[^A-Z]/g, "") + "XX").slice(0, 4), is_admin: false,
      guide: JSON.parse(sessionStorage.getItem("mr.previewGuide") || "{}") });
  }
} catch { /* no storage */ }
const players = [
  me,
  { id: "p2", display_name: "Keegan", color: "#ff8a3d", ticker: "KEEG" },
  { id: "p3", display_name: "Aisha", color: "#20c997", ticker: "AISH" },
  { id: "p4", display_name: "Liam", color: "#d14dd6", ticker: "LIAM" },
];

// Race lines for the ladder preview: week 2 (14 to 18 Dec), seen from Thursday 2:30 pm New York.
const RACE_CUT = Date.UTC(2026, 11, 17, 19, 30);
function raceSeries(week) {
  const days = week ? [14, 15, 16, 17, 18] : [7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25];
  const shape = { me: [0.9, 1.3, 0.2], p2: [-0.6, 2.6, 0.3], p3: [0.5, 0.4, 0.15], p4: [-0.2, -0.9, 0.6] };
  return players.map((p, k) => {
    const [a, b, noise] = shape[p.id];
    let seed = 7 + k * 31; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280) - 0.5;
    const out = []; let v = week ? 0 : 0;
    days.forEach((d, di) => {
      for (let m = 15; m <= 390; m += week ? 15 : 60) {
        const t = Date.UTC(2026, 11, d, 14, 30 + m);
        if (t > RACE_CUT) break;
        const prog = (di + m / 390) / days.length;
        v += (a + b * prog * 2) * (week ? 0.55 : 0.5) + rnd() * noise * 8;
        out.push([new Date(t).toISOString(), +v.toFixed(2)]);
      }
    });
    return { id: p.id, name: p.display_name, color: p.color, ticker: p.ticker, me: p.id === "me", series: out, now: out.at(-1)?.[1] ?? 0 };
  });
}
const now = Date.now();
const dropped = new Set(), TEST = new Map(), askNum = (k, d) => Number(new URLSearchParams(location.search).get(k) ?? d);
const testOrder = (o) => { const x = { id: 500 + TEST.size, ...o, status: "queued", at_price: null, created_at: new Date().toISOString(), due: Date.now() + askNum("next", 1100) }; TEST.set(x.id, x); return x; };
async function testWay(o) {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  await pause(askNum("lag", 350));
  if (location.search.includes("lost")) { o.onSlow?.(); await pause(2500); }
  if (location.search.includes("fail")) throw new Error("You only have $12.40 to spend.");
}
const FEE = new URLSearchParams(location.search).has("fees") ? 0.2 : 0;   // ?fees: trading fees already running
const iso = (ms) => new Date(ms).toISOString();
const NAMES = {
  "BTC-USD": "Bitcoin", "ETH-USD": "Ethereum", "SOL-USD": "Solana", "XRP-USD": "XRP", "DOGE-USD": "Dogecoin", "ADA-USD": "Cardano", "AVAX-USD": "Avalanche", "LINK-USD": "Chainlink",
  AAPL: "Apple Inc.", NVDA: "NVIDIA Corporation", TSLA: "Tesla, Inc.", SPY: "SPDR S&P 500 ETF Trust",
  AMD: "Advanced Micro Devices, Inc.", MSFT: "Microsoft Corporation", AMZN: "Amazon.com, Inc.", META: "Meta Platforms, Inc.",
  GOOGL: "Alphabet Inc. Class A", PLTR: "Palantir Technologies Inc.", NFLX: "Netflix, Inc.", KO: "The Coca-Cola Company",
  COIN: "Coinbase Global, Inc.", DIS: "The Walt Disney Company", QQQ: "Invesco QQQ Trust", JPM: "JPMorgan Chase & Co.",
};
const PX = { AAPL: [340.68, 336.1], NVDA: [124.73, 126.4], TSLA: [342.1, 333.8], SPY: [699.8, 697.2], AMD: [401.42, 395.3],
  MSFT: [437.41, 440.2], AMZN: [247.58, 245.9], META: [638.87, 651.17], GOOGL: [268, 266.2], PLTR: [177.24, 171.9],
  NFLX: [59.35, 59.94], KO: [95.51, 96.08], COIN: [98.6, 101.2], DIS: [132.15, 133.17], QQQ: [627.3, 624.1], JPM: [302.51, 303.4] };

for (const sym of CATALOG) if (!PX[sym]) {
  let h = [...sym].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100000;
  const price = 8 + (h % 480) + (h % 97) / 100, move = ((h % 1300) - 650) / 10000;
  PX[sym] = [+price.toFixed(2), +(price / (1 + move)).toFixed(2)];
}
Object.assign(PX, { "BTC-USD": [97412.55, 95880.1], "ETH-USD": [3688.2, 3741.9], "SOL-USD": [214.37, 205.02], "XRP-USD": [2.41, 2.37],
  "DOGE-USD": [0.392, 0.371], "ADA-USD": [1.04, 1.06], "AVAX-USD": [48.9, 46.2], "LINK-USD": [27.15, 26.6] });
const watched = ["NVDA", "KO"];
// sample split of each player's earnings into stocks and crypto, plus the breakdown card's figures
const SPLIT = { me: 0.34, p2: 0.0, p3: 0.62, p4: -0.4 };
const STATS = {
  me: { daily: [["Mon", 1], ["Tue", 1], ["Wed", -1], ["Thu", 1], ["Fri", 1], ["Sat", -1]], trades: 11, wins: 7, sells: 9, best_day: 21.4, best_trade: 18.9, green_days: 4, days: 6, mix: { stocks: 58, crypto: 31, cash: 11 } },
  p2: { daily: [["Mon", 1], ["Tue", -1], ["Wed", 1], ["Thu", 1], ["Fri", -1], ["Sat", -1]], trades: 4, wins: 2, sells: 3, best_day: 12.1, best_trade: 9.6, green_days: 3, days: 6, mix: { stocks: 92, crypto: 0, cash: 8 } },
  p3: { daily: [["Mon", -1], ["Tue", 1], ["Wed", 1], ["Thu", -1], ["Fri", 1], ["Sat", -1]], trades: 17, wins: 9, sells: 14, best_day: 15.8, best_trade: 11.2, green_days: 3, days: 6, mix: { stocks: 30, crypto: 64, cash: 6 } },
  p4: { daily: [["Mon", 1], ["Tue", -1], ["Wed", -1], ["Thu", 1], ["Fri", -1], ["Sat", -1]], trades: 6, wins: 2, sells: 5, best_day: 6.3, best_trade: 5.1, green_days: 2, days: 6, mix: { stocks: 71, crypto: 22, cash: 7 } },
};
const split = (id, v) => { const c = +(v * (SPLIT[id] ?? 0.3)).toFixed(2); return { stocks: +(v - c).toFixed(2), crypto: c }; };

const stage = { id: 1, season_id: 1, number: 1, starts_on: "2026-12-07", ends_on: "2026-12-25", starting_cash: 1000, weekly_topup: 100, points_weight: 1, status: "active" };
const season = { id: 1, number: 0, name: "Test season", starts_on: "2026-12-07", ends_on: "2027-02-26", status: "active" };
const MID = location.search.includes("midseason");
const stages = [stage, ...[2, 3, 4].map((n) => ({ ...stage, id: n, number: n, status: "upcoming",
  starts_on: ["", "", "2026-12-28", "2027-01-18", "2027-02-08"][n], ends_on: ["", "", "2027-01-15", "2027-02-05", "2027-02-26"][n] }))]
  .map((s) => ({ ...s, seasons: season }))
  .map((s) => MID ? { ...s, status: s.number <= 2 ? "finished" : s.number === 3 ? "active" : "upcoming" } : s);

const positions = [
  { symbol: "NVDA", qty: 2.405, cost: 300, since: iso(now - 3 * 864e5) },
  { symbol: "AAPL", qty: 0.733, cost: 240, since: iso(now - 4 * 864e5) },
  { symbol: "TSLA", qty: 0.468, cost: 128, since: iso(now - 4 * 864e5) },
  { symbol: "BTC-USD", qty: 0.0012, cost: 112, since: iso(now - 1 * 864e5) },
  { symbol: "SPY", qty: 0.2, cost: 139.2, since: iso(now - 2 * 864e5) },
].map((p) => ({ ...p, name: NAMES[p.symbol], price: PX[p.symbol][0], prev_close: PX[p.symbol][1], value: +(p.qty * PX[p.symbol][0]).toFixed(2) }));
const invested = positions.reduce((a, p) => a + p.value, 0);
const cash = 316.35;
const queued = [{ id: 91, symbol: "AMD", side: "buy", amount: 50, status: "queued", created_at: iso(now - 3600e3) },
  { id: 92, symbol: "NVDA", side: "buy", amount: 40, status: "queued", at_price: 118.5, at_dir: "down", created_at: iso(now - 1800e3) },
  { id: 93, symbol: "TSLA", side: "buy", amount: 60, status: "queued", at_price: 360, at_dir: "up", created_at: iso(now - 900e3) }];
const deposits = 1100;
const equity = +(cash + invested + 50).toFixed(2);

const curve = [];
for (let i = 0, e = 0; i < 40; i++) { e += Math.sin(i / 3) * 9 + (i > 25 ? 3 : -1); curve.push([iso(now - (40 - i) * 3 * 3600e3), +e.toFixed(2)]); }
curve.push([iso(now), +(equity - deposits).toFixed(2)]);

const ladderRows = () => {
  const rows = [
    { player_id: "p3", display_name: "Aisha", color: "#20c997", earnings: 71.4, equity: 1171.4, earnings_prev: 52.1, week_earnings: 18.2 },
    ROOKIE ? { player_id: "me", display_name: me.display_name, color: me.color, earnings: 0, equity: 1000, earnings_prev: 0, week_earnings: 0 }
      : { player_id: "me", display_name: "Tashen", color: "#5b5bff", earnings: +(equity - deposits + drift).toFixed(2), equity, earnings_prev: 61.0, week_earnings: +(equity - deposits - 70.11 + drift).toFixed(2) },
    { player_id: "p2", display_name: "Keegan", color: "#ff8a3d", earnings: 12.85, equity: 1112.85, earnings_prev: -8.2, week_earnings: 51.3 },
    { player_id: "p4", display_name: "Liam", color: "#d14dd6", earnings: -33.6, equity: 1066.4, earnings_prev: -20.4, week_earnings: -9.75 },
  ].sort((a, b) => b.earnings - a.earnings);
  return rows.map((r, i) => ({ ...r, rank: i + 1, is_me: r.player_id === "me" }));
};

function series(symbol, range) {
  const [last] = PX[symbol] ?? [100];
  const n = { "1D": 78, "1W": 65, "1M": 22, "3M": 64, "1Y": 52 }[range] ?? 40;
  const vol = { "1D": 0.0018, "1W": 0.004, "1M": 0.012, "3M": 0.014, "1Y": 0.03 }[range] ?? 0.01;
  const step = { "1D": 5 * 60e3, "1W": 30 * 60e3, "1M": 86400e3, "3M": 86400e3, "1Y": 7 * 86400e3 }[range] ?? 86400e3;
  let seed = [...symbol + range].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280) - 0.5;
  const pts = []; let p = last;
  for (let i = 0; i < n; i++) { pts.unshift([iso(now - i * step), +p.toFixed(2)]); p = p * (1 - rnd() * vol * 2 - 0.0004); }
  return pts;
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const orders = [
  { id: 91, symbol: "AMD", side: "buy", amount: 50, status: "queued", created_at: iso(now - 3600e3) },
  { id: 88, symbol: "NVDA", side: "sell", amount: 60, status: "filled", fill_price: 128.9, fill_qty: 0.465477, fill_value: 60, realized: 11.4, created_at: iso(now - 26 * 3600e3), filled_at: iso(now - 26 * 3600e3) },
  { id: 80, symbol: "SPY", side: "buy", amount: 139.2, status: "filled", fill_price: 696, fill_qty: 0.2, fill_value: 139.2, created_at: iso(now - 50 * 3600e3), filled_at: iso(now - 50 * 3600e3) },
  { id: 77, symbol: "TSLA", side: "buy", amount: 150, status: "filled", fill_price: 320.5, fill_qty: 0.468, fill_value: 150, created_at: iso(now - 74 * 3600e3), filled_at: iso(now - 74 * 3600e3) },
  { id: 76, symbol: "KO", side: "buy", amount: 40, status: "cancelled", created_at: iso(now - 75 * 3600e3) },
  { id: 70, symbol: "NVDA", side: "buy", amount: 360, status: "filled", fill_price: 105.12, fill_qty: 2.870624, fill_value: 360, created_at: iso(now - 98 * 3600e3), filled_at: iso(now - 98 * 3600e3) },
  { id: 69, symbol: "AAPL", side: "buy", amount: 240, status: "filled", fill_price: 327.4, fill_qty: 0.733, fill_value: 240, created_at: iso(now - 99 * 3600e3), filled_at: iso(now - 99 * 3600e3) },
].map((o) => ({ ...o, accounts: { stage_id: 1 } }));

const EXITS = { NVDA: { symbol: "NVDA", stop_price: 114.75, target_price: 143.5, ref_price: 124.73 }, TSLA: { symbol: "TSLA", stop_price: 325, target_price: null, ref_price: 342.1 } };
export const demo = {
  async session() { return { user: { id: "me", email: "tashen@example.com" } }; },
  onAuth() {},
  async signIn() { await wait(500); },
  async join() { await wait(700); },
  async changePassword() { await wait(400); },
  async createInvite() { await wait(300); return "K7QM-3XPD"; },
  async signOut() {},
  async home() {
    await wait();
    if (PRE) return { stage: null, me, week: null, clock: { is_open: false, next_open: "2026-12-14T14:30:00Z" }, account: null, positions: [], queued: [] };
    return {
      stage: { ...stage, week: 2, season }, me,
      week: { n: 2, starts_at: iso(now - 3 * 86400e3), ends_at: "2026-12-20T22:00:00Z", base: 70.11, earnings: +(equity - deposits - 70.11 + drift).toFixed(2), next_topup: { amount: 100, at: "2026-12-20T22:00:00Z" } },
      clock: { is_open: !location.search.includes("closed"), next_close: iso(now + 3.2 * 3600e3), next_open: iso(now + 20 * 3600e3) },
      account: { cash, deposits, equity: +(equity + drift).toFixed(2), earnings: +(equity - deposits + drift).toFixed(2), reserved: 50 },
      positions: positions.map((p, i) => ({ ...p, price: +(p.price + (i === 0 ? drift / p.qty : 0)).toFixed(2), value: +(p.value + (i === 0 ? drift : 0)).toFixed(2) })),
      queued: [...queued, ...[...TEST.values()].filter((o) => Date.now() < o.due)].filter((o) => !dropped.has(o.id)).slice(location.search.includes("few") ? 2 : 0), curve,
      fee: FEE ? { now: FEE, next: null } : { now: 0, next: { amount: 0.2, from: "2026-12-27T22:00:00Z" } },
      crypto_held: true,
      split: { week: split("me", +(equity - deposits - 70.11 + drift).toFixed(2)), stage: split("me", +(equity - deposits + drift).toFixed(2)) },
      ...(ROOKIE ? { account: { cash: 1000, deposits: 1000, equity: 1000, earnings: 0, reserved: 0 }, positions: [], queued: [], curve: [[iso(now - 3 * 86400e3), 0], [iso(now), 0]],
        week: { n: 2, starts_at: iso(now - 3 * 86400e3), ends_at: iso(now + 1.3 * 86400e3), base: 0, earnings: 0, next_topup: { amount: 100, at: iso(now + 4 * 86400e3) } } } : {}),
    };
  },
  async players() { return players; },
  live(cb) {
    if (!LIVE) return () => {};
    const id = setInterval(() => { liveTicks++; drift += (Math.random() - 0.35) * 9; cb({ id: 1, is_open: true, updated_at: new Date().toISOString() }); }, 6000);
    return () => clearInterval(id);
  },
  async clock() { return { id: 1, is_open: !location.search.includes("closed"), updated_at: new Date().toISOString() }; },
  async recentExits(since) {
    return LIVE && liveTicks === 3 ? [{ symbol: "TSLA", fill_source: "stop", fill_value: 151.2, realized: -8.4, filled_at: new Date().toISOString() }] : [];
  },
  async watchlist() { return [...watched]; },
  async watch(sym, on) { const i = watched.indexOf(sym); if (on && i < 0) watched.unshift(sym); if (!on && i >= 0) watched.splice(i, 1); },
  async more() { try { const r = await fetch("extra.json"); return r.ok ? await r.json() : null; } catch { return null; } },
  async rpc() { return null; },
  async raceDay() {
    await wait(150);
    const open = Date.UTC(2026, 11, 17, 14, 30), cut = RACE_CUT + liveTicks * 60e3;
    const shape = { me: [0.06, 7], p2: [-0.02, 11], p3: [0.03, 5], p4: [-0.05, 6] };
    const ps = players.map((p, k) => {
      const [slope, amp] = shape[p.id]; const series = [];
      for (let t = open; t <= cut; t += 60e3) { const m = (t - open) / 60e3; series.push([iso(t), +(slope * m + Math.sin(m / (18 + k * 5) + k) * amp + (p.id === "me" ? drift : 0)).toFixed(2)]); }
      const now = series.at(-1)?.[1] ?? 0;
      return { id: p.id, name: p.display_name, color: p.color, ticker: p.ticker, me: p.id === "me", series, now, prev: null,
        today_pct: +((now / 1100) * 100).toFixed(2), weeks: null, trophies: { day: p.id === "me" ? 2 : 0, swing: 0 } };
    });
    return { now: iso(cut), day: "2026-12-17", week: null, week_now: 2, stage: { id: 1, number: 1, status: "active" },
      starts_at: iso(open), ends_at: iso(Date.UTC(2026, 11, 17, 21)), today: iso(open), players: ps.sort((a, b) => b.now - a.now) };
  },
  async awards(id) {
    await wait(80);
    if (ROOKIE) return [];
    return id === "me" ? [{ kind: "day", period: "2026-12-15", amount: 18.4 }, { kind: "day", period: "2026-12-09", amount: 9.1 }, { kind: "swing", period: "2026-12-07", amount: 31.2 }] : [];
  },
  async marketDays(from, to) {
    if (PRE) return [{ day: "2026-12-14", open_at: "2026-12-14T14:30:00Z", close_at: "2026-12-14T21:00:00Z", early: false },
      { day: "2027-03-05", open_at: "2027-03-05T14:30:00Z", close_at: "2027-03-05T21:00:00Z", early: false }].filter((d) => d.day >= from && d.day <= to);
    await wait(60);
    const out = [];
    for (let d = new Date(from + "T12:00:00Z"); d <= new Date(to + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
      const day = d.toISOString().slice(0, 10), w = d.getUTCDay();
      if (!w || w === 6 || ["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15"].includes(day)) continue;
      const early = day === "2026-12-24";
      out.push({ day, early, open_at: day + "T14:30:00Z", close_at: day + (early ? "T18:00:00Z" : "T21:00:00Z") });
    }
    return out;
  },
  async race(stageId, week) {
    if (EARLY) return { week: week ?? null, week_now: 1, stage: { id: 1, number: 1, status: "active" }, today: "2026-12-13T05:00:00Z",
      starts_at: "2026-12-14T14:30:00Z", ends_at: week ? "2026-12-18T21:00:00Z" : "2026-12-31T21:00:00Z",
      players: [{ id: "me", me: true, now: 0, name: me.display_name, prev: null, color: me.color, weeks: null, series: [], ticker: me.ticker, trophies: { day: 0, swing: 0 }, today_pct: null },
                { id: "p2", me: null, now: 0, name: "Sam", prev: null, color: "#e0457b", weeks: null, series: [], ticker: "KEEG", trophies: { day: 0, swing: 0 }, today_pct: null }] };
    if (PRE) return { week: null, stage: { id: 1, number: 1, status: "upcoming" }, today: "2026-12-13T05:00:00Z", ends_at: "2026-12-31T21:00:00Z", players: [], week_now: null, starts_at: "2026-12-14T14:30:00Z" };
    await wait(200);
    const ps = raceSeries(week);
    const TRO = { me: { day: 2, swing: 1 }, p2: { day: 1, swing: 0 } };
    ps.forEach((p) => (p.trophies = ROOKIE && p.me ? { day: 0, swing: 0 } : TRO[p.id] ?? { day: 0, swing: 0 }));
    if (ROOKIE) { const r = ps.find((p) => p.me); r.name = me.display_name; r.ticker = me.ticker; r.series = r.series.map(([t]) => [t, 0]); r.now = 0; }
    const today = Date.UTC(2026, 11, 17, 5);
    ps.forEach((p) => {
      const before = p.series.filter(([t]) => new Date(t).getTime() < today).at(-1);
      p.prev = before ? before[1] : 0;
      p.today_pct = +(((p.now - p.prev) / 1100) * 100).toFixed(2);
    });
    if (!week) ps.forEach((p) => {   // weekly results that add up to the stage total
      const end1 = p.series.filter(([t]) => t < "2026-12-12").at(-1)?.[1] ?? 0;
      p.weeks = [+end1.toFixed(2), +(p.now - end1).toFixed(2), null];
    });
    ps.forEach((p) => { if (p.me) { p.now = +(p.now + drift).toFixed(2); } p.split = split(p.id, p.now); p.stats = STATS[p.id]; });
    return { now: new Date(RACE_CUT + liveTicks * 60e3).toISOString(), week_now: 2, stage: { id: 1, number: 1, status: "active" }, week,
      starts_at: week ? "2026-12-14T14:30:00Z" : "2026-12-07T14:30:00Z", ends_at: week ? "2026-12-18T21:00:00Z" : "2026-12-25T21:00:00Z",
      players: ps.sort((a, b) => b.now - a.now) };
  },
  async ladder(stageId) { await wait(); if (PRE) return []; return stageId && stageId !== 1 ? [] : ladderRows(); },
  async seasonTable() {
    if (PRE) return [{ player_id: "me", display_name: me.display_name, color: me.color, points: 0, earnings: 0, stages_won: 0, rank: 1, stage_points: null }, { player_id: "p2", display_name: "Sam", color: "#e0457b", points: 0, earnings: 0, stages_won: 0, rank: 1, stage_points: null }];
    await wait();
    if (MID) {
      const pts = { me: 10 + 7, p2: 7 + 10, p3: 5 + 3, p4: 3 + 5 };
      return players.map((p) => ({ player_id: p.id, display_name: p.display_name, color: p.color, points: pts[p.id], earnings: 0, stages_played: 2, rank: 1, is_me: p.id === "me" }));
    }
    return players.map((p, i) => ({ player_id: p.id, display_name: p.display_name, color: p.color, points: 0, earnings: 0, stages_played: 0, rank: 1, is_me: p.id === "me" }));
  },
  async stages() { return PRE ? [1, 2, 3, 4].map((n, i) => ({ id: n, number: n, status: "upcoming", starts_on: ["2026-12-14", "2027-01-04", "2027-01-25", "2027-02-15"][i], ends_on: ["2027-01-01", "2027-01-22", "2027-02-12", "2027-03-05"][i] })) : stages; },
  async weekResults() {
    if (PRE) return [];
    return [
      { week: 1, player_id: "p3", earnings: 40.2, rank: 1, players: { display_name: "Aisha", color: "#0d8f7a" } },
      { week: 1, player_id: "me", earnings: 31.9, rank: 2, players: { display_name: "Tashen", color: "#2f3beb" } },
      { week: 1, player_id: "p2", earnings: -4.5, rank: 3, players: { display_name: "Keegan", color: "#d6531f" } },
      { week: 1, player_id: "p4", earnings: -12.0, rank: 4, players: { display_name: "Liam", color: "#8a3fd1" } },
    ];
  },
  async stageResults() {
    if (!MID) return [];
    const r = (stage_id, player_id, rank, points) => ({ stage_id, player_id, rank, points });
    return [r(1, "me", 1, 10), r(1, "p2", 2, 7), r(1, "p3", 3, 5), r(1, "p4", 4, 3), r(2, "p2", 1, 10), r(2, "me", 2, 7), r(2, "p4", 3, 5), r(2, "p3", 4, 3)];
  },
  async search(q) {
    await wait(120);
    const s = q.trim().toUpperCase();
    const { catalogMatches } = await import("./catalog.js");
    const hints = catalogMatches(q);
    const named = Object.entries(NAMES).filter(([k, v]) => k.startsWith(s) || v.toUpperCase().includes(s)).map(([symbol, name]) => ({ symbol, name }));
    const out = [...hints.filter((h) => h.why).map((h) => ({ symbol: h.symbol, name: NAMES[h.symbol] ?? h.symbol, why: h.why })), ...named,
      ...hints.map((h) => ({ symbol: h.symbol, name: NAMES[h.symbol] ?? h.symbol }))];
    return out.filter((a, i) => out.findIndex((b) => b.symbol === a.symbol) === i).slice(0, 30);
  },
  async names(symbols) { return symbols.map((s) => ({ symbol: s, name: NAMES[s] ?? s, industry: null })); },
  async prices(symbols) { return symbols.filter((s) => PX[s]).map((s) => ({ symbol: s, last: PX[s][0], prev_close: PX[s][1], updated_at: new Date().toISOString() })); },
  async quote(symbol) {
    await wait();
    const [c, pc] = PX[symbol] ?? [100, 99];
    return { symbol, name: NAMES[symbol] ?? symbol, exchange: "NASDAQ", quote: { c, pc, d: c - pc, dp: ((c - pc) / pc) * 100, o: pc * 1.002, h: c * 1.011, l: pc * 0.992, t: now / 1000 } };
  },
  async bars(symbol, range) { await wait(200); return { points: series(symbol, range) }; },
  async profile(ticker) {
    if (new URLSearchParams(location.search).has("soon")) return { soon: true };
    await wait(300);

    const all = players;
    const who = ticker ? all.find((x) => x.ticker === ticker) ?? all[0] : all[0];
    const mine = who.id === "me";
    const seed = [...who.ticker].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 11);
    let k = seed; const rnd = () => ((k = (k * 1103515245 + 12345) >>> 0) % 10000) / 10000;
    // the stage so far, every 2 hours from Monday 14 Dec
    const t0 = Date.parse("2026-12-14T14:30:00Z"), t1 = Math.max(t0 + 4 * 864e5, Date.now() - 60e3);
    const walk = (drift, vol, r) => { let v = 100, out = []; for (let t = t0; t <= t1; t += 2 * 3600e3) { v *= 1 + drift + (r() - 0.5) * vol; out.push([t, +v.toFixed(2)]); } return out; };
    const target = { me: 106.4, p2: 108.9, p3: 101.7, p4: 96.8 }[who.id] ?? 102;
    let series = walk(0, 0.016, rnd); const endV = series.at(-1)[1];
    series = series.map(([t, v], i, arr) => [t, +(v + (target - endV) * (i / (arr.length - 1))).toFixed(2)]);
    let k2 = 77; const r2 = () => ((k2 = (k2 * 1103515245 + 12345) >>> 0) % 10000) / 10000;
    let spx = walk(0, 0.005, r2); const se = spx.at(-1)[1];
    spx = spx.map(([t, v], i, arr) => [t, +(v + (102.2 - se) * (i / (arr.length - 1))).toFixed(2)]);
    const vals = series.map((q) => q[1]);
    const trades = series.filter((_, i) => i % 5 === 3).map(([t], i) => ({ t, kind: i % 3 === 2 ? "buy" : "sell", gain: (rnd() - 0.38) * 30 }));
    const sells = trades.filter((x) => x.kind === "sell"), wins = sells.filter((x) => x.gain >= 0);
    const days = [];
    for (let i = 0; i < 21; i++) {
      const d = new Date(t0 + i * 864e5), wd = d.getUTCDay(), past = d.getTime() < t1;
      days.push({ d: d.toISOString().slice(0, 10), v: !past ? null : wd % 6 === 0 ? (who.id === "me" ? +((rnd() - 0.45) * 6).toFixed(2) : null) : +((rnd() - 0.42) * 34).toFixed(2) });
    }
    let streak = 0; for (const x of [...days].reverse()) { if (x.v == null) continue; if (x.v > 0) streak++; else break; }
    const tradingDays = days.filter((x, i) => x.v != null && i % 7 < 5).length, beatDays = Math.max(1, Math.round(tradingDays * 0.6));
    const ranks = { me: [3, 3, 2, 2, 2], p2: [1, 2, 1, 1, 1], p3: [2, 1, 3, 3, 3], p4: [4, 4, 4, 4, 4] }[who.id] ?? [2, 2, 2];
    const holdW = mine ? 3.1 : 0.4 + rnd() * 6, holdL = mine ? 0.9 : 0.3 + rnd() * 3;
    const you = !mine ? { ticker: me.ticker, series: (() => { let kk = [...me.ticker].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 11); const rr = () => ((kk = (kk * 1103515245 + 12345) >>> 0) % 10000) / 10000; let w = walk(0, 0.016, rr); const e = w.at(-1)[1]; return w.map(([t, v], i, arr) => [t, +(v + (106.4 - e) * (i / (arr.length - 1))).toFixed(2)]); })() } : null;
    return {
      player: { id: who.id, name: who.display_name, ticker: who.ticker, color: who.color, me: mine, rank: ranks.at(-1), of: all.length },
      index: { now: vals.at(-1), prev_close: vals.at(-5), high: Math.max(...vals), low: Math.min(...vals) },
      spx_now: spx.at(-1)[1], series, spx, you, trades, week_from: Date.parse("2026-12-21T05:00:00Z") < t1 ? Date.parse("2026-12-21T05:00:00Z") : t0 + 2 * 864e5,
      value: +(1100 * vals.at(-1) / 100).toFixed(2), topups: 100,
      numbers: { trades: trades.length, fees: +(trades.length * FEE).toFixed(2), fee_total: FEE ? { paid: +(trades.length * FEE).toFixed(2), trades: trades.length } : { paid: 0, trades: 0 }, trades_week: Math.min(trades.length, 4 + Math.round(rnd() * 5)), beta: mine ? 1.6 : 0.7 + rnd() * 1.6, drawdown: -((Math.max(...vals) - Math.min(...vals.slice(vals.indexOf(Math.max(...vals))))) / Math.max(...vals) * 100) },
      dna: { avg_hold_days: mine ? 2.4 : [0.3, 6.5, 14][who.id === "p2" ? 0 : who.id === "p3" ? 1 : 2], wins: wins.length, sells: sells.length,
        avg_win: +(8 + rnd() * 10).toFixed(2), avg_loss: +(4 + rnd() * 8).toFixed(2), protected_pct: mine ? 72 : 20 + rnd() * 70, cash_pct: mine ? 18 : 5 + rnd() * 40, locks: mine ? 3 : Math.round(rnd() * 3) },
      days, streak, best_weekday: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"][seed % 5],
      sectors: mine ? [["Tech", 46], ["Crypto", 18], ["Cars", 14], ["Funds", 12], ["Cash", 10]] : null,
      takeaways: mine ? [
        { kind: "good", text: `Your winners run longer than your losers (<b>${holdW.toFixed(1)} days</b> vs <b>${holdL.toFixed(1)}</b>). Cutting losses early is what good traders do.` },
        { kind: "watch", text: "3 of your last 4 losses had no stop-loss. A stop could have limited them." },
        { kind: "good", text: `You've beaten the S&P 500 on ${beatDays} of ${tradingDays} days so far.` },
        { kind: "watch", text: "61% of your profit came from one stock (NVDA). One bad day there would hit you hard." },
      ] : [
        { kind: who.id === "p2" ? "good" : "watch", text: who.id === "p2" ? "Trades often and keeps most of them small. Quick in, quick out." : "Holds through dips more than most players." },
        { kind: "good", text: `Has beaten the S&P 500 on ${Math.max(1, tradingDays - 1 - (seed % 2))} of ${tradingDays} days so far.` },
        { kind: "watch", text: `Only ${Math.round(20 + rnd() * 30)}% of positions had a stop-loss.` },
      ],
      rank_hist: ranks,
      // which sections are open, as the server would say (no rules here); ?reveal shows Analyst notes as new
      open: { me: ["rhythm", "compare", "dna", "notes"], p2: ["rhythm", "compare", "dna", "notes", "hours"], p3: ["rhythm", "compare", "dna", "notes", "hours"], p4: [] }[who.id],
      fresh: mine && location.search.includes("reveal") ? ["notes"] : [],
      more: mine,
      cmp_self: { price: 106.4, win: 63, payoff: 1.1, protected: 72, green: 3, dip: -1.2, hold: 2.4 },
      rivals: mine ? [
        { ticker: "KEEG", color: "#ff8a3d", rows: ["price", "win", "payoff", "protected", "green", "dip", "hold"], price: 108.9, win: 50, payoff: 1.9, protected: 24, green: 3, dip: -1.3, hold: 0.3, h2h: [2, 3] },
        { ticker: "AISH", color: "#20c997", rows: ["price", "win", "payoff", "protected", "green", "dip", "hold"], price: 101.7, win: 57, payoff: 1.3, protected: 55, green: 2, dip: -2.4, hold: 6.5, h2h: [4, 1] },
        { ticker: "LIAM", color: "#d14dd6", rows: ["price", "dip"], price: 96.8, win: 33, payoff: 0.8, protected: 40, green: 1, dip: -4.1, hold: 14, h2h: [5, 0] },
      ] : null,
      vs_you: mine ? null : { ticker: who.ticker, color: who.color, rows: who.id === "p4" ? ["price", "dip"] : ["price", "win", "payoff", "protected", "green", "dip", "hold"], price: vals.at(-1), win: Math.round((wins.length / Math.max(1, sells.length)) * 100), payoff: 1.9, protected: 24, green: days.filter((q) => q.v > 0).length, dip: -1.3, hold: 0.3,
        h2h: { p2: [3, 2], p3: [1, 4], p4: [0, 5] }[who.id] ?? [2, 3] },
      you_color: me.color,

      hours: (() => {
        // each sell at its minute after the open (9:30 New York = 16:30 here): busy at the open, a few in the afternoon
        const n = mine ? 12 : 26, trades = [];
        for (let i = 0; i < n; i++) {
          const zone = rnd(), m = zone < 0.45 ? rnd() * 50 : zone < 0.6 ? 120 + rnd() * 60 : zone < 0.85 ? 300 + rnd() * 89 : rnd() * 389;
          trades.push({ m: Math.round(m), gain: +((rnd() - (m < 50 ? 0.3 : 0.55)) * 30).toFixed(2) });
        }
        return { open_local: 16 * 60 + 30, trades, other: mine ? { n: 3 } : null };
      })(),
      trophies: { me: [{ kind: "swing", when: "Week 1" }], p2: [{ kind: "day", when: "Week 1" }, { kind: "day", when: "Week 2" }, { kind: "podium", when: "Stage 1" }], p3: [], p4: [] }[who.id] ?? [],
      // on a friend's page, your own traits are drawn over theirs
      you_dna: mine ? null : { avg_hold_days: 2.4, wins: 5, sells: 8, avg_win: 8.35, avg_loss: 7.92, protected_pct: 72, cash_pct: 18, locks: 3 },
      you_numbers: mine ? null : { trades_week: 6, drawdown: -1.2 },
    };
  },
  async insights(symbol) {
    await wait(350);
    const h = [...symbol].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), r = (k) => ((h >>> k) % 1000) / 1000;
    const px = PX[symbol]?.[0] ?? 100, crypto = /-USD$/.test(symbol);
    // volume through the day is U-shaped: busy at the open and the close
    const avgDay = Math.round((20 + r(3) * 80) * 1e6), ratio = +(0.6 + r(5) * 1.4).toFixed(2), nowMin = 240;
    const w = (m) => 1 + 2.2 * ((m - 195) / 195) ** 2, tot = [...Array(390)].reduce((t, _, m) => t + w(m), 0);
    const cum = (m) => [...Array(Math.max(0, m))].reduce((t, _, i) => t + w(i), 0) / tot;
    const avg = [], today = [];
    for (let m = 0; m <= 390; m += 15) avg.push([m, Math.round(avgDay * cum(m))]);
    for (let m = 0; m <= nowMin; m += 15) today.push([m, Math.round(avgDay * cum(m) * ratio * (0.92 + 0.16 * Math.sin(m / 40)))]);
    const soFar = today[today.length - 1][1], usual = Math.round(avgDay * cum(nowMin));
    return {
      updated_at: new Date(Date.now() - 4 * 60e3).toISOString(),
      volume: crypto ? null : { so_far: soFar, usual_by_now: usual, ratio: +(soFar / usual).toFixed(2), avg_day: avgDay, today, avg, live: !location.search.includes("closed"), session: "2026-12-17" },
      trend: (() => {   // sample numbers that agree with each other: above the averages means it has been rising
        const ma50 = +(px * (0.9 + r(7) * 0.15)).toFixed(2), ma200 = +(px * (0.78 + r(9) * 0.3)).toFixed(2);
        const m = (px / ma50 - 1) * 100, y = (px / ma200 - 1) * 100;
        const perf = { "1W": m * 0.3 + (r(11) - 0.5) * 3, "1M": m * 0.8 + (r(13) - 0.5) * 3, "3M": m * 1.4 + y * 0.3, "YTD": y * 1.5 + (r(17) - 0.5) * 4, "1Y": y * 1.8 + (r(19) - 0.5) * 6 };
        // the same shape as the server: reference closes, turned into % against the live price on the phone
        return { ma50, ma200, refs: Object.fromEntries(Object.entries(perf).map(([k, p]) => [k, +(px / (1 + p / 100)).toFixed(2)])) };
      })(),
      range52: { low: +(px * (0.55 + r(21) * 0.25)).toFixed(2), high: +(px * (1.02 + r(23) * 0.25)).toFixed(2) },
      bumpy: { daily: +(crypto ? 2.5 + r(25) * 2 : 0.8 + r(25) * 3).toFixed(1), vs_market: +(0.7 + r(27) * 2.2).toFixed(1) },
      earnings: crypto ? null : { next: { date: new Date(Date.now() + (3 + Math.round(r(29) * 30)) * 864e5).toISOString().slice(0, 10), when: r(31) > 0.5 ? "amc" : "bmo" },
        last: [["Q4 '25", r(1) > 0.2], ["Q1 '26", r(2) > 0.3], ["Q2 '26", r(4) > 0.25], ["Q3 '26", r(6) > 0.4]].map(([q, beat]) => ({ q, beat })) },
      analysts: crypto ? null : { buy: 10 + Math.round(r(8) * 30), hold: 3 + Math.round(r(10) * 12), sell: Math.round(r(12) * 5) },
      numbers: crypto ? null : { market_cap: (50 + r(14) * 3000) * 1e9, pe: r(16) > 0.1 ? 12 + r(18) * 60 : -1, dividend: r(20) > 0.5 ? r(22) * 2.5 : 0, beta: 0.6 + r(24) * 1.8 },
      news: [
        { headline: `${NAMES[symbol] ?? symbol} ${crypto ? "price moves" : "shares move"} as investors weigh the outlook for next year`, source: "Benzinga", at: new Date(Date.now() - 55 * 60e3).toISOString(), url: "https://www.benzinga.com/" },
        { headline: `What to watch for ${NAMES[symbol] ?? symbol} this week`, source: "Benzinga", at: new Date(Date.now() - 5 * 3600e3).toISOString(), url: "https://www.benzinga.com/" },
        { headline: `Analysts update their views on ${NAMES[symbol] ?? symbol} after recent trading`, source: "Benzinga", at: new Date(Date.now() - 26 * 3600e3).toISOString(), url: "https://www.benzinga.com/" },
      ],
    };
  },
  async allExits() { await wait(80); return Object.values(EXITS); },
  async split(symbol) { const m = /split=(\d+)-(\d+)/.exec(location.search); await wait(60); return m ? { new: +m[1], old: +m[2], day: new Date(Date.now() - 86400e3).toISOString().slice(0, 10) } : null; },
  async exits(symbol) { await wait(60); return EXITS[symbol] ?? null; },
  async protect(symbol, stop, target) {
    await wait(300);
    if (stop == null && target == null) { delete EXITS[symbol]; return { exits: null }; }
    EXITS[symbol] = { symbol, stop_price: stop, target_price: target, ref_price: (PX[symbol] ?? [100])[0] };
    return { exits: EXITS[symbol] };
  },
  async px(symbol) {
    await wait(60);
    const price = +((PX[symbol] ?? [100])[0] * (1 + (Math.random() - 0.5) * 0.0012)).toFixed(2), half = Math.max(0.01, +(price * (/-USD$/.test(symbol) ? 0.0005 : 0.0001)).toFixed(2));
    return { price, bid: +(price - half).toFixed(2), ask: +(price + half).toFixed(2) };
  },
  async order(id) { await wait(60); const o = TEST.get(id); return o && Date.now() > o.due ? { ...o, status: "filled", filled_at: new Date().toISOString() } : o ?? null; },
  async buy(symbol, amount, ex = {}) {
    await testWay(ex);
    const [c] = PX[symbol] ?? [100];
    if (ex.stop || ex.target) EXITS[symbol] = { symbol, stop_price: ex.stop, target_price: ex.target, ref_price: c };
    if (ex.at) return { market_open: true, exits: EXITS[symbol] ?? null, order: { id: 98, symbol, side: "buy", amount, status: "queued", at_price: ex.at, at_dir: ex.at < c ? "down" : "up" } };
    const q = await this.px(symbol), c2 = q.ask;
    return { market_open: true, exits: EXITS[symbol] ?? null, order: testOrder({ symbol, side: "buy", amount, fill_price: c2, fill_qty: (amount - FEE) / c2, fill_value: amount, fee: FEE }) };
  },
  async sell(symbol, o) {
    await testWay(o);
    const [c] = PX[symbol] ?? [100];
    const p = positions.find((x) => x.symbol === symbol);
    const q = o.all ? p.qty : o.amount / c;
    const c2 = (await this.px(symbol)).bid;
    return { market_open: true, order: testOrder({ symbol, side: "sell", sell_all: !!o.all, amount: o.amount ?? null, fill_price: c2, fill_qty: q, fill_value: +(q * c2 - FEE).toFixed(2), fee: FEE }) };
  },
  async cancel(id) {
    await wait(700); dropped.add(id);
    if (location.search.includes("toolate")) return { id, symbol: "NVDA", side: "buy", status: "filled", fill_value: 60, fill_price: (PX.NVDA ?? [100])[0] + 0.02 };
    return { id, status: "cancelled" };
  },
  async activity() {
    if (ROOKIE) return { orders: [], cash: [{ kind: "start", amount: 1000, week: 2, at: iso(now - 2 * 3600e3), accounts: { stage_id: 1 } }] };
    return { orders: orders.map((o) => ({ ...o, fee: o.status === "filled" ? FEE : 0 })), cash: [
      { kind: "topup", amount: 100, week: 2, at: iso(now - 80 * 3600e3), accounts: { stage_id: 1 } },
      { kind: "start", amount: 1000, week: 1, at: iso(now - 100 * 3600e3), accounts: { stage_id: 1 } },
    ] };
  },
  async saveProfile(_id, patch) { Object.assign(me, patch); },
  async saveGuide(_id, guide) { me.guide = guide; try { sessionStorage.setItem("mr.previewGuide", JSON.stringify(guide)); } catch { /* ignore */ } },
  async days(from, to) {
    const base = await this.feed(), within = (e) => Date.parse(e.at) >= Date.parse(from) && (!to || Date.parse(e.at) < Date.parse(to));
    if (PRE || ROOKIE) return base.filter(within);
    // a busy week, including one very busy trader
    const W = { K: { id: "p2", name: "Keegan", color: "#ff8a3d" }, A: { id: "p3", name: "Aisha", color: "#20c997" }, L: { id: "p4", name: "Liam", color: "#d14dd6" }, T: { id: "me", name: "Tashen", color: "#5b5bff", me: true } };
    let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, out = base.filter((e) => e.kind !== "trade"), mid = new Date(now); mid.setHours(0, 0, 0, 0);
    for (let k = 0; k < 9; k++) for (const [w, n] of [["L", 34], ["K", 6], ["A", 3], ["T", k % 3 === 2 ? 0 : 2]]) {
      const open = +mid + 16.5 * 3600e3 - k * 86400e3, room = k ? 6.4 * 3600e3 : Math.max(3600e3, now - open - 16 * 60e3);
      if ([0, 6].includes(new Date(open).getDay()) && w !== "L") continue;
      for (let i = 0; i < n; i++) {
        const sell = i % 2 === 1, amt = +(40 + R() * 260).toFixed(2), busy = w === "L", res = +((R() - (busy ? 0.52 : 0.35)) * (busy ? 3 : 24)).toFixed(2);
        out.push({ key: `o:${k}${w}${i}`, at: iso(open + room * ((i + R()) / n)), kind: "trade", who: { me: false, ...W[w] }, reactions: i === 1 && !busy ? { "🔥": { n: 2, mine: k === 1 } } : {},
          data: { side: sell ? "sell" : "buy", amount: amt, ...(sell ? { result: res, result_pct: +(res / amt * 100).toFixed(1), via: i % 7 === 3 ? "stop" : null, all: true } : {}) } });
      }
    }
    return out.filter(within).sort((a, b) => (a.at < b.at ? 1 : -1));
  },
  async feed() {
    if (PRE) return [{ at: "2026-12-13T16:18:20Z", key: "j:p2", kind: "join", who: { id: "p2", me: null, name: "Sam", color: "#e0457b" }, data: {} }];
    await wait(200);
    const W = (id, name, color) => ({ id, name, color, me: id === "me" });
    const K = W("p2", "Keegan", "#ff8a3d"), A = W("p3", "Aisha", "#20c997"), L = W("p4", "Liam", "#d14dd6"), T = W("me", "Tashen", "#5b5bff");
    const all = [
      { key: "a:day:2026-12-16", at: iso(now - 40 * 60e3), kind: "award", who: K, data: { award: "day", amount: 18.4, period: "2026-12-16" }, reactions: { "👏": { n: 2 } } },
      { key: "o:120", at: iso(now - 18 * 60e3), kind: "trade", who: K, data: { side: "buy", amount: 400 }, reactions: { "🔥": { n: 2, mine: true }, "👀": { n: 1 } } },
      { key: "o:119", at: iso(now - 52 * 60e3), kind: "trade", who: A, data: { side: "sell", amount: 289.6, result: 31.95, result_pct: 12.4, all: true }, reactions: { "👏": { n: 3 } } },
      { key: "o:118", at: iso(now - 3.2 * 3600e3), kind: "trade", who: T, data: { side: "buy", amount: 150 }, reactions: {} },
      { key: "o:117", at: iso(now - 5 * 3600e3), kind: "trade", who: L, data: { side: "sell", amount: 120.4, result: -8.78, result_pct: -6.8 }, reactions: { "💀": { n: 2 }, "😂": { n: 1 } } },
      { key: "w:1:1", at: iso(now - 26 * 3600e3), kind: "week_win", who: A, data: { week: 1, stage: 1, earnings: 40.2 }, reactions: { "🔥": { n: 3 }, "👏": { n: 2, mine: true } } },
      { key: "o:110", at: iso(now - 28 * 3600e3), kind: "trade", who: K, data: { side: "buy", amount: 50 }, reactions: {} },
      { key: "j:p4", at: iso(now - 50 * 3600e3), kind: "joined", who: L, data: {}, reactions: { "👏": { n: 1 } } },
    ];
    return ROOKIE ? all.filter((x) => !x.who.me) : all;
  },
  async logos(symbols) {
    await wait(80);
    return symbols.map((symbol) => ({ symbol, logo_checked: true,
      logo: ["SPY", "QQQ"].includes(symbol) ? null : `https://static2.finnhub.io/file/publicdatany/finnhubimage/stock_logo/${symbol}.png` }));
  },
  async react() { await wait(100); return true; },
};
