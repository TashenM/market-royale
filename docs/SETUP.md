# One-time setup

These are done once, by hand. Everything after this publishes automatically when the code changes.

## GitHub
1. Repository `TashenM/market-royale` (public), with a README.
2. Settings > Secrets and variables > Actions, three repository secrets:
   `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID` (`bnmyjjpryfjyfvebtfje`).
3. Settings > Pages > Source: **GitHub Actions**.

## Supabase
1. Edge Function secrets: `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `FINNHUB_API_KEY`.
2. SQL Editor, run once on a brand-new project so the 5-minute game clock can call the server (the secret is
   made inside the database and never shown):
   `select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'run_token');`
   To replace it later: `select vault.update_secret(id, encode(extensions.gen_random_bytes(32), 'hex')) from vault.secrets where name = 'run_token';`
3. Authentication > Sign In / Providers > Email: keep Email enabled. Turn **off** "Allow new users to sign up".
4. Nothing else. Players never get emails: they join with a one-time invite code (the host makes these from the
   profile screen in the app) and sign in with email and password. The first player to join becomes the host, and there is only ever one host.
