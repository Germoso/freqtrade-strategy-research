"""Replay four-EMA alignment entries on local Bybit 5m Feather candles."""

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import talib

INITIAL_BALANCE = 1000
STAKE = 200
SLOTS = 5
WARMUP = 400
CANDLE_NS = 300_000_000_000
TAKER_FEE = 0.00055
# name, exit, filter, direction
SCENARIOS = [
    ("ruptura_ema", "alignment", "all", 0),
    ("tiempo_1h", "1h", "all", 0),
    ("tiempo_4h", "4h", "all", 0),
    ("tp1_sl1", "1:1", "all", 0),
    ("tp2_sl1", "2:1", "all", 0),
    ("tp2_sl1_1h", "2:1", "trend", 0),
    ("tp2_sl1_volatilidad", "2:1", "atr", 0),
    ("tp2_sl1_breakout", "2:1", "breakout", 0),
    ("tp2_sl1_long", "2:1", "all", 1),
    ("tp2_sl1_short", "2:1", "all", -1),
    ("pullback_ema20", "2:1", "pullback", 0),
    ("alineacion_15m", "4h", "15m", 0),
    ("alineacion_1h", "12h", "1h", 0),
]


def prepare(path):
    data = pd.read_feather(path).sort_values("date").set_index("date")
    if data.index.has_duplicates or (data[["open", "high", "low", "close"]] <= 0).any().any():
        raise ValueError(f"Invalid OHLC data in {path}")
    data["segment"] = data.index.to_series().diff().ne(pd.Timedelta(minutes=5)).cumsum()
    close = data["close"].to_numpy()
    ema10, ema20, ema50, ema200 = [talib.EMA(close, timeperiod=p) for p in (10, 20, 50, 200)]
    bullish = (ema10 > ema20) & (ema20 > ema50) & (ema50 > ema200)
    bearish = (ema10 < ema20) & (ema20 < ema50) & (ema50 < ema200)
    data["alignment"] = bullish.astype(int) - bearish.astype(int)
    data["touch_long"] = (data["low"] <= ema20) & (close > ema20)
    data["touch_short"] = (data["high"] >= ema20) & (close < ema20)
    for frequency, count in (("15min", 3), ("1h", 12)):
        bars = data["close"].resample(frequency, label="right").agg(["last", "count"])
        complete_close = bars.loc[bars["count"] == count, "last"]
        fast, short, medium, slow = [talib.EMA(complete_close, timeperiod=p) for p in (10, 20, 50, 200)]
        ordering = ((fast > short) & (short > medium) & (medium > slow)).astype(int)
        ordering -= ((fast < short) & (short < medium) & (medium < slow)).astype(int)
        events = ordering.where(ordering.ne(ordering.shift()), 0).iloc[WARMUP - 1:]
        data[frequency] = events.reindex(data.index + pd.Timedelta(minutes=5), fill_value=0).to_numpy()
    data["atr"] = talib.ATR(data["high"], data["low"], data["close"], timeperiod=14) / close
    data["break_long"] = data["close"] > data["high"].shift().rolling(12).max()
    data["break_short"] = data["close"] < data["low"].shift().rolling(12).min()
    # An hourly candle is available on its right edge, also the close time of the 5m signal.
    hourly = data["close"].resample("1h", label="right").agg(["last", "count"])
    complete = hourly.loc[hourly["count"] == 12, "last"]
    hourly["trend"] = np.sign(complete - talib.EMA(complete, timeperiod=50))
    data["trend"] = hourly["trend"].reindex(data.index + pd.Timedelta(minutes=5), method="ffill").to_numpy()
    turnover = data["turnover"] if "turnover" in data else data["close"] * data["volume"]
    data["liquidity"] = turnover.rolling("24h").sum()
    return data


def replay(data, start, end, exit_rule, entry_filter, direction):
    dates = data.index.as_unit("ns").asi8
    prices = data[["open", "high", "low", "close"]].to_numpy()
    alignment = data["alignment"].to_numpy()
    segments = data["segment"].to_numpy()
    liquidity = data["liquidity"].to_numpy()
    signal_side = alignment.copy()
    prev = np.roll(alignment, 1)
    signals = (alignment != 0) & (alignment != prev)
    signals[:WARMUP - 1] = False
    if entry_filter in ("15m", "1h"):
        signal_side = data["15min" if entry_filter == "15m" else "1h"].to_numpy()
        signals = signal_side != 0
    if entry_filter == "pullback":
        touch = np.where(alignment == 1, data["touch_long"], data["touch_short"])
        confirmed = np.zeros(len(data), dtype=bool)
        for signal in np.flatnonzero(signals):
            # Confirmation must be a later candle, with the alignment still intact.
            for j in range(signal + 1, min(signal + 13, len(data))):
                if alignment[j] != alignment[signal] or segments[j] != segments[signal]:
                    break
                if touch[j]:
                    confirmed[j] = True
                    break
        signals = confirmed
    if direction:
        signals &= alignment == direction
    if entry_filter == "trend":
        signals &= data["trend"].to_numpy() == alignment
    if entry_filter == "atr":
        signals &= data["atr"].to_numpy() >= 0.0035
    if entry_filter == "breakout":
        signals &= np.where(alignment == 1, data["break_long"], data["break_short"])

    last = dates.searchsorted(end.value) - 1
    if last < 1:
        return
    # A gap is neither an executable next open nor an observed path for a bracket.
    segment_ends = np.r_[np.flatnonzero(segments[1:] != segments[:-1]), len(data) - 1]
    for signal in np.flatnonzero(signals):
        entry = signal + 1
        if entry > last or dates[entry] < start.value or segments[entry] != segments[signal]:
            continue
        side = signal_side[signal]
        price = prices[entry, 0]
        cap = min(last, segment_ends[segments[entry] - 1])
        fill = prices[cap, 3]
        exit_idx = cap
        exit_at_open = False
        if exit_rule == "alignment":
            changes = np.flatnonzero(alignment[entry:cap] != side)
            if changes.size:
                exit_idx = entry + changes[0] + 1
                fill = prices[exit_idx, 0]
                exit_at_open = True
        elif exit_rule in ("1h", "4h", "12h"):
            bars = int(exit_rule[:-1]) * 12
            if entry + bars <= cap:
                exit_idx = entry + bars
                fill = prices[exit_idx, 0]
                exit_at_open = True
        else:
            target = 0.01 if exit_rule == "1:1" else 0.02
            timeout = entry + 48
            if timeout <= cap:
                exit_idx, fill, exit_at_open = timeout, prices[timeout, 0], True
            stop_price = price * (1 - side * 0.01)
            target_price = price * (1 + side * target)
            until = exit_idx - int(exit_at_open)
            low_high = prices[entry:until + 1, 1:3]
            stop_hit = low_high[:, 1] <= stop_price if side == 1 else low_high[:, 0] >= stop_price
            tp_hit = low_high[:, 0] >= target_price if side == 1 else low_high[:, 1] <= target_price
            hits = np.flatnonzero(stop_hit | tp_hit)
            if hits.size:
                offset = hits[0]
                exit_idx = entry + offset
                opening = prices[exit_idx, 0]
                if side * (opening - stop_price) <= 0:
                    fill, exit_at_open = opening, True
                elif side * (opening - target_price) >= 0:
                    fill, exit_at_open = target_price, True
                else:
                    fill, exit_at_open = (stop_price if stop_hit[offset] else target_price), False
        yield (dates[entry], -liquidity[signal], dates[exit_idx] + (0 if exit_at_open else CANDLE_NS - 1),
               side, price, fill)


def measure(candidates, slippage):
    active = {}
    closed = []
    cash = INITIAL_BALANCE
    gross = 0.0
    for entry, _, pair, exit_time, side, buy, sell in candidates:
        for opened in list(active):
            close_time, pnl = active[opened]
            if close_time <= entry:
                cash += STAKE + pnl
                closed.append((close_time, pnl))
                del active[opened]
        if pair in active or len(active) >= SLOTS or cash < STAKE:
            continue
        gross += STAKE * side * (sell / buy - 1)
        buy *= 1 + side * slippage
        sell *= 1 - side * slippage
        ratio = sell / buy
        pnl = STAKE * (side * (ratio - 1) - TAKER_FEE * (1 + ratio))
        active[pair] = exit_time, pnl
        cash -= STAKE
    closed.extend(active.values())
    if not closed:
        return 0, 0, 0, 0, 0, 0, 0
    pnl = np.array([value for _, value in sorted(closed)])
    equity = np.r_[INITIAL_BALANCE, INITIAL_BALANCE + np.cumsum(pnl)]
    peak = np.maximum.accumulate(equity)
    return (len(pnl), 100 * pnl.sum() / INITIAL_BALANCE,
            100 * np.max((peak - equity) / peak),
            100 * np.mean(pnl > 0),
            pnl[pnl > 0].sum() / -pnl[pnl < 0].sum() if (pnl < 0).any() else np.inf,
            100 * pnl.mean() / STAKE, 100 * gross / INITIAL_BALANCE)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("start")
    parser.add_argument("split")
    parser.add_argument("end")
    args = parser.parse_args()
    dates = [pd.Timestamp(value, tz="UTC") for value in (args.start, args.split, args.end)]
    frames = {p.name.split("_")[0].split(".")[0]: prepare(p)
              for p in sorted(args.data.glob("*.feather")) if ("-5m-futures" in p.name or "-" not in p.name)}
    print(f"{len(frames)} pairs, {sum(len(frame) for frame in frames.values()):,} candles", file=sys.stderr, flush=True)
    columns = "scenario,period,slippage_bps_side,trades,net_pct,closed_dd_pct,win_pct,profit_factor,mean_trade_pct,gross_pct_on_filled_trades"
    print(columns, flush=True)
    for name, rule, entry_filter, direction in SCENARIOS:
        for period, start, end in zip(("development", "later"), dates, dates[1:]):
            candidates = sorted((entry, volume, pair, close, side, buy, sell)
                                for pair, frame in frames.items()
                                for entry, volume, close, side, buy, sell
                                in replay(frame, start, end, rule, entry_filter, direction))
            for bps in (0, 2, 5):
                measured = measure(candidates, bps / 10000)
                print(f"{name},{period},{bps}," + ",".join(f"{x:.4f}" for x in measured), flush=True)


if __name__ == "__main__":
    main()
