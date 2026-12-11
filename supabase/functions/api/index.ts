// Market Royale: player-facing API. Every call needs a signed-in player.
//   { action: "quote", symbol }
//   { action: "bars", symbol, range: "1D"|"1W"|"1M"|"3M"|"1Y" }
//   { action: "buy",  symbol, amount }
//   { action: "sell", symbol, amount? , qty?, all? }
import { admin, bars, clock, finnhubQuote, livePrice } from "../_shared/market.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = await admin.auth.getUser(jwt);
  const user = auth?.user;
  if (!user) return reply({ error: "Please sign in again." }, 401);

  let body: any = {};
  try { body = await req.json(); } catch { return reply({ error: "Bad request." }, 400); }
  const symbol = String(body.symbol ?? "").toUpperCase().trim();
  if (!/^[A-Z.\-]{1,10}$/.test(symbol)) return reply({ error: "Pick a stock first." }, 400);

  try {
    switch (body.action) {
      case "quote": {
        const [q, asset] = await Promise.all([
          finnhubQuote(symbol).catch(() => null),
          admin.from("assets").select("symbol,name,exchange").eq("symbol", symbol).maybeSingle(),
        ]);
        if (!asset.data) return reply({ error: "That stock is not available." }, 404);
        return reply({ ...asset.data, quote: q && q.c > 0 ? q : null });
      }
      case "bars":
        return reply({ symbol, range: body.range, points: await bars(symbol, String(body.range ?? "1M")) });

      case "buy":
      case "sell": {
        const ck = await clock();
        let price: number | null = null, source: string | null = null;
        if (ck.is_open) {
          const p = await livePrice(symbol);
          if (!p) return reply({ error: `We couldn't get a live price for ${symbol}. Try again in a minute.` }, 503);
          price = p.price; source = p.source;
        }
        const amount = body.amount != null ? Number(body.amount) : null;
        const qty = body.qty != null ? Number(body.qty) : null;
        if ((amount != null && !(amount > 0)) || (qty != null && !(qty > 0))) return reply({ error: "Enter an amount above zero." }, 400);

        const { data, error } = body.action === "buy"
          ? await admin.rpc("mr_buy", { p_player: user.id, p_symbol: symbol, p_amount: amount, p_price: price, p_source: source })
          : await admin.rpc("mr_sell", { p_player: user.id, p_symbol: symbol, p_amount: amount, p_qty: qty, p_all: !!body.all, p_price: price, p_source: source });
        if (error) return reply({ error: error.message }, 400);
        if (price != null) await admin.from("prices").upsert({ symbol, last: price, last_at: new Date().toISOString(), source, updated_at: new Date().toISOString() });
        return reply({ order: data, market_open: ck.is_open, next_open: ck.next_open });
      }
      default:
        return reply({ error: "Unknown action." }, 400);
    }
  } catch (e) {
    console.error(e);
    return reply({ error: "Something went wrong on our side. Try again shortly." }, 500);
  }
});
