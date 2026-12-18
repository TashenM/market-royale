# Notes for the next update

Collected after 1.2.2. Nothing here is live yet: ship together when the go-ahead is given.

## Positions: a screen to manage what you own (18 Dec, mockup on `next`)

The list at the bottom of "Your money" only showed value, total gain and shares, and tapping jumped to the stock page.
It becomes a **Positions** screen (`#/positions`), the go-to place to watch and manage what you own, so the
dashboard stays short however much you hold:
- **Dashboard card "Positions":** your three biggest, "5 open ›" in the header and a "Manage all 5 positions" button.
  Tapping one of the three opens the Positions screen with that one already open.
- **Positions screen** (back button, Home tab stays lit), with:
- **Summary strip:** Invested, Worth now, Profit ($ and %), Today.
- **Filter** All / Stocks / Crypto (only when you hold both) and **sort** by Value, Profit or Today.
- **Rows:** value, profit chip ($ and % on what you paid), today's move, and small markers when a stop-loss (green
  when it locks in profit, red otherwise) or take-profit is set. Live every minute like the rest of the dashboard.
- **Tap a row to open it in place:** today's chart with your buy price, stop and target marked (levels outside
  today's range are listed at the edge); avg buy price, shares, you paid, worth now, today, % of your money, held for;
  your stop-loss and take-profit with how far away they are and what they lock in or limit; Buy more, Sell, Protect,
  and "Open TSLA" for the full page. One open at a time; sort and filter stay put through live updates.

To make it real:
- `my_home` positions: add `since` (first filled buy of that symbol in the current stage).
- Exits: the app reads all your own levels in one go (`db.allExits`, already allowed by the existing rules).
- Chart: loads today's line only for the open row, so no extra cost per minute.
- Guide: a home tour step on the Positions card, and a short Positions tour (at a glance, sort and filter, tap one
  to manage it). Check the other home highlights still line up now that the list moved.

## Insights on the stock page (18 Dec, mockup on `next`)

A new **Insights** panel under "Today", written for someone looking at a stock for the first time:
- **Volume:** shares traded today so far, "Busy / Normal / Quiet · 1.4× usual" compared with a normal day *by this
  time of day* (volume is heavy at the open and close, so comparing with a whole day would mislead), a small chart of
  today vs a normal day, and a one-line meaning. Full market (every US exchange), about 15 minutes behind. Not shown
  for coins (only one exchange's volume is available for them, which would mislead). In its place, coins get a short
  note: "No volume for coins. They trade on many exchanges worldwide and we only see one, so the number would
  mislead." with a link "See BTC on TradingView ↗" (tradingview.com/symbols/BTCUSD/, opens in a new tab).
- **Trend:** Uptrend / Downtrend / Mixed from the 50-day and 200-day averages, with 1W, 1M, 3M, YTD, 1Y.
- **Past year:** where the price sits between the year's low and high, and how far below the high.
- **How bumpy:** Calm / Steady / Lively / Wild from the usual daily move, compared with the market, with the
  stop-loss tip.
- **Earnings:** next date and time, and beat/miss for the last 4 quarters. **Analysts:** buy / hold / sell split.
- **Key numbers:** company value, P/E, dividend, swings vs market. **In the news:** 3 latest headlines.

Speed and cost (nothing added to the every-minute job):
- The panel loads on its own after the page is up, only when you scroll near it; the price and chart don't wait.
- One request per stock, cached on the phone for 5 minutes and on the server (an `insights` cache table): volume
  refreshes every 5 minutes while the market is open, news every 15 minutes, the rest once a day. A stock nobody
  opens costs nothing.
- Sources: volume, trend, past year, performance and bumpiness from Alpaca daily and 15-minute bars (full-market
  SIP data, which is free when it's 15+ minutes old); earnings, analysts and key numbers from Finnhub; news from
  Alpaca (Benzinga).
- Before building: a test call from the server to confirm Finnhub's free plan returns analyst ratings and key
  numbers for our key. Anything it doesn't return is simply left out of the panel.
