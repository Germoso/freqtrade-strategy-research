import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Trophy } from "lucide-react";
import { getResult, getSeries } from "@/lib/api";
import type { PeriodKey, PeriodMetrics, RankRow, SeriesPayload } from "@/lib/types";
import {
  formatDate,
  formatRange,
  fmtInt,
  fmtNum,
  fmtPct,
  periodLabels,
} from "@/lib/format";
import { ErrorPanel } from "@/components/error-panel";
import { MetricBar } from "@/components/metric-bar";
import { SymbolChart } from "@/components/symbol-chart";

export const dynamic = "force-dynamic";

const periodKeys: PeriodKey[] = ["full", "first", "second"];

function rankValue(row: RankRow, period: PeriodKey) {
  if (period === "full") return row.rank;
  if (period === "first") return row.rank_first;
  return row.rank_second;
}

function MetricLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/70 py-1.5 last:border-0">
      <span className="text-[11px] text-muted">{label}</span>
      <span className="numeric text-xs text-mist">{value}</span>
    </div>
  );
}

function PeriodCard({
  period,
  metrics,
  rank,
}: {
  period: PeriodKey;
  metrics: PeriodMetrics;
  rank: number | null;
}) {
  return (
    <div className="panel p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="field-label">{periodLabels[period]}</p>
          <p className="mt-1 text-[10px] text-dim">
            {formatRange(metrics.start, metrics.end)}
          </p>
        </div>
        <span className="numeric border border-line bg-panel-2 px-2 py-1 text-[10px] text-muted">
          #{rank ?? "—"}
        </span>
      </div>
      <p className="numeric mt-4 text-3xl text-lime">{fmtPct(metrics.sustained)}</p>
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-dim">sustained</p>
      <div className="mt-4">
        <MetricBar value={metrics.sustained} />
      </div>
      <div className="mt-3">
        <MetricLine label="Alcista" value={fmtPct(metrics.bullish)} />
        <MetricLine label="Bajista" value={fmtPct(metrics.bearish)} />
        <MetricLine label="Cruces /1k" value={fmtNum(metrics.crosses)} />
        <MetricLine label="ER mediano" value={fmtNum(metrics.median_er, 3)} />
        <MetricLine label="Sustained activo" value={fmtPct(metrics.sustained_active)} />
        <MetricLine label="Cobertura" value={fmtPct(metrics.coverage)} />
        <MetricLine label="Volumen cero" value={fmtPct(metrics.zero_volume)} />
        <MetricLine label="Velas evaluables" value={fmtInt(metrics.evaluable)} />
      </div>
    </div>
  );
}

export default async function SymbolPage({
  params,
}: {
  params: Promise<{ id: string; symbol: string }>;
}) {
  const { id, symbol } = await params;
  const upper = symbol.toUpperCase();

  let result;
  try {
    result = await getResult(id);
  } catch (error) {
    return (
      <div className="shell py-10">
        <ErrorPanel
          title="No se pudo cargar el símbolo"
          message={error instanceof Error ? error.message : "Error desconocido."}
          backHref={`/runs/${id}`}
          backLabel="Volver al análisis"
        />
      </div>
    );
  }

  const row = result.rows.find((item) => item.symbol === upper);
  if (!row) notFound();

  let series: SeriesPayload | null = null;
  try {
    series = await getSeries(id, upper, 2200);
  } catch {
    series = null;
  }

  const ema = result.ema ?? {
    fast: result.params.fast_ema ?? 10,
    slow: result.params.slow_ema ?? 20,
  };
  const timeframe =
    result.timeframe ?? result.params.timeframe ?? result.window.timeframe ?? "5m";

  return (
    <div className="shell py-8 sm:py-10">
      <Link href={`/runs/${id}`} className="btn-ghost mb-5 px-0">
        <ArrowLeft className="h-3.5 w-3.5" />
        Volver al ranking
      </Link>

      <header className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tag">
              <Trophy className="h-3 w-3 text-amber" />
              Rank #{row.rank}
            </span>
            <span className="tag">R1 #{row.rank_first ?? "—"}</span>
            <span className="tag">R2 #{row.rank_second ?? "—"}</span>
            <span className="tag">Activo #{row.rank_active ?? "—"}</span>
            <span className="tag">EMA {ema.fast}/{ema.slow}</span>
            <span className="tag">{timeframe}</span>
          </div>
          <p className="eyebrow mt-5">Detalle por símbolo</p>
          <h1 className="mt-1 font-mono text-4xl font-semibold tracking-tight text-mist sm:text-5xl">
            {row.symbol}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            {formatRange(result.window.start, result.window.end)} · corte{" "}
            {formatDate(result.window.split)} · {fmtInt(result.window.bars)} velas de {timeframe}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/runs/${id}/csv`} className="btn-outline">
            <Download className="h-4 w-4" />
            CSV del análisis
          </a>
          <Link href={`/runs/${id}`} className="btn-primary">
            Ver ranking
          </Link>
        </div>
      </header>

      <div className="mt-6 grid gap-3 lg:grid-cols-3">
        {periodKeys.map((period) => (
          <PeriodCard
            key={period}
            period={period}
            metrics={row.periods[period]}
            rank={rankValue(row, period)}
          />
        ))}
      </div>

      <div className="mt-4">
        {series ? (
          <SymbolChart series={series} fast={ema.fast} slow={ema.slow} timeframe={timeframe} />
        ) : (
          <div className="panel p-8 text-center text-sm text-muted">
            La serie temporal de este símbolo no está disponible en esta ejecución.
          </div>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="panel p-5 lg:col-span-2">
          <p className="eyebrow">Comparativa</p>
          <h2 className="mt-1 text-lg font-semibold text-mist">Métricas por tramo</h2>
          <div className="mt-4 overflow-auto">
            <table className="data-table min-w-[640px]">
              <thead>
                <tr>
                  <th>Métrica</th>
                  {periodKeys.map((period) => (
                    <th key={period} className="text-right">
                      {periodLabels[period]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["Sustained", (m: PeriodMetrics) => fmtPct(m.sustained)],
                  ["Alcista", (m: PeriodMetrics) => fmtPct(m.bullish)],
                  ["Bajista", (m: PeriodMetrics) => fmtPct(m.bearish)],
                  ["Cruces /1k", (m: PeriodMetrics) => fmtNum(m.crosses)],
                  ["ER mediano", (m: PeriodMetrics) => fmtNum(m.median_er, 3)],
                  ["Sustained activo", (m: PeriodMetrics) => fmtPct(m.sustained_active)],
                  ["Cobertura", (m: PeriodMetrics) => fmtPct(m.coverage)],
                  ["Volumen cero", (m: PeriodMetrics) => fmtPct(m.zero_volume)],
                  ["Evaluables", (m: PeriodMetrics) => fmtInt(m.evaluable)],
                ].map(([label, render]) => (
                  <tr key={label as string} className="cursor-default">
                    <td className="text-xs text-muted">{label as string}</td>
                    {periodKeys.map((period) => (
                      <td key={period} className="numeric text-right text-xs text-mist">
                        {(render as (m: PeriodMetrics) => string)(row.periods[period])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="panel p-5">
          <p className="eyebrow">Cómo leerlo</p>
          <h2 className="mt-1 text-lg font-semibold text-mist">Posición y estabilidad</h2>
          <div className="mt-4 space-y-3 text-xs leading-relaxed text-muted">
            <p>
              <span className="font-mono text-lime">Rank #{row.rank}</span> ordena por sustained
              en la ventana completa. Los empates se rompen por menor número de cruces.
            </p>
            <p>
              <span className="font-mono text-teal">R1 / R2</span> muestran el puesto en cada
              tramo. Si cambian mucho, el resultado puede depender del período elegido.
            </p>
            <p>
              <span className="font-mono text-amber">Activo</span> ignora las velas sin volumen.
              Una caída fuerte frente al rank general es una señal de cautela.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
