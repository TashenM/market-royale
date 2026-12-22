// Market Royale: player-facing API. Every call needs a signed-in player.
//   { action: "quote", symbol }
//   { action: "bars", symbol, range: "1D"|"1W"|"1M"|"3M"|"1Y" }
//   { action: "buy",  symbol, amount }
//   { action: "sell", symbol, amount? , qty?, all? }
//   { action: "profile", ticker? }                 (a player's stock page; no ticker = your own)
//   { action: "insights", symbol }                 (volume, trend, past year, earnings, analysts, numbers, news; cached)
//   { action: "protect", symbol, stop?, target? }   (stop-loss / take-profit on the whole position; both null clears)
//   { action: "join", code, email, password, name }   (no sign-in needed: redeems an invite)
import { cryptoBars, cryptoLive, cryptoQuote, cryptoSnapshots } from "../_shared/market.ts";
import { admin, bars, clock, finnhubQuote, saveLogo, livePrice } from "../_shared/market.ts";
import { insights } from "../_shared/insights.ts";
import { profile } from "../_shared/profile.ts";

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
  if (body.action !== "profile" && !/^[A-Z.\-]{1,10}$/.test(symbol)) return reply({ error: "Pick a stock first." }, 400);

  try {
    switch (body.action) {
      case "quote": {
        const { data: a0 } = await admin.from("assets").select("kind,pair").eq("symbol", symbol).maybeSingle();
        if (a0?.kind === "crypto") {
          // crypto: Alpaca's snapshot, any time of day
          const snap = (await cryptoSnapshots([a0.pair]).catch((): Record<string, any> => ({})))[a0.pair];
          const q = cryptoQuote(snap);
          const { data: row } = await admin.from("assets").select("symbol,name,exchange,logo,kind,pair").eq("symbol", symbol).maybeSingle();
          if (q) await admin.from("prices").upsert({ symbol, last: q.c, last_at: new Date().toISOString(), prev_close: q.pc || null, day_open: q.o || null, source: "crypto", updated_at: new Date().toISOString() });
          return reply({ ...row, quote: q, always_open: true });
        }
        const [q, asset] = await Promise.all([
          finnhubQuote(symbol).catch(() => null),
          admin.from("assets").select("symbol,name,exchange,logo,logo_checked,kind").eq("symbol", symbol).maybeSingle(),
        ]);
        if (!asset.data) return reply({ error: "That stock is not available." }, 404);
        if (!asset.data.logo_checked) asset.data.logo = await saveLogo(symbol);
        if (q && q.c > 0) {   // keep list prices fresh for stocks people look at
          const at = new Date((q.t || Date.now() / 1000) * 1000).toISOString();
          await admin.from("prices").upsert({ symbol, last: q.c, last_at: at, prev_close: q.pc || null, source: "quote", updated_at: new Date().toISOString() });
        }
        return reply({ ...asset.data, quote: q && q.c > 0 ? q : null });
      }
      case "profile": {
        // a player's own page; ticker is checked against the stage's players, never trusted as anything else
        const t = typeof body.ticker === "string" && /^[A-Z0-9]{2,8}$/.test(body.ticker.toUpperCase()) ? body.ticker.toUpperCase() : null;
        const out = await profile(user.id, t);
        return reply(out, (out as { error?: string }).error ? 404 : 200);
      }
      case "insights": {
        const { data: a0 } = await admin.from("assets").select("kind,pair").eq("symbol", symbol).maybeSingle();
        if (!a0) return reply({ error: "That stock is not available." }, 404);
        const { data: ck } = await admin.from("market_clock").select("is_open").eq("id", 1).maybeSingle();
        return reply(await insights(symbol, a0.kind === "crypto" ? a0.pair : null, !!ck?.is_open));
      }
      case "bars": {
        const { data: a0 } = await admin.from("assets").select("kind,pair").eq("symbol", symbol).maybeSingle();
        const range = String(body.range ?? "1M");
        const points = a0?.kind === "crypto" ? await cryptoBars(a0.pair, range) : await bars(symbol, range);
        return reply({ symbol, range: body.range, points });
      }

      case "buy":
      case "sell": {
        // sizes must be real, positive and sensible numbers
        const amount = body.amount != null ? Number(body.amount) : null;
        const qty = body.qty != null ? Number(body.qty) : null;
        const at = body.at != null && body.at !== "" ? Number(body.at) : null;
        const bad = (v: number | null, max: number) => v != null && !(Number.isFinite(v) && v > 0 && v <= max);
        if (bad(amount, 10_000_000) || bad(qty, 1_000_000_000) || bad(at, 100_000_000)) return reply({ error: "Enter an amount above zero." }, 400);
        const { data: asset } = await admin.from("assets").select("kind,pair").eq("symbol", symbol).maybeSingle();
        if (!asset) return reply({ error: "That stock is not available." }, 404);
        const crypto = asset.kind === "crypto";

        const ck = await clock();
        const open = crypto || ck.is_open;   // crypto trades around the clock
        let price: number | null = null, source: string | null = null;
        if (open) {
          const p = crypto ? await cryptoLive(asset.pair) : await livePrice(symbol);
          // a quiet stock can go minutes between trades. The last price may be stale, so the order waits and the tick
          // fills it at the next real trade. Coins always have a live quote, so for them this is a real outage.
          if (!p && crypto) return reply({ error: `We couldn't get a live price for ${symbol.replace(/-USD$/, "")}. Try again in a minute.` }, 503);
          if (p) { price = p.price; source = p.source; }
        }
        // a price order: the server works out which way it waits from the live (or last) price
        let dir: string | null = null;
        if (at != null) {
          const ref = price ?? await refPrice(symbol);
          if (!ref) return reply({ error: "We couldn't get a price to compare with. Try again in a minute." }, 503);
          if (Math.abs(at - ref) < 0.005) return reply({ error: "That's the live price. Choose Now to trade straight away." }, 400);
          dir = at < ref ? "down" : "up";
        }
        const stop = num(body.stop), target = num(body.target);
        // protection is measured from the order's price if it has one, else from the live price
        if (body.action === "buy" && (stop != null || target != null)) {
          const ref = at ?? price ?? await refPrice(symbol);
          const err = exitError(stop, target, ref);
          if (err) return reply({ error: err }, 400);
        }
        const fillNow = at == null ? price : null;
        const { data, error } = body.action === "buy"
          ? await admin.rpc("mr_buy", { p_player: user.id, p_symbol: symbol, p_amount: amount, p_price: fillNow, p_source: source, p_at: at, p_dir: dir })
          : await admin.rpc("mr_sell", { p_player: user.id, p_symbol: symbol, p_amount: amount, p_qty: qty, p_all: !!body.all, p_price: fillNow, p_source: source, p_at: at, p_dir: dir });
        if (error) return reply({ error: error.message }, 400);
        if (price != null) await admin.from("prices").upsert({ symbol, last: price, last_at: new Date().toISOString(), source, updated_at: new Date().toISOString() });
        let exits = null;
        if (body.action === "buy" && (stop != null || target != null)) {
          const r = await admin.rpc("mr_set_exits", { p_player: user.id, p_symbol: symbol, p_stop: stop, p_target: target, p_ref: at ?? price ?? await refPrice(symbol) });
          exits = r.error ? { error: r.error.message } : r.data;
        }
        return reply({ order: data, exits, market_open: open, next_open: ck.next_open });
      }

      case "protect": {
        const stop = num(body.stop), target = num(body.target);
        // a waiting price order (with no shares yet) is protected from its own price
        let ref: number | null = null;
        if (stop != null || target != null) {
          const { data: held } = await admin.rpc("mr_waiting_buy_price", { p_player: user.id, p_symbol: symbol });
          ref = held != null ? Number(held) : await refPrice(symbol);
        }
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

const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 1e8 ? Number(v) : null);

// Price that stop-loss / take-profit levels are checked against: live when open, last trade when closed.
async function refPrice(symbol: string): Promise<number | null> {
  const { data: a } = await admin.from("assets").select("kind,pair").eq("symbol", symbol).maybeSingle();
  if (a?.kind === "crypto") return (await cryptoLive(a.pair).catch(() => null))?.price ?? null;
  const p = await livePrice(symbol).catch(() => null);
  if (p) return p.price;
  const q = await finnhubQuote(symbol).catch(() => null);
  return q && q.c > 0 ? q.c : null;
}
function exitError(stop: number | null, target: number | null, ref: number | null): string | null {
  if (!ref) return "We couldn't get a price to check your stop-loss against. Try again in a minute.";
  const p = ref < 1 ? ref.toFixed(4) : ref.toFixed(2);
  if (stop != null && stop >= ref) return `The price has moved to $${p}. Set your stop-loss below that.`;
  if (target != null && target <= ref) return `The price has moved to $${p}. Set your take-profit above that.`;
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
