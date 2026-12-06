from __future__ import annotations

import time
from datetime import date

import numpy as np
import pandas as pd
import pytest

from ema_ranking import analyze, build_window
from compute.app.jobs import InvalidParams, JobManager, RunParams, default_params
from compute.app.store import RunStore


def _window():
    return build_window("2026-01-01", "2026-01-10", "2026-01-05")


def _fake_evaluate(symbol, cache, window, force_refresh=False, fast_ema=10, slow_ema=20):
    index = window.grid
    rng = np.random.default_rng(abs(hash(symbol)) % 2**32)
    close = pd.Series(100 * np.exp(np.cumsum(rng.normal(0, 0.001, len(index)))), index=index)
    return analyze(
        pd.DataFrame({"close": close, "volume": 1000.0}, index=index),
        window,
        fast_ema=fast_ema,
        slow_ema=slow_ema,
    )


def test_default_params_last_months():
    params = default_params(date(2026, 12, 5))
    assert params["end"] == "2026-12-05"
    assert params["start"] == "2026-09-05"
    assert params["months"] == 3
    assert params["fast_ema"] == 10
    assert params["slow_ema"] == 20
    assert params["timeframe"] == "5m"
    assert params["start"] < params["split"] < params["end"]


def test_invalid_emas_are_rejected(tmp_path):
    universe = tmp_path / "universe.csv"
    universe.write_text("symbol\nAAA\n", encoding="utf-8")
    manager = JobManager(
        RunStore(tmp_path / "runs", keep_runs=5),
        tmp_path / "cache",
        universe,
        symbol_workers=1,
        cooldown_seconds=0,
    )
    with pytest.raises(InvalidParams):
        manager.start(RunParams(date(2026, 1, 1), date(2026, 1, 10), fast_ema=20, slow_ema=10))
    with pytest.raises(InvalidParams):
        manager.start(RunParams(date(2026, 1, 1), date(2026, 1, 10), fast_ema=1, slow_ema=20))
    with pytest.raises(InvalidParams):
        manager.start(RunParams(date(2026, 1, 1), date(2026, 1, 10), timeframe="7m"))


def test_job_lifecycle_and_reuse(tmp_path, monkeypatch):
    universe = tmp_path / "universe.csv"
    universe.write_text("symbol\nAAA\nBBB\n", encoding="utf-8")
    store = RunStore(tmp_path / "runs", keep_runs=5)
    manager = JobManager(store, tmp_path / "cache", universe, symbol_workers=2, cooldown_seconds=0)
    monkeypatch.setattr("compute.app.jobs.evaluate_symbol", _fake_evaluate)

    meta = manager.start(
        RunParams(
            date(2026, 1, 1),
            date(2026, 1, 10),
            date(2026, 1, 5),
            fast_ema=8,
            slow_ema=21,
            timeframe="1h",
        )
    )
    assert meta["status"] == "queued"
    assert meta["ema"] == {"fast": 8, "slow": 21}
    assert meta["timeframe"] == "1h"
    assert meta["params"]["timeframe"] == "1h"
    assert meta["window"]["timeframe"] == "1h"
    assert meta["window"]["bar_minutes"] == 60

    for _ in range(200):
        meta = manager.get(meta["id"])
        if meta["status"] in {"completed", "failed", "cancelled"}:
            break
        time.sleep(0.02)
    assert meta["status"] == "completed", meta
    assert meta["summary"]["evaluated"] == 2
    assert store.result_path(meta["id"]).exists()
    assert store.csv_path(meta["id"]).exists()
    assert store.series_path(meta["id"], "AAA").exists()

    result = store.load_result(meta["id"])
    assert len(result["rows"]) == 2
    assert len(result["periods"]) == 3
    assert result["ema"] == {"fast": 8, "slow": 21}
    assert result["timeframe"] == "1h"

    reused = manager.start(
        RunParams(
            date(2026, 1, 1),
            date(2026, 1, 10),
            date(2026, 1, 5),
            fast_ema=8,
            slow_ema=21,
            timeframe="1h",
        )
    )
    assert reused["reused"] is True
    assert reused["id"] == meta["id"]
