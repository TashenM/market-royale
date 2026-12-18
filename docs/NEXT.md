# Notes for the next update

Collected after 1.2.2. Nothing here is live yet: ship together when the go-ahead is given.

## Holdings on the dashboard (18 Dec, mockup on `next`)

The list at the bottom of "Your money" only showed value, total gain and shares, and tapping jumped to the stock page.
It becomes its own **Holdings** panel under "Your money" (which keeps the split bar and legend):
- **Summary strip:** Invested, Worth now, Profit ($ and %), Today.
- **Filter** All / Stocks / Crypto (only when you hold both) and **sort** by Value, Profit or Today.
- **Rows:** value, profit chip ($ and % on what you paid), today's move, and small markers when a stop-loss (green
  when it locks in profit, red otherwise) or take-profit is set. Live every minute like the rest of the dashboard.
- **Tap a row to open it in place:** today's chart with your buy price, stop and target marked (levels outside
  today's range are listed at the edge); avg buy price, shares, you paid, worth now, today, % of your money, held for;
  your stop-loss and take-profit with how far away they are and what they lock in or limit; Buy more, Sell, Protect,
  and "Open TSLA" for the full page. One open at a time; sort and filter stay put through live updates.

To make it real:
- `my_home` positions: add `since` (first filled buy of that symbol in the current stage).
- Exits: the app reads all your own levels in one go (`db.allExits`, already allowed by the existing rules).
- Chart: loads today's line only for the open row, so no extra cost per minute.
- Guide: a home tour step on Holdings ("Tap one to see how it's doing and act on it"); check highlights still line
  up now that the list moved.
