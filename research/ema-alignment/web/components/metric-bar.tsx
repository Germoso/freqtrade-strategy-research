import { cn } from "@/lib/utils";
import { fmtPct } from "@/lib/format";

export function MetricBar({
  value,
  tone = "lime",
  label,
  className,
}: {
  value: number | null | undefined;
  tone?: "lime" | "teal" | "amber" | "danger";
  label?: string;
  className?: string;
}) {
  const safe = value === null || value === undefined || Number.isNaN(value) ? 0 : Math.max(0, Math.min(100, value));
  const colors = {
    lime: "bg-lime",
    teal: "bg-teal",
    amber: "bg-amber",
    danger: "bg-danger",
  };
  return (
    <div className={cn("flex min-w-[88px] items-center gap-2", className)}>
      <span className="numeric w-12 text-right text-xs text-mist">{label ?? fmtPct(value)}</span>
      <span className="h-1.5 flex-1 overflow-hidden bg-line/80">
        <span className={cn("block h-full", colors[tone])} style={{ width: `${safe}%` }} />
      </span>
    </div>
  );
}
