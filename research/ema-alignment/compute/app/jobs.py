"""Background analysis jobs and validation."""
from __future__ import annotations

import csv
import hashlib
import secrets
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

from ema_ranking import (
    TIMEFRAME_SPECS,
    build_ranking,
    build_window,
    evaluate_symbol,
    json_safe,
    timeframe_spec,
)

from .settings import (
    CODE_VERSION,
    DEFAULT_END,
    DEFAULT_FAST_EMA,
    DEFAULT_MONTHS,
    DEFAULT_SLOW_EMA,
    DEFAULT_SPLIT,
    DEFAULT_START,
    DEFAULT_TIMEFRAME,
    KEEP_RUNS,
    MAX_EMA,
    MAX_RANGE_DAYS,
    MIN_EMA,
    MIN_RANGE_DAYS,
    PERIOD_LABELS,
    RUN_COOLDOWN_SECONDS,
    SYMBOL_WORKERS,
)
from .store import RunStore, utc_now, write_json


class InvalidParams(ValueError):
    pass


class RunBusy(RuntimeError):
    pass


class RunRateLimited(RuntimeError):
    pass


@dataclass(frozen=True)
class RunParams:
    start: date
    end: date
    split: date | None = None
    fast_ema: int = DEFAULT_FAST_EMA
    slow_ema: int = DEFAULT_SLOW_EMA
    timeframe: str = DEFAULT_TIMEFRAME
    force_refresh: bool = False


def _date(value: date | str) -> date:
    if isinstance(value, date):
        return value
    return date.fromisoformat(value)


def default_params(today: date | None = None) -> dict[str, str | int]:
    """Default window: the last DEFAULT_MONTHS calendar months, ending today UTC.

    ``DEFAULT_START``/``DEFAULT_END``/``DEFAULT_SPLIT`` still override this when
    set explicitly, which keeps the original study window reproducible.
    """

    end = date.fromisoformat(DEFAULT_END) if DEFAULT_END else (today or datetime.now(timezone.utc).date())
    if DEFAULT_START:
        start = date.fromisoformat(DEFAULT_START)
    else:
        start = (pd.Timestamp(end) - pd.DateOffset(months=DEFAULT_MONTHS)).date()

    window = build_window(start, end)
    if DEFAULT_SPLIT:
        split = date.fromisoformat(DEFAULT_SPLIT)
        build_window(start, end, split)
    else:
        split = window.split.date()

    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "split": split.isoformat(),
        "months": DEFAULT_MONTHS,
        "fast_ema": DEFAULT_FAST_EMA,
        "slow_ema": DEFAULT_SLOW_EMA,
        "timeframe": timeframe_spec(DEFAULT_TIMEFRAME).key,
    }


def load_universe(path: Path) -> list[str]:
    with Path(path).open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        symbols = [row["symbol"].strip().upper() for row in reader if row.get("symbol")]
    if not symbols:
        raise RuntimeError(f"empty universe: {path}")
    return symbols


class JobManager:
    def __init__(
        self,
        store: RunStore,
        cache_dir: Path,
        universe_csv: Path,
        symbol_workers: int = SYMBOL_WORKERS,
        cooldown_seconds: int = RUN_COOLDOWN_SECONDS,
    ):
        self.store = store
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.symbol_workers = max(1, symbol_workers)
        self.cooldown_seconds = max(0, cooldown_seconds)
        self.symbols = load_universe(universe_csv)
        self.universe_hash = hashlib.sha256(",".join(self.symbols).encode()).hexdigest()
        self._lock = threading.RLock()
        self._active: dict[str, Any] | None = None
        self._last_started = 0.0
        self._ip_last: dict[str, float] = {}
        self.store.mark_stale_running()
        self.store.prune()

    # ------------------------------------------------------------------ public
    def config(self) -> dict:
        latest = self.store.latest_completed()
        with self._lock:
            active = self._active["id"] if self._active else None
        return {
            "defaults": default_params(),
            "limits": {
                "min_range_days": MIN_RANGE_DAYS,
                "max_range_days": MAX_RANGE_DAYS,
                "cooldown_seconds": self.cooldown_seconds,
                "max_series_points": 4000,
                "min_ema": MIN_EMA,
                "max_ema": MAX_EMA,
            },
            "timeframes": [
                {
                    "key": spec.key,
                    "label": spec.label,
                    "minutes": int(spec.delta.total_seconds() // 60),
                }
                for spec in TIMEFRAME_SPECS.values()
            ],
            "universe": self.symbols,
            "universe_hash": self.universe_hash,
            "latest_run": latest,
            "active_run": active,
        }

    def list_runs(self) -> list[dict]:
        return self.store.list_meta()

    def get(self, run_id: str) -> dict | None:
        return self.store.load_meta(run_id)

    def start(self, params: RunParams, client_ip: str = "unknown") -> dict:
        self._validate_timeframe(params)
        self._validate_emas(params)
        window = self._window(params)
        params_key = self._params_key(window, params)
        if not params.force_refresh:
            existing = self.store.find_completed(params_key)
            if existing:
                return {**existing, "reused": True}

        now = time.monotonic()
        with self._lock:
            if self._active is not None:
                raise RunBusy("Ya hay un análisis en ejecución.")
            last_ip = self._ip_last.get(client_ip, 0.0)
            if self.cooldown_seconds and now - last_ip < self.cooldown_seconds:
                wait = int(self.cooldown_seconds - (now - last_ip)) + 1
                raise RunRateLimited(f"Espera {wait}s antes de lanzar otro análisis.")
            if self.cooldown_seconds and self._last_started and now - self._last_started < self.cooldown_seconds:
                wait = int(self.cooldown_seconds - (now - self._last_started)) + 1
                raise RunRateLimited(f"Espera {wait}s antes de lanzar otro análisis.")

            run_id = self._new_id()
            cancel = threading.Event()
            meta = self._new_meta(run_id, params, window, params_key)
            self.store.create(run_id, meta)
            self._active = {"id": run_id, "cancel": cancel}
            self._last_started = now
            self._ip_last[client_ip] = now

        thread = threading.Thread(
            target=self._execute,
            args=(run_id, params, window, cancel),
            name=f"analysis-{run_id}",
            daemon=True,
        )
        thread.start()
        return meta

    def cancel(self, run_id: str) -> dict | None:
        with self._lock:
            if not self._active or self._active["id"] != run_id:
                return None
            self._active["cancel"].set()
        meta = self.store.load_meta(run_id)
        if meta:
            meta["cancelling"] = True
            self.store.save_meta(run_id, meta)
        return meta

    # ----------------------------------------------------------------- private
    def _window(self, params: RunParams):
        try:
            window = build_window(
                params.start,
                params.end,
                params.split,
                timeframe=params.timeframe,
                slow_ema=params.slow_ema,
            )
        except ValueError as error:
            message = str(error)
            if "start must be before end" in message:
                message = "La fecha de inicio debe ser anterior a la fecha final."
            elif "split must be strictly between" in message:
                message = "La fecha de corte debe estar estrictamente dentro de la ventana."
            raise InvalidParams(message) from error

        days = (params.end - params.start).days + 1
        if days < MIN_RANGE_DAYS:
            raise InvalidParams(f"La ventana debe tener al menos {MIN_RANGE_DAYS} días.")
        if days > MAX_RANGE_DAYS:
            raise InvalidParams(f"La ventana no puede superar {MAX_RANGE_DAYS} días.")
        if params.end > datetime.now(timezone.utc).date():
            raise InvalidParams("La fecha final no puede estar en el futuro.")
        return window

    def _params_key(self, window, params: RunParams) -> str:
        raw = "|".join(
            [
                CODE_VERSION,
                self.universe_hash,
                window.start.date().isoformat(),
                window.end.date().isoformat(),
                window.split.date().isoformat(),
                str(params.fast_ema),
                str(params.slow_ema),
                timeframe_spec(params.timeframe).key,
            ]
        )
        return hashlib.sha256(raw.encode()).hexdigest()[:16]

    def _validate_timeframe(self, params: RunParams) -> None:
        try:
            timeframe_spec(params.timeframe)
        except ValueError as error:
            raise InvalidParams(
                "La temporalidad no es válida. Elige entre "
                + ", ".join(TIMEFRAME_SPECS)
                + "."
            ) from error

    def _validate_emas(self, params: RunParams) -> None:
        if not MIN_EMA <= params.fast_ema < params.slow_ema <= MAX_EMA:
            raise InvalidParams(
                f"Las EMAs deben cumplir {MIN_EMA} ≤ rápida < lenta ≤ {MAX_EMA}."
            )

    def _new_id(self) -> str:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        return f"{stamp}-{secrets.token_hex(3)}"

    def _new_meta(self, run_id: str, params: RunParams, window, params_key: str) -> dict:
        warmup = window.start - window.grid[0]
        warmup_bars = int(warmup / window.bar_delta)
        return {
            "id": run_id,
            "status": "queued",
            "created_at": utc_now(),
            "started_at": None,
            "finished_at": None,
            "params": {
                "start": params.start.isoformat(),
                "end": params.end.isoformat(),
                "split": window.split.date().isoformat(),
                "fast_ema": params.fast_ema,
                "slow_ema": params.slow_ema,
                "timeframe": window.timeframe,
                "force_refresh": params.force_refresh,
            },
            "params_key": params_key,
            "ema": {"fast": params.fast_ema, "slow": params.slow_ema},
            "timeframe": window.timeframe,
            "window": {
                "start": window.start.isoformat(),
                "end": window.end.isoformat(),
                "split": window.split.isoformat(),
                "grid_start": window.grid[0].isoformat(),
                "grid_end": window.grid[-1].isoformat(),
                "bars": len(window.grid),
                "timeframe": window.timeframe,
                "bar_minutes": int(window.bar_delta.total_seconds() // 60),
                "warmup_days": round(warmup / pd.Timedelta(days=1), 2),
                "warmup_bars": warmup_bars,
            },
            "universe": {"count": len(self.symbols), "hash": self.universe_hash},
            "progress": {"total": len(self.symbols), "done": 0, "failed": 0, "last_symbol": None},
            "summary": None,
            "failures": [],
            "error": None,
            "result_available": False,
            "reused": False,
        }

    def _save_progress(self, run_id: str, progress: dict) -> None:
        meta = self.store.load_meta(run_id)
        if not meta:
            return
        meta["progress"] = progress
        self.store.save_meta(run_id, meta)

    def _execute(self, run_id: str, params: RunParams, window, cancel: threading.Event) -> None:
        try:
            meta = self.store.load_meta(run_id)
            if not meta:
                return
            meta["status"] = "running"
            meta["started_at"] = utc_now()
            self.store.save_meta(run_id, meta)

            series_dir = self.store.run_dir(run_id) / "series"
            series_dir.mkdir(parents=True, exist_ok=True)
            evaluated: list[tuple[str, dict | None, str]] = []
            progress = {"total": len(self.symbols), "done": 0, "failed": 0, "last_symbol": None}

            def evaluate(symbol: str):
                if cancel.is_set():
                    return symbol, None, "Cancelado"
                try:
                    periods, series = evaluate_symbol(
                        symbol,
                        self.cache_dir,
                        window,
                        force_refresh=params.force_refresh,
                        fast_ema=params.fast_ema,
                        slow_ema=params.slow_ema,
                    )
                    series_path = self.store.series_path(run_id, symbol)
                    series_path.parent.mkdir(parents=True, exist_ok=True)
                    series.rename_axis("date").reset_index().to_parquet(series_path, index=False)
                    return symbol, periods, ""
                except Exception as error:  # noqa: BLE001 - per-symbol isolation is intentional
                    return symbol, None, f"{type(error).__name__}: {error}"

            with ThreadPoolExecutor(max_workers=self.symbol_workers) as pool:
                futures = [pool.submit(evaluate, symbol) for symbol in self.symbols]
                for future in as_completed(futures):
                    symbol, periods, error = future.result()
                    evaluated.append((symbol, periods, error))
                    progress["done"] += 1
                    if periods is None:
                        progress["failed"] += 1
                    progress["last_symbol"] = symbol
                    self._save_progress(run_id, progress)
                    if cancel.is_set():
                        for pending in futures:
                            pending.cancel()

            if cancel.is_set():
                self._finish(run_id, "cancelled", "Análisis cancelado.")
                return

            ranking = build_ranking(evaluated)
            if not ranking.rows:
                raise RuntimeError("Ningún símbolo produjo velas evaluables.")

            generated_at = utc_now()
            summary = self._summary(ranking)
            result = {
                "id": run_id,
                "generated_at": generated_at,
                "params": meta["params"],
                "window": meta["window"],
                "ema": meta.get("ema", {"fast": DEFAULT_FAST_EMA, "slow": DEFAULT_SLOW_EMA}),
                "timeframe": meta.get("timeframe", DEFAULT_TIMEFRAME),
                "universe": meta["universe"],
                "periods": [
                    {"key": key, "label": label}
                    for key, label in PERIOD_LABELS.items()
                ],
                "rows": json_safe(ranking.rows),
                "failures": ranking.failures,
                "summary": summary,
            }
            self.store.save_result(run_id, result)
            ranking.frame.to_csv(self.store.csv_path(run_id), float_format="%.6f")

            meta = self.store.load_meta(run_id)
            if not meta:
                return
            meta.update(
                status="completed",
                finished_at=generated_at,
                summary=summary,
                failures=ranking.failures,
                result_available=True,
                progress={**progress, "done": progress["total"]},
            )
            self.store.save_meta(run_id, meta)
        except Exception as error:  # noqa: BLE001
            self._finish(run_id, "failed", f"{type(error).__name__}: {error}")
        finally:
            with self._lock:
                if self._active and self._active["id"] == run_id:
                    self._active = None
            self.store.prune()

    def _finish(self, run_id: str, status: str, error: str | None = None) -> None:
        meta = self.store.load_meta(run_id)
        if not meta:
            return
        meta["status"] = status
        meta["finished_at"] = utc_now()
        meta["error"] = error
        self.store.save_meta(run_id, meta)

    def _summary(self, ranking) -> dict:
        values = [
            row["periods"]["full"]["sustained"]
            for row in ranking.rows
            if row["periods"]["full"].get("sustained") is not None
        ]
        median = float(pd.Series(values).median()) if values else None
        return json_safe(
            {
                "evaluated": len(ranking.rows),
                "failed": len(ranking.failures),
                "median_sustained": median,
                "top_symbol": ranking.rows[0]["symbol"] if ranking.rows else None,
                "top_sustained": ranking.rows[0]["periods"]["full"]["sustained"] if ranking.rows else None,
            }
        )


def series_payload(path: Path, max_points: int) -> dict | None:
    if not path.exists():
        return None
    frame = pd.read_parquet(path)
    if frame.empty:
        return None
    if len(frame) > max_points:
        step = max(1, -(-len(frame) // max_points))
        sampled = frame.iloc[::step]
        if sampled.index[-1] != frame.index[-1]:
            sampled = pd.concat([sampled, frame.iloc[[-1]]])
        frame = sampled
    frame = frame.copy()
    frame["date"] = pd.to_datetime(frame["date"], utc=True).dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    fast_col = "ema_fast" if "ema_fast" in frame.columns else "ema10"
    slow_col = "ema_slow" if "ema_slow" in frame.columns else "ema20"
    return {
        "dates": frame["date"].tolist(),
        "close": json_safe(frame["close"].tolist()),
        "ema_fast": json_safe(frame[fast_col].tolist()),
        "ema_slow": json_safe(frame[slow_col].tolist()),
        "direction": json_safe(frame["direction"].tolist()),
        "eligible": json_safe(frame["eligible"].tolist()),
        "sustained": json_safe(frame["sustained"].tolist()),
        "volume": json_safe(frame["volume"].tolist()),
    }


__all__ = [
    "InvalidParams",
    "JobManager",
    "RunBusy",
    "RunParams",
    "RunRateLimited",
    "default_params",
    "series_payload",
]
