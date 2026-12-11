# Changelog

Every release is tagged in git (for example `v0.1.0`) and shipped as a folder named after its version.
Versions follow major.minor.patch: patch for fixes, minor for new features, major for game-changing rule changes.

## 0.2.0 (11 December 2026)

A full visual redesign.

- New look in light and dark, with an appearance switch in the profile (match phone, light or dark).
- Home: a night-arena panel with stage earnings that count up, today's move, a glowing earnings chart,
  portfolio, cash and rank; a ticker of your stocks; a rank medal with a mini race of all players;
  a colour bar showing how your money is split; and the stage's three weeks at a glance.
- Ladder: live countdown to the end of the stage, a podium for the top three with a crown for the leader,
  a race chart where every player's bar grows from a shared zero line, movement since yesterday,
  and the gap to the player ahead.
- Buying and selling: slide to confirm, then a trade ticket that drops in and gets stamped Filled or Queued,
  with a small burst and a vibration on phones that support it.
- Stock page: coloured ticker badges, a glow tinted by the day's move, position and day panels.
- Every stock gets its own consistent colour across the app.

## 0.1.1 (11 December 2026)

Invite-only sign-in that needs no emails (Supabase's free plan can't send custom sign-in emails to other people).

- Players join with a one-time invite code, then pick their ladder name, email and password.
- Sign in with email and password. Your email is never emailed.
- The host can create invite codes from the profile and share them with the link.
- Everyone can change their password from the profile.
- The first player to join becomes the host.

## 0.1.0 (11 December 2026)

First playable version, for a solo test run.

- Sign in with an emailed 6-digit code. Only invited players can sign in.
- Home: earnings this stage, portfolio and cash, market status, your place on the ladder, your stocks.
- Trade: search all 13,000+ US stocks and ETFs; stock page with price, chart (1D to 1Y) and day figures.
- Buy and sell by dollar amount with fractional shares, or sell everything.
- Orders placed while the market is closed wait and fill at the opening price; they can be cancelled.
- Ladder: each stage's standings spaced by how far apart players are, week results, and the season table.
- Activity: every buy, sale and top-up, with best and worst sale.
- Profile: display name and colour.
- Game engine: seasons of 4 stages of 3 weeks; $1,000 start per stage; $100 top-up at the start of weeks 2 and 3;
  earnings exclude top-ups; stage close sells everything at the closing price and awards 10/7/5/3/1 points.
- Prices: live fills from Finnhub (IEX fallback); holdings refreshed every 5 minutes in market hours;
  official closing prices after 4 pm New York.
