import type { PeriodKey } from "./types";

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dateTimeFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export const periodLabels: Record<PeriodKey, string> = {
  full: "Completo",
  first: "Primer tramo",
  second: "Segundo tramo",
};

export function formatDate(value: string): string {
  return dateFormatter.format(new Date(value)).replace(".", "");
}

export function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return `${dateTimeFormatter.format(new Date(value))} UTC`;
}

export function formatRange(start: string, endExclusive: string): string {
  const end = new Date(endExclusive);
  end.setUTCDate(end.getUTCDate() - 1);
  return `${formatDate(start)} → ${formatDate(end.toISOString())}`;
}

export function fmtPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function fmtNum(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtInt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("es-ES");
}

export function statusLabel(status: string): string {
  switch (status) {
    case "queued":
      return "En cola";
    case "running":
      return "Calculando";
    case "completed":
      return "Completado";
    case "failed":
      return "Fallido";
    case "cancelled":
      return "Cancelado";
    default:
      return status;
  }
}

export function shortId(id: string): string {
  return id.replace(/^\d{8}T\d{6}Z-/, "");
}
