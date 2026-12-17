export type SortDirection = "asc" | "desc";
export type SortValueType = "text" | "number" | "date";

export interface SortState<K extends string = string> {
  key: K;
  dir: SortDirection;
}

const idCollator = new Intl.Collator("id-ID", {
  numeric: true,
  sensitivity: "base",
});

/** Cycles column sort state: none -> asc -> desc -> none. */
export function nextSortState<K extends string>(
  current: SortState<K> | null,
  key: K
): SortState<K> | null {
  if (!current || current.key !== key) {
    return { key, dir: "asc" };
  }
  if (current.dir === "asc") {
    return { key, dir: "desc" };
  }
  return null;
}

function toComparable(
  raw: unknown,
  type: SortValueType
): number | string | null {
  if (raw === null || raw === undefined) return null;

  if (type === "number") {
    if (typeof raw === "number") {
      return Number.isFinite(raw) ? raw : null;
    }
    if (typeof raw === "string" && raw.trim() !== "") {
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  if (type === "date") {
    if (raw instanceof Date) {
      const ms = raw.getTime();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      const ms = Date.parse(trimmed);
      return Number.isFinite(ms) ? ms : null;
    }
    return null;
  }

  const str = String(raw).trim();
  return str === "" ? null : str;
}

/** Sorts rows by key/direction while keeping missing values at the bottom. */
export function sortRows<T, K extends keyof T & string>(
  rows: readonly T[],
  sort: SortState<K> | null,
  typeByKey: Record<K, SortValueType>
): T[] {
  if (!sort) return [...rows];

  const type = typeByKey[sort.key];
  const factor = sort.dir === "asc" ? 1 : -1;

  return [...rows].sort((a, b) => {
    const valA = toComparable(a[sort.key], type);
    const valB = toComparable(b[sort.key], type);

    if (valA === null && valB === null) return 0;
    if (valA === null) return 1;
    if (valB === null) return -1;

    if (typeof valA === "number" && typeof valB === "number") {
      if (valA === valB) return 0;
      return (valA - valB) * factor;
    }

    return idCollator.compare(String(valA), String(valB)) * factor;
  });
}

/** Collects distinct, non-empty trimmed options sorted in natural id-ID order. */
export function collectUniqueOptions<T>(
  rows: readonly T[],
  getter: (row: T) => string | null | undefined
): string[] {
  const unique = new Set<string>();
  for (const row of rows) {
    const val = (getter(row) ?? "").trim();
    if (val) unique.add(val);
  }
  return Array.from(unique).sort((a, b) => idCollator.compare(a, b));
}

/** Clears a selected option when upstream global filters remove it from options. */
export function resolveActiveOption(
  selected: string,
  options: readonly string[]
): string {
  if (!selected) return "";
  return options.includes(selected) ? selected : "";
}

/** Filters rows by exact trimmed equality for every active dropdown predicate. */
export function filterByExactFields<T>(
  rows: readonly T[],
  predicates: ReadonlyArray<{
    selected: string;
    get: (row: T) => string | null | undefined;
  }>
): T[] {
  const active = predicates.filter((p) => p.selected !== "");
  if (active.length === 0) return [...rows];

  return rows.filter((row) =>
    active.every((p) => (p.get(row) ?? "").trim() === p.selected)
  );
}
