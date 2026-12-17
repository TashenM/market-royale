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

Idea (not decided): a trailing stop, a "Trail it" switch that moves the stop up automatically as the price rises.
