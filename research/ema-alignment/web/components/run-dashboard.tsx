"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Split,
} from "lucide-react";
import type { AppConfig, PeriodKey, RunMeta, RunResult } from "@/lib/types";
import { formatDate, formatDateTime, formatRange, fmtInt, fmtPct } from "@/lib/format";
import { AnalysisForm } from "@/components/analysis-form";
import { KpiGrid } from "@/components/kpi-grid";
import { PeriodTabs } from "@/components/period-tabs";
import { RankingTable } from "@/components/ranking-table";
import { ScatterChartView } from "@/components/scatter-chart";
import { StatusBadge } from "@/components/status-badge";
import { TopBars } from "@/components/top-bars";

export function RunDashboard({
  meta,
  result,
  config,
}: {
  meta: RunMeta;
  result: RunResult;
  config: AppConfig;
}) {
  const [period, setPeriod] = useState<PeriodKey>("full");
  const ema = meta.ema ?? result.ema ?? {
    fast: meta.params.fast_ema ?? 10,
    slow: meta.params.slow_ema ?? 20,
  };
  const timeframe =
    meta.timeframe ?? meta.params.timeframe ?? meta.window.timeframe ?? "5m";

  const counts = useMemo(
    () => ({
      full: result.rows.filter((row) => row.rank != null).length,
      first: result.rows.filter((row) => row.rank_first != null).length,
      second: result.rows.filter((row) => row.rank_second != null).length,
    }),
    [result.rows],
  );

  return (
    <div className="shell py-8 sm:py-10">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={meta.status} />
              <span className="tag">
                <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                {meta.universe.count} símbolos
              </span>
              <span className="tag">EMA {ema.fast}/{ema.slow}</span>
              <span className="tag">{timeframe}</span>
              {meta.reused && <span className="tag text-teal">Caché reutilizada</span>}
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-dim">
                {meta.id}
              </span>
            </div>
            <p className="eyebrow mt-5">Resultado del análisis</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-mist sm:text-4xl">
              Ranking de alineación EMA
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              {formatRange(meta.window.start, meta.window.end)} · corte en{" "}
              {formatDate(meta.window.split)} · {fmtInt(meta.window.bars)} velas de {timeframe}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/api/runs/${meta.id}/csv`} className="btn-outline">
              <Download className="h-4 w-4" />
              CSV
            </a>
            <Link href={`/runs/${meta.id}`} className="btn-ghost" title="Actualizar">
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar
            </Link>
            <a href="#nuevo" className="btn-primary">
              <Plus className="h-4 w-4" />
              Nuevo análisis
            </a>
          </div>
        </header>

        <KpiGrid meta={meta} result={result} />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <PeriodTabs value={period} onChange={setPeriod} counts={counts} />
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-dim">
            Generado {formatDateTime(result.generated_at)}
          </p>
        </div>

        <div className="grid gap-4 xl:grid-cols-5">
          <div className="xl:col-span-3">
            <ScatterChartView rows={result.rows} period={period} runId={meta.id} />
          </div>
          <div className="xl:col-span-2">
            <TopBars rows={result.rows} period={period} runId={meta.id} />
          </div>
        </div>

        <RankingTable rows={result.rows} period={period} runId={meta.id} />

        <div className="grid gap-4 lg:grid-cols-5" id="nuevo">
          <div className="lg:col-span-3">
            <AnalysisForm config={config} compact />
          </div>
          <aside className="panel p-5 lg:col-span-2">
            <p className="eyebrow">Lectura rápida</p>
            <h2 className="mt-1 text-lg font-semibold text-mist">Qué mirar</h2>
            <div className="mt-4 space-y-4 text-xs leading-relaxed text-muted">
              <p>
                <span className="font-mono text-lime">Sustained</span> mide el porcentaje de velas
                evaluables que pertenecen a una racha de alineación de 24 barras o más. Es la
                métrica principal y desempata por menor rotación.
              </p>
              <p>
                <span className="font-mono text-teal">Sustained activo</span> repite el cálculo
                cortando las rachas en cada vela sin volumen. Una diferencia grande frente a
                `sustained` indica dependencia de velas sin operaciones.
              </p>
              <p>
                <span className="font-mono text-amber">R1 / R2</span> son los puestos en el primer
                y segundo tramo. Un símbolo estable mantiene una posición parecida en ambos.
              </p>
            </div>
            <div className="mt-5 border-t border-line pt-4">
              <Link href="/metodologia" className="btn-ghost px-0">
                Ver metodología completa
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </aside>
        </div>

        {result.failures.length > 0 && (
          <details className="panel p-4">
            <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.14em] text-amber">
              {result.failures.length} símbolos sin datos ({fmtPct(
                100 * (result.failures.length / Math.max(1, meta.universe.count)),
              )} del universo)
            </summary>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {result.failures.map((failure) => (
                <li key={failure.symbol} className="border border-line bg-ink/50 p-2.5 text-xs">
                  <span className="font-mono text-mist">{failure.symbol}</span>
                  <span className="mt-1 block text-[10px] leading-relaxed text-danger">
                    {failure.error}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="flex items-center gap-2 border-t border-line pt-4 text-[10px] text-dim">
          <Split className="h-3.5 w-3.5" />
          <span className="font-mono uppercase tracking-[0.12em]">
            Corte: {formatDate(meta.window.split)} · calentamiento: {meta.window.warmup_days} días ·
            datos en UTC
          </span>
        </div>
      </div>
    </div>
  );
}
