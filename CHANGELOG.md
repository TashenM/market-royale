# Changelog

Every release is tagged in git (for example `v0.1.0`) and shipped as a folder named after its version.
Versions follow major.minor.patch: patch for fixes, minor for new features, major for game-changing rule changes.

## 1.5.1 (22 December 2026)

- Fixed: buying or selling a quiet stock often failed with "We couldn't get a live price". Some small stocks go minutes
  between trades. Your order is now accepted, shows as Waiting, and fills at the stock's next real trade.
- You can cancel it while it waits. If nothing trades before the close, it fills at the next opening price.
- Orders at a price you choose can be placed on quiet stocks too.

## 1.5.0 (22 December 2026): trading fees

**From Monday 28 December, midnight South African time, every buy and every sell costs 20c.** It switches on by itself;
trades are free until then.
- Buying: the fee comes out of the amount you type. A $100 buy takes exactly $100: 20c is the fee, $99.80 buys shares.
- Selling: the fee comes off what you get back. Stop-loss and take-profit sales count too.
- It goes by when an order fills, so an order placed before the start that fills after it pays the fee.
- Cancelled orders are free, and so is the automatic cash-in when a stage ends.
- Earnings, the Ladder, points and awards are all after fees.

**Where you'll see it**
- Order screen: the fee on the slider, and the price you need to be in profit.
- Receipts and your trade history show the fee on each trade.
- Positions: the break-even price of each holding.
- Your stock page: total fees under your trades, and an analyst note if they take a big share of your profit.
- A short note the first time you place an order after fees start.

**Fixes**
- The "Break even" stop-loss covers the fee for selling.
- The Protect screen no longer squeezes the logo and price when the text is long.

## 1.4.4 (22 December 2026)

- A card on the dashboard lets everyone know that trading fees start on Monday 28 December: 20c for each buy and each sell.
  Trades are free until then. Tap "Got it" and it's gone for good on that device; otherwise it goes by itself when fees start.

## 1.4.3 (21 December 2026)

- Fixed: the "Today" figure next to Week and Stage on the dashboard could be wrong. It now matches your account's real change
  for the day, including stocks you sold that day and anything you bought that day (counted from what you paid).
- Before the market opens, that figure is labelled with the day it covers (for example "Friday") instead of "Today".
- Positions: a holding bought today now shows its gain or loss from what you paid, not from the previous close.
- Only the display was affected. Earnings, rankings and points were always correct.

## 1.4.2 (21 December 2026)

- Fixed: the top of player pages was squashed and slid under the blurred strip at the top of the screen.

## 1.4.1 (19 December 2026)

- Fixed: player pages showed "Couldn't load this player" for everyone.
- Player pages show "Coming soon" until they open on Monday 21 December.

## 1.4.0 (19 December 2026): your own stock

**Your stock: a page for every player**
- Every player is treated like a stock: a share price that starts at 100.00 each stage and moves with your returns.
  Open yours from "Your stock" on the dashboard, or tap any player's row on the Ladder (yours included).
- The page: share price and today's move, a Week / Stage chart against the S&P 500 with your sells marked,
  Fundamentals, Trading DNA (your style, win rate, wins vs losses, stop-loss habits), Comparison with another player,
  When you trade best (the trading day as a timeline), Rhythm (green and red days), Trophies, Allocation and
  Analyst notes. Tap ⓘ on a section for what each figure means.
- Some sections appear over time as more of your trading is tracked. A section that has just appeared is marked New
  for a day.
- Privacy: a friend's page never shows what they hold. Their allocation is marked Private, and nothing on their page
  names a stock.

**Fixes**
- The pop-up message no longer leaves a blurry white pill at the top of the screen on iPhones.
- Insights headlines show the website they're from instead of "Fiscal.ai".
- Guides: only one can run at a time (one could start twice and stack), and swiping on a guide's bubble no longer
  scrolls the page behind it.

## 1.3.1 (18 December 2026): guide and Positions fixes

- Guide: the page behind it can't be scrolled by hand any more, and the highlight now stays on its target when a
  screen redraws (live prices, your stop-loss levels arriving), instead of drifting or jumping to the corner.
- Positions: Value, Profit and Today now each show a different view, not just a different order. Profit leads with
  your profit, Today with today's move (both sorted by the $ shown). With a single position, sort and filter are hidden.
- Insights are now cached on the server as intended (the server wasn't allowed to save them, so each open fetched
  everything again).

## 1.3.0 (18 December 2026): Positions and Insights

**Positions**
- A new Positions screen, the place to watch and manage everything you own. The dashboard shows your three biggest
  with "Manage all 5 positions"; tap one to jump straight to it.
- At the top: invested, worth now, profit and today. Sort by value, profit or today; filter stocks or crypto.
- Each position shows its value, profit, today's move, and whether a stop-loss (green when it locks in profit) or
  take-profit is set. Tap one to open it: today's chart with what you paid and your levels marked, average buy price,
  shares, % of your money, how long you've held it, your stop-loss and take-profit with how far away they are, and
  Buy more, Sell and Protect right there.

**Insights on the stock page**
- Volume: shares traded today against a normal day at the same time of day (Busy / Normal / Quiet), counting every
  US exchange, about 15 minutes behind. Coins say why there's no volume and link to TradingView.
- Trend (above or below the 50-day and 200-day averages) with 1W, 1M, 3M, YTD and 1Y; where the price sits in the
  past year; how bumpy it usually is; next earnings and the last four results; what analysts say; key numbers; and
  the three latest headlines.
- Loads on its own after the page is up and only when you scroll near it, cached so each stock is fetched at most
  every few minutes. Nothing added to the every-minute job.

**Guide**
- A short tour of the Positions screen, a step on the dashboard for the Positions card, and a one-time pointer to
  Insights.

## 1.2.2 (17 December 2026): smoother sliders

- The stop-loss / take-profit slider follows your finger to the cent instead of jumping in 0.5% steps (about $1.70 a
  jump on a $340 stock). The scale is curved: more room near today's price for fine tweaks, quicker further out.
  A light tick on each whole percent, a firmer one when it snaps to break even.
- The "at a price" slider gets the same curved scale and whole-percent ticks.
- Coins under $1: the price picker, quick picks and typed prices keep 4 decimals (they were rounded to cents).

## 1.2.1 (17 December 2026): stop-loss fixes and profit-lock stops

**Fixes**
- A stop-loss or take-profit could be blocked when a sell order was already waiting for the same stock (for example
  "sell at $160 or higher"). They now always go through, and the waiting sell is cancelled with "Your stop-loss sold
  it first."
- Stop-loss and take-profit levels on coins under $1 (like Dogecoin) were rounded to cents, which could put a stop
  above the price and sell straight away. They now keep 4 decimals.
- No more zooming in when you tap twice quickly. Pinch-to-zoom still works.

**Protect: locking in profit is clear**
- The slider shows what you paid, with the stretch up to today's price in green.
- When you own the stock, the cards lead with money against what you paid. A stop-loss above your buy price turns
  green and says "Locks in profit"; at it, "Break even"; below it, "Limits your loss".
- A Break even quick pick when you're up, and new stops start in the green.
- "Up $32.10 on what you paid" under the name, a short guide the first time, and a pop-up when a stop sells at a gain:
  "Your stop-loss sold TSLA and locked in +$24.10".
- If the price moves while you're setting a level: "The price has moved to $X. Set your stop-loss below that."

**Stop-loss warning**
- While a stop-loss is on, a small note says the price isn't guaranteed (it sells at the next price seen, which can be
  lower after a jump), with a tip for your situation.

## 1.2.0 (15 December 2026): crypto, price orders and a safer game

**Crypto, 24/7**
- Eight coins to trade around the clock, weekends included: Bitcoin, Ethereum, Solana, XRP, Dogecoin, Cardano,
  Avalanche and Chainlink. Find them under Crypto on the Trade tab or by searching "bitcoin", "eth" and so on.
- Overnight and weekend moves count. The week now ends Sunday at midnight (South Africa time); stocks still trade
  Monday to Friday. Top-ups land on Monday.
- Your total is split in two: stocks and crypto, shown as a bar on the dashboard. When stocks are closed and you hold
  crypto, the crypto half stays lit.
- Crypto counts toward the Day trader and Swing trader awards under the same rules.
- A small clock button under the week strip opens the trading hours.

**Price orders**
- Buy or sell at a price of your choosing: type it, tap − and +, drag the dot, or use the quick picks
  (−5%, −2%, Now, +2%, +5%).
- Both directions work: "$118.50 or lower" waits for a dip; "$360.00 or higher" waits for a rise (on a fast move it
  can fill a little higher). Cash is set aside while it waits. Cancel any time.

**Stop-loss and take-profit on waiting orders**
- Add or change them from the Waiting orders list on the dashboard (shield button) or from the stock page while a
  buy is waiting. They take effect once the order fills.

**Ladder breakdown**
- Tap any player's total for a quick breakdown: stocks vs crypto, trades, sold at a gain, best day, best single
  trade, days in the green and how their money is split. What they hold stays hidden.

**Safety**
- The database now refuses negative cash, zero or negative shares and order sizes; absurd sizes are rejected.
- Prices of stocks outside the catalogue are visible only to players who hold, wait on or star them.
- Other players' guide progress and internal logo checks are hidden.
- Live prices must be under 90 seconds old to count (was 3 minutes).

**Fixes**
- Ticker letters no longer show through behind logos in the movers strip.
- The welcome guide and tours cover crypto, price orders and the breakdown; the "Stock details" highlight now fits
  the logo and name, and highlights wait for scrolling to settle.
- Waiting orders: the description wraps instead of being cut off.

## 1.1.0 (14 December 2026): live and easier search

**Live, every minute while the market is open**
- Prices, everyone's earnings, the dashboard, the Ladder and stop-loss/take-profit checks update every minute
  (every 5 minutes when the market is closed). Screens update in place, no refresh needed.
- Today's stock charts are real time (from the free IEX feed, one exchange; prices can differ from the official one
  by a few cents). Longer ranges are unchanged.
- Dashboard: earnings tick and flash green or red; a Today view with your line since the open; holdings show small
  up/down arrows; your rank shows the gap ("$14 behind JDE"); pop-ups when someone passes you, when you move up, and
  when your stop-loss or take-profit sells; a market strip with the S&P 500 today and time left in the session.
- Ladder: a new **Today** view with the day's race minute by minute; lines extend each minute; rows slide when places
  change; each row shows the gap to the player above; a "Biggest mover today" badge; a live marker with the time of
  the last update. The group feed shows new trades and reactions as they come in.
- Usage stays well within the free plans: one combined update per player per minute, two price requests a minute,
  and Finnhub kept for opening stock pages.

**Easier search**
- Browse by category (Tech, Food and drink, Shopping, Entertainment, Cars and travel, Health, Money, Energy, Funds),
  each with subgroups, and "Brands you know" collections (AI, Streaming, Gaming, Sneakers, Fast food and more).
- A plain line under each well-known company ("Makes the iPhone, Mac and AirPods").
- Search by product or brand: "iphone", "instagram", "coke", "ozempic" find the right company; "chips" or
  "fast food" find the whole group.
- Quick filters (Big today, Under $20, Calm today), today's movers, a star to save stocks, and recently viewed.

## 1.0.3 (14 December 2026)

- **Fix: invited players didn't get a player profile.** Supabase adds the "invited" mark a moment after creating the
  login, so the sign-up step skipped the profile, and screens like the Ladder failed with "reading 'id'". The profile
  is now created when the mark arrives and again by the join step. The player caught by this was repaired with
  their $1,000 and their invite code marked as used.

## 1.0.2 (13 December 2026)

- The home and ladder tours no longer run on the pre-season screen (the home tour pointed "Your earnings" at the
  start date). They now wait until the stage is running, and anyone who already saw them will see them again then.

## 1.0.1 (13 December 2026)

- **Stage 1 opens early:** Sunday 13 December at 20:00 South Africa time. Everyone gets their $1,000 then and can
  place orders that wait and buy at Monday's opening price. Weeks, top-ups and results still run from Monday.

## 1.0.0 (13 December 2026): Season 1

The first official version. Season 1 starts on Monday 14 December 2026.

- **Fresh start.** Everything from the test season is cleared: trades, holdings, results, awards, the group feed and
  unused invite codes. Player accounts stay.
- **Season 1:** four stages of three weeks.
  - Stage 1: 14 Dec to 31 Dec (short weeks around Christmas and New Year's Day)
  - Stage 2: 4 Jan to 22 Jan
  - Stage 3: 25 Jan to 12 Feb
  - Stage 4: 15 Feb to 5 Mar 2027
- **One host.** Only the host can create invite codes, and no other account can ever become host.
- **New secret for the 5-minute background job.** It is made inside the database and never leaves it.
- **Before the season starts,** the home screen counts down to the first market open in your own time, and the
  ladder says when Stage 1 begins instead of showing an empty chart.
- The ROOK-PREV preview code is gone.
- Everyone sees the welcome guide once more on their first visit.

## 0.14.3 (13 December 2026)

- Sign-in chart is now centred in the header with equal space on both sides on every phone size (it was cropped on
  the left and stopped short on the right).

## 0.14.2 (13 December 2026)

- Sign-in line now reads "Trade US stocks and compete against your friends."
- Redesigned sign-in screen: the header carries a rising candlestick chart that ends on a gold crown candle, and the
  form sits on its own panel overlapping the header, so the screen no longer has a large empty gap.
- Tighter layout on short phones so the Sign in button stays on screen.

## 0.14.1 (13 December 2026)

- Simpler wording under the logo on the sign-in and invite-code screens.

## 0.14.0 (13 December 2026)

- **New logo:** three rising candlesticks on the violet gradient; the tall gold middle candle and the gold tips of
  all three wicks form a crown.
- **New wordmark:** "Market Royale" in Sora Bold, with Royale in violet, drawn as vector shapes so it stays sharp.
- Used in the home header, the sign-in screen, the error screen, the app icons (including the phone-safe version)
  and the browser tab.

## 0.13.0 (13 December 2026): security

- **Invite-only enforced on the server.** Only accounts created through an invite get a player profile. Every
  leaderboard, the feed, the player list, prices and the trading API now require a real player, not just any sign-in.
- **Nothing is readable without signing in** (the stage leaderboard was).
- **Limits on what players can edit:** colour must be a plain colour code, names 1 to 20 characters, guide progress
  capped in size, reactions only on real feed items.
- **Website security policy:** the browser only runs the app's own code and only talks to the game's server.
- **Light rate limit** on the trading API (60 requests a minute per player).
- Supabase advisor fixes (function search paths, an exposed trigger function) and one error message now escaped.

## 0.12.0 (13 December 2026)

- **Cancelling a waiting order now asks first:** "Cancel this order?" with Keep it or Cancel order.
- **New tab bar:** a deep indigo dock with a soft gradient edge that sits apart from the page in light and dark mode.
  The active tab gets a glowing pill and white icon, and taps give a small press effect.

## 0.11.0 (13 December 2026)

- **Welcome screen, page 1:** three straightforward points on what the game is: trade real US stocks, compete with
  your friends, win weeks, stages and the season.
- **Welcome screen, page 2: How the competition works.** A graphic from season to stages to weeks, showing three weekly
  results adding up to a stage total and the points it earns, with one line each on week, stage and season scoring.
- **Stage leaderboard:** each player's Week 1, Week 2 and Week 3 results side by side (the current week marked live),
  with the stage total larger.
- **Season leaderboard redesigned:** a countdown of days left, a 4-stage track with each stage's winner, the points
  for each place, and a title race showing points by stage, a projection of where the current stage would leave
  everyone, each player's places so far, and who is out of reach of the title.
- Scoring unchanged: weekly results (losses included) add up to the stage total; stage places earn 10/7/5/3/1 points.

## 0.10.0 (13 December 2026)

- **Trading calendar.** The game now follows the official US market calendar, updated daily: holidays and early closes.
- **Weeks and stages end at the last real trading moment.** For example Stage 1 now ends Thursday 24 December at 1 pm
  New York (8 pm in Johannesburg), since Friday is Christmas. Countdowns follow it.
- **Home week strip shows Monday to Sunday,** with market holidays ("Closed") and early closes (the closing time) marked.
- **Market open or closed mood.** The home dashboard is calmer while the market is closed and comes alive when it opens.
- **Realized and unrealized** amounts on the home dashboard, for this stage.
- **Awards** (no points): Day trader of the day (most profitable stock bought and fully sold the same day) and
  Swing trader of the week (most profitable stock bought and sold within the week, held over at least 2 nights).
  They show in the group feed, as trophies on the ladder, and on a trophy shelf in your profile.
- **About prices:** (i) buttons next to prices explain how current each price is and what price trades go through at.
- Popular stocks on the Trade tab now refresh every 5 minutes, and opening a stock updates its price everywhere.
- Plainer wording across the welcome guide, tours and a few other messages. The welcome screen no longer shows a name.

## 0.9.0 (13 December 2026)

- **Welcome guide.** New players see "Welcome to the market, rookie" the first time they sign in: what the game is
  in three short beats, then "Show me around".
- **A short tour on each tab** the first time it's opened (Home, Ladder, Trade, a stock page, Activity): a spotlight,
  a hand-drawn arrow and one or two lines per step, with Next and Skip.
- **Trade tours:** the first time you open the trade screen, and the first time you open stop-loss and take-profit.
- What each player has seen is saved to their account, so tours never repeat, even on another phone.
  Players who joined before 0.9.0 skip them.
- **Replay the welcome guide** from your profile.
- **Preview code** for testing the first-time experience on sample data: enter it on the invite screen.
  Nothing real is created or changed.

## 0.8.0 (12 December 2026)

- **Ladder rows redesigned as a broker's watchlist.** Each player shows their ticker, a mini candlestick chart of
  how their earnings moved, their earnings and today's move (or "Market closed").
- **Ranks are card tiers:** a black card with a moving hologram for 1st, platinum for 2nd, gold for 3rd.
  The leader's row is a spotlight with a prismatic border, a "Leader" ribbon and a crown.
- **New home card that tells you where you stand,** with a title that changes with your situation:
  "Defend the lead" when you're 1st, "Within reach" or "Watch your back" otherwise. It shows what you need to gain
  to take the next rank and how close the player behind you is, with a pulsing warning when it's a close call.
- The side strip on ladder rows is gone.

## 0.7.0 (12 December 2026)

- **The Exchange.** The ladder is redesigned as a trading floor where the players are the stocks:
  - a scrolling ticker tape of overtakes, today's moves, the lead and the close
  - a race chart of everyone's earnings across the week or stage, drawn on trading time, with badges at each line's tip,
    a crown on the leader, rings where the lead changed, and week winners marked on the stage chart
  - drag across the chart to replay the race at any moment
  - a trading board: rank, ticker, rank change since yesterday, gap to the player ahead, a mini chart,
    earnings and today's move, plus "days on top" and "biggest mover" tags
  - photo-finish mode in the last hour before the week closes
- **Season index:** the season leader's seat, a 4-stage progress track and points per stage as mini bars.
- **Player tickers.** Everyone has a 2 to 5 letter ticker, set from their name to start. Change it in your profile.
- Players can now only edit their own name, colour and ticker.

## 0.6.0 (12 December 2026)

- New trade screen: a near full-screen deck with the live price, a Buy/Sell switch that tints the whole deck,
  a big amount display and a gauge showing how much of your cash is going in (gold when you go all in).
- **Stop-loss and take-profit.** Tap "Protect this trade" while buying to drag a stop-loss and take-profit along a
  price rail, or pick a preset. Each side shows the price it sells at and roughly what you'd lose or make.
- Protect a stock you already own from its page, and edit or remove protection there.
- The game checks protected stocks every 5 minutes while the market is open. When the price reaches a level,
  everything in that stock sells at the price at that moment. Protection clears when the stock is sold.
- The group feed and your history say when a sale was a stop-loss or take-profit (the stock stays hidden in the feed).

## 0.5.0 (12 December 2026)

- Stock badges now show the company's logo (from Finnhub's company profiles). Stocks without one, mostly ETFs,
  keep the coloured letter badge, which also shows while a logo loads or if it fails.
- The server fetches each logo once and saves it: stocks people hold or trade first, then the popular list,
  then the rest of the list a few at a time. Opening a stock fetches its logo straight away if it's new.
- The app remembers logos on the phone, so they appear instantly after the first time.

## 0.4.1 (12 December 2026)

- The group feed now hides which stock was traded, and shows the real amounts instead: how much was bought
  or sold, and for sales the dollar gain or loss with its percentage. The size tags are gone.
- Share counts stay hidden too, since amount and shares together would give away the share price.
- Only filled trades appear, 15 minutes after they fill.

## 0.4.0 (12 December 2026)

- Activity now opens on a **Group** feed of everyone in the game: who bought or sold which stock, a size band
  (small, medium or big bet, relative to that player's portfolio), wins and losses on sales as a percentage,
  weekly and stage winners, and new players joining. Amounts, share counts and waiting orders stay private.
- Trades appear in the feed 15 minutes after they fill, so moves can't be copied instantly.
- React to any feed item with 🔥 👀 😂 💀 👏.
- Your own history moved under **Mine**, with This stage and All time.
- The explanation text under the ladder is gone; it will live in the welcome guide.

## 0.3.0 (11 December 2026)

The week becomes the race you play; the stage sits behind it.

- Home shows this week's earnings first, with a Week / Stage switch. The chart, rank and race card follow the switch.
- A Monday-to-Friday strip with a countdown to Friday's close replaces the "Stage 1, week 2 of 3" line.
- The next top-up shows under Cash (for example "+$100 Mon").
- The stage timeline moved off the home screen into Ladder > Stage, with each week's winner once it closes.
- Ladder opens on This week: a live countdown to Friday's close, podium and race on earnings since Monday.
- Ladder > Stage shows the three-week stage race and lets you look back at finished stages.
- The "only player so far" message is gone; the race card appears once there are rivals.
- Server: live weekly earnings for every player (top-ups excluded) and the week's closing time.

## 0.2.0 (11 December 2026)

A full visual redesign.

- New look in light and dark, with an appearance switch in the profile (match phone, light or dark).
- Home: a night-arena panel with stage earnings that count up, today's move, a glowing earnings chart,
  portfolio, cash and rank; a ticker of your stocks; a rank medal with a mini race of all players;
  a colour bar showing how your money is split; and the stage's three weeks at a glance.
- Ladder: live countdown to the end of the stage, a podium for the top three with a crown for the leader,
  a race chart where every player's bar grows from a shared zero line, movement since yesterday,
  and the gap to the player ahead.
- Buying and selling: slide to confirm, then a trade ticket that drops in and gets stamped Filled or Queued,
  with a small burst and a vibration on phones that support it.
- Stock page: coloured ticker badges, a glow tinted by the day's move, position and day panels.
- Every stock gets its own consistent colour across the app.

## 0.1.1 (11 December 2026)

Invite-only sign-in that needs no emails (Supabase's free plan can't send custom sign-in emails to other people).

- Players join with a one-time invite code, then pick their ladder name, email and password.
- Sign in with email and password. Your email is never emailed.
- The host can create invite codes from the profile and share them with the link.
- Everyone can change their password from the profile.
- The first player to join becomes the host.

## 0.1.0 (11 December 2026)

First playable version, for a solo test run.

- Sign in with an emailed 6-digit code. Only invited players can sign in.
- Home: earnings this stage, portfolio and cash, market status, your place on the ladder, your stocks.
- Trade: search all 13,000+ US stocks and ETFs; stock page with price, chart (1D to 1Y) and day figures.
- Buy and sell by dollar amount with fractional shares, or sell everything.
- Orders placed while the market is closed wait and fill at the opening price; they can be cancelled.
- Ladder: each stage's standings spaced by how far apart players are, week results, and the season table.
- Activity: every buy, sale and top-up, with best and worst sale.
- Profile: display name and colour.
- Game engine: seasons of 4 stages of 3 weeks; $1,000 start per stage; $100 top-up at the start of weeks 2 and 3;
  earnings exclude top-ups; stage close sells everything at the closing price and awards 10/7/5/3/1 points.
- Prices: live fills from Finnhub (IEX fallback); holdings refreshed every 5 minutes in market hours;
  official closing prices after 4 pm New York.
