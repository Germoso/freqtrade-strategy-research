import Link from "next/link";
import { ChevronRight, Clock3 } from "lucide-react";
import { listRuns } from "@/lib/api";
import type { RunMeta } from "@/lib/types";
import { formatDate, formatDateTime, formatRange, fmtInt, fmtPct, statusLabel } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import { SectionHeading } from "@/components/section-heading";
import { ServiceUnavailable } from "@/components/error-panel";

export const dynamic = "force-dynamic";

function RunRow({ run }: { run: RunMeta }) {
  return (
    <Link
      href={`/runs/${run.id}`}
      className="group grid grid-cols-1 gap-3 border-b border-line px-4 py-4 transition-colors last:border-0 hover:bg-teal/[0.035] sm:grid-cols-[150px_1fr_120px_110px_100px] sm:items-center"
    >
      <div>
        <StatusBadge status={run.status} />
        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-dim">
          {run.id.slice(0, 15)}
        </p>
      </div>
      <div>
        <p className="text-sm text-mist">
          {formatRange(run.window.start, run.window.end)}
        </p>
        <p className="mt-1 text-[11px] text-muted">
          Corte {formatDate(run.window.split)} · {fmtInt(run.window.bars)} velas de{" "}
          {run.timeframe ?? run.params.timeframe ?? run.window.timeframe ?? "5m"}
        </p>
      </div>
      <div className="text-xs text-muted">
        <p className="field-label">Evaluados</p>
        <p className="numeric mt-1 text-mist">
          {run.summary ? fmtInt(run.summary.evaluated) : "—"}
        </p>
      </div>
      <div className="text-xs text-muted">
        <p className="field-label">Top</p>
        <p className="numeric mt-1 text-mist">
          {run.summary?.top_symbol ?? "—"}{" "}
          <span className="text-[10px] text-lime">
            {run.summary?.top_sustained != null ? fmtPct(run.summary.top_sustained) : ""}
          </span>
        </p>
      </div>
      <div className="flex items-center justify-between gap-2 text-[10px] text-dim sm:justify-end">
        <span className="flex items-center gap-1.5">
          <Clock3 className="h-3 w-3" />
          {formatDateTime(run.created_at)}
        </span>
        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:text-lime" />
      </div>
    </Link>
  );
}

export default async function RunsPage() {
  let runs: RunMeta[] = [];
  try {
    runs = (await listRuns()).runs;
  } catch (error) {
    return <ServiceUnavailable detail={error instanceof Error ? error.message : undefined} />;
  }

  return (
    <div className="shell py-10">
      <SectionHeading
        kicker="Historial"
        title="Análisis guardados"
        description="Cada ejecución conserva su ventana, parámetros, ranking y series por símbolo. La última ejecución completada es la que se muestra al entrar."
        actions={
          <Link href="/" className="btn-primary">
            Nuevo análisis
          </Link>
        }
      />

      <div className="panel mt-6 overflow-hidden">
        {runs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-dim">
              Sin ejecuciones
            </p>
            <p className="mt-3 text-sm text-muted">
              Todavía no hay análisis guardados. Lanza el primero desde la página de inicio.
            </p>
            <Link href="/" className="btn-outline mt-5">
              Ir al inicio
            </Link>
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[150px_1fr_120px_110px_100px] gap-3 border-b border-line bg-panel-2 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-dim sm:grid">
              <span>Estado</span>
              <span>Ventana</span>
              <span>Evaluados</span>
              <span>Mejor</span>
              <span className="text-right">Creado</span>
            </div>
            {runs.map((run) => (
              <RunRow key={run.id} run={run} />
            ))}
          </>
        )}
      </div>

      {runs.length > 0 && (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-dim">
          {runs.length} ejecuciones · se conservan las últimas 20
        </p>
      )}
    </div>
  );
}
