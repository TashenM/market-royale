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

## Your stock: a page for each player (19 Dec, mockup on `next`, original design)

Each player is treated like their own stock: a share price that starts at **100.00** every stage and moves with
their returns, in the player's colour. (A "premium" restyle with a helix and hexagon was tried and reverted: the
original design and its Trading DNA slider stay.) Explanations live in ⓘ helpers so the page stays clean.
- **Where:** your page from "TASH · Your stock" on the dashboard (`#/me`); any player's page by tapping their row on
  the Ladder (`#/player/KEEG`), your own row included. Tapping the earnings number still opens the quick breakdown.
- **Hero:** ticker, rank, share price with today's move, Week / Stage chart against the S&P 500 (your line too on a
  friend's page), sells marked green or red, "Beating the market by 4.20 points this stage". No name line.
- **Fundamentals:** worth, stage high, stage low, trades, swings vs market, biggest dip.
- **Trading DNA:** Day trader / Swing trader / Investor slider from the average holding time, "sold up" ring, average
  win vs loss, and bars for protected with a stop-loss, cash kept, profit locked by a stop-loss.
- **Rhythm:** calendar of green and red days, best day, best weekday, streak.
- **Allocation:** your sector split ("Only you see this"); on a friend's page a lock seal marked "Private".
- **Analyst notes:** strengths and watch-outs in plain words (the "Rank this stage" line was removed).
- **Comparison:** you side by side with another player: "2 – 3 days ahead" (days each finished ahead this stage),
  then share price, win rate, payoff, protected, green days, biggest dip and average hold, each with a bar leaning to
  whoever is ahead and the better figure marked, and "KEEG leads 3 to 2 on the stats". On your page you pick the rival
  (KEEG / AISH / LIAM); on a friend's page it's them against you. No holdings involved.
- **When you trade best:** the US trading day as a vertical timeline, open at the top and close at the bottom, in
  your time. A ruler on the left with ticks every 5 minutes (longer each quarter hour, labelled each half hour) and
  faint half-hour guide lines across; down the middle a heat strip of how often trades happen in each 10-minute block
  (busiest half hour outlined), flanked by fine 5-minute ticks; every sell is a dot at its exact minute, wins to the
  right and losses to the left, further out and larger for bigger results, with the best and worst labelled.
  Underneath: busiest half hour, best and worst trade with their times, and coin trades outside stock hours.
- **Trophies:** a small shelf with three cups (Day trader gold, Swing trader silver, Stage podium bronze), a count
  when won more than once and when, dashed outlines for ones not won yet.
- **Rhythm colours:** a clear scale from deep red (worst days) through soft shades to bright green (best days), with
  a key.
- **Unlocks, kept quiet:** sections open as a player trades, but nothing is shown before then: no locks, previews or
  targets, so nobody trades just to fill a counter. Always there: share price, chart, Fundamentals, Allocation,
  Trophies. Rhythm and Comparison after 3 trading days, Trading DNA after 5 sells, Analyst notes after 10 trades,
  When you trade best after 15 trades (thresholds aren't shown anywhere). Your own page has one small line at the
  bottom while anything is still hidden: "More insights appear here as more of your trading is tracked." A section
  that opens carries a "New" tag next to its title for 24 hours, then it's simply part of the page. A friend's page
  shows only what's open for them. Real build: the date each section opened is saved with the player on the server.
- **Comparison only compares what both have:** a stat appears only when both players have unlocked the section it
  comes from (win rate, payoff, protected and average hold need Trading DNA; green days needs Rhythm). Share price,
  biggest dip and days ahead are always there.
- **Guide** now: share price, Fundamentals, Trading DNA, Comparison, Analyst notes; steps for sections that aren't
  open yet are skipped. Tested on your page, a friend with everything open and a friend with most sections hidden.
- **ⓘ helpers** on the share price, Fundamentals, Trading DNA and Rhythm.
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
