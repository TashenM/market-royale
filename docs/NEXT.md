# Notes for the next update

Collected after 1.3.0. Ready on `next` as 1.3.1, waiting for the go-ahead.

## Fixes from the first look at 1.3.0 (18 Dec)

- **Guide:** the page behind it could be scrolled by hand, which moved things away from the highlight. Now locked
  while the guide is open (finger, wheel and keys), and unlocked when it closes.
- **Guide highlights off on some steps:** the Positions list redraws when your stop-loss levels arrive and every
  live minute, and the guide kept pointing at the old, removed element. It now finds the element again and follows it.
- **Value / Profit / Today looked the same:** they only reordered the rows (and with one position, nothing moved).
  Now each shows its own view: Profit leads with your profit ($ and %), Today with today's move, both sorted by the
  $ shown. With a single position, sort and filter are hidden.
- **Insights weren't being cached:** the server wasn't allowed to save to the new cache table, so every open fetched
  everything again (it still showed, just slower and using more of the free allowance). One grant fixes it.

Tested: highlight stays exactly on the row before and after a live redraw; wheel and finger drags don't move the
page during the guide and do afterwards; each sort's order; earlier screen tests all pass.
