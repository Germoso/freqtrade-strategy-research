"""Rank the fixed Bybit universe by sustained EMA alignment."""

import argparse
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pandas as pd
import requests

from ema_ranking import build_ranking, build_window, evaluate_symbol, sustained

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--local", type=Path, default=None)
    parser.add_argument("--start", default="2026-08-01", help="first UTC day (inclusive)")
    parser.add_argument("--end", default="2026-11-22", help="last UTC day (inclusive)")
    parser.add_argument("--split", default=None, help="first day of the second period")
    parser.add_argument("--fast-ema", type=int, default=10, help="fast EMA period")
    parser.add_argument("--slow-ema", type=int, default=20, help="slow EMA period")
    parser.add_argument(
        "--timeframe",
        default="5m",
        help="candle timeframe (1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h)",
    )
    parser.add_argument("--out", type=Path, default=HERE / "trend-ranking.csv")
    parser.add_argument("--workers", type=int, default=12)
    args = parser.parse_args()

    if not 2 <= args.fast_ema < args.slow_ema:
        parser.error("--fast-ema must be >= 2 and lower than --slow-ema")

    args.cache.mkdir(parents=True, exist_ok=True)
    symbols = pd.read_csv(HERE / "top50-coverage.csv").symbol.tolist()
    try:
        window = build_window(
            args.start,
            args.end,
            args.split,
            timeframe=args.timeframe,
            slow_ema=args.slow_ema,
        )
    except ValueError as error:
        parser.error(str(error))

    assert sustained(pd.Series([1] * 23 + [0] + [-1] * 24)).ne(0).sum() == 24
    assert sustained(pd.Series([1] * 20 + [0] + [1] * 20)).eq(0).all()
    assert sustained(pd.Series([0] * 48)).eq(0).all()

    def evaluate(symbol):
        try:
            periods, _ = evaluate_symbol(
                symbol,
                args.cache,
                window,
                local=args.local,
                fast_ema=args.fast_ema,
                slow_ema=args.slow_ema,
            )
            return symbol, periods, ""
        except (requests.RequestException, ValueError) as error:
            return symbol, None, str(error)

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        evaluated = list(pool.map(evaluate, symbols))
    if all(periods is None for _, periods, _ in evaluated):
        raise SystemExit("\n".join(f"{symbol}: {error}" for symbol, _, error in evaluated))

    ranking = build_ranking(evaluated)
    for failure in ranking.failures:
        print(f"{failure['symbol']}: {failure['error']}")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    ranking.frame.to_csv(args.out, float_format="%.6f")
    print(ranking.frame.head(20).round(3).to_string())


if __name__ == "__main__":
    sys.exit(main())
