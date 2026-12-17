# Notes for the next update

Collected after 1.2.0. Nothing here is live yet: ship together when the go-ahead is given.

## Stop-loss in the profit zone is hard to find (player report, 17 Dec)

A player said the stop-loss "can't go past zero". Checked: the rule itself works. A stop can be set anywhere below
today's price, including above what you paid, and the card then shows "About +$X on what you paid". The problem is
the screen:
- The middle of the slider ("Now") is today's price, not your buy price, so a stop always reads as a minus % even
  when it locks in a profit. Players read the middle as "break even" and think they can't go higher.
- Your buy price isn't shown on the slider at all.
- A stop can never go above today's price (that would just be selling now), and nothing says so.

Made on the `next` branch (17 Dec):
- The slider marks "You paid $X" and shades the stretch from there to Now green (your profit).
- When you own the stock, both cards lead with money against what you paid: the stop-loss card turns green and
  says "Locks in profit" once it sits above your buy price, "Break even" at it, "Limits your loss" below it.
  The move from today's price is the small line underneath ("5% below now").
- When you're up, a "Break even" quick pick replaces −20%, dragging snaps to your buy price, and a new stop starts
  in the green (break even, or 10% below now if that's still a profit).
- The slider zooms in when your buy price is close to today's, so the marker doesn't hide under the handle.
- Header: "up $32.10 on what you paid" (or down) under the name.
- One line explains it: in profit, set the stop in the green to lock in a gain; down, a stop can only limit the
  loss, and Sell gets you out now.
- A short two-step guide the first time you protect a stock you're up on.

## Checked end to end (17 Dec): two real bugs fixed on `next`

- **A stop-loss or take-profit could be blocked.** If a sell order was already waiting for the same stock (for
  example "sell at $160 or higher"), the automatic sell was refused every minute, so the stop never went through.
  Now stops and take-profits always go through, and any other waiting sell for that stock is cancelled with
  "Your stop-loss sold it first."
- **Cheap coins: levels were rounded to cents.** For Dogecoin (~$0.05) a stop just under the price could round up
  above it and sell straight away. Levels now keep 4 decimals under $1, the check runs on the rounded level, and the
  Protect screen shows 4 decimals for those coins.
- Smaller: "what you paid" now uses your exact buy price (cost ÷ shares) against the screen's price; a saved level
  the price has since passed reopens just inside "Now" instead of on the wrong side; the error when the price moves
  while you're setting it reads "The price has moved to $X. Set your stop-loss below that."; when a stop sells at a
  gain the pop-up says "Your stop-loss sold TSLA and locked in +$24.10".

Tested on the local database: buy, profit-lock stop set and moved up, a stop above the price refused, stop firing
with a waiting sell (sold, waiting sell cancelled, stop cleared), take-profit, "sell at $X or higher" filling while a
stop exists (stop cleared), partial sell keeping the stop with the cost shrinking in proportion, Dogecoin decimals.

## No more double-tap zoom (17 Dec)

Quick taps on buttons were zooming the page on phones. Double-tap zoom is now off across the app
(touch-action: manipulation); pinch-to-zoom still works, and sliders and charts keep their own touch handling.
Text boxes were already 16px or larger, so tapping into them doesn't zoom either.

Also on Protect: when your stop locks in profit, the stretch between it and Now is grey (profit you'd give back)
instead of red.

## Stop-loss risk warning (17 Dec)

While a stop-loss is on (Protect screen and the buy ticket), a small amber note replaces the grey small print:
"Your stop-loss price isn't guaranteed. We check every minute and sell at the next price we see. If the price jumps
past your level, it sells below it." Plus one tip that fits:
- stop within 2% of today's price: a normal dip could set it off, give it more room;
- a stock: it can open well below the last close after news overnight, sell some before the close if you can't risk it;
- a coin: coins can drop fast at any hour, holding less limits what a sudden drop can cost.

Idea (not decided): a trailing stop, a "Trail it" switch that moves the stop up automatically as the price rises.
