// Market Royale: the game clock. Called every 5 minutes by pg_cron.
//  - keeps the market clock and the stock list current
//  - fills orders that waited for the open, at the opening price
//  - refreshes prices of everything held, and takes official closing prices after 4 pm New York
//  - opens and closes weeks and stages, credits top-ups, records portfolio snapshots
import { admin, assets, calendar, clock, finnhubQuote, saveLogo, snapshots } from "../_shared/market.ts";


function nyParts(d = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function meta(key: string): Promise<string | null> {
  const { data } = await admin.from("mr_meta").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}
const setMeta = (key: string, value: string) => admin.from("mr_meta").upsert({ key, value, updated_at: new Date().toISOString() });

Deno.serve(async (req) => {
  // The secret lives only in Supabase Vault; the database checks it.
  const token = req.headers.get("x-run-token") ?? "";
  const { data: ok } = token ? await admin.rpc("mr_check_run_token", { p_token: token }) : { data: false };
  if (ok !== true) return new Response("forbidden", { status: 403 });
  const log: string[] = [];
  const ny = nyParts();
  try {
    // 1. market clock
    const ck = await clock();
    await admin.from("market_clock").upsert({ id: 1, is_open: ck.is_open, next_open: ck.next_open, next_close: ck.next_close, updated_at: new Date().toISOString() });

    // 2. stock list, once a day
    if ((await meta("assets_synced")) !== ny.date) {
      const list = await assets();
      const rows = list.map((a) => ({ symbol: a.symbol, name: a.name || a.symbol, exchange: a.exchange, fractionable: a.fractionable, updated_at: new Date().toISOString() }));
      for (let i = 0; i < rows.length; i += 1000) {
        const { error } = await admin.from("assets").upsert(rows.slice(i, i + 1000));
        if (error) throw new Error("assets: " + error.message);
      }
      await setMeta("assets_synced", ny.date);
      log.push(`assets ${rows.length}`);
    }

    // 2b. trading calendar (holidays, early closes), once a day, about 5 months ahead
    if ((await meta("calendar_synced")) !== ny.date) {
      const from = new Date(Date.now() - 40 * 86400e3).toISOString().slice(0, 10);
      const to = new Date(Date.now() + 150 * 86400e3).toISOString().slice(0, 10);
      const days = await calendar(from, to);
      const { data: n, error } = await admin.rpc("mr_set_market_days", { p_days: days.map((d) => ({ date: d.date, open: d.open, close: d.close })) });
      if (error) throw new Error("calendar: " + error.message);
      await setMeta("calendar_synced", ny.date);
      log.push(`calendar ${n}`);
    }

    // symbols that matter: held or waiting
    const [{ data: held }, { data: waiting }] = await Promise.all([
      admin.from("positions").select("symbol"),
      admin.from("orders").select("id,symbol").eq("status", "queued"),
    ]);
    const symbols = [...new Set([...(held ?? []).map((r) => r.symbol), ...(waiting ?? []).map((r) => r.symbol)])];

    if (ck.is_open) {
      // 3. orders that waited for the open fill at today's opening price
      if (waiting?.length) {
        const opens: Record<string, number> = {};
        for (const sym of new Set(waiting.map((w) => w.symbol))) {
          try {
            const q = await finnhubQuote(sym);
            const qDate = q?.t ? nyParts(new Date(q.t * 1000)).date : "";
            if (q?.o > 0 && qDate === ny.date) opens[sym] = q.o;
          } catch { /* try next tick */ }
        }
        for (const w of waiting) {
          if (!opens[w.symbol]) continue;
          const { error } = await admin.rpc("mr_fill", { p_order: w.id, p_price: opens[w.symbol], p_source: "open" });
          if (error) log.push(`fill ${w.id}: ${error.message}`);
        }
        log.push(`filled at open ${Object.keys(opens).length} symbols`);
      }
      // 4. prices for everything held or waiting, plus the Trade tab's popular list (every 5 minutes)
      {
        const POPULAR_LIST = ["AAPL", "NVDA", "TSLA", "MSFT", "AMZN", "META", "GOOGL", "AMD", "PLTR", "NFLX", "KO", "DIS", "SPY", "QQQ"];
        const snap = await snapshots([...new Set([...symbols, ...POPULAR_LIST])]);
        const rows = Object.entries(snap).map(([symbol, s]) => ({
          symbol,
          last: s.best?.latestTrade?.p ?? null,
          last_at: s.best?.latestTrade?.t ?? null,
          prev_close: s.sip?.prevDailyBar?.c ?? s.iex?.prevDailyBar?.c ?? null,
          day_open: s.sip?.dailyBar?.o ?? null,
          source: s.best === s.iex ? "iex" : "delayed_sip",
          updated_at: new Date().toISOString(),
        }));
        await admin.from("prices").upsert(rows);
      }
      // 4b. stop-loss and take-profit: checked against the real-time price, sold at that price
      {
        const { data: live } = await admin.rpc("mr_live_exits");
        const bySym = new Map<string, any[]>();
        for (const e of live ?? []) bySym.set(e.symbol, [...(bySym.get(e.symbol) ?? []), e]);
        let fired = 0;
        for (const [sym, rows] of bySym) {
          let q;
          try { q = await finnhubQuote(sym); } catch { continue; }
          const fresh = q?.c > 0 && q.t && Date.now() / 1000 - q.t < 300;
          if (!fresh) continue;
          for (const e of rows) {
            const why = e.stop_price != null && q.c <= Number(e.stop_price) ? "stop"
                      : e.target_price != null && q.c >= Number(e.target_price) ? "target" : null;
            if (!why) continue;
            const { error } = await admin.rpc("mr_sell", { p_player: e.player_id, p_symbol: sym, p_amount: null, p_qty: null, p_all: true, p_price: q.c, p_source: why });
            if (error) log.push(`${why} ${sym}: ${error.message}`); else fired++;
          }
        }
        if (bySym.size) log.push(`exits checked ${bySym.size}, fired ${fired}`);
      }
      if (ny.minutes % 15 < 5) await admin.rpc("mr_snapshot");
    } else if (ny.minutes >= 16 * 60 + 5 && (await meta("closed_for")) !== ny.date) {
      // 5. after the close: official closing prices (Finnhub's last price is the 4 pm close)
      const rows = [];
      for (const sym of symbols) {
        try {
          const q = await finnhubQuote(sym);
          if (q?.c > 0) rows.push({ symbol: sym, last: q.c, last_at: new Date(q.t * 1000).toISOString(), prev_close: q.pc, source: "close", updated_at: new Date().toISOString() });
        } catch { /* keep the last price */ }
        await sleep(1100); // stay inside 60 calls a minute
      }
      if (rows.length) await admin.from("prices").upsert(rows);
      await admin.rpc("mr_snapshot");
      await setMeta("closed_for", ny.date);
      log.push(`closing prices ${rows.length}/${symbols.length}`);
    }

    // 6. logos: a few per run, stocks people hold or trade first, then the popular list, then the rest
    {
      const POPULAR = ["AAPL", "NVDA", "TSLA", "MSFT", "AMZN", "META", "GOOGL", "AMD", "PLTR", "NFLX", "KO", "DIS"];
      const { data: traded } = await admin.from("orders").select("symbol").order("id", { ascending: false }).limit(200);
      const first = [...new Set([...symbols, ...(traded ?? []).map((r) => r.symbol), ...POPULAR])];
      const { data: todo1 } = await admin.from("assets").select("symbol").in("symbol", first).is("logo_checked", null);
      let todo = (todo1 ?? []).map((r) => r.symbol);
      if (todo.length < 12) {
        const { data: todo2 } = await admin.from("assets").select("symbol").is("logo_checked", null).not("symbol", "like", "%.%").order("symbol").limit(12 - todo.length);
        todo = todo.concat((todo2 ?? []).map((r) => r.symbol));
      }
      let got = 0;
      for (const sym of todo.slice(0, 12)) { if (await saveLogo(sym)) got++; await sleep(1100); }
      if (todo.length) log.push(`logos ${got}/${Math.min(todo.length, 12)}`);
    }

    // 7. weeks, stages, top-ups
    const afterClose = !ck.is_open && ny.minutes >= 16 * 60 + 5 && (await meta("closed_for")) === ny.date;
    const { data: adv, error } = await admin.rpc("mr_advance", { p_after_close: afterClose });
    if (error) throw new Error("advance: " + error.message);
    if (adv) log.push(adv);

    return Response.json({ ok: true, open: ck.is_open, log });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, error: String(e), log }, { status: 500 });
  }
});
