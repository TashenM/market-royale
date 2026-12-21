# Notes for the next update

## Trading fees (start with the next stage, not mid-stage)

Why: the game should teach good habits. Free trades reward grabbing $1 profits and trading in and out all day,
which isn't how real trading works. A small fee makes every trade a decision without punishing patient traders.

The rule
- A flat $0.20 per filled order, whatever its size. Charged on every buy and every sell, so a full trade in and out
  costs $0.40. (A 0.05% rate above $400 was considered and dropped: with ~$1,000 accounts it barely ever applied.)
- Same rule for stocks and coins.
- Charged only when an order fills. Cancelled, waiting and rejected orders are free.
- Stop-loss and profit-lock sales pay it too (every real sale does).
- Taken from cash, so it counts against earnings, the Ladder and points like any other cost.
- Starts at the first stage that opens after this ships. Never charged retroactively.

Rough effect (about $1,100 account, $250 trades)
- 3-4 trades in and out a week: about $4 a stage. 2 a day: about $12 a stage. 10 a day: about $60 a stage.
- Grabbing $1 on any trade keeps $0.60. Waiting for $3 keeps $2.60.

Showing it (so it teaches, not just costs)
- Order screen: the fee and the break-even price before you confirm ("Fee $0.20 · profit above $X").
- Positions: profit after fees, and the break-even price on each holding.
- Your stock page: "Fees paid this stage" in Fundamentals; an analyst note when fees took a big share of profit
  (and which trade sizes cost most).
- Trade history shows the fee on each fill.
- A short guide step and a changelog note before it starts, explaining why fees exist.

Build notes
- Server-side only: work out and take the fee inside the fill (mr_buy/mr_sell/exit sells), log it on the order
  (new orders.fee column) and as a cash event (new kind 'fee'), so cash still matches the ledger.
- Buys: the fee comes out of the cash set aside, so a $100 buy fills $99.80 of shares (or reserve amount + fee;
  decide which reads better on the order screen).
- Earnings checks: realized + open profit - fees = earnings.
- The demo needs sample fees too.
