# Notes for the next update

Collected after 1.2.2. Nothing here is live yet: ship together when the go-ahead is given.

## Positions: a screen to manage what you own (18 Dec, mockup on `next`)

The list at the bottom of "Your money" only showed value, total gain and shares, and tapping jumped to the stock page.
It becomes a **Positions** screen (`#/positions`), the go-to place to watch and manage what you own, so the
dashboard stays short however much you hold:
- **Dashboard card "Positions":** your three biggest, "5 open ›" in the header and a "Manage all 5 positions" button.
  Tapping one of the three opens the Positions screen with that one already open.
- **Positions screen** (back button, Home tab stays lit), with:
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
- Guide: a home tour step on the Positions card, and a short Positions tour (at a glance, sort and filter, tap one
  to manage it). Check the other home highlights still line up now that the list moved.
