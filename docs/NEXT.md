# Notes for the next update

## Trading fees (start Monday 28 December 2026)

Why: the game should teach good habits. Free trades reward grabbing $1 profits and trading in and out all day,
which isn't how real trading works. A small fee makes every trade a decision without punishing patient traders.

The rule
- A flat $0.20 per filled order, whatever its size. Charged on every buy and every sell, so a full trade in and out
  costs $0.40. (A 0.05% rate above $400 was considered and dropped: with ~$1,000 accounts it barely ever applied.)
- Same rule for stocks and coins.
- Charged only when an order fills. Cancelled, waiting and rejected orders are free.
- Stop-loss and profit-lock sales pay it too (every real sale does).
- Taken from cash, so it counts against earnings, the Ladder and points like any other cost.
- Starts Monday 28 December 2026 at 00:00 South African time (week 3 of stage 1). Decided 22 Dec, instead of waiting
  for stage 2. Never charged retroactively. What counts is when an order fills, so an order placed before then that
  fills after pays the fee. The server switches it on by date.

Telling people first
- A small dashboard card: "Fees start Monday 28 Dec. Each buy and sell will cost 20c. Trades
  are free until then." It goes for good on "Got it" (remembered per device), or by itself once fees start.
- This has to go out ahead of the fees, so it ships first.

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

Built for 1.5.0 (on next, not shipped)
- The fee sits in trade_fees (from_at, amount), so the server switches it on by date. orders.fee records each one.
- Buys: comes out of the amount typed and counts as part of what you paid. Sells: comes off what you get back.
  No separate cash event, so cash still matches the ledger and every earnings figure stays right by itself.
- Never more than the sale itself. The automatic cash-in when a stage ends is free.
- "Break even" on the stop-loss includes the sell fee.
- Fees note on the stock page when fees reach 15% of the stage's profit from sells.
- Also fixed: the Protect sheet's logo and price were squeezed by long text.
