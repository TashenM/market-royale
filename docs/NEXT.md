# Notes for the next update

Collected after 1.0.3. Nothing here is built yet: ship together when the go-ahead is given.

## 1. Easier stock search (player suggestion)

Today: search matches ticker or company name ("apple" finds AAPL), plus a fixed Popular list. Hard for newer players
who don't know what to look for.

- **Browse by category**, with plain names and an icon each, and subgroups inside:
  - Tech: phones and computers, software, chips, social media, AI
  - Food and drink: fast food, drinks, snacks, groceries
  - Shopping: online, stores, clothing and sneakers
  - Entertainment: streaming, gaming, music, sport
  - Cars and transport: electric cars, carmakers, airlines, ride-hailing
  - Health: medicine, healthcare
  - Money: banks, payments, crypto-related
  - Energy: oil and gas, clean energy
  - Travel: hotels, travel sites
  - Funds: whole-market funds like SPY and QQQ, explained simply
  - Data source: Finnhub's company profile (already fetched for logos) gives an industry; map it to these friendly
    groups and hand-place well-known brands in subgroups. Stocks without a match go under "Other".
- **"Brands you know" collections:** short hand-picked lists like Streaming, Gaming, Sneakers, Fast food, EVs.
- **One plain line per company** in results: "Makes the iPhone", "Runs Netflix". Hand-written for the popular
  ~150, the industry name for the rest.
- **Search by what people type:** brand and product names map to the company ("iphone" → AAPL,
  "instagram" → META, "coke" → KO, "chatgpt" → MSFT, "google" → GOOGL).
- **Quick filters:** Under $20, Big today (biggest moves up and down), Steady (low movement).
- **Recently viewed** and a **watchlist (star)** on the Trade tab.
- **Today's movers** strip at the top of Trade.
- Left out on purpose: "popular in our group". With 3–5 players it would reveal what people hold, which goes against
  the hidden-stock feed.

## 2. More life on the dashboard and ladder, closer to real time (player suggestion)

### Closer to real time (what free data allows)

- Today: list and portfolio prices refresh every **5 minutes**, charts run about **15 minutes** behind, and the
  screen only updates when it re-renders.
- **Prices every minute** during market hours (decided: every minute, not every 30 seconds, to match the
  one-minute charts) from Alpaca's free real-time IEX feed. One request covers every stock,
  so data limits aren't an issue. Note: the IEX feed is one exchange, so a price can differ from the official one by
  a few cents.
- **Charts from the same real-time feed** instead of the 15-minute-delayed one.
- **Live push to the app** (Supabase Realtime): earnings, ranks, the feed and prices update on screen as they change,
  with no refresh. The free plan covers a group this size easily.
- Stop-loss and take-profit checks every minute instead of every 5.
- **Usage limits (must hold):**
  - Run every minute only while the market is open, every 5 minutes otherwise: about 16,000 runs a month (free: 500,000).
  - Alpaca: 1–2 requests a minute, all stocks in one request (free: 200 a minute).
  - Finnhub (free: 60 a minute, shared): stop-loss/take-profit checks move to the Alpaca prices already fetched;
    logo lookups stay on the 5-minute schedule; Finnhub is left for players opening a stock page.
  - Live push: one combined update per player per minute, not one message per price change. About 40,000 a month
    (free: 2 million). Per-row updates could reach about 1.2 million, so avoid them.
  - Earnings points every minute: about 5 MB a month (free database: 500 MB). Thin out old days if needed.
- Not possible for free without exposing private keys in the public code: true tick-by-tick streaming.

### Dashboard

- Earnings number ticks to new values, flashing green or red when it moves.
- Today's line: a small intraday chart of your earnings since the open.
- Holdings tick live with small up/down arrows.
- Live rank chip: "2nd · $14 behind JDE", updating as prices move.
- Pop-up moments: "JDE just passed you", "You moved up to 1st", "Your stop-loss sold TSLA".
- A market pulse while open (S&P 500 today, green/red mood) and a "closes in 2h 10m" bar.

### Ladder

- The race chart draws live: lines extend each minute and the leader's line glows.
- Rows slide up or down when places change, with a short flash on the player who moved.
- Live gap meters between neighbours: "$3.20 to catch TASH".
- "Mover of the day" badge on whoever has gained most since the open.
- Group feed reactions show live as they happen.
- A small "live" pulse with the time of the last price update, so it's clear the numbers are fresh.

Later: risk controls parked until real usage is observed. Backups (weekly export) optional.
