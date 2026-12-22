// Market Royale: the game clock. Called by pg_cron every minute, around the clock (crypto never closes).
// Stock work happens while the market is open; crypto prices, stop-losses and price orders are checked every minute.
//  - keeps the market clock and the stock list current
//  - fills orders that waited for the open, at the opening price
//  - refreshes prices of everything held, and takes official closing prices after 4 pm New York
//  - opens and closes weeks and stages, credits top-ups, records portfolio snapshots
import { admin, assets, calendar, clock, cryptoPx, cryptoSnapshots, finnhubQuote, saveLogo, snapshots, tradeSince } from "../_shared/market.ts";
import { CATALOG, CRYPTO } from "../_shared/catalog.ts";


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
  // never two runs at once: if the last one is still going, skip this one
  const { data: got } = await admin.rpc("mr_tick_lock");
  if (got !== true) return Response.json({ ok: true, skipped: "previous run still going" });
  const log: string[] = [];
  const ny = nyParts();
  const fiveMin = ny.minutes % 5 === 0;   // slower chores only every 5 minutes
  try {
    // 1. market clock
    const ck = await clock();
    await admin.from("market_clock").upsert({ id: 1, is_open: ck.is_open, next_open: ck.next_open, next_close: ck.next_close, updated_at: new Date().toISOString() });

    // 2. stock list, once a day
    if (fiveMin && (await meta("assets_synced")) !== ny.date) {
      const list = await assets();
      const rows = list.map((a) => ({ symbol: a.symbol, name: a.name || a.symbol, exchange: a.exchange, fractionable: a.fractionable, updated_at: new Date().toISOString() }));
      for (let i = 0; i < rows.length; i += 1000) {
        const { error } = await admin.from("assets").upsert(rows.slice(i, i + 1000));
        if (error) throw new Error("assets: " + error.message);
      }
      // the stocks and coins the Trade tab shows: their prices are visible to every player
      const cat = [...CATALOG, ...CRYPTO];
      await admin.from("catalog").upsert(cat.map((symbol) => ({ symbol })));
      await admin.from("catalog").delete().not("symbol", "in", `(${cat.map((x) => `"${x}"`).join(",")})`);
      await setMeta("assets_synced", ny.date);
      log.push(`assets ${rows.length}`);
    }

    // 2b. trading calendar (holidays, early closes), once a day, about 5 months ahead
    if (fiveMin && (await meta("calendar_synced")) !== ny.date) {
      const from = new Date(Date.now() - 40 * 86400e3).toISOString().slice(0, 10);
      const to = new Date(Date.now() + 150 * 86400e3).toISOString().slice(0, 10);
      const days = await calendar(from, to);
      const { data: n, error } = await admin.rpc("mr_set_market_days", { p_days: days.map((d) => ({ date: d.date, open: d.open, close: d.close })) });
      if (error) throw new Error("calendar: " + error.message);
      await setMeta("calendar_synced", ny.date);
      log.push(`calendar ${n}`);
    }

    // symbols that matter: held or waiting
    const [{ data: held }, { data: waiting }, { data: coins }] = await Promise.all([
      admin.from("positions").select("symbol"),
      admin.from("orders").select("id,symbol,at_price,created_at").eq("status", "queued"),
      admin.from("assets").select("symbol,pair").eq("kind", "crypto"),
    ]);
    const isCoin = new Set((coins ?? []).map((c) => c.symbol));
    const symbols = [...new Set([...(held ?? []).map((r) => r.symbol), ...(waiting ?? []).map((r) => r.symbol)])].filter((x) => !isCoin.has(x));
    const live: Record<string, number> = {};   // fresh prices to check stop-losses and price orders against

    // crypto: every minute, day and night (one request covers every coin)
    if (coins?.length) {
      try {
        const cs = await cryptoSnapshots(coins.map((c) => c.pair));
        const rows = [];
        for (const c of coins) {
          const snap = cs[c.pair]; const px = cryptoPx(snap);
          if (!snap) continue;
          const last = px?.price ?? Number(snap.latestTrade?.p ?? 0);
          if (!(last > 0)) continue;
          rows.push({ symbol: c.symbol, last, last_at: new Date((px?.at ?? Date.now() / 1000) * 1000).toISOString(),
            prev_close: snap.prevDailyBar?.c ?? null, day_open: snap.dailyBar?.o ?? null, source: "crypto", updated_at: new Date().toISOString() });
          if (px) live[c.symbol] = px.price;
        }
        if (rows.length) await admin.from("prices").upsert(rows);
      } catch (e) { log.push(`crypto: ${String(e).slice(0, 80)}`); }
    }

    if (ck.is_open) {
      // 3. stock orders that waited for the open fill at today's opening price (price orders wait for their price)
      // orders placed while the market is open, in a stock that hadn't just traded, wait for its next trade instead
      const plain = (waiting ?? []).filter((w) => w.at_price == null && !isCoin.has(w.symbol));
      const duringToday = (w: { created_at: string }) => { const p = nyParts(new Date(w.created_at)); return p.date === ny.date && p.minutes >= 9 * 60 + 30; };
      const atOpen = plain.filter((w) => !duringToday(w)), atNext = plain.filter(duringToday);
      if (atOpen.length) {
        const opens: Record<string, number> = {};
        for (const sym of new Set(atOpen.map((w) => w.symbol))) {
          try {
            const q = await finnhubQuote(sym);
            const qDate = q?.t ? nyParts(new Date(q.t * 1000)).date : "";
            if (q?.o > 0 && qDate === ny.date) opens[sym] = q.o;
          } catch { /* try next tick */ }
        }
        for (const w of atOpen) {
          if (!opens[w.symbol]) continue;
          const { error } = await admin.rpc("mr_fill", { p_order: w.id, p_price: opens[w.symbol], p_source: "open" });
          if (error) log.push(`fill ${w.id}: ${error.message}`);
        }
        log.push(`filled at open ${Object.keys(opens).length} symbols`);
      }
      // 4. stock prices every minute: everything held or waiting, plus every stock the Trade tab shows.
      //    One request per feed covers them all (Alpaca free: 200 requests a minute).
      const snap = await snapshots([...new Set([...symbols, ...CATALOG])]);
      {
        const rows = Object.entries(snap).map(([symbol, s]) => ({
          symbol,
          last: s.best?.latestTrade?.p ?? null,
          last_at: s.best?.latestTrade?.t ?? null,
          prev_close: s.sip?.prevDailyBar?.c ?? s.iex?.prevDailyBar?.c ?? null,
          day_open: s.sip?.dailyBar?.o ?? null,
          source: s.best === s.iex ? "iex" : "delayed_sip",
          updated_at: new Date().toISOString(),
        })).filter((r) => r.last != null);
        await admin.from("prices").upsert(rows);
      }
      for (const w of atNext) {
        const p = await tradeSince(w.symbol, Date.parse(w.created_at), snap[w.symbol]?.iex?.latestTrade);
        if (!p) continue;   // nothing has traded since it was placed: keep waiting
        const { error } = await admin.rpc("mr_fill", { p_order: w.id, p_price: p.price, p_source: "next" });
        log.push(error ? `next ${w.id}: ${error.message}` : `next trade filled ${w.id}`);
      }
      // the real-time IEX price, if it's fresh, is what stock stop-losses and price orders check against
      for (const [sym, s] of Object.entries(snap)) {
        const t = s?.iex?.latestTrade, px = Number(t?.p);
        if (px > 0 && Date.now() - Date.parse(t?.t ?? 0) < 120e3) live[sym] = px;
      }
    }

    // 4b. stop-loss and take-profit, every minute: stocks while open, crypto always (no extra requests)
    {
      const { data: exits } = await admin.rpc("mr_live_exits");
      let fired = 0, checked = 0;
      for (const e of exits ?? []) {
        const px = live[e.symbol];
        if (!px) continue;
        checked++;
        const why = e.stop_price != null && px <= Number(e.stop_price) ? "stop"
                  : e.target_price != null && px >= Number(e.target_price) ? "target" : null;
        if (!why) continue;
        const { error } = await admin.rpc("mr_sell", { p_player: e.player_id, p_symbol: e.symbol, p_amount: null, p_qty: null, p_all: true, p_price: px, p_source: why });
        if (error) log.push(`${why} ${e.symbol}: ${error.message}`); else fired++;
      }
      if (exits?.length) log.push(`exits checked ${checked}/${exits.length}, fired ${fired}`);
    }
    // 4c. price orders ("at $X or lower / higher"), every minute against the same fresh prices
    if ((waiting ?? []).some((w) => w.at_price != null)) {
      const { data: n, error } = await admin.rpc("mr_check_price_orders", { p_prices: live });
      if (error) log.push(`price orders: ${error.message}`); else if (n) log.push(`price orders filled ${n}`);
    }
    // 4d. everyone's earnings: every minute while stocks trade, every 5 minutes otherwise (crypto still moves)
    if (ck.is_open || fiveMin) await admin.rpc("mr_snapshot");

    if (ck.is_open) {
      /* stock work for an open market is done above */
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

    // 6. logos and industries: a few every 5 minutes, stocks people hold or trade first, then the catalog, then the rest
    if (fiveMin) {
      const POPULAR = CATALOG;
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
  } finally {
    await admin.rpc("mr_tick_unlock");
  }
});
