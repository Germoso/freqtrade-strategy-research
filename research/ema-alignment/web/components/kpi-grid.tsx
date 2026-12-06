import { Activity, CalendarRange, Database, Gauge, Trophy, Waves } from "lucide-react";
import type { RunMeta, RunResult } from "@/lib/types";
import { formatRange, fmtInt, fmtPct } from "@/lib/format";

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function Kpi({
  label,
  value,
  detail,
  icon,
  accent = "text-teal",
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="panel relative overflow-hidden p-4">
      <span className="absolute inset-x-0 top-0 h-px bg-line-bright" />
      <div className="flex items-start justify-between gap-3">
        <p className="field-label">{label}</p>
        <span className={accent}>{icon}</span>
      </div>
      <p className="numeric mt-3 text-2xl leading-none text-mist">{value}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">{detail}</p>
    </div>
  );
}

export function KpiGrid({ meta, result }: { meta: RunMeta; result: RunResult }) {
  const full = result.rows.map((row) => row.periods.full);
  const medianCoverage = median(full.map((period) => period.coverage));
  const medianActive = median(full.map((period) => period.sustained_active));
  const summary = result.summary ?? meta.summary;
  const timeframe =
    meta.timeframe ?? meta.params.timeframe ?? meta.window.timeframe ?? "5m";

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Kpi
        label="Símbolos evaluados"
        value={fmtInt(summary?.evaluated ?? result.rows.length)}
        detail={`${fmtInt(summary?.failed ?? result.failures.length)} fallos · universo de ${meta.universe.count}`}
        icon={<Database className="h-4 w-4" />}
      />
      <Kpi
        label="Sustained mediano"
        value={fmtPct(summary?.median_sustained)}
        detail="Porcentaje de velas en rachas de 24+ barras"
        icon={<Gauge className="h-4 w-4" />}
        accent="text-lime"
      />
      <Kpi
        label="Mejor símbolo"
        value={summary?.top_symbol ?? "—"}
        detail={summary?.top_sustained != null ? `${fmtPct(summary.top_sustained)} de rachas sostenidas` : "Sin datos"}
        icon={<Trophy className="h-4 w-4" />}
        accent="text-amber"
      />
      <Kpi
        label="Ventana"
        value={formatRange(meta.window.start, meta.window.end)}
        detail={`${fmtInt(meta.window.bars)} velas de ${timeframe} · UTC`}
        icon={<CalendarRange className="h-4 w-4" />}
      />
      <Kpi
        label="Cobertura mediana"
        value={fmtPct(medianCoverage)}
        detail="Velas con cierre disponible en la ventana"
        icon={<Waves className="h-4 w-4" />}
        accent="text-teal"
      />
      <Kpi
        label="Rachas activas"
        value={fmtPct(medianActive)}
        detail="Sustained ignorando velas con volumen cero"
        icon={<Activity className="h-4 w-4" />}
        accent="text-amber"
      />
    </div>
  );
}
