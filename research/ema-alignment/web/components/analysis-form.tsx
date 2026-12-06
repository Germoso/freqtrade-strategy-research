"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Loader2, Play, Sparkles } from "lucide-react";
import type { AppConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

function addDays(value: string, days: number): string {
  const stamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(stamp)) return "";
  const date = new Date(stamp);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function midpoint(start: string, end: string): string {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endExclusiveMs = Date.parse(`${addDays(end, 1)}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endExclusiveMs) || endExclusiveMs <= startMs) {
    return start;
  }
  return new Date(startMs + (endExclusiveMs - startMs) / 2).toISOString().slice(0, 10);
}

export function AnalysisForm({
  config,
  compact = false,
}: {
  config: AppConfig;
  compact?: boolean;
}) {
  const router = useRouter();
  const [start, setStart] = useState(config.defaults.start);
  const [end, setEnd] = useState(config.defaults.end);
  const [split, setSplit] = useState(config.defaults.split);
  const [timeframe, setTimeframe] = useState(config.defaults.timeframe);
  const [fastEma, setFastEma] = useState(String(config.defaults.fast_ema));
  const [slowEma, setSlowEma] = useState(String(config.defaults.slow_ema));
  const [forceRefresh, setForceRefresh] = useState(false);
  const [splitTouched, setSplitTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const didMount = useRef(false);

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    if (!splitTouched) {
      setSplit(midpoint(start, end));
    }
  }, [start, end, splitTouched]);

  const rangeDays =
    start && end ? Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1 : 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!start || !end || !split) {
      setError("Completa las tres fechas.");
      return;
    }
    if (start >= end) {
      setError("La fecha de inicio debe ser anterior a la fecha final.");
      return;
    }
    if (split <= start || split > end) {
      setError("La fecha de corte debe estar dentro de la ventana.");
      return;
    }
    if (rangeDays < config.limits.min_range_days) {
      setError(`La ventana debe tener al menos ${config.limits.min_range_days} días.`);
      return;
    }
    if (rangeDays > config.limits.max_range_days) {
      setError(`La ventana no puede superar ${config.limits.max_range_days} días.`);
      return;
    }

    const fast = Number(fastEma);
    const slow = Number(slowEma);
    if (!Number.isInteger(fast) || !Number.isInteger(slow)) {
      setError("Las EMAs deben ser números enteros.");
      return;
    }
    if (fast < config.limits.min_ema || slow > config.limits.max_ema) {
      setError(
        `Las EMAs deben estar entre ${config.limits.min_ema} y ${config.limits.max_ema}.`,
      );
      return;
    }
    if (fast >= slow) {
      setError("La EMA rápida debe ser menor que la EMA lenta.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          start,
          end,
          split,
          timeframe,
          fast_ema: fast,
          slow_ema: slow,
          force_refresh: forceRefresh,
        }),
      });
      const payload = (await response.json()) as { id?: string; detail?: string };
      if (!response.ok || !payload.id) {
        throw new Error(payload.detail ?? `Error ${response.status}`);
      }
      router.push(`/runs/${payload.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo lanzar el análisis.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className={cn("panel-raised p-5 sm:p-6", compact && "p-4 sm:p-5")}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Nuevo análisis</p>
          <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-mist">
            Elegir ventana de evaluación
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Por defecto, los últimos {config.defaults.months} meses. Calentamiento automático de 3
            días antes del inicio.
          </p>
        </div>
        <span className="tag shrink-0">
          <CalendarRange className="h-3 w-3" />
          {config.universe.length} símbolos
        </span>
      </div>

      <div className={cn("mt-5 grid gap-4", compact ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
        <label className="block">
          <span className="field-label">Inicio (UTC)</span>
          <input
            className="input mt-1.5"
            type="date"
            value={start}
            max={end}
            onChange={(event) => setStart(event.target.value)}
            required
          />
        </label>
        <label className="block">
          <span className="field-label">Fin (UTC)</span>
          <input
            className="input mt-1.5"
            type="date"
            value={end}
            min={start}
            onChange={(event) => setEnd(event.target.value)}
            required
          />
        </label>
        <label className="block">
          <span className="field-label">Corte entre tramos</span>
          <input
            className="input mt-1.5"
            type="date"
            value={split}
            min={addDays(start, 1)}
            max={end}
            onChange={(event) => {
              setSplitTouched(true);
              setSplit(event.target.value);
            }}
            required
          />
        </label>
      </div>

      <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
        <label className="block">
          <span className="field-label">Temporalidad</span>
          <select
            className="input mt-1.5"
            value={timeframe}
            onChange={(event) => setTimeframe(event.target.value)}
            required
          >
            {config.timeframes.map((option) => (
              <option key={option.key} value={option.key}>
                {option.key} · {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">EMA rápida</span>
          <input
            className="input mt-1.5"
            type="number"
            min={config.limits.min_ema}
            max={config.limits.max_ema}
            step={1}
            value={fastEma}
            onChange={(event) => setFastEma(event.target.value)}
            required
          />
        </label>
        <label className="block">
          <span className="field-label">EMA lenta</span>
          <input
            className="input mt-1.5"
            type="number"
            min={config.limits.min_ema}
            max={config.limits.max_ema}
            step={1}
            value={slowEma}
            onChange={(event) => setSlowEma(event.target.value)}
            required
          />
        </label>
      </div>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-dim">
        La EMA rápida debe ser menor que la lenta.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-muted">
        <span className="numeric">
          {rangeDays > 0 ? `${rangeDays} días` : "—"}
        </span>
        <span className="h-3 w-px bg-line" />
        <button
          type="button"
          className="link-underline font-mono text-[10px] uppercase tracking-[0.12em] text-teal"
          onClick={() => {
            setSplit(midpoint(start, end));
            setSplitTouched(false);
          }}
        >
          Usar punto medio
        </button>
        <span className="h-3 w-px bg-line" />
        <button
          type="button"
          className="link-underline font-mono text-[10px] uppercase tracking-[0.12em] text-muted hover:text-lime"
          onClick={() => {
            setStart(config.defaults.start);
            setEnd(config.defaults.end);
            setSplit(config.defaults.split);
            setTimeframe(config.defaults.timeframe);
            setFastEma(String(config.defaults.fast_ema));
            setSlowEma(String(config.defaults.slow_ema));
            setSplitTouched(true);
          }}
        >
          Últimos {config.defaults.months} meses
        </button>
        {rangeDays > config.limits.max_range_days && (
          <span className="text-danger">Máximo {config.limits.max_range_days} días</span>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex cursor-pointer items-center gap-2.5 text-xs text-muted">
          <input
            type="checkbox"
            checked={forceRefresh}
            onChange={(event) => setForceRefresh(event.target.checked)}
            className="h-3.5 w-3.5 accent-[#b8f34a]"
          />
          Forzar descarga de velas
        </label>

        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {loading ? "Lanzando" : "Calcular ranking"}
        </button>
      </div>

      {error && (
        <p className="mt-4 border border-danger/30 bg-danger/10 p-3 text-xs leading-relaxed text-danger">
          {error}
        </p>
      )}

      {!compact && (
        <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-dim">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" />
          La primera ejecución descarga las velas de {config.universe.length} símbolos y puede tardar
          varios minutos. Las siguientes ventanas reutilizan la caché.
        </p>
      )}
    </form>
  );
}
