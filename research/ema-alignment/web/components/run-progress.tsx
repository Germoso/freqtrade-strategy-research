"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Clock3, Loader2, Square, TimerReset } from "lucide-react";
import type { RunMeta } from "@/lib/types";
import { formatDateTime, fmtInt, statusLabel } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";

function elapsed(started: string | null, now: number): string {
  if (!started) return "—";
  const seconds = Math.max(0, Math.floor((now - Date.parse(started)) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function RunProgress({ runId, initial }: { runId: string; initial: RunMeta }) {
  const router = useRouter();
  const [meta, setMeta] = useState<RunMeta>(initial);
  const [now, setNow] = useState(Date.now());
  const [cancelling, setCancelling] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const response = await fetch(`/api/runs/${encodeURIComponent(runId)}`, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`Error ${response.status}`);
        const next = (await response.json()) as RunMeta;
        if (stopped) return;
        setMeta(next);
        setPollError(null);
        if (next.status === "completed") {
          router.refresh();
          return;
        }
        if (next.status === "queued" || next.status === "running") {
          timer = setTimeout(poll, 2000);
        }
      } catch (error) {
        if (stopped) return;
        setPollError(error instanceof Error ? error.message : "Error de conexión");
        timer = setTimeout(poll, 5000);
      }
    }

    if (meta.status === "queued" || meta.status === "running") {
      timer = setTimeout(poll, 1500);
    }
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, router]);

  async function cancel() {
    setCancelling(true);
    try {
      await fetch(`/api/runs/${encodeURIComponent(runId)}/cancel`, { method: "POST" });
    } finally {
      setCancelling(false);
    }
  }

  const percent =
    meta.progress.total > 0 ? Math.min(100, (meta.progress.done / meta.progress.total) * 100) : 0;
  const isTerminal = meta.status === "failed" || meta.status === "cancelled";

  return (
    <div className="panel-raised overflow-hidden">
      <div className="relative border-b border-line p-5 sm:p-6">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal to-transparent opacity-70" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={meta.status} />
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-dim">
                {meta.id}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-mist sm:text-3xl">
              {isTerminal ? "El análisis no terminó" : "Calculando el ranking"}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
              {isTerminal
                ? meta.error ?? "No se pudo completar la ejecución."
                : `Descargando velas de Bybit y calculando rachas sostenidas para ${meta.progress.total} símbolos.`}
            </p>
          </div>
          {!isTerminal && (
            <button
              type="button"
              onClick={cancel}
              disabled={cancelling}
              className="btn-outline shrink-0"
            >
              {cancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4" />}
              Cancelar
            </button>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Progreso</p>
            <p className="numeric mt-1 text-3xl text-mist">
              {Math.round(percent)}
              <span className="text-base text-dim">%</span>
            </p>
          </div>
          <p className="numeric text-xs text-muted">
            {fmtInt(meta.progress.done)} / {fmtInt(meta.progress.total)} símbolos
          </p>
        </div>
        <div className="mt-4 h-2 overflow-hidden border border-line bg-ink">
          <div
            className="h-full bg-gradient-to-r from-teal via-lime to-lime transition-[width] duration-700"
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-line bg-ink/60 p-3">
            <p className="field-label">Último símbolo</p>
            <p className="numeric mt-1.5 text-sm text-mist">{meta.progress.last_symbol ?? "—"}</p>
          </div>
          <div className="border border-line bg-ink/60 p-3">
            <p className="field-label">Fallos</p>
            <p className="numeric mt-1.5 text-sm text-mist">{fmtInt(meta.progress.failed)}</p>
          </div>
          <div className="border border-line bg-ink/60 p-3">
            <p className="field-label">Inicio</p>
            <p className="mt-1.5 text-xs text-mist">{formatDateTime(meta.started_at)}</p>
          </div>
          <div className="border border-line bg-ink/60 p-3">
            <p className="field-label">Tiempo</p>
            <p className="numeric mt-1.5 flex items-center gap-1.5 text-sm text-mist">
              <TimerReset className="h-3.5 w-3.5 text-teal" />
              {elapsed(meta.started_at, now)}
            </p>
          </div>
        </div>

        {!isTerminal && (
          <div className="mt-6 flex items-start gap-2 border border-line bg-ink/40 p-3 text-[11px] leading-relaxed text-dim">
            <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" />
            La primera descarga puede tardar varios minutos. Puedes dejar esta pestaña abierta: la
            página se actualiza sola al terminar.
          </div>
        )}

        {pollError && (
          <p className="mt-4 border border-amber/30 bg-amber/10 p-3 text-xs text-amber">
            No se pudo consultar el progreso ({pollError}). Reintentando…
          </p>
        )}

        {isTerminal && (
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className="btn-primary">
              Volver al inicio
            </Link>
            <Link href="/runs" className="btn-outline">
              Ver historial
            </Link>
          </div>
        )}
      </div>

      {isTerminal && meta.status === "failed" && (
        <div className="flex items-center gap-2 border-t border-danger/20 bg-danger/5 px-5 py-3 text-[11px] text-danger">
          <AlertTriangle className="h-3.5 w-3.5" />
          Revisa los logs del servicio de cálculo para más detalle.
        </div>
      )}
      {isTerminal && meta.status === "cancelled" && (
        <div className="border-t border-line px-5 py-3 text-[11px] text-muted">
          Ejecución cancelada.
        </div>
      )}
      <div className="sr-only">{statusLabel(meta.status)}</div>
    </div>
  );
}
