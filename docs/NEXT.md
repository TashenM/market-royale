# Notes for the next update

Collected after 1.3.1. Both items are built and tested on `next`, ready as 1.3.2 when the go-ahead is given.

## Blurry white pill at the top of the screen (19 Dec, fixed on `next`)

The pop-up message ("Order placed", "Your stop-loss sold…") is created the first time one shows and then stays on
the page. When hidden it was only moved up by its own height, which on iPhones with a notch or Dynamic Island
(about 59px of status bar) left it sitting under the status bar: a white pill with a soft shadow, there for the
rest of the session. Hidden messages now move fully off screen past the status bar and are invisible; showing one
still lands just below the status bar. Reproduced and checked with a simulated iPhone top area.

## Insights news: show the website, not "Fiscal.ai" (19 Dec, built on `next`)

Alpaca's news feed now labels every article with the service that gathers them ("Fiscal.ai") instead of who
published it, so every headline in "In the news" says "Fiscal.ai". Show the website the article is on instead,
taken from its link: "marketscreener.com", "businesswire.com" and so on (without "www."). Keep the time as when the
article was published ("5h ago").

Checked on MU (19 Dec): volume, trend, past year, bumpiness, earnings, analysts and key numbers all came back and
add up (Friday 52.9M shares vs a usual 33.5M, 1.58× "Busy", the day after record results). Finnhub's free plan
returns analyst ratings and key numbers.

## Your stock: a page for each player (19 Dec, mockup v2 on `next`)

Each player is treated like their own stock: a share price that starts at **100.00** every stage and moves with
their returns. Its own premium look in the player's colour (not the Insights style); explanations live in ⓘ
helpers so the page stays clean.
- **Where:** your page from "TASH · Your stock" on the dashboard (`#/me`); any player's page by tapping their row on
  the Ladder (`#/player/KEEG`), your own row included. Tapping the earnings number still opens the quick breakdown.
- **Hero:** ticker chip, rank (gold when 1st), share price with today's move, an outlined ticker watermark, Week /
  Stage chart against the S&P 500 (your line too on a friend's page), sells marked green or red, "vs S&P 500 +4.20 pts".
- **Fundamentals:** worth, stage range, trades (this week), beta, max drawdown, top-ups, in a hairline grid.
- **Trading DNA:** an archetype title ("Steady Swing Trader": style from holding time, word from the strongest
  trait), a double helix of the last sells (each rung a sell, green up / red down, stronger for bigger), a six-trait
  hexagon (Patience, Accuracy, Payoff, Discipline, Activity, Steadiness; on a friend's page your shape is drawn over
  theirs), and win rate, payoff and average hold.
- **Rhythm:** calendar of green and red days, best day, best weekday, streak.
- **Allocation:** your sector split ("Visible only to you"); on a friend's page a lock seal marked "Private".
- **Analyst notes:** strengths and watch-outs in plain words, plus rank over the stage.
- **ⓘ helpers** on the price, Fundamentals, Trading DNA and Rhythm explain every term.
- **Guide:** 5 steps (share price, against the market, Fundamentals, Trading DNA, analyst notes) on the first visit.

Guide fixes found while testing (apply everywhere): the guide could start twice and stack two overlays (a screen
starting its own tour while the router did too): now only one at a time. Swipes on the guide's bubble could still
scroll the page: now blocked. The wait for the guide's own scroll to finish is stricter. Tested on your page and a
friend's: every highlight lines up with its section (8px padding), the page doesn't scroll by finger or wheel, taps
on the page do nothing until the guide ends, and scrolling works again afterwards.

To make it real (server, one cached request per page, nothing added to the every-minute job):
- Price line from the earnings snapshots (value ÷ money put in × 100); S&P 500 from SPY bars over the same times;
  sells from filled orders; DNA from fills (holding time by matching buys and sells per stock).
- Rhythm from daily snapshots; rank history from each day's standings; allocation from each stock's industry.
- Analyst notes from simple rules, worded for your page or a friend's; a friend's page never names their stocks.
