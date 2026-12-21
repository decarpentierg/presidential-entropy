# Presidential Entropy

A tiny website tracking the **Shannon entropy** of Polymarket's implied probability
distribution over candidates for the **2027 French presidential election** — a single
measure of *how undecided the race is*, plotted over time.

Four views, switched by the tabs at the top:

- **Entropy** — the headline series. Units: **effective number of candidates** (`e^H`, default),
  bits, nats, or dits (bans). Overlays: total number of candidate markets, and the raw sum of
  probabilities (before renormalization).
- **Candidate lines** — each candidate's probability over time, linear or log scale.
- **Stacked shares** — the whole distribution as bands summing to 1, ordered left → right along
  the political spectrum.
- **Snapshot** — the distribution at one instant as ranked bars, with a date slider and a play
  button (bar-chart race).

**Range:** week / 1M / **3M** (default) / 1Y / all (from 1 Jan 2026).

The candidate views draw the N highest-probability candidates (`Candidates shown` slider, 3–all) —
ranked at the latest data point for the two time-series views, and at the displayed instant for
the snapshot, so its bars change membership as the slider moves. The rest, plus the synthetic
"Other" mass, fold into one grey band. Colours group candidates by political family — the ordering and the families are a
hand-curated list (`SPECTRUM` in `docs/app.js`), edit it there.

## How it works

**Data.** Two public, no-auth Polymarket APIs:
- *Gamma* (`gamma-api.polymarket.com`) — enumerate the event's live candidate markets
  (`slug=next-french-presidential-election`) and their "Yes" token ids.
- *Data API v2* (`data-api.polymarket.com/v2/prices-history`) — per-token price history. We fetch
  both daily (`bucket_seconds=86400`, full history back to ~Nov 2025) and hourly
  (`bucket_seconds=3600`, recent ~30 days) and merge them.

**Probability model.** Each candidate's probability is its "Yes" price.
- **Entropy:** candidate markets below `0.15%` (`p < 0.0015`) are dropped to exclude empty
  order books stuck at Polymarket's `0.05%` tick floor, and the remaining candidates are
  renormalized to sum to `1`. Entropy `H = −Σ pᵢ ln pᵢ` is computed over that distribution,
  and the four units are transforms of one another (`bits = nats/ln2`, `dits = nats/ln10`,
  `effective candidates = e^nats`).
- **Candidate & bloc views (`Snapshot`, `Lines`, `Stacked`):** all candidates (including
  `< 0.15%`) are kept. With `S = Σ pᵢ` over live markets, `S < 1` adds a synthetic **"Other"**
  atom of mass `1 − S`, and `S ≥ 1` renormalizes by `S` (over-round from bid/ask spreads).

## Architecture (free, all-GitHub)

- `.github/workflows/update.yml` runs **hourly**, fetches + merges into
  `data/series.json` (raw per-candidate prices, source of truth — kept outside `docs/` so it
  is not published), recomputes the small `docs/data/history.json` and
  `docs/data/candidates.json`, and commits any changes.
  The merge preserves fine-grained hourly points permanently, even after they age out of
  Polymarket's hourly window.
- `docs/` is a static, zero-dependency site (HTML/CSS/Canvas) served by **GitHub Pages**;
  the browser loads only the small derived JSON (no direct Polymarket calls).

## Local development

Uses [uv](https://docs.astral.sh/uv/).

```bash
# Fetch data, merge into data/series.json, rebuild docs/data/history.json
uv run python -m src.update

# Serve the site locally
uv run python -m http.server 8421 --directory docs
# → http://localhost:8421
```

## Layout

```
src/
  polymarket.py   # Gamma + CLOB API client
  entropy.py      # prob matrix, residual "Other" rule, entropy math
  update.py       # CI entrypoint: fetch → merge → write the data files
data/
  series.json     # raw per-candidate price store (source of truth, not published)
docs/             # GitHub Pages site (index.html, app.js, style.css)
  data/history.json     # entropy + context series, loaded on page load
  data/candidates.json  # per-candidate probabilities, loaded lazily by the candidate views
test_update.py    # self-check for the derived payload: uv run python test_update.py
```

Data source: [Polymarket](https://polymarket.com/event/next-french-presidential-election).
