# One-time setup

These are done once, by hand. Everything after this publishes automatically when the code changes.

## GitHub
1. Repository `TashenM/market-royale` (public), with a README.
2. Settings > Secrets and variables > Actions, three repository secrets:
   `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID` (`bnmyjjpryfjyfvebtfje`).
3. Settings > Pages > Source: **GitHub Actions**.

## Supabase
1. Edge Function secrets: `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `FINNHUB_API_KEY`, `RUN_TOKEN`.
2. SQL Editor, run once so the 5-minute game clock can call the server:
   `select vault.create_secret('<RUN_TOKEN value>', 'run_token');`
3. Authentication > Sign In / Providers > Email: keep Email enabled. Turn **off** "Allow new users to sign up".
4. Authentication > Emails > **Magic Link** template. Subject `Your Market Royale code`, body:
   `<p>Your sign-in code is <strong>{{ .Token }}</strong>.</p><p>It works for one hour. If you didn't ask for it, ignore this email.</p>`
5. Add a player: Authentication > Users > Add user > Create new user. Enter their email and tick **Auto Confirm User**.
   They then sign in with a code sent to that email.
