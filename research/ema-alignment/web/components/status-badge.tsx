import { cn } from "@/lib/utils";
import { statusLabel } from "@/lib/format";

const styles: Record<string, string> = {
  completed: "border-teal/40 bg-teal/10 text-teal",
  running: "border-lime/40 bg-lime/10 text-lime",
  queued: "border-amber/40 bg-amber/10 text-amber",
  failed: "border-danger/40 bg-danger/10 text-danger",
  cancelled: "border-line-bright bg-panel-2 text-muted",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em]",
        styles[status] ?? styles.cancelled,
        className,
      )}
    >
      {status === "running" && <span className="live-dot h-1.5 w-1.5 rounded-full bg-current" />}
      {statusLabel(status)}
    </span>
  );
}
