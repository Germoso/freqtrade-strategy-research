"""Core ranking math and Bybit candle loading.

The CLI (``rank_trends.py``) and the web service import this module so both
produce identical rankings. Dates are UTC and candle windows are half-open:
``[start, end)``.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from time import sleep as default_sleep
from typing import Callable, Iterable, Mapping, Sequence

import numpy as np
import pandas as pd
import requests
import talib

BYBIT_KLINE_URL = "https://api.bybit.com/v5/market/kline"
MIN_SUSTAINED_BARS = 24
WARMUP_DAYS = 3
BYBIT_LIMIT = 1000
DEFAULT_FAST_EMA = 10
DEFAULT_SLOW_EMA = 20
DEFAULT_TIMEFRAME = "5m"

Daily = str | pd.Timestamp


@dataclass(frozen=True)
class TimeframeSpec:
    """Mapping between a public timeframe label and its data sources."""

    key: str
    freq: str
    bybit: str
    delta: pd.Timedelta
    label: str


TIMEFRAME_SPECS: dict[str, TimeframeSpec] = {
    "1m": TimeframeSpec("1m", "1min", "1", pd.Timedelta(minutes=1), "1 minuto"),
    "3m": TimeframeSpec("3m", "3min", "3", pd.Timedelta(minutes=3), "3 minutos"),
    "5m": TimeframeSpec("5m", "5min", "5", pd.Timedelta(minutes=5), "5 minutos"),
    "15m": TimeframeSpec("15m", "15min", "15", pd.Timedelta(minutes=15), "15 minutos"),
    "30m": TimeframeSpec("30m", "30min", "30", pd.Timedelta(minutes=30), "30 minutos"),
    "1h": TimeframeSpec("1h", "1h", "60", pd.Timedelta(hours=1), "1 hora"),
    "2h": TimeframeSpec("2h", "2h", "120", pd.Timedelta(hours=2), "2 horas"),
    "4h": TimeframeSpec("4h", "4h", "240", pd.Timedelta(hours=4), "4 horas"),
}
TIMEFRAMES: tuple[str, ...] = tuple(TIMEFRAME_SPECS)

# Backwards-compatible aliases for the original 5-minute study.
CANDLE_FREQ = TIMEFRAME_SPECS[DEFAULT_TIMEFRAME].freq
CANDLE_DELTA = TIMEFRAME_SPECS[DEFAULT_TIMEFRAME].delta


def timeframe_spec(value: str) -> TimeframeSpec:
    key = str(value).strip().lower()
    if key not in TIMEFRAME_SPECS:
        allowed = ", ".join(TIMEFRAMES)
        raise ValueError(f"unsupported timeframe: {value} (allowed: {allowed})")
    return TIMEFRAME_SPECS[key]


@dataclass(frozen=True)
class Window:
    """A half-open evaluation window with a split for stability checks."""

    start: pd.Timestamp
    end: pd.Timestamp
    split: pd.Timestamp
    grid: pd.DatetimeIndex
    timeframe: str = DEFAULT_TIMEFRAME

    @property
    def bar_delta(self) -> pd.Timedelta:
        return timeframe_spec(self.timeframe).delta

    @property
    def periods(self) -> tuple[tuple[str, pd.Timestamp, pd.Timestamp], ...]:
        return (
            ("full", self.start, self.end),
            ("first", self.start, self.split),
            ("second", self.split, self.end),
        )


def _utc(value: Daily) -> pd.Timestamp:
    stamp = pd.Timestamp(value)
    if stamp.tzinfo is None:
        return stamp.tz_localize("UTC")
    return stamp.tz_convert("UTC")


def build_window(
    start: Daily,
    end: Daily,
    split: Daily | None = None,
    warmup_days: int = WARMUP_DAYS,
    timeframe: str = DEFAULT_TIMEFRAME,
    slow_ema: int | None = None,
) -> Window:
    """Build a window.

    ``start`` and ``end`` are inclusive calendar dates in UTC. The returned
    ``end`` is exclusive (the day after the supplied ``end``). ``split`` is the
    first day of the second period; it defaults to the midpoint of the window.

    ``timeframe`` selects the candle size. Warmup is at least ``warmup_days``
    and, when ``slow_ema`` is supplied, at least ``slow_ema + 5`` bars so long
    EMA periods have enough history on coarse timeframes.
    """

    spec = timeframe_spec(timeframe)
    start_ts = _utc(start).normalize()
    end_ts = _utc(end).normalize() + pd.Timedelta(days=1)
    if start_ts >= end_ts:
        raise ValueError("start must be before end")

    if split is None:
        split_ts = (start_ts + (end_ts - start_ts) / 2).normalize()
        if split_ts <= start_ts:
            split_ts = start_ts + pd.Timedelta(days=1)
        if split_ts >= end_ts:
            split_ts = end_ts - pd.Timedelta(days=1)
    else:
        split_ts = _utc(split).normalize()

    if not start_ts < split_ts < end_ts:
        raise ValueError("split must be strictly between start and end")

    warmup = pd.Timedelta(days=warmup_days)
    if slow_ema is not None:
        warmup = max(warmup, spec.delta * (int(slow_ema) + 5))

    grid_start = (start_ts - warmup).floor(spec.freq)
    grid_end = end_ts.ceil(spec.freq)
    grid = pd.date_range(grid_start, grid_end, freq=spec.freq, inclusive="left", tz="UTC")
    return Window(
        start=start_ts,
        end=end_ts,
        split=split_ts,
        grid=grid,
        timeframe=spec.key,
    )


@dataclass
class SignalResult:
    direction: pd.Series
    evaluable: pd.Series
    crosses: pd.Series
    ema_fast: pd.Series
    ema_slow: pd.Series


def _read_feather(path: Path) -> pd.DataFrame:
    data = pd.read_feather(path)
    if "date" not in data.columns:
        raise ValueError(f"missing date column in {path}")
    data["date"] = pd.to_datetime(data["date"], utc=True)
    data = data.set_index("date").sort_index()
    if data.index.has_duplicates:
        raise ValueError(f"duplicate candles in {path}")
    for column in ("close", "volume"):
        if column not in data.columns:
            raise ValueError(f"missing {column} column in {path}")
    return data


def _local_candles(
    symbol: str,
    local: Path | None,
    grid: pd.DatetimeIndex,
    timeframe: str = DEFAULT_TIMEFRAME,
) -> pd.DataFrame:
    if local is None:
        return pd.DataFrame(columns=["close", "volume"], index=grid[:0])
    source = local / f"{symbol}_USDT_USDT-{timeframe_spec(timeframe).key}-futures.feather"
    if not source.exists():
        return pd.DataFrame(columns=["close", "volume"], index=grid[:0])
    data = _read_feather(source)
    return data.loc[data.index.intersection(grid), ["close", "volume"]]


def _download_chunk(
    session: requests.Session,
    symbol: str,
    start_ms: int,
    end_ms: int,
    sleep: Callable[[float], None],
    interval: str = TIMEFRAME_SPECS[DEFAULT_TIMEFRAME].bybit,
    retries: int = 4,
) -> list[list]:
    for attempt in range(retries):
        try:
            response = session.get(
                BYBIT_KLINE_URL,
                params=dict(
                    category="linear",
                    symbol=f"{symbol}USDT",
                    interval=interval,
                    start=start_ms,
                    end=end_ms,
                    limit=BYBIT_LIMIT,
                ),
                timeout=20,
            )
            response.raise_for_status()
            payload = response.json()
            if payload.get("retCode"):
                raise ValueError(payload.get("retMsg", "Bybit error"))
            return payload.get("result", {}).get("list", [])
        except (requests.RequestException, ValueError):
            if attempt == retries - 1:
                raise
            sleep(min(2**attempt, 10))
    return []


def _download_missing(
    symbol: str,
    missing: pd.DatetimeIndex,
    grid: pd.DatetimeIndex,
    sleep: Callable[[float], None],
    session: requests.Session | None = None,
    timeframe: str = DEFAULT_TIMEFRAME,
) -> pd.DataFrame:
    if missing.empty:
        return pd.DataFrame(columns=["close", "volume"], index=grid[:0])

    interval = timeframe_spec(timeframe).bybit
    owns_session = session is None
    session = session or requests.Session()
    rows: list[tuple[int, float, float]] = []
    timestamps = missing.as_unit("ms").asi8
    try:
        for offset in range(0, len(timestamps), BYBIT_LIMIT):
            chunk = timestamps[offset:offset + BYBIT_LIMIT]
            payload = _download_chunk(
                session,
                symbol,
                int(chunk[0]),
                int(chunk[-1]),
                sleep,
                interval=interval,
            )
            rows.extend(
                (int(row[0]), float(row[4]), float(row[5]))
                for row in payload
                if len(row) >= 6
            )
    finally:
        if owns_session:
            session.close()

    downloaded = pd.DataFrame(rows, columns=["date", "close", "volume"])
    if downloaded.empty:
        return pd.DataFrame(columns=["close", "volume"], index=grid[:0])
    downloaded["date"] = pd.to_datetime(downloaded["date"], unit="ms", utc=True)
    downloaded = downloaded.set_index("date").sort_index()
    downloaded = downloaded.loc[downloaded.index.isin(grid)]
    return downloaded[~downloaded.index.duplicated(keep="last")]


def candles(
    symbol: str,
    cache: Path | str,
    grid: pd.DatetimeIndex,
    local: Path | str | None = None,
    force_refresh: bool = False,
    session: requests.Session | None = None,
    sleep: Callable[[float], None] = default_sleep,
    timeframe: str = DEFAULT_TIMEFRAME,
) -> pd.DataFrame:
    """Load cached candles and download only the missing grid bars."""

    spec = timeframe_spec(timeframe)
    cache = Path(cache)
    local_path = Path(local) if local is not None else None
    cache.mkdir(parents=True, exist_ok=True)
    path = cache / f"{symbol}-{spec.key}.feather"
    legacy = cache / f"{symbol}.feather"
    source = path if path.exists() else (legacy if spec.key == DEFAULT_TIMEFRAME and legacy.exists() else None)

    cached = _read_feather(source) if source is not None else pd.DataFrame(
        columns=["close", "volume"], index=grid[:0]
    )
    local_data = _local_candles(symbol, local_path, grid, timeframe=spec.key)

    if force_refresh:
        base = cached.loc[~cached.index.isin(grid)]
    else:
        base = cached

    existing_grid = cached.loc[cached.index.intersection(grid), ["close", "volume"]]
    if not force_refresh and not local_data.empty:
        existing_grid = pd.concat([existing_grid, local_data])
        existing_grid = existing_grid[~existing_grid.index.duplicated(keep="last")]

    missing = grid.difference(existing_grid.index)
    downloaded = _download_missing(
        symbol,
        missing,
        grid,
        sleep,
        session=session,
        timeframe=spec.key,
    )

    parts = [base, local_data if not force_refresh else None, downloaded]
    data = pd.concat([part for part in parts if part is not None and len(part)])
    if data.empty:
        return pd.DataFrame(columns=["close", "volume"], index=grid[:0])

    data = data[["close", "volume"]].sort_index()
    if data.index.has_duplicates:
        raise ValueError("duplicate candle timestamps")
    if not np.isfinite(data.to_numpy(dtype=float)).all():
        raise ValueError("invalid price or volume")
    if (data.close <= 0).any() or (data.volume < 0).any():
        raise ValueError("invalid price or volume")

    tmp = path.with_suffix(".feather.tmp")
    data.rename_axis("date").reset_index().to_feather(tmp)
    os.replace(tmp, path)

    return data.loc[data.index.intersection(grid), ["close", "volume"]].sort_index()


def sustained(direction: pd.Series) -> pd.Series:
    groups = direction.ne(direction.shift()).cumsum()
    return direction.where(direction.groupby(groups).transform("size").ge(MIN_SUSTAINED_BARS), 0)


def signals(
    data: pd.DataFrame,
    fast_ema: int = DEFAULT_FAST_EMA,
    slow_ema: int = DEFAULT_SLOW_EMA,
) -> SignalResult:
    if not 2 <= fast_ema < slow_ema:
        raise ValueError("EMA periods must satisfy 2 <= fast_ema < slow_ema")

    close = data["close"]
    segments = close.isna().cumsum()
    valid = close.dropna()

    if valid.empty:
        empty = pd.Series(np.nan, index=close.index, dtype=float)
        zeros = pd.Series(0, index=close.index, dtype=int)
        return SignalResult(
            direction=zeros,
            evaluable=pd.Series(False, index=close.index),
            crosses=pd.Series(0, index=close.index, dtype=int),
            ema_fast=empty,
            ema_slow=empty,
        )

    emas = [
        valid.groupby(segments).transform(lambda values, period=period: talib.EMA(values, timeperiod=period))
        for period in (fast_ema, slow_ema)
    ]
    ema_fast = emas[0].reindex(close.index)
    ema_slow = emas[1].reindex(close.index)
    spread = (ema_fast - ema_slow).rename("ema_spread")
    evaluable = spread.notna().reindex(close.index, fill_value=False)
    direction = (
        spread.gt(0).astype(int) - spread.lt(0).astype(int)
    ).reindex(close.index, fill_value=0).astype(int)
    last_sign = spread.mask(spread.eq(0)).groupby(segments).ffill()
    previous_sign = last_sign.groupby(segments).shift()
    crosses = (spread * previous_sign).lt(0).reindex(close.index, fill_value=False).astype(int)
    return SignalResult(
        direction=direction,
        evaluable=evaluable,
        crosses=crosses,
        ema_fast=ema_fast,
        ema_slow=ema_slow,
    )


def measures(
    data: pd.DataFrame,
    window: Window,
    fast_ema: int = DEFAULT_FAST_EMA,
    slow_ema: int = DEFAULT_SLOW_EMA,
) -> dict[str, dict]:
    periods, _ = analyze(data, window, fast_ema=fast_ema, slow_ema=slow_ema)
    return periods


def analyze(
    data: pd.DataFrame,
    window: Window,
    fast_ema: int = DEFAULT_FAST_EMA,
    slow_ema: int = DEFAULT_SLOW_EMA,
) -> tuple[dict[str, dict], pd.DataFrame]:
    data = data.reindex(window.grid)
    signal = signals(data, fast_ema=fast_ema, slow_ema=slow_ema)

    distance = data.close.diff().abs().rolling(MIN_SUSTAINED_BARS).sum()
    er = (data.close.diff(MIN_SUSTAINED_BARS).abs() / distance).mask(distance.eq(0), 0)
    # One sample per 24-bar block, independent of the selected timeframe.
    er = er.iloc[MIN_SUSTAINED_BARS - 1 :: MIN_SUSTAINED_BARS]

    periods: dict[str, dict] = {}
    for key, begin, end in window.periods:
        mask = (window.grid >= begin) & (window.grid < end)
        eligible = signal.evaluable & mask
        runs = sustained(signal.direction.loc[mask]).loc[eligible.loc[mask]]
        active_runs = sustained(signal.direction.loc[mask].where(data.volume.loc[mask].gt(0), 0))
        periods[key] = dict(
            start=begin.isoformat(),
            end=end.isoformat(),
            sustained=100 * runs.ne(0).mean(),
            bullish=100 * runs.eq(1).mean(),
            bearish=100 * runs.eq(-1).mean(),
            crosses=1000 * signal.crosses.loc[eligible].mean(),
            median_er=er.loc[(er.index >= begin) & (er.index < end)].median(),
            coverage=100 * data.close.loc[mask].notna().mean(),
            evaluable=int(eligible.sum()),
            zero_volume=100 * data.volume.loc[mask].dropna().eq(0).mean(),
            sustained_active=100 * active_runs.loc[eligible.loc[mask]].ne(0).mean(),
        )

    full_mask = (window.grid >= window.start) & (window.grid < window.end)
    full_runs = sustained(signal.direction.loc[full_mask])
    series = pd.DataFrame(index=window.grid)
    series["close"] = data.close
    series["ema_fast"] = signal.ema_fast
    series["ema_slow"] = signal.ema_slow
    series["direction"] = signal.direction
    series["eligible"] = signal.evaluable
    series["volume"] = data.volume
    series["sustained"] = full_runs.reindex(series.index).fillna(0)
    series = series.loc[(series.index >= window.start) & (series.index < window.end)]
    return periods, series


def evaluate_symbol(
    symbol: str,
    cache: Path | str,
    window: Window,
    local: Path | str | None = None,
    force_refresh: bool = False,
    session: requests.Session | None = None,
    sleep: Callable[[float], None] = default_sleep,
    fast_ema: int = DEFAULT_FAST_EMA,
    slow_ema: int = DEFAULT_SLOW_EMA,
) -> tuple[dict[str, dict], pd.DataFrame]:
    data = candles(
        symbol,
        cache,
        window.grid,
        local=local,
        force_refresh=force_refresh,
        session=session,
        sleep=sleep,
        timeframe=window.timeframe,
    )
    return analyze(data, window, fast_ema=fast_ema, slow_ema=slow_ema)


@dataclass
class Ranking:
    frame: pd.DataFrame
    rows: list[dict]
    failures: list[dict]


def _period_frame(evaluated: Sequence[tuple[str, Mapping[str, dict] | None, str]], key: str) -> pd.DataFrame:
    frame = pd.DataFrame(
        [dict(symbol=symbol, **periods[key]) for symbol, periods, _ in evaluated if periods is not None]
    )
    if frame.empty:
        return frame
    return frame.loc[frame.evaluable.gt(0)]


def _rank_frame(frame: pd.DataFrame, value: str) -> pd.DataFrame:
    if frame.empty:
        return frame.assign(rank=pd.Series(dtype=int))
    ranked = frame.sort_values([value, "crosses", "symbol"], ascending=[False, True, True]).set_index("symbol")
    ranked["rank"] = np.arange(1, len(ranked) + 1)
    return ranked


def build_ranking(evaluated: Sequence[tuple[str, Mapping[str, dict] | None, str]]) -> Ranking:
    full = _rank_frame(_period_frame(evaluated, "full"), "sustained")
    first = _rank_frame(_period_frame(evaluated, "first"), "sustained")
    second = _rank_frame(_period_frame(evaluated, "second"), "sustained")

    if not full.empty:
        full["rank_aug_sep"] = first["rank"] if not first.empty else np.nan
        full["rank_oct_nov"] = second["rank"] if not second.empty else np.nan
        active = full.sort_values(
            ["sustained_active", "crosses", "symbol"], ascending=[False, True, True]
        )
        full["rank_active"] = pd.Series(np.arange(1, len(active) + 1), index=active.index)

    failures = [
        {"symbol": symbol, "error": error or "No evaluable candles"}
        for symbol, periods, error in evaluated
        if periods is None or symbol not in full.index
    ]

    periods_by_symbol = {symbol: periods for symbol, periods, _ in evaluated if periods is not None}
    rows: list[dict] = []
    for symbol in full.index:
        rows.append(
            {
                "symbol": symbol,
                "rank": int(full.loc[symbol, "rank"]),
                "rank_first": _nullable_int(full.loc[symbol, "rank_aug_sep"]),
                "rank_second": _nullable_int(full.loc[symbol, "rank_oct_nov"]),
                "rank_active": _nullable_int(full.loc[symbol, "rank_active"]),
                "periods": periods_by_symbol[symbol],
            }
        )

    columns = [
        "sustained",
        "bullish",
        "bearish",
        "crosses",
        "median_er",
        "coverage",
        "evaluable",
        "zero_volume",
        "sustained_active",
        "rank",
        "rank_aug_sep",
        "rank_oct_nov",
        "rank_active",
    ]
    frame = full.reindex(columns=columns) if not full.empty else pd.DataFrame(columns=columns)
    return Ranking(frame=frame, rows=rows, failures=failures)


def _nullable_int(value) -> int | None:
    if pd.isna(value):
        return None
    return int(value)


def json_safe(value):
    """Convert numpy/pandas scalars and NaN values into JSON-safe objects."""

    if isinstance(value, Mapping):
        return {str(key): json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(item) for item in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        return None if not np.isfinite(value) else float(value)
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if pd.isna(value) if not isinstance(value, (str, bytes, bool, int)) else False:
        return None
    return value
