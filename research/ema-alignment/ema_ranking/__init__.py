"""Shared EMA-alignment ranking logic used by the CLI and the web service."""

from .core import (
    CANDLE_FREQ,
    DEFAULT_FAST_EMA,
    DEFAULT_SLOW_EMA,
    MIN_SUSTAINED_BARS,
    WARMUP_DAYS,
    Window,
    Ranking,
    analyze,
    build_ranking,
    build_window,
    candles,
    evaluate_symbol,
    json_safe,
    measures,
    signals,
    sustained,
)

__all__ = [
    "CANDLE_FREQ",
    "DEFAULT_FAST_EMA",
    "DEFAULT_SLOW_EMA",
    "MIN_SUSTAINED_BARS",
    "WARMUP_DAYS",
    "Window",
    "Ranking",
    "analyze",
    "build_ranking",
    "build_window",
    "candles",
    "evaluate_symbol",
    "json_safe",
    "measures",
    "signals",
    "sustained",
]
