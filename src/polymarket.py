"""Polymarket API client for the French 2027 presidential election event.

Two public, no-auth APIs are used:

* Gamma    (``gamma-api.polymarket.com``) — event/market discovery + current prices.
* Data API (``data-api.polymarket.com``)  — historical price time series per token (v2).

The election is modelled by Polymarket as one *event* containing many binary
*markets* (one per candidate, "Will X win the 2027 French presidential
election?"). Each market has two outcome tokens; index 0 is the "Yes" token,
whose price is the implied probability that the candidate wins.
"""

from __future__ import annotations

import json
import sys
import time
from dataclasses import dataclass

import requests

GAMMA = "https://gamma-api.polymarket.com"
DATA_API = "https://data-api.polymarket.com"

EVENT_SLUG = "next-french-presidential-election"

# Polite pause between Data API history calls (rate limit is generous; we stay
# courteous).
_HISTORY_PAUSE_S = 0.1
_RETRYABLE_STATUSES = {408, 429, 500, 502, 503, 504}


@dataclass(frozen=True)
class Candidate:
    """A live candidate market within the event."""

    name: str          # human-readable candidate name (e.g. "Jordan Bardella")
    market_id: str     # Gamma market id
    yes_token_id: str  # CLOB/CTF token id for the "Yes" outcome
    yes_price: float | None  # current Yes price from Gamma (implied probability)


def _get(url: str, params: dict | None = None, *, retries: int = 4) -> object:
    """GET with exponential backoff on transient failures only.

    Non-retryable 4xx responses (e.g. 400, 404, 410 Gone) fail immediately so
    API migrations or retired endpoints surface loudly instead of burning CI time.
    """
    last_exc: Exception | None = None
    for attempt in range(retries):
        try:
            resp = requests.get(url, params=params, timeout=30)
            if 400 <= resp.status_code < 500 and resp.status_code not in _RETRYABLE_STATUSES:
                snippet = resp.text[:300].strip()
                raise RuntimeError(f"GET {url} returned HTTP {resp.status_code}: {snippet}")
            resp.raise_for_status()
            return resp.json()
        except requests.RequestException as exc:  # noqa: PERF203 - retry loop
            last_exc = exc
            time.sleep(0.5 * (2**attempt))
    raise RuntimeError(f"GET {url} failed after {retries} attempts") from last_exc


def _parse_json_field(value: object) -> object:
    """Gamma returns some array fields as JSON-encoded strings; decode them."""
    if isinstance(value, str):
        return json.loads(value)
    return value


def get_candidates(slug: str = EVENT_SLUG) -> list[Candidate]:
    """Return the live named candidates for the election event.

    Filters to markets that are ``active`` and expose a parseable Yes price and
    Yes token id. Dormant placeholder markets ("Person X", the inactive
    "Another person" market, etc.) are skipped. Re-enumerated on every call so a
    changing candidate set is handled automatically.
    """
    events = _get(f"{GAMMA}/events", params={"slug": slug})
    if not events:
        raise RuntimeError(f"No event found for slug {slug!r}")
    event = events[0]

    candidates: list[Candidate] = []
    for market in event.get("markets", []):
        if not market.get("active", False):
            continue
        try:
            token_ids = _parse_json_field(market.get("clobTokenIds"))
            prices = _parse_json_field(market.get("outcomePrices"))
        except (json.JSONDecodeError, TypeError):
            continue
        if not token_ids or not prices:
            continue

        yes_token = str(token_ids[0])
        try:
            yes_price = float(prices[0])
        except (TypeError, ValueError):
            yes_price = None

        candidates.append(
            Candidate(
                name=_candidate_name(market),
                market_id=str(market.get("id")),
                yes_token_id=yes_token,
                yes_price=yes_price,
            )
        )
    return candidates


def _candidate_name(market: dict) -> str:
    """Extract a clean candidate name from a market's question."""
    # Prefer the explicit groupItemTitle if present (Polymarket sets this to the
    # candidate name for grouped election markets); fall back to parsing the
    # question text "Will <Name> win the 2027 French presidential election?".
    title = market.get("groupItemTitle")
    if title:
        return str(title).strip()
    question = str(market.get("question", "")).strip()
    prefix, suffix = "Will ", " win"
    if question.startswith(prefix) and suffix in question:
        return question[len(prefix) : question.index(suffix)].strip()
    return question or str(market.get("id"))


def prices_history(
    token_id: str, *, interval: str = "max", fidelity: int = 60
) -> list[tuple[int, float]]:
    """Fetch the historical price series for a token via Data API v2.

    Returns a list of ``(unix_seconds, price)`` sorted by time. ``fidelity`` is
    the bucket size in minutes (60 = hourly, 1440 = daily), translated to
    ``bucket_seconds`` for ``/v2/prices-history``; ``interval=max`` fetches the
    full available range (back to market creation). Follows cursor pagination if
    the response spans multiple pages.
    """
    params: dict[str, object] = {
        "token_id": token_id,
        "interval": interval,
        "bucket_seconds": fidelity * 60,
    }
    by_t: dict[int, float] = {}
    cursor: str | None = None
    while True:
        page_params = {**params, "cursor": cursor} if cursor else params
        payload = _get(f"{DATA_API}/v2/prices-history", params=page_params)
        time.sleep(_HISTORY_PAUSE_S)
        if not isinstance(payload, dict):
            break
        for pt in payload.get("data", []):
            by_t[int(pt["timestamp"])] = float(pt["price"])
        pagination = payload.get("pagination") or {}
        next_cursor = pagination.get("next_cursor") if pagination.get("has_more") else None
        if not next_cursor or next_cursor == cursor:
            break
        cursor = str(next_cursor)
    return sorted(by_t.items())


def merged_history(
    token_id: str, *, fidelities: tuple[int, ...] = (1440, 60)
) -> list[tuple[int, float]]:
    """Fetch and merge several fidelities into one series for a token.

    Polymarket caps fine-grained history to a recent window: ``fidelity=60``
    (hourly) returns only ~30 days, while ``fidelity=1440`` (daily) reaches back
    to market creation. Fetching both and merging yields the full span with fine
    resolution over the recent window. Coarser buckets on or after the first
    coarser-bucket boundary covered by finer data are dropped so a daily 00:00
    UTC bucket on a market's launch day cannot inject a pre-launch quote.
    """
    per_fid: list[tuple[int, list[tuple[int, float]]]] = [
        (fid, prices_history(token_id, fidelity=fid)) for fid in fidelities
    ]
    by_t: dict[int, float] = {}
    # Process finest -> coarsest, tracking earliest timestamp already covered.
    earliest_fine: int | None = None
    for fid, pts in sorted(per_fid, key=lambda item: item[0]):
        bucket_s = fid * 60
        cutoff = (earliest_fine // bucket_s) * bucket_s if earliest_fine is not None else None
        for t, p in pts:
            if cutoff is not None and t >= cutoff:
                continue
            if t not in by_t:
                by_t[t] = p
        if pts:
            first_t = pts[0][0]
            earliest_fine = first_t if earliest_fine is None else min(earliest_fine, first_t)
    return sorted(by_t.items())


def fetch_all_histories(
    candidates: list[Candidate], *, fidelities: tuple[int, ...] = (1440, 60)
) -> dict[str, list[tuple[int, float]]]:
    """Fetch the merged Yes-token price history for every candidate.

    Keyed by candidate name. Individual candidate failures are logged and
    skipped, but if every candidate fails (e.g. a broken or retired endpoint),
    raises ``RuntimeError`` so CI fails loudly instead of publishing stale data.
    """
    out: dict[str, list[tuple[int, float]]] = {}
    errors: list[tuple[str, str]] = []
    for cand in candidates:
        try:
            series = merged_history(cand.yes_token_id, fidelities=fidelities)
        except RuntimeError as exc:
            errors.append((cand.name, str(exc)))
            print(f"  warning: failed to fetch {cand.name}: {exc}", file=sys.stderr)
            continue
        if series:
            out[cand.name] = series
    if candidates and not out:
        sample = errors[0][1] if errors else "all responses were empty"
        raise RuntimeError(
            f"Fetched 0/{len(candidates)} candidate histories ({len(errors)} errors; first: {sample})"
        )
    return out
