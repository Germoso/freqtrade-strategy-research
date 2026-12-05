"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { PeriodKey, RankRow } from "@/lib/types";
import { fmtNum, fmtPct, periodLabels } from "@/lib/format";

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function dotColor(row: RankRow, period: PeriodKey): string {
  const value = row.periods[period];
  if (value.zero_volume > 2) return "#ffb454";
  if (value.median_er >= 0.18) return "#55e0c4";
  return "#b8f34a";
}

function ScatterTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: RankRow & { period: PeriodKey } }> }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const value = row.periods[row.period];
  return (
    <div className="border border-line-bright bg-ink/95 px-3 py-2.5 shadow-2xl">
      <p className="font-mono text-xs font-medium text-mist">{row.symbol}</p>
      <div className="mt-2 space-y-1 font-mono text-[10px] text-muted">
        <p>Sustained: <span className="text-lime">{fmtPct(value.sustained)}</span></p>
        <p>Cruces /1k: <span className="text-mist">{fmtNum(value.crosses)}</span></p>
        <p>ER mediano: <span className="text-mist">{fmtNum(value.median_er, 3)}</span></p>
        <p>Volumen 0: <span className={value.zero_volume > 2 ? "text-amber" : "text-mist"}>{fmtPct(value.zero_volume)}</span></p>
      </div>
    </div>
  );
}

export function ScatterChartView({ rows, period, runId }: { rows: RankRow[]; period: PeriodKey; runId: string }) {
  const router = useRouter();
  const data = useMemo(
    () =>
      rows.map((row) => ({
        ...row,
        period,
        x: row.periods[period].crosses,
        y: row.periods[period].sustained,
        z: Math.max(20, row.periods[period].evaluable),
      })),
    [rows, period],
  );
  const medianX = median(data.map((row) => row.x));
  const medianY = median(data.map((row) => row.y));

  function open(point: unknown) {
    const payload = (point as { payload?: RankRow } | null)?.payload;
    if (payload?.symbol) {
      router.push(`/runs/${runId}/symbols/${payload.symbol}`);
    }
  }

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow">Dispersión</p>
          <h3 className="mt-1 text-base font-semibold text-mist">
            Rachas sostenidas vs. rotación
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {periodLabels[period]} · arriba y a la izquierda es mejor: más rachas, menos cruces.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-lime" /> ER bajo</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-teal" /> ER alto</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber" /> Vol. cero</span>
        </div>
      </div>
      <div className="mt-4 h-[360px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 16, bottom: 22, left: 0 }}>
            <CartesianGrid stroke="#1b292c" strokeDasharray="2 6" />
            <XAxis
              type="number"
              dataKey="x"
              name="Cruces /1k"
              tick={{ fill: "#7d9791", fontSize: 10, fontFamily: "var(--font-plex)" }}
              tickLine={{ stroke: "#2a3d40" }}
              axisLine={{ stroke: "#2a3d40" }}
              label={{ value: "Cruces por 1.000 velas", position: "insideBottom", offset: -12, fill: "#4c625e", fontSize: 10 }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="Sustained"
              domain={[0, 100]}
              tick={{ fill: "#7d9791", fontSize: 10, fontFamily: "var(--font-plex)" }}
              tickLine={{ stroke: "#2a3d40" }}
              axisLine={{ stroke: "#2a3d40" }}
              width={38}
            />
            <ZAxis type="number" dataKey="z" range={[35, 220]} />
            <ReferenceLine x={medianX} stroke="#2a3d40" strokeDasharray="4 6" />
            <ReferenceLine y={medianY} stroke="#2a3d40" strokeDasharray="4 6" />
            <Tooltip content={<ScatterTooltip />} cursor={{ strokeDasharray: "3 3", stroke: "#2a3d40" }} />
            <Scatter data={data} onClick={open} isAnimationActive={false}>
              {data.map((row) => (
                <Cell key={row.symbol} fill={dotColor(row, period)} fillOpacity={0.82} stroke={dotColor(row, period)} />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
