"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  Search,
} from "lucide-react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import type { PeriodKey, RankRow } from "@/lib/types";
import { fmtInt, fmtNum, fmtPct, periodLabels } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MetricBar } from "@/components/metric-bar";

function rankFor(row: RankRow, period: PeriodKey): number | null {
  if (period === "full") return row.rank;
  if (period === "first") return row.rank_first;
  return row.rank_second;
}

function SortIcon({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc") return <ArrowUp className="h-3 w-3 text-lime" />;
  if (direction === "desc") return <ArrowDown className="h-3 w-3 text-lime" />;
  return <ArrowUpDown className="h-3 w-3 text-dim" />;
}

export function RankingTable({
  rows,
  period,
  runId,
}: {
  rows: RankRow[];
  period: PeriodKey;
  runId: string;
}) {
  const router = useRouter();
  const [sorting, setSorting] = useState<SortingState>([
    { id: "sustained", desc: true },
  ]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    setSorting([{ id: "sustained", desc: true }]);
  }, [period]);

  const columns = useMemo<ColumnDef<RankRow>[]>(
    () => [
      {
        id: "rank",
        header: "#",
        accessorFn: (row) => rankFor(row, period) ?? 9999,
        cell: ({ row }) => {
          const value = rankFor(row.original, period);
          return (
            <span
              className={cn(
                "numeric inline-grid h-6 min-w-7 place-items-center border px-1 text-[11px]",
                value !== null && value <= 3
                  ? "border-lime/30 bg-lime/10 text-lime"
                  : "border-line bg-panel-2 text-muted",
              )}
            >
              {value ?? "—"}
            </span>
          );
        },
      },
      {
        id: "symbol",
        header: "Símbolo",
        accessorKey: "symbol",
        cell: ({ row }) => (
          <Link
            href={`/runs/${runId}/symbols/${row.original.symbol}`}
            className="group inline-flex items-center gap-1.5 font-mono text-sm font-medium text-mist hover:text-lime"
            onClick={(event) => event.stopPropagation()}
          >
            {row.original.symbol}
            <ChevronRight className="h-3 w-3 text-dim transition-transform group-hover:translate-x-0.5 group-hover:text-lime" />
          </Link>
        ),
      },
      {
        id: "sustained",
        header: "Sustained",
        accessorFn: (row) => row.periods[period].sustained,
        cell: ({ row }) => <MetricBar value={row.original.periods[period].sustained} />,
      },
      {
        id: "bullish",
        header: "Alcista",
        accessorFn: (row) => row.periods[period].bullish,
        cell: ({ row }) => (
          <span className="numeric text-xs text-teal">
            {fmtPct(row.original.periods[period].bullish)}
          </span>
        ),
      },
      {
        id: "bearish",
        header: "Bajista",
        accessorFn: (row) => row.periods[period].bearish,
        cell: ({ row }) => (
          <span className="numeric text-xs text-amber">
            {fmtPct(row.original.periods[period].bearish)}
          </span>
        ),
      },
      {
        id: "crosses",
        header: "Cruces /1k",
        accessorFn: (row) => row.periods[period].crosses,
        cell: ({ row }) => (
          <span className="numeric text-xs text-mist">
            {fmtNum(row.original.periods[period].crosses)}
          </span>
        ),
      },
      {
        id: "median_er",
        header: "ER mediano",
        accessorFn: (row) => row.periods[period].median_er,
        cell: ({ row }) => (
          <span className="numeric text-xs text-muted">
            {fmtNum(row.original.periods[period].median_er, 3)}
          </span>
        ),
      },
      {
        id: "sustained_active",
        header: "Activo",
        accessorFn: (row) => row.periods[period].sustained_active,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <MetricBar
              value={row.original.periods[period].sustained_active}
              tone="teal"
              label={fmtPct(row.original.periods[period].sustained_active)}
            />
          </div>
        ),
      },
      {
        id: "rank_active",
        header: "Rank act.",
        accessorFn: (row) => row.rank_active ?? 9999,
        cell: ({ row }) => (
          <span className="numeric text-xs text-muted">
            {row.original.rank_active != null ? `#${row.original.rank_active}` : "—"}
          </span>
        ),
      },
      {
        id: "rank_first",
        header: "R1",
        accessorFn: (row) => row.rank_first ?? 9999,
        cell: ({ row }) => (
          <span className="numeric text-xs text-dim">
            {row.original.rank_first != null ? `#${row.original.rank_first}` : "—"}
          </span>
        ),
      },
      {
        id: "rank_second",
        header: "R2",
        accessorFn: (row) => row.rank_second ?? 9999,
        cell: ({ row }) => (
          <span className="numeric text-xs text-dim">
            {row.original.rank_second != null ? `#${row.original.rank_second}` : "—"}
          </span>
        ),
      },
      {
        id: "coverage",
        header: "Cobertura",
        accessorFn: (row) => row.periods[period].coverage,
        cell: ({ row }) => (
          <span className="numeric text-xs text-muted">
            {fmtPct(row.original.periods[period].coverage)}
          </span>
        ),
      },
      {
        id: "zero_volume",
        header: "Vol. 0",
        accessorFn: (row) => row.periods[period].zero_volume,
        cell: ({ row }) => {
          const value = row.original.periods[period].zero_volume;
          return (
            <span className={cn("numeric text-xs", value > 5 ? "text-amber" : "text-dim")}>
              {fmtPct(value)}
            </span>
          );
        },
      },
      {
        id: "evaluable",
        header: "Evaluables",
        accessorFn: (row) => row.periods[period].evaluable,
        cell: ({ row }) => (
          <span className="numeric text-xs text-dim">
            {fmtInt(row.original.periods[period].evaluable)}
          </span>
        ),
      },
    ],
    [period, runId],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toUpperCase();
    if (!needle) return rows;
    return rows.filter((row) => row.symbol.includes(needle));
  }, [rows, query]);

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow">Tabla de ranking</p>
          <p className="mt-1 text-sm text-muted">
            {periodLabels[period]} · {filtered.length} símbolos · clic para abrir el detalle
          </p>
        </div>
        <label className="relative block w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dim" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar símbolo…"
            className="input h-9 pl-9 text-xs"
            aria-label="Buscar símbolo"
          />
        </label>
      </div>

      <div className="max-h-[70vh] overflow-auto">
        <table className="data-table min-w-[1120px]">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sortable = header.column.getCanSort();
                  const hidden = ["coverage", "zero_volume", "evaluable"].includes(header.column.id);
                  return (
                    <th
                      key={header.id}
                      className={cn(
                        hidden && "hidden xl:table-cell",
                        header.column.id === "rank" && "w-12",
                        header.column.id === "symbol" && "w-32",
                      )}
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "flex items-center gap-1.5",
                            sortable && "cursor-pointer hover:text-mist",
                          )}
                          disabled={!sortable}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sortable && <SortIcon direction={header.column.getIsSorted()} />}
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => router.push(`/runs/${runId}/symbols/${row.original.symbol}`)}
              >
                {row.getVisibleCells().map((cell) => {
                  const hidden = ["coverage", "zero_volume", "evaluable"].includes(
                    cell.column.id,
                  );
                  return (
                    <td key={cell.id} className={cn(hidden && "hidden xl:table-cell")}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!table.getRowModel().rows.length && (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-sm text-muted">
                  No hay símbolos que coincidan con la búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
