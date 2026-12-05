"use client";

import type { PeriodKey } from "@/lib/types";
import { periodLabels } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PeriodTabs({
  value,
  onChange,
  counts,
}: {
  value: PeriodKey;
  onChange: (value: PeriodKey) => void;
  counts: Record<PeriodKey, number>;
}) {
  const periods: PeriodKey[] = ["full", "first", "second"];
  return (
    <div className="flex flex-wrap gap-1 border border-line bg-ink/60 p-1">
      {periods.map((period) => (
        <button
          key={period}
          type="button"
          onClick={() => onChange(period)}
          className={cn(
            "flex items-center gap-2 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors",
            value === period
              ? "bg-lime text-[#0a0d0b]"
              : "text-muted hover:bg-panel-2 hover:text-mist",
          )}
        >
          {periodLabels[period]}
          <span
            className={cn(
              "numeric text-[9px]",
              value === period ? "text-[#0a0d0b]/70" : "text-dim",
            )}
          >
            {counts[period]}
          </span>
        </button>
      ))}
    </div>
  );
}
