"""Self-check for the derived per-candidate payload.

Run with:  uv run python test_update.py
"""

from __future__ import annotations

from unittest import mock

from src import entropy, polymarket, update

DAY = 86400
NOW = update.SITE_START + 200 * DAY


def test_keep_indices_thins_old_points_only():
    old = update.SITE_START + 10 * DAY  # far outside the full-res window
    grid = [update.SITE_START - DAY]  # before the site start: dropped entirely
    grid += [old, old + 600, old + 3600]  # same UTC day: only the last survives
    grid += [NOW - 3600, NOW - 60, NOW]  # recent: 2 hourly buckets, last of each

    keep = update._keep_indices(grid)
    assert [grid[i] for i in keep] == [old + 3600, NOW - 60, NOW], keep


def test_candidates_columns_sum_to_one():
    series = {
        # under-round: prices sum to 0.6, the Other atom carries 0.4
        "A": [(NOW, 0.5)],
        "B": [(NOW, 0.1)],
        # C only exists later, and pushes the row into over-round territory
        "C": [(NOW + 3600, 0.9)],
    }
    payload = update._build_candidates(series)
    cands = payload["candidates"]

    assert cands["A"][0] == 0.5 and cands["B"][0] == 0.1
    assert cands["C"][0] is None  # no market yet at the first timestamp
    assert cands["Other"][0] == 0.4

    # second row: 0.5 + 0.1 + 0.9 = 1.5 -> renormalized, no Other mass
    assert abs(cands["C"][1] - 0.9 / 1.5) < 1e-4
    assert cands["Other"][1] == 0.0

    for i in range(len(payload["grid"])):
        total = sum(cands[n][i] or 0.0 for n in cands)
        assert abs(total - 1.0) < 1e-4, (i, total)


def test_prices_history_follows_cursor_pagination():
    pages = [
        {
            "data": [{"timestamp": 1000, "price": 0.2}],
            "pagination": {"has_more": True, "next_cursor": "c1"},
        },
        {
            "data": [{"timestamp": 2000, "price": 0.3}],
            "pagination": {"has_more": False, "next_cursor": None},
        },
    ]
    calls = []

    def fake_get(url, params=None, **kwargs):
        calls.append((url, dict(params or {})))
        return pages[len(calls) - 1]

    with mock.patch.object(polymarket, "_get", side_effect=fake_get), mock.patch.object(
        polymarket.time, "sleep"
    ):
        series = polymarket.prices_history("tok123", fidelity=60)

    assert series == [(1000, 0.2), (2000, 0.3)], series
    assert calls[0][0].endswith("/v2/prices-history")
    assert calls[0][1] == {"token_id": "tok123", "interval": "max", "bucket_seconds": 3600}
    assert calls[1][1]["cursor"] == "c1"


def test_get_fails_fast_on_non_retryable_4xx():
    resp = mock.Mock(status_code=410, text='{"error":"retired"}')
    with mock.patch.object(polymarket.requests, "get", return_value=resp) as m_get:
        try:
            polymarket._get("https://example.test/x", retries=4)
        except RuntimeError as exc:
            assert "410" in str(exc), exc
        else:
            raise AssertionError("expected RuntimeError on 410")
    assert m_get.call_count == 1, m_get.call_count


def test_fetch_all_histories_raises_when_all_fail():
    cands = [polymarket.Candidate("Alice", "1", "tok1", 0.5)]
    with mock.patch.object(polymarket, "merged_history", side_effect=RuntimeError("boom")):
        try:
            polymarket.fetch_all_histories(cands)
        except RuntimeError as exc:
            assert "0/1" in str(exc), exc
        else:
            raise AssertionError("expected RuntimeError when 0 candidates fetched")


def test_strip_opening_artefacts_drops_untraded_midpoint_only():
    # Newly listed market: midnight daily + launch hourly quote at 0.495, then settles to 0.0005
    t0 = update.SITE_START + 100 * DAY
    noisy = [(t0, 0.495), (t0 + 19 * 3600, 0.495), (t0 + 20 * 3600, 0.0005), (t0 + 21 * 3600, 0.0005)]
    cleaned = entropy.strip_opening_artefacts(noisy)
    assert cleaned == noisy[2:], cleaned

    # Real ~50% frontrunner stays near 0.48 -> must NOT be stripped
    real_leader = [(t0, 0.495), (t0 + 3600, 0.48), (t0 + 2 * 3600, 0.46)]
    assert entropy.strip_opening_artefacts(real_leader) == real_leader


def test_merged_history_drops_coarse_points_inside_fine_window():
    day0 = 1796860800  # 2026-12-10 00:00 UTC
    daily = [(day0 - DAY, 0.1), (day0, 0.495)]
    hourly = [(day0 + 19 * 3600, 0.005), (day0 + 20 * 3600, 0.004)]

    def fake_hist(token_id, *, fidelity=60, interval="max"):
        return daily if fidelity == 1440 else hourly

    with mock.patch.object(polymarket, "prices_history", side_effect=fake_hist):
        merged = polymarket.merged_history("tok", fidelities=(1440, 60))

    assert merged == [(day0 - DAY, 0.1), (day0 + 19 * 3600, 0.005), (day0 + 20 * 3600, 0.004)], merged


if __name__ == "__main__":
    test_keep_indices_thins_old_points_only()
    test_candidates_columns_sum_to_one()
    test_prices_history_follows_cursor_pagination()
    test_get_fails_fast_on_non_retryable_4xx()
    test_fetch_all_histories_raises_when_all_fail()
    test_strip_opening_artefacts_drops_untraded_midpoint_only()
    test_merged_history_drops_coarse_points_inside_fine_window()
    print("ok")
