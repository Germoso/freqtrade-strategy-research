export type PeriodKey = "full" | "first" | "second";

export interface PeriodMetrics {
  start: string;
  end: string;
  sustained: number;
  bullish: number;
  bearish: number;
  crosses: number;
  median_er: number;
  coverage: number;
  evaluable: number;
  zero_volume: number;
  sustained_active: number;
}

export interface RankRow {
  symbol: string;
  rank: number;
  rank_first: number | null;
  rank_second: number | null;
  rank_active: number | null;
  periods: Record<PeriodKey, PeriodMetrics>;
}

export interface TimeframeOption {
  key: string;
  label: string;
  minutes: number;
}

export interface RunWindow {
  start: string;
  end: string;
  split: string;
  grid_start: string;
  grid_end: string;
  bars: number;
  timeframe?: string;
  bar_minutes?: number;
  warmup_days: number;
  warmup_bars?: number;
}

export interface RunSummary {
  evaluated: number;
  failed: number;
  median_sustained: number | null;
  top_symbol: string | null;
  top_sustained: number | null;
}

export interface RunMeta {
  id: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  params: {
    start: string;
    end: string;
    split: string;
    fast_ema?: number;
    slow_ema?: number;
    timeframe?: string;
    force_refresh: boolean;
  };
  window: RunWindow;
  ema?: { fast: number; slow: number };
  timeframe?: string;
  universe: { count: number; hash: string };
  progress: { total: number; done: number; failed: number; last_symbol: string | null };
  summary: RunSummary | null;
  failures: { symbol: string; error: string }[];
  error: string | null;
  result_available: boolean;
  reused?: boolean;
  cancelling?: boolean;
}

export interface RunResult {
  id: string;
  generated_at: string;
  params: RunMeta["params"];
  window: RunWindow;
  ema?: { fast: number; slow: number };
  timeframe?: string;
  universe: { count: number; hash: string };
  periods: { key: PeriodKey; label: string }[];
  rows: RankRow[];
  failures: { symbol: string; error: string }[];
  summary: RunSummary;
}

export interface SeriesPayload {
  dates: string[];
  close: (number | null)[];
  ema_fast: (number | null)[];
  ema_slow: (number | null)[];
  direction: number[];
  eligible: boolean[];
  sustained: number[];
  volume: (number | null)[];
}

export interface AppConfig {
  defaults: {
    start: string;
    end: string;
    split: string;
    months: number;
    fast_ema: number;
    slow_ema: number;
    timeframe: string;
  };
  timeframes: TimeframeOption[];
  limits: {
    min_range_days: number;
    max_range_days: number;
    cooldown_seconds: number;
    max_series_points: number;
    min_ema: number;
    max_ema: number;
  };
  universe: string[];
  universe_hash: string;
  latest_run: RunMeta | null;
  active_run: string | null;
}
