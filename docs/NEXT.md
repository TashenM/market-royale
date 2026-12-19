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
- **When you trade best:** trades by half hour of the US trading day, in your time (16:30 to 23:00), bar height for
  how many, colour for how they turned out; the best half hour marked, with its average result and the count of coin
  trades outside stock hours.
- **Trophies:** a small shelf with three cups (Day trader gold, Swing trader silver, Stage podium bronze), a count
  when won more than once and when, dashed outlines for ones not won yet.
- **Rhythm colours:** a clear scale from deep red (worst days) through soft shades to bright green (best days), with
  a key.
- **Unlocks:** sections open as a player trades. Always open: share price, chart, Fundamentals, Allocation, Trophies.
  Rhythm and Comparison after 3 trading days, Trading DNA after 5 sells, Analyst notes after 10 trades, When you trade
  best after 15 trades. Locked sections show a blurred preview, a lock and progress ("12 of 15 trades"); a friend's
  page shows their progress. The first time a section opens on your page it reveals with a shimmer and an "Unlocked"
  badge (once). Unlocks count across the whole season. Real build: progress from orders and snapshots, the unlocks
  already seen saved with the player (like the guide), not just on the phone.
- **Guide** now: share price, Fundamentals, Trading DNA, Comparison, "Unlock more" (when something is locked),
  Analyst notes; steps for locked sections are skipped. Tested on your page, a friend with everything open and a
  friend with most sections locked.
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
