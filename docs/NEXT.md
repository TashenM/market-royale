# Notes for the next update

## Orders on quiet stocks (1.5.1, built and tested on next, not shipped)
- Some small stocks go minutes between trades. The game only fills at a price from the last 90 seconds, so buying or
  selling one mostly failed with "We couldn't get a live price".
- Now the order is accepted, waits, and fills at the stock's next real trade (checked every minute). If it's still
  waiting at the close, it fills at the next opening price. It can be cancelled while it waits.
- Never fills at an old price, so nobody can trade on news a quiet stock hasn't reacted to yet.
- Price orders on quiet stocks can be placed too.
