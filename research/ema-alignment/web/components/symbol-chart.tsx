"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SeriesPayload } from "@/lib/types";
import { formatDateTime, fmtNum, fmtPct } from "@/lib/format";

type Interval = { x1: string; x2: string; direction: number };

function buildIntervals(series: SeriesPayload): Interval[] {
  const intervals: Interval[] = [];
  let start: number | null = null;
  let direction = 0;
  const length = series.dates.length;

  for (let index = 0; index <= length; index += 1) {
    const value = index < length ? series.sustained[index] ?? 0 : 0;
    const currentDirection = index < length ? series.direction[index] ?? 0 : 0;

    if (start !== null && (value === 0 || currentDirection !== direction)) {
      intervals.push({
        x1: series.dates[start],
        x2: series.dates[Math.max(start, index - 1)],
        direction,
      });
      start = null;
    }
    if (value !== 0 && start === null) {
      start = index;
      direction = currentDirection;
    }
  }
  return intervals;
}

function SeriesTooltip({
  active,
  payload,
  label,
  fast,
  slow,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string; value?: number }>;
  label?: string;
  fast: number;
  slow: number;
}) {
  if (!active || !payload?.length) return null;
  const close = payload.find((row) => row.dataKey === "close")?.value;
  const emaFast = payload.find((row) => row.dataKey === "ema_fast")?.value;
  const emaSlow = payload.find((row) => row.dataKey === "ema_slow")?.value;
  return (
    <div className="border border-line-bright bg-ink/95 px-3 py-2.5 shadow-2xl">
      <p className="font-mono text-[10px] text-muted">{label ? formatDateTime(label) : ""}</p>
      <div className="mt-1.5 space-y-1 font-mono text-[10px]">
        <p className="text-mist">Close: {close != null ? fmtNum(close, 4) : "—"}</p>
        <p className="text-lime">EMA{fast}: {emaFast != null ? fmtNum(emaFast, 4) : "—"}</p>
        <p className="text-teal">EMA{slow}: {emaSlow != null ? fmtNum(emaSlow, 4) : "—"}</p>
      </div>
    </div>
  );
}

export function SymbolChart({
  series,
  fast,
  slow,
  timeframe,
}: {
  series: SeriesPayload;
  fast: number;
  slow: number;
  timeframe: string;
}) {
  const data = useMemo(
    () =>
      series.dates.map((date, index) => ({
        date,
        close: series.close[index],
        ema_fast: series.ema_fast[index],
        ema_slow: series.ema_slow[index],
      })),
    [series],
  );
  const intervals = useMemo(() => buildIntervals(series), [series]);
  const activeBars = series.sustained.filter((value) => value !== 0).length;
  const bullish = series.sustained.filter((value) => value === 1).length;
  const bearish = series.sustained.filter((value) => value === -1).length;

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow">Serie de la ventana</p>
          <h2 className="mt-1 text-lg font-semibold text-mist">Precio y alineación EMA</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Zonas sombreadas: rachas sostenidas de 24+ barras de {timeframe}. Verde = alcista,
            ámbar = bajista.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-mist" /> Close</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-lime" /> EMA{fast}</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-teal" /> EMA{slow}</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 border-y border-line py-2.5 font-mono text-[10px] text-muted">
        <span>Velas con racha: <span className="text-lime">{fmtPct(100 * activeBars / Math.max(1, series.dates.length))}</span></span>
        <span>Alcistas: <span className="text-lime">{fmtPct(100 * bullish / Math.max(1, series.dates.length))}</span></span>
        <span>Bajistas: <span className="text-amber">{fmtPct(100 * bearish / Math.max(1, series.dates.length))}</span></span>
        <span>Puntos: <span className="text-mist">{series.dates.length.toLocaleString("es-ES")}</span></span>
      </div>

      <div className="mt-4 h-[460px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 12, bottom: 12, left: 0 }}>
            <CartesianGrid stroke="#1b292c" strokeDasharray="2 6" />
            {intervals.map((interval, index) => (
              <ReferenceArea
                key={`${interval.x1}-${index}`}
                x1={interval.x1}
                x2={interval.x2}
                fill={interval.direction === 1 ? "#b8f34a" : "#ffb454"}
                fillOpacity={0.07}
                stroke="none"
              />
            ))}
            <XAxis
              dataKey="date"
              minTickGap={48}
              tick={{ fill: "#7d9791", fontSize: 10, fontFamily: "var(--font-plex)" }}
              tickLine={{ stroke: "#2a3d40" }}
              axisLine={{ stroke: "#2a3d40" }}
              tickFormatter={(value: string) => value.slice(5, 10)}
            />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fill: "#7d9791", fontSize: 10, fontFamily: "var(--font-plex)" }}
              tickLine={{ stroke: "#2a3d40" }}
              axisLine={{ stroke: "#2a3d40" }}
              width={58}
              tickFormatter={(value: number) => fmtNum(value, value >= 100 ? 0 : 2)}
            />
            <Tooltip content={<SeriesTooltip fast={fast} slow={slow} />} />
            <Line
              type="monotone"
              dataKey="close"
              stroke="#e8f1ed"
              strokeWidth={1.1}
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="ema_fast"
              stroke="#b8f34a"
              strokeWidth={1.4}
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="ema_slow"
              stroke="#55e0c4"
              strokeWidth={1.4}
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
