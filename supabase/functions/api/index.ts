// Market Royale: player-facing API. Every call needs a signed-in player.
//   { action: "quote", symbol }
//   { action: "bars", symbol, range: "1D"|"1W"|"1M"|"3M"|"1Y" }
//   { action: "buy",  symbol, amount }
//   { action: "sell", symbol, amount? , qty?, all? }
//   { action: "protect", symbol, stop?, target? }   (stop-loss / take-profit on the whole position; both null clears)
//   { action: "join", code, email, password, name }   (no sign-in needed: redeems an invite)
import { admin, bars, clock, finnhubQuote, saveLogo, livePrice } from "../_shared/market.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-mr-action",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.headers.get("x-mr-action") === "join") return join(req);
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = await admin.auth.getUser(jwt);
  const user = auth?.user;
  if (!user) return reply({ error: "Please sign in again." }, 401);
  // players only, and a light limit so one player can't use up the shared price allowance
  const [{ data: player }, { data: hits }] = await Promise.all([
    admin.from("players").select("id").eq("id", user.id).maybeSingle(),
    admin.rpc("mr_api_hit", { p_player: user.id }),
  ]);
  if (!player) return reply({ error: "This game is invite only." }, 403);
  if ((hits ?? 0) > 60) return reply({ error: "That's a lot of requests at once. Wait a minute and try again." }, 429);

  let body: any = {};
  try { body = await req.json(); } catch { return reply({ error: "Bad request." }, 400); }
  const symbol = String(body.symbol ?? "").toUpperCase().trim();
  if (!/^[A-Z.\-]{1,10}$/.test(symbol)) return reply({ error: "Pick a stock first." }, 400);

  try {
    switch (body.action) {
      case "quote": {
        const [q, asset] = await Promise.all([
          finnhubQuote(symbol).catch(() => null),
          admin.from("assets").select("symbol,name,exchange,logo,logo_checked").eq("symbol", symbol).maybeSingle(),
        ]);
        if (!asset.data) return reply({ error: "That stock is not available." }, 404);
        if (!asset.data.logo_checked) asset.data.logo = await saveLogo(symbol);
        if (q && q.c > 0) {   // keep list prices fresh for stocks people look at
          const at = new Date((q.t || Date.now() / 1000) * 1000).toISOString();
          await admin.from("prices").upsert({ symbol, last: q.c, last_at: at, prev_close: q.pc || null, source: "quote", updated_at: new Date().toISOString() });
        }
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
        const stop = num(body.stop), target = num(body.target);
        // check the protection before spending any money
        if (body.action === "buy" && (stop != null || target != null)) {
          const ref = price ?? await refPrice(symbol);
          const bad = exitError(stop, target, ref);
          if (bad) return reply({ error: bad }, 400);
        }
        const qty = body.qty != null ? Number(body.qty) : null;
        if ((amount != null && !(amount > 0)) || (qty != null && !(qty > 0))) return reply({ error: "Enter an amount above zero." }, 400);

        const { data, error } = body.action === "buy"
          ? await admin.rpc("mr_buy", { p_player: user.id, p_symbol: symbol, p_amount: amount, p_price: price, p_source: source })
          : await admin.rpc("mr_sell", { p_player: user.id, p_symbol: symbol, p_amount: amount, p_qty: qty, p_all: !!body.all, p_price: price, p_source: source });
        if (error) return reply({ error: error.message }, 400);
        if (price != null) await admin.from("prices").upsert({ symbol, last: price, last_at: new Date().toISOString(), source, updated_at: new Date().toISOString() });
        let exits = null;
        if (body.action === "buy" && (stop != null || target != null)) {
          const r = await admin.rpc("mr_set_exits", { p_player: user.id, p_symbol: symbol, p_stop: stop, p_target: target, p_ref: price ?? await refPrice(symbol) });
          exits = r.error ? { error: r.error.message } : r.data;
        }
        return reply({ order: data, exits, market_open: ck.is_open, next_open: ck.next_open });
      }

      case "protect": {
        const stop = num(body.stop), target = num(body.target);
        const ref = stop == null && target == null ? null : await refPrice(symbol);
        const { data, error } = await admin.rpc("mr_set_exits", { p_player: user.id, p_symbol: symbol, p_stop: stop, p_target: target, p_ref: ref });
        if (error) return reply({ error: error.message }, 400);
        return reply({ exits: data, ref });
      }
      default:
        return reply({ error: "Unknown action." }, 400);
    }
  } catch (e) {
    console.error(e);
    return reply({ error: "Something went wrong on our side. Try again shortly." }, 500);
  }
});

const num = (v: unknown) => (v == null || v === "" ? null : Number(v) > 0 ? Number(v) : null);

// Price that stop-loss / take-profit levels are checked against: live when open, last trade when closed.
async function refPrice(symbol: string): Promise<number | null> {
  const p = await livePrice(symbol).catch(() => null);
  if (p) return p.price;
  const q = await finnhubQuote(symbol).catch(() => null);
  return q && q.c > 0 ? q.c : null;
}
function exitError(stop: number | null, target: number | null, ref: number | null): string | null {
  if (!ref) return "We couldn't get a price to check your stop-loss against. Try again in a minute.";
  if (stop != null && stop >= ref) return `Your stop-loss has to be below the current price of $${ref.toFixed(2)}.`;
  if (target != null && target <= ref) return `Your take-profit has to be above the current price of $${ref.toFixed(2)}.`;
  return null;
}

// Redeems a one-time invite code and creates the player's account.
async function join(req: Request) {
  let b: any = {};
  try { b = await req.json(); } catch { return reply({ error: "Bad request." }, 400); }
  const code = String(b.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^(.{4})(.{4})$/, "$1-$2");
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  const name = String(b.name ?? "").trim().slice(0, 20);
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return reply({ error: "Invite codes look like K7QM-3XPD." }, 400);
  if (!name) return reply({ error: "Enter the name other players will see." }, 400);
  if (!/^\S+@\S+\.\S+$/.test(email)) return reply({ error: "Enter a valid email address." }, 400);
  if (password.length < 8) return reply({ error: "Use a password of at least 8 characters." }, 400);

  // claim the code first so two people can't use it at once
  const now = new Date().toISOString();
  const stale = new Date(Date.now() - 2 * 60e3).toISOString();
  const { data: claimed } = await admin.from("invites").update({ claimed_at: now })
    .eq("code", code).is("used_at", null).gt("expires_at", now)
    .or(`claimed_at.is.null,claimed_at.lt.${stale}`).select("code").maybeSingle();
  if (!claimed) return reply({ error: "That invite code isn't valid or has already been used." }, 400);

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { invited: true }, user_metadata: { display_name: name } });
  if (error || !data.user) {
    await admin.from("invites").update({ claimed_at: null }).eq("code", code);
    const taken = /already|registered|exists/i.test(error?.message ?? "");
    return reply({ error: taken ? "That email already has an account. Sign in instead." : "Couldn't create the account. Try again." }, 400);
  }
  // make sure the player profile exists before marking the code used (the database also does this by itself)
  const made = await admin.rpc("mr_make_player", { p_user: data.user.id });
  const used = await admin.from("invites").update({ used_by: data.user.id, used_at: new Date().toISOString() }).eq("code", code);
  if (made.error || used.error) console.error("join", made.error?.message, used.error?.message);
  return reply({ ok: true });
}
