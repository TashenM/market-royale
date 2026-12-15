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

### Guide highlight fixes (done on `next`, tested)
- "Stock details" (Trade tour) highlighted a Today's movers card, and too loosely. It now points at the first stock in
  the list and frames just its logo, ticker and description.
- Every tour step now waits for the page to finish scrolling before drawing the highlight (it was measured after a
  fixed 0.38 s, so a slow scroll could leave the box in the wrong place).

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

### Price orders: limit and "rises/drops to" (decided 15 Dec, mockup reviewed on `next`)
- **One picker, either direction.** Players pick any price; the app works out what they mean and says it plainly:
  - Buy below the live price (a limit): "Buys only if NVDA drops to $118.49 or lower."
  - Buy above it (a buy stop, e.g. a breakout): "Buys once NVDA rises to $130.00, or a little higher on a fast move."
  - Sell above (a limit): "Sells only if NVDA rises to $X or higher." Sell below (a stop): "Sells once NVDA drops to
    $X, or a little lower on a fast move."
  - Each ends "Waits until then, or until you cancel." The live price itself isn't allowed ("choose Now").
- **In the ticket:** a row above "Protect this trade" reads "Buy now · At $124.73, the live price". Tapping it swaps the
  number pad for the price picker. Short labels everywhere else: "$118.49 or lower" / "$130.00 or higher" (row, home
  list, ticket). Slider: "Slide to buy $50.00 at $130.00".
- **Setting the price, three ways:** tap the price to type it (same number pad as the amount, blinking cursor, live
  hint "+4.23% from the live price · waits for a climb", then "Use $130.00" / "Keep $118.49"); nudge with − and +
  (0.25% steps); or drag the dot along the rail (the green zone flips side as it crosses the live price, light buzz).
  Quick picks: −5% · −2% · Now · +2% · +5%. Opens at −5% to buy, +5% to sell. While typing, the ticket hides the
  amount shortcuts, cash bar and protect row so everything fits; they come back when done.
- **After placing:** the ticket stamps "Waiting" with "At $130.00 or higher · Until it fills or you cancel". Home: the
  list is titled "Waiting orders" when any priced order is waiting; each row reads "$40.00 at $118.50 or lower".
- **How it works:**
  - A priced buy sets its cash aside when placed; a priced sell sets its shares aside.
  - Checked every minute against the real-time price: stocks while the market is open, crypto around the clock.
    It fills at the real price at that moment: a limit gets your price or better; a rises/drops-to order triggers
    when the price reaches yours and fills at the price then (can be a little past it on a jump). A stock that opens
    past your price fills at the opening price.
  - Waits until it fills, you cancel, or the stage ends (then cancelled; cash or shares freed).
  - A stop-loss or take-profit added to a priced buy is measured from that price, not the live price.
  - Up to 20 waiting orders per player.
- **Guide:** ticket tour adds "Now or at a price"; the stop-loss step points at its own row. Price picker tour:
  "Your price" (tap to type or − and +; below waits for a dip, above for a climb), "Now and yours" (drag the dot),
  "Quick picks" (either way; Now buys at the live price), "What happens". Highlights checked.

### Crypto (player request): decided 15 Dec, mockup reviewed on `next`
- Crypto trades 24/7 (Bitcoin, Ethereum, Solana, XRP, Dogecoin, Cardano, Avalanche, Chainlink to start), priced from
  Alpaca's free crypto data. Overnight and weekend moves count.
- **The week closes Sunday at midnight South Africa time** (22:00 UTC). Stocks stop Friday at the close; crypto keeps
  moving through the weekend. Stage ends move to that Sunday too. Top-ups stay on Mondays. The line under the week
  strip shows the close as "Sun, midnight" (in each player's own time).
- **One total, two divisions:** every earnings figure splits into Stocks and Crypto. Dashboard: a slim two-colour bar
  under the big number (violet stocks, amber crypto).
- **Week strip unchanged.** A small clock button at the end of the line under it opens "Trading hours": Stocks Mon–Fri
  with open–close in your time; Crypto every day, 24 hours; Week ends Sunday, midnight; Top-ups Monday. No other text.
- **Ladder unchanged on screen;** tap any player's total for a breakdown card: total; stocks vs crypto with bars;
  trades; share of sells at a gain; best day; best single trade; days in the green (day by day); how their money is
  split between stocks, crypto and cash. No holdings shown.
- **Open/closed mood stays tied to the stock market.** No always-on crypto chip. When stocks are closed the dashboard
  dims as now, but the crypto half of the stocks/crypto bar stays lit with a soft pulse on its dot, only if you hold
  crypto (your total can still move overnight). Holding no crypto: fully dormant, as today. Badge text unchanged.
- **Trade tab:** a Crypto category marked "Trades 24/7", with a 24/7 tag on each coin.
- **Awards:** crypto trades count toward Day trader and Swing trader, same rules.
- **Guide:** welcome page 1 says "Trade real US stocks and crypto"; page 2's Week rule says Monday to Sunday. Home tour
  adds "Stocks and crypto" (the split bar) and "Trading hours" (the clock button); the week step says stocks trade
  Monday to Friday. Trade tour adds a Crypto step ("trade 24/7, weekends included"). Ladder tour adds the tap for a
  breakdown. All highlights checked against the new layout.
- Cost: the background job runs every minute all the time: about 43,000 runs a month (free limit 500,000).

Parked: Discord posts (see ROADMAP). Risk controls parked until real usage is observed. Backups optional.
