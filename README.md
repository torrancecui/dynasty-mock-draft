# Dynasty Mock Draft Simulator

https://torrancecui.github.io/dynasty-mock-draft/

A Sleeper-style dynasty startup mock draft web app. You draft against CPU teams
that pick from real dynasty rankings — **superflex, 0.5 TE premium** across the board.

## Run it

```sh
node scripts/serve.js        # serves at http://localhost:8642
```

(Any static file server works — it's plain HTML/CSS/JS, no build step.)

## Features

- **CPU ranking sources** (selectable on the setup screen):
  - **[FantasyCalc](https://fantasycalc.com)** — LIVE: dynasty 2QB market values computed from
    real trades (public API), with a +9% TE value adjustment to approximate 0.5 TE premium
  - **ESPN** — APPROX: not ESPN data; FantasyCalc values with a proven-production lean and
    deterministic jitter
  - **Sleeper** — APPROX: not Sleeper data; FantasyCalc values with a youth/rookie lean
  - **Mixed** — each CPU team is randomly assigned one of the three sources
- League settings: 8/10/12/14 teams, 5–30 rounds, snake / linear / 3rd-round-reversal (default),
  pick your slot or randomize, CPU speed (instant / fast / realistic)
- Sleeper-style draft room: pick ticker, color-coded draft board, searchable/filterable
  player pool (view any source's board), My Team + All Teams roster views
- CPU AI: value-based picks with randomness, per-team positional tendencies, and
  superflex-aware roster construction (every CPU lands 2–3 QBs, capped TE/RB/WR depth)
- Autopick toggle for your own picks
- End-of-draft summary ranked by total FantasyCalc value + CSV export
- **Draft Assistant mode** — companion for real drafts: mark players as drafted
  (searchable list or one tap in the source columns), see the top available players
  according to every ranking site side by side, undo/reset, and progress survives
  page refreshes via localStorage

## Refreshing the rankings

Player data is baked into `rankings-data.js`. A daily GitHub Action refreshes it; to do it
by hand:

```sh
node scripts/build-data.js
```

If the API response looks wrong, the script fails loudly rather than writing bad data.

## Data terms

All values come from [FantasyCalc](https://fantasycalc.com) under its
[terms of use](https://fantasycalc.com/terms-of-usage): free for sites under 1,000 monthly
active users, a visible link to FantasyCalc on every screen showing the data, only the
`/values/current` endpoint, refreshed at most once every three hours.

## Files

- `index.html` / `styles.css` / `app.js` — the app (no dependencies)
- `rankings-data.js` — generated player pool
- `scripts/build-data.js` — data pipeline (fetch + merge + rank)
- `scripts/serve.js` — tiny static server for local play
