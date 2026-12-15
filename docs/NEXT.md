# Notes for the next update

Collected 15 Dec after 1.1.0. Nothing here is live yet: ship together when the go-ahead is given.
(The logo fix is already made on the `next` branch.)

## Fixes

### Logo tiles showing ticker letters (done on `next`, tested)
- In Today's movers (Trade tab), the green/red text style also matched the logo tile, so the ticker letters showed
  through on top of logos. Same risk on the buy/sell ticket header.
- Fix: once a logo loads, its letters are hidden everywhere, whatever other style matches; the movers strip uses its
  own class. Tested with transparent logos: 6 tiles showed letters before, none after.

### Security review of the player-raised concerns (checked against the live database and code)

1. **Two buys at the same moment (race condition): safe.** The buy and sell functions lock your account (and the
   holding, for sells) before checking cash or shares, so simultaneous orders run one after another. Cancelling an
   order at the moment it fills is also safe: both lock the order and re-check its status.
   - To add: database rules as a second line of defence: cash can never go below $0, share counts must be above 0,
     order amounts and share counts must be above 0.
2. **Bad input from the app: mostly safe.** Prices come from the server, never from the app. The server already
   rejects zero, negative and non-numbers, unknown stocks and malformed tickers.
   - To add: reject "Infinity" and absurd sizes (over $10,000,000) with a clear message.
3. **Sign-in token in the browser (XSS): low risk.** Every player name, ticker and colour is escaped before it's
   shown; colours are limited to #RRGGBB and tickers to 2–5 letters by the database; pop-ups use plain text. The
   page only runs its own scripts (content security policy), so injected script wouldn't run even if text slipped
   through. Keeping the token in the browser is standard for this kind of app; moving it to a server cookie would
   need a server, which GitHub Pages doesn't have.
4. **What other players can see: one real leak to fix.**
   - Fine: other players can't read your trades, holdings, cash, stop-loss settings, snapshots or email. The ladder
     and race show names, tickers, colours and earnings only.
   - **Leak:** the shared price list is refreshed every minute for the catalog plus every stock anyone holds. A player
     who queried that list directly could spot an unusual ticker being refreshed and work out what someone owns,
     which defeats the hidden-stock feed.
     Fix: the price list shows catalog stocks to everyone, other stocks only to players who hold, have queued or
     starred them.
   - Minor: each player's welcome-guide progress is readable by others. Harmless, but hide it from other players.
   - Minor: the first-time-viewed timestamp on a stock's logo record hints that someone looked at it. Hide that column.
5. **Fill price freshness:** a live trade fills at the latest real-time price, accepted if it's up to 3 minutes old.
   On a thinly traded stock that could be slightly stale. Tighten to 90 seconds.

## Improvements

### Stop-loss and take-profit on a waiting order (player request)
- Real brokers allow this: a "bracket" order attaches a stop-loss and take-profit to a buy, including one placed
  while the market is closed. They start working once the buy fills.
- Today: you can already set them on the buy ticket when placing a waiting order, but you can't add or change them
  after it's waiting (the setting only appears once you own shares).
- Build: an "Add stop-loss / take-profit" button on each waiting buy (home, Waiting for the open) and on the stock
  page when you have a waiting buy but no shares yet. Levels are checked against the last price, as now.
- At the open, if the price jumps past a level, it sells at the next minute's real price (not at the level), the
  same as a real stop order. Cancelling a waiting buy clears its levels if you don't own that stock.
- **Can timing fake extra balance? No.** Waiting orders fill at the real opening price; stop-loss and take-profit
  sell at the real price when checked, never at the level you set; cash is deducted when the order is placed and
  refunded only if cancelled before it fills. The only small edge is the price-freshness window above.

### Crypto (player request): decided 15 Dec, mockup on `next`
- Crypto trades 24/7 (Bitcoin, Ethereum, Solana, XRP, Dogecoin, Cardano, Avalanche, Chainlink to start), priced from
  Alpaca's free crypto data. Overnight and weekend moves count.
- **The week now closes on Sunday** at midnight New York time (Monday 07:00 in South Africa). Stocks stop Friday at
  the close; crypto keeps moving through the weekend. Stage ends move to that Sunday too. Top-ups stay on Mondays.
- **One total, two divisions:** every earnings figure splits into Stocks and Crypto. Dashboard: a slim two-colour bar
  under the big number (violet stocks, amber crypto). Week strip: Saturday "Crypto", Sunday "Close".
- **Ladder unchanged on screen;** tap any player's total for a breakdown card: total; stocks vs crypto with bars;
  trades; share of sells at a gain; best day; best single trade; days in the green (day by day); how their money is
  split between stocks, crypto and cash. What they hold stays hidden. The Ladder tour mentions the tap.
- **Trade tab:** a Crypto category marked "Trades 24/7", with a 24/7 tag on each coin.
- Cost: the background job runs every minute all the time: about 43,000 runs a month (free limit 500,000).
- Open questions: does crypto count toward the daily Day trader / weekly Swing trader awards (suggest yes, same
  rules)? Close at Sunday midnight New York, or Sunday midnight South Africa time?

Parked: Discord posts (see ROADMAP). Risk controls parked until real usage is observed. Backups optional.
