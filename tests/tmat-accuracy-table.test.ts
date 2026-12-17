import { describe, expect, it } from "vitest";
import {
  SortValueType,
  collectUniqueOptions,
  filterByExactFields,
  nextSortState,
  resolveActiveOption,
  sortRows,
} from "../src/lib/tmat-accuracy-table";

interface SampleRow {
  id: string;
  kebun: string;
  mae: number | null;
  bias: number | null;
  updatedAt: string | null;
}

const SAMPLE_TYPES: Record<keyof SampleRow, SortValueType> = {
  id: "text",
  kebun: "text",
  mae: "number",
  bias: "number",
  updatedAt: "date",
};

describe("nextSortState", () => {
  it("cycles none -> asc -> desc -> none and resets to asc on column switch", () => {
    const s1 = nextSortState<keyof SampleRow>(null, "mae");
    expect(s1).toEqual({ key: "mae", dir: "asc" });

    const s2 = nextSortState(s1, "mae");
    expect(s2).toEqual({ key: "mae", dir: "desc" });

    const s3 = nextSortState(s2, "mae");
    expect(s3).toBeNull();

    const s4 = nextSortState(s1, "kebun");
    expect(s4).toEqual({ key: "kebun", dir: "asc" });
  });
});

describe("sortRows", () => {
  const rows: SampleRow[] = [
    { id: "A10", kebun: "Kebun Beta", mae: null, bias: -4.5, updatedAt: null },
    { id: "A02", kebun: "Kebun Alfa", mae: 2.1, bias: 3.2, updatedAt: "2026-12-10T03:00:00.000Z" },
    { id: "A01", kebun: "", mae: Number.NaN, bias: 0, updatedAt: "2026-12-01T08:00:00.000Z" },
    { id: "A03", kebun: "kebun alfa", mae: 5.4, bias: -1.2, updatedAt: "2026-12-15T00:00:00.000Z" },
  ];

  it("preserves original order without mutation when sort is null", () => {
    const result = sortRows(rows, null, SAMPLE_TYPES);
    expect(result).toEqual(rows);
    expect(result).not.toBe(rows);
  });

  it("sorts numbers including negatives and keeps null/NaN last in both directions", () => {
    const ascMae = sortRows(rows, { key: "mae", dir: "asc" }, SAMPLE_TYPES);
    expect(ascMae.map((r) => r.id)).toEqual(["A02", "A03", "A10", "A01"]);

    const descMae = sortRows(rows, { key: "mae", dir: "desc" }, SAMPLE_TYPES);
    expect(descMae.map((r) => r.id)).toEqual(["A03", "A02", "A10", "A01"]);

    const ascBias = sortRows(rows, { key: "bias", dir: "asc" }, SAMPLE_TYPES);
    expect(ascBias.map((r) => r.id)).toEqual(["A10", "A03", "A01", "A02"]);
  });

  it("sorts text using natural numeric id-ID order and keeps empty strings last", () => {
    const ascId = sortRows(rows, { key: "id", dir: "asc" }, SAMPLE_TYPES);
    expect(ascId.map((r) => r.id)).toEqual(["A01", "A02", "A03", "A10"]);

    const descKebun = sortRows(rows, { key: "kebun", dir: "desc" }, SAMPLE_TYPES);
    expect(descKebun.map((r) => r.id)).toEqual(["A10", "A02", "A03", "A01"]);
  });

  it("sorts ISO dates accurately with missing dates last in both asc and desc", () => {
    const ascDate = sortRows(rows, { key: "updatedAt", dir: "asc" }, SAMPLE_TYPES);
    expect(ascDate.map((r) => r.id)).toEqual(["A01", "A02", "A03", "A10"]);

    const descDate = sortRows(rows, { key: "updatedAt", dir: "desc" }, SAMPLE_TYPES);
    expect(descDate.map((r) => r.id)).toEqual(["A03", "A02", "A01", "A10"]);
  });
});

describe("filter helpers", () => {
  const rows: SampleRow[] = [
    { id: "A01", kebun: "Kebun Satu", mae: 1, bias: 0, updatedAt: null },
    { id: "A02", kebun: " Kebun Dua ", mae: 2, bias: 0, updatedAt: null },
    { id: "A03", kebun: "Kebun Satu", mae: 3, bias: 0, updatedAt: null },
    { id: "A04", kebun: "", mae: 4, bias: 0, updatedAt: null },
  ];

  it("collects unique trimmed options and resolves stale selections", () => {
    const opts = collectUniqueOptions(rows, (r) => r.kebun);
    expect(opts).toEqual(["Kebun Dua", "Kebun Satu"]);

    expect(resolveActiveOption("Kebun Satu", opts)).toBe("Kebun Satu");
    expect(resolveActiveOption("Kebun Hilang", opts)).toBe("");
    expect(resolveActiveOption("", opts)).toBe("");
  });

  it("filters rows by multiple exact trimmed predicates", () => {
    const filtered = filterByExactFields(rows, [
      { selected: "Kebun Satu", get: (r) => r.kebun },
      { selected: "A03", get: (r) => r.id },
    ]);
    expect(filtered.map((r) => r.id)).toEqual(["A03"]);

    const all = filterByExactFields(rows, [
      { selected: "", get: (r) => r.kebun },
    ]);
    expect(all).toHaveLength(4);
  });
});
