from __future__ import annotations

import os
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = Path(os.getenv("CACHE_DIR", "/data/cache"))
RUNS_DIR = Path(os.getenv("RUNS_DIR", "/data/runs"))
UNIVERSE_CSV = Path(os.getenv("UNIVERSE_CSV", ROOT / "top50-coverage.csv"))

MAX_RANGE_DAYS = int(os.getenv("MAX_RANGE_DAYS", "366"))
MIN_RANGE_DAYS = int(os.getenv("MIN_RANGE_DAYS", "2"))
RUN_COOLDOWN_SECONDS = int(os.getenv("RUN_COOLDOWN_SECONDS", "30"))
SYMBOL_WORKERS = int(os.getenv("SYMBOL_WORKERS", "4"))
KEEP_RUNS = int(os.getenv("KEEP_RUNS", "20"))
MAX_SERIES_POINTS = int(os.getenv("MAX_SERIES_POINTS", "4000"))

MIN_EMA = int(os.getenv("MIN_EMA", "2"))
MAX_EMA = int(os.getenv("MAX_EMA", "500"))
DEFAULT_FAST_EMA = int(os.getenv("DEFAULT_FAST_EMA", "10"))
DEFAULT_SLOW_EMA = int(os.getenv("DEFAULT_SLOW_EMA", "20"))
DEFAULT_TIMEFRAME = os.getenv("DEFAULT_TIMEFRAME", "5m").strip().lower()

DEFAULT_MONTHS = max(1, int(os.getenv("DEFAULT_MONTHS", "3")))
# Optional fixed window. When unset, the window ends today (UTC) and starts
# DEFAULT_MONTHS calendar months earlier.
DEFAULT_START = os.getenv("DEFAULT_START") or None
DEFAULT_END = os.getenv("DEFAULT_END") or None
DEFAULT_SPLIT = os.getenv("DEFAULT_SPLIT") or None

CODE_VERSION = "1"

PERIOD_LABELS = {
    "full": "Completo",
    "first": "Primer tramo",
    "second": "Segundo tramo",
}
