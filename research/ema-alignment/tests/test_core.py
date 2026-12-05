from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from ema_ranking import (
    build_ranking,
    build_window,
    candles,
    json_safe,
    signals,
    sustained,
)


def test_sustained_contract():
    assert sustained(pd.Series([1] * 23 + [0] + [-1] * 24)).ne(0).sum() == 24
    assert sustained(pd.Series([1] * 20 + [0] + [1] * 20)).eq(0).all()
    assert sustained(pd.Series([0] * 48)).eq(0).all()


def test_window_matches_research_grid():
    window = build_window("2026-08-01", "2026-11-22", "2026-10-01")
    assert len(window.grid) == 33696
    assert window.grid[0] == pd.Timestamp("2026-07-29", tz="UTC")
    assert window.grid[-1] == pd.Timestamp("2026-11-22 23:55", tz="UTC")
    assert window.start == pd.Timestamp("2026-08-01", tz="UTC")
    assert window.end == pd.Timestamp("2026-11-23", tz="UTC")
    assert window.split == pd.Timestamp("2026-10-01", tz="UTC")


def test_window_midpoint_and_validation():
    window = build_window("2026-01-01", "2026-01-10")
    assert window.split == pd.Timestamp("2026-01-06", tz="UTC")
    with pytest.raises(ValueError):
        build_window("2026-01-10", "2026-01-01")
    with pytest.raises(ValueError):
        build_window("2026-01-01", "2026-01-10", "2026-01-11")


def _frame(window):
    index = window.grid
    rng = np.random.default_rng(7)
    close = pd.Series(100 * np.exp(np.cumsum(rng.normal(0, 0.001, len(index)))), index=index)
    return pd.DataFrame({"close": close, "volume": 1000.0}, index=index)


def test_signals_and_short_segments():
    window = build_window("2026-01-01", "2026-01-05")
    frame = _frame(window)
    result = signals(frame)
    assert result.evaluable.sum() > 0
    assert set(result.direction.unique()).issubset({-1, 0, 1})
    assert result.crosses.sum() >= 0

    short = pd.DataFrame(
        {"close": [1, 2, np.nan, 3, 4, 5], "volume": [1, 1, 1, 1, 1, 1]},
        index=pd.date_range("2026-01-01", periods=6, freq="5min", tz="UTC"),
    )
    assert not signals(short).evaluable.any()


def test_candles_cache_and_download(monkeypatch, tmp_path):
    window = build_window("2026-01-01", "2026-01-02")
    grid = window.grid[:10]
    calls = {"count": 0}

    def fake_download(session, symbol, start_ms, end_ms, sleep, retries=4):
        calls["count"] += 1
        stamps = grid.as_unit("ms").asi8
        return [[int(stamp), 1, 1, 1, 100.0 + i, 10.0, 0] for i, stamp in enumerate(stamps)]

    monkeypatch.setattr("ema_ranking.core._download_chunk", fake_download)
    data = candles("TEST", tmp_path, grid)
    assert len(data) == 10
    assert data.close.iloc[0] == 100.0
    assert calls["count"] == 1
    assert (tmp_path / "TEST.feather").exists()

    data2 = candles("TEST", tmp_path, grid)
    assert len(data2) == 10
    assert calls["count"] == 1


def test_ranking_ties_and_period_ranks():
    def periods(sustained_value, crosses_value, evaluable=100):
        base = {
            "start": "2026-01-01T00:00:00+00:00",
            "end": "2026-01-02T00:00:00+00:00",
            "sustained": sustained_value,
            "bullish": sustained_value / 2,
            "bearish": sustained_value / 2,
            "crosses": crosses_value,
            "median_er": 0.1,
            "coverage": 100.0,
            "evaluable": evaluable,
            "zero_volume": 0.0,
            "sustained_active": sustained_value,
        }
        return {"full": base, "first": base, "second": base}

    evaluated = [
        ("BBB", periods(50, 10), ""),
        ("AAA", periods(50, 5), ""),
        ("CCC", periods(60, 20), ""),
        ("BAD", None, "no data"),
    ]
    ranking = build_ranking(evaluated)
    assert list(ranking.frame.index) == ["CCC", "AAA", "BBB"]
    assert ranking.frame.loc["AAA", "rank"] == 2
    assert ranking.frame.loc["BBB", "rank"] == 3
    assert ranking.failures == [{"symbol": "BAD", "error": "no data"}]


def test_json_safe_handles_nan_and_numpy():
    payload = {"a": np.float64("nan"), "b": np.int64(2), "c": [np.float64(1.5)]}
    assert json_safe(payload) == {"a": None, "b": 2, "c": [1.5]}
