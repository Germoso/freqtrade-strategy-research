import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur-md">
      <div className="shell flex h-16 items-center justify-between gap-6">
        <Link href="/" className="group flex items-center gap-3">
          <span className="relative grid h-8 w-8 place-items-center border border-line-bright bg-panel">
            <span className="absolute inset-x-1 top-2 h-px bg-lime" />
            <span className="absolute inset-x-1 top-4 h-px bg-teal/70" />
            <span className="absolute inset-x-1 top-6 h-px bg-amber/60" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-mono text-[13px] font-semibold tracking-[0.16em] text-mist">
              EMA<span className="text-lime">//</span>RANK
            </span>
            <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.22em] text-dim">
              Bybit · EMA alignment
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <SiteNav />
          <span className="hidden items-center gap-2 border border-line bg-panel px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted sm:inline-flex">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-teal" />
            UTC
          </span>
        </div>
      </div>
    </header>
  );
}
