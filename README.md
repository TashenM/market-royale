# Market Royale

A private stock race between friends. Real US stock prices, play money, seasons of four three-week stages.

- `web/`: the app players use (plain HTML, CSS and JavaScript, no build step). Hosted on GitHub Pages.
- `supabase/migrations/`: the database and game rules, applied in order.
- `supabase/functions/`: server code. `api` handles quotes, charts and trades; `tick` runs every 5 minutes.
- `.github/workflows/deploy.yml`: publishes everything on each push to `main`.
- `VERSION` and `CHANGELOG.md`: the current version and what changed in each one.

## Try it on your laptop

Open a terminal in the `web` folder and run `python3 -m http.server 8000`, then visit http://localhost:8000.
The local copy runs on sample data (`web/js/config.js` has `demo: true`), so nothing touches the live game.

## One-time setup

See [docs/SETUP.md](docs/SETUP.md).
