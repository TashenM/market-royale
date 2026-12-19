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

## Your stock: a page for each player (19 Dec, mockup on `next`)

Each player is treated like their own stock. Their share price starts at **100.00** every stage and moves with
their returns (106.40 = up 6.40% on everything put in). Its own look, in the player's colour, not the Insights style.
- **Where:** your own page from a new "TASH · Your stock: stats and trading style" link on the dashboard (`#/me`), and
  any player's page by tapping their row on the Ladder (`#/player/KEEG`), including your own row. Tapping the
  earnings number on a row still opens the quick breakdown.
- **Hero:** ticker, rank, price with today's move, a one-line explanation of the 100 start, a Week / Stage chart with
  the S&P 500 (and your line on a friend's page), each sell marked green (sold up) or red (sold down), and
  "Beating the market by 4.20 points this stage".
- **The numbers:** worth, stage high / low, trades (this week), swings vs market, biggest dip from its high,
  top-ups ("the game's dividends").
- **Trading DNA:** Day trader / Swing trader / Investor from the average holding time on a three-zone scale; win
  rate ring; average win vs average loss; how often positions were protected with a stop-loss, cash kept, stop-losses
  that sold in profit.
- **Rhythm:** a calendar of green and red days (weekend squares count for coins), best day, best weekday, streak.
- **Where your money goes:** sector split. Only on your own page.
- **What your trading says:** 3 or 4 plain-English strengths and watch-outs, plus rank over the stage.
- **Privacy:** a friend's page never names what they hold (no stock names, no sector split, takeaways stay general).

To make it real (server, one cached request per player page, nothing added to the every-minute job):
- Price line from the existing earnings snapshots (value ÷ money put in × 100); S&P 500 from SPY bars over the same
  times; sells from filled orders; trading DNA from fills (holding time by matching buys and sells per stock).
- Rhythm from daily snapshots; rank history from each day's standings; sectors from each stock's industry.
- Takeaways from simple rules (winners held longer than losers, losses without a stop-loss, one stock making most of
  the profit, days beating the market), worded for your page or a friend's.
