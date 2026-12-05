"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Análisis" },
  { href: "/runs", label: "Historial" },
  { href: "/metodologia", label: "Método" },
];

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1">
      {links.map((link) => {
        const active =
          link.href === "/"
            ? pathname === "/" || pathname.startsWith("/runs/")
            : pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "border border-transparent px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors",
              active ? "border-line text-mist" : "text-muted hover:text-mist",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
