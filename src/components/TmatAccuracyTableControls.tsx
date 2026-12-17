"use client";

import React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, RotateCcw } from "lucide-react";
import type { SortState } from "@/lib/tmat-accuracy-table";

export interface SortableThProps<K extends string> {
  columnKey: K;
  label: string;
  sort: SortState<K> | null;
  onSort: (key: K) => void;
  align?: "left" | "right";
  variant?: "dark" | "light";
  rowSpan?: number;
  className?: string;
}

export function SortableTh<K extends string>({
  columnKey,
  label,
  sort,
  onSort,
  align = "left",
  variant = "dark",
  rowSpan,
  className = "",
}: SortableThProps<K>) {
  const isActive = sort?.key === columnKey;
  const ariaSort: "ascending" | "descending" | "none" = isActive
    ? sort.dir === "asc"
      ? "ascending"
      : "descending"
    : "none";

  const buttonTheme =
    variant === "dark"
      ? isActive
        ? "bg-[#162C49] text-[#FFE600] hover:bg-[#23446D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FFE600] focus-visible:outline-offset-[-2px]"
        : "text-white hover:bg-[#2B4F7E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FFE600] focus-visible:outline-offset-[-2px]"
      : isActive
        ? "bg-[#FFE600] text-black hover:bg-[#FFF385] focus-visible:outline focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-[-2px]"
        : "text-black hover:bg-[#FEF08A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-[-2px]";

  const hasCustomBg = /\bbg-/.test(className);
  const thBg = hasCustomBg
    ? ""
    : variant === "dark"
      ? "bg-[#1E3A5F]"
      : "bg-slate-100";

  const iconClass =
    variant === "dark"
      ? isActive
        ? "text-[#FFE600]"
        : "text-white/70"
      : isActive
        ? "text-black"
        : "text-slate-600";

  return (
    <th
      scope="col"
      rowSpan={rowSpan}
      aria-sort={ariaSort}
      className={`p-0 border-b-2 border-black whitespace-nowrap ${thBg} ${className}`.trim()}
    >
      <button
        type="button"
        onClick={() => onSort(columnKey)}
        className={`w-full ${rowSpan && rowSpan > 1 ? "h-full " : ""}min-h-[44px] px-3 py-2 flex items-center gap-1.5 font-black uppercase text-[11px] whitespace-nowrap transition-colors ${
          align === "right" ? "justify-end text-right" : "justify-start text-left"
        } ${buttonTheme}`}
      >
        <span>{label}</span>
        {isActive ? (
          sort.dir === "asc" ? (
            <ArrowUp className={`h-3.5 w-3.5 shrink-0 stroke-[2.5] ${iconClass}`} aria-hidden="true" />
          ) : (
            <ArrowDown className={`h-3.5 w-3.5 shrink-0 stroke-[2.5] ${iconClass}`} aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown className={`h-3.5 w-3.5 shrink-0 stroke-[2.5] ${iconClass}`} aria-hidden="true" />
        )}
      </button>
    </th>
  );
}

export interface TableFilterField {
  id: string;
  label: string;
  value: string;
  options: string[];
  allLabel?: string;
  optionLabels?: Record<string, string>;
  onChange: (value: string) => void;
}

export interface TableFilterBarProps {
  fields: TableFilterField[];
  shownCount: number;
  totalCount: number;
  itemLabel: string;
  activeSortLabel?: string | null;
  hasActiveControls: boolean;
  onReset: () => void;
}

export function TableFilterBar({
  fields,
  shownCount,
  totalCount,
  itemLabel,
  activeSortLabel,
  hasActiveControls,
  onReset,
}: TableFilterBarProps) {
  const gridColsClass =
    fields.length <= 2
      ? "grid-cols-1 sm:grid-cols-2"
      : fields.length === 3
        ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
        : fields.length === 4
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-5";

  return (
    <div className="bg-[#F4F0EA] border-b-2 border-black px-4 py-3 space-y-2.5">
      {fields.length > 0 && (
        <div className={`grid ${gridColsClass} gap-2.5`}>
          {fields.map((field) => (
            <div key={field.id} className="min-w-0">
              <label
                htmlFor={field.id}
                className="block text-[10px] font-black uppercase tracking-wider text-black mb-1"
              >
                {field.label}
              </label>
              <select
                id={field.id}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className={`w-full min-h-[44px] rounded-md border-2 border-black px-2.5 py-1.5 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] focus-visible:outline focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-2 ${
                  field.value ? "bg-[#FFF385]" : "bg-white"
                }`}
              >
                <option value="">
                  {field.allLabel ?? `Semua ${field.label.toLowerCase()}`}
                </option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {field.optionLabels?.[opt] ?? opt}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold font-mono text-[#334155]">
          Menampilkan <span className="font-black text-black">{shownCount}</span> dari{" "}
          <span className="font-black text-black">{totalCount}</span> {itemLabel}
          {activeSortLabel ? (
            <span className="ml-2 inline-block rounded border border-black bg-[#FFE600] px-1.5 py-0.5 text-[10px] font-black text-black">
              Urut: {activeSortLabel}
            </span>
          ) : null}
        </p>

        {hasActiveControls && (
          <button
            type="button"
            onClick={onReset}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-md border-2 border-black bg-white px-3 py-1.5 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFD1D1] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-2 transition"
          >
            <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
            Reset filter dan urut
          </button>
        )}
      </div>
    </div>
  );
}
