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

Fixes to make:
- Mark "You paid $X" on the slider, and shade the stretch between your buy price and Now as the profit zone.
- Lead each stop with what it locks in versus what you paid ("Locks in +$23.50"); keep the move from today smaller.
- When you're up, add a "Break even" quick pick (stop at your buy price) next to −5%, −10%, −20%.
- When you're down, one short line: your buy price is above today's price, so use Sell to get out now.
- Guide: the Protect tour step mentions moving the stop up to lock in a gain.

Idea (not decided): a trailing stop, a "Trail it" switch that moves the stop up automatically as the price rises.
