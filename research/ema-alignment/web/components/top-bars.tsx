"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PeriodKey, RankRow } from "@/lib/types";
import { fmtPct, periodLabels } from "@/lib/format";

function BarTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ dataKey?: string; value?: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  const bullish = payload.find((row) => row.dataKey === "bullish")?.value ?? 0;
  const bearish = payload.find((row) => row.dataKey === "bearish")?.value ?? 0;
  return (
    <div className="border border-line-bright bg-ink/95 px-3 py-2.5 shadow-2xl">
      <p className="font-mono text-xs text-mist">{label}</p>
      <div className="mt-1.5 space-y-1 font-mono text-[10px] text-muted">
        <p>Alcista: <span className="text-teal">{fmtPct(bullish)}</span></p>
        <p>Bajista: <span className="text-amber">{fmtPct(bearish)}</span></p>
        <p>Total: <span className="text-lime">{fmtPct(bullish + bearish)}</span></p>
      </div>
    </div>
  );
}

export function TopBars({ rows, period, runId }: { rows: RankRow[]; period: PeriodKey; runId: string }) {
  const router = useRouter();
  const data = useMemo(
    () =>
      [...rows]
        .sort((a, b) => b.periods[period].sustained - a.periods[period].sustained)
        .slice(0, 16)
        .map((row) => ({
          symbol: row.symbol,
          bullish: row.periods[period].bullish,
          bearish: row.periods[period].bearish,
          sustained: row.periods[period].sustained,
        })),
    [rows, period],
  );

  return (
    <div className="panel p-4 sm:p-5">
      <p className="eyebrow">Top 16</p>
      <h3 className="mt-1 text-base font-semibold text-mist">Composición de las rachas</h3>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">
        {periodLabels[period]} · porcentaje de velas alcistas y bajistas dentro de rachas de 24+ barras.
      </p>
      <div className="mt-4 h-[440px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
            barCategoryGap={6}
            onClick={(state) => {
              const symbol = (state as { activeLabel?: string } | null)?.activeLabel;
              if (symbol) router.push(`/runs/${runId}/symbols/${symbol}`);
            }}
          >
            <CartesianGrid stroke="#1b292c" strokeDasharray="2 6" horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: "#7d9791", fontSize: 10, fontFamily: "var(--font-plex)" }}
              tickLine={{ stroke: "#2a3d40" }}
              axisLine={{ stroke: "#2a3d40" }}
              tickFormatter={(value: number) => `${value}%`}
            />
            <YAxis
              type="category"
              dataKey="symbol"
              width={58}
              tick={{ fill: "#e8f1ed", fontSize: 10, fontFamily: "var(--font-plex)" }}
              tickLine={false}
              axisLine={{ stroke: "#2a3d40" }}
            />
            <Tooltip content={<BarTooltip />} cursor={{ fill: "rgba(85,224,196,0.05)" }} />
            <Bar dataKey="bullish" stackId="a" fill="#55e0c4" fillOpacity={0.85} isAnimationActive={false} />
            <Bar dataKey="bearish" stackId="a" fill="#ffb454" fillOpacity={0.75} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
