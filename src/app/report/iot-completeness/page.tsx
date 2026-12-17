"use client";

import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  MapPin,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { PanelCard } from "@/components/ui/PanelCard";
import { InlineAlert } from "@/components/ui/InlineAlert";
import ExportCopyButtons from "@/components/ExportCopyButtons";
import SearchableSelect, { SelectOption } from "@/components/SearchableSelect";
import TmatSyncModal from "@/components/TmatSyncModal";
import IotCompletenessDetailModal from "@/components/IotCompletenessDetailModal";
import {
  SortableTh,
  TableFilterBar,
} from "@/components/TmatAccuracyTableControls";
import { copyTableToClipboard } from "@/lib/export-utils";
import {
  SortState,
  collectUniqueOptions,
  filterByExactFields,
  nextSortState,
  resolveActiveOption,
} from "@/lib/tmat-accuracy-table";
import {
  CompletenessDateColumn,
  CompletenessDeviceRow,
  CompletenessDisplayMode,
  CompletenessMatrixResponse,
  CompletenessSortKey,
  CompletenessStatus,
  EmptyDayFilter,
  MAX_COMPLETENESS_DAYS,
  buildCompletenessClipboardData,
  classifyDayCompleteness,
  exportCompletenessExcel,
  formatAngkaId,
  getDefaultCompletenessRangeWib,
  matchesEmptyDayFilter,
  sortCompletenessDevices,
} from "@/lib/iot-completeness";

type DatePreset = "7D" | "14D" | "30D" | "CUSTOM";
type QuickStatusFilter = "ALL" | "incomplete" | "complete" | "empty";

const STATUS_CELL_BG: Record<CompletenessStatus, string> = {
  complete: "bg-[#86EFAC] hover:bg-[#4ADE80]",
  high: "bg-[#FEF08A] hover:bg-[#FDE047]",
  low: "bg-[#FED7AA] hover:bg-[#FDBA74]",
  empty: "bg-[#FFD1D1] hover:bg-[#FCA5A5]",
};

const DEVICE_STATUS_BADGE: Record<
  CompletenessStatus,
  { label: string; bg: string }
> = {
  complete: { label: "Lengkap", bg: "bg-[#86EFAC]" },
  high: { label: "Sebagian besar", bg: "bg-[#FEF08A]" },
  low: { label: "Rendah", bg: "bg-[#FED7AA]" },
  empty: { label: "Kosong", bg: "bg-[#FFD1D1]" },
};

const CATEGORY_FILTER_OPTIONS: CompletenessStatus[] = [
  "complete",
  "high",
  "low",
  "empty",
];

const CATEGORY_OPTION_LABELS: Record<string, string> = {
  complete: "Lengkap (100%)",
  high: "Sebagian besar (75% sampai 99%)",
  low: "Rendah (1% sampai 74%)",
  empty: "Kosong (0%)",
};

const EMPTY_DAY_FILTER_OPTIONS: Exclude<EmptyDayFilter, "">[] = [
  "has_empty",
  "no_empty",
  "has_full",
];

const EMPTY_DAY_OPTION_LABELS: Record<string, string> = {
  has_empty: "Ada hari kosong (>0 hari)",
  no_empty: "Tanpa hari kosong (0 hari)",
  has_full: "Ada hari penuh (24/24)",
};

function formatActiveSortLabel(
  sort: SortState<CompletenessSortKey> | null,
  dates: CompletenessDateColumn[]
): string | null {
  if (!sort) return null;

  if (sort.key === "companyCode") {
    return sort.dir === "asc" ? "Perusahaan (A ke Z)" : "Perusahaan (Z ke A)";
  }
  if (sort.key === "estate") {
    return sort.dir === "asc"
      ? "Estate dan blok (A ke Z)"
      : "Estate dan blok (Z ke A)";
  }
  if (sort.key === "deviceName") {
    return sort.dir === "asc" ? "Perangkat (A ke Z)" : "Perangkat (Z ke A)";
  }
  if (sort.key === "totalFilledHours") {
    return sort.dir === "asc"
      ? "Total jam (terendah ke tertinggi)"
      : "Total jam (tertinggi ke terendah)";
  }
  if (sort.key === "completenessPct") {
    return sort.dir === "asc"
      ? "Kelengkapan (terendah ke tertinggi)"
      : "Kelengkapan (tertinggi ke terendah)";
  }
  if (sort.key.startsWith("date:")) {
    const dateStr = sort.key.slice(5);
    const col = dates.find((d) => d.date === dateStr);
    const dateLabel = col ? `${col.day} ${col.monthName}` : dateStr;
    return sort.dir === "asc"
      ? `Tanggal ${dateLabel} (terendah ke tertinggi)`
      : `Tanggal ${dateLabel} (tertinggi ke terendah)`;
  }
  return null;
}

function computeInclusiveDays(startDate: string, endDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return null;
  }
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.floor((endUtc - startUtc) / 86_400_000) + 1;
}

function matchesQuickStatus(
  row: CompletenessDeviceRow,
  filter: QuickStatusFilter
): boolean {
  if (filter === "ALL") return true;
  if (filter === "complete") return row.status === "complete";
  if (filter === "empty") return row.status === "empty";
  // "incomplete" includes high and low partial-delivery devices
  return row.status === "high" || row.status === "low";
}

export default function IotCompletenessReportPage() {
  const defaultRange = useMemo(() => getDefaultCompletenessRangeWib(14), []);

  const [activePreset, setActivePreset] = useState<DatePreset>("14D");
  const [startDate, setStartDate] = useState<string>(defaultRange.startDate);
  const [endDate, setEndDate] = useState<string>(defaultRange.endDate);
  const [companyCode, setCompanyCode] = useState<string>("ALL");
  const [estate, setEstate] = useState<string>("ALL");
  const [includeInactive, setIncludeInactive] = useState<boolean>(false);

  const [statusFilter, setStatusFilter] = useState<QuickStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [displayMode, setDisplayMode] = useState<CompletenessDisplayMode>("hours");

  // Table-level quick filters and 3-state sort
  const [tableCompany, setTableCompany] = useState<string>("");
  const [tableEstate, setTableEstate] = useState<string>("");
  const [tableBlock, setTableBlock] = useState<string>("");
  const [tableCategory, setTableCategory] = useState<string>("");
  const [tableEmptyDay, setTableEmptyDay] = useState<EmptyDayFilter>("");
  const [tableSort, setTableSort] = useState<SortState<CompletenessSortKey> | null>(
    null
  );

  const [data, setData] = useState<CompletenessMatrixResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [isSyncOpen, setIsSyncOpen] = useState<boolean>(false);
  const [detailTarget, setDetailTarget] = useState<{
    deviceId: string;
    date: string;
    deviceName: string;
  } | null>(null);

  const startInputId = useId();
  const endInputId = useId();
  const searchInputId = useId();
  const inactiveCheckboxId = useId();
  const tableFilterBaseId = useId();

  const dateValidationError = useMemo(() => {
    const days = computeInclusiveDays(startDate, endDate);
    if (days === null) {
      return "Isi tanggal mulai dan tanggal akhir dengan format yang valid.";
    }
    if (days < 1) {
      return "Tanggal mulai harus sama dengan atau sebelum tanggal akhir.";
    }
    if (days > MAX_COMPLETENESS_DAYS) {
      return `Rentang tanggal maksimal ${MAX_COMPLETENESS_DAYS} hari. Kurangi jumlah hari agar laporan bisa dimuat.`;
    }
    return null;
  }, [startDate, endDate]);

  const fetchMatrix = useCallback(
    async (signal?: AbortSignal) => {
      if (dateValidationError) {
        setIsLoading(false);
        setError(null);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          startDate,
          endDate,
          companyCode,
          estate,
          includeInactive: includeInactive ? "true" : "false",
        });
        const res = await fetch(
          `/api/report/iot-completeness?${params.toString()}`,
          {
            cache: "no-store",
            signal,
          }
        );
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            payload?.error || `Permintaan gagal dengan status ${res.status}.`
          );
        }
        setData(payload as CompletenessMatrixResponse);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Terjadi gangguan saat memuat data.";
        setError(`Matriks kelengkapan IoT gagal dimuat. ${message}`);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [startDate, endDate, companyCode, estate, includeInactive, dateValidationError]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchMatrix(controller.signal);
    return () => controller.abort();
  }, [fetchMatrix]);

  const handlePresetClick = (preset: "7D" | "14D" | "30D", days: number) => {
    const range = getDefaultCompletenessRangeWib(days);
    setActivePreset(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const handleCompanyChange = (nextCompany: string) => {
    setCompanyCode(nextCompany);
    if (nextCompany === "ALL") return;
    const allowedEstates =
      data?.filterOptions.estatesByCompany[nextCompany] || [];
    if (estate !== "ALL" && !allowedEstates.includes(estate)) {
      setEstate("ALL");
    }
  };

  const handleResetTableControls = () => {
    setTableCompany("");
    setTableEstate("");
    setTableBlock("");
    setTableCategory("");
    setTableEmptyDay("");
    setTableSort(null);
  };

  const handleResetFilters = () => {
    const range = getDefaultCompletenessRangeWib(14);
    setActivePreset("14D");
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setCompanyCode("ALL");
    setEstate("ALL");
    setIncludeInactive(false);
    setStatusFilter("ALL");
    setSearchQuery("");
    handleResetTableControls();
  };

  const handleSort = (key: CompletenessSortKey) => {
    setTableSort((prev) => nextSortState(prev, key));
  };

  const toggleKpiStatus = (target: Exclude<QuickStatusFilter, "ALL">) => {
    setStatusFilter((prev) => (prev === target ? "ALL" : target));
  };

  const companyOptions: SelectOption[] = useMemo(() => {
    const list = data?.filterOptions.companies || [];
    return list.map((code) => ({
      value: code,
      label: code,
    }));
  }, [data]);

  const estateOptions: SelectOption[] = useMemo(() => {
    if (!data) return [];
    const list =
      companyCode === "ALL"
        ? data.filterOptions.allEstates
        : data.filterOptions.estatesByCompany[companyCode] || [];
    return list.map((est) => ({
      value: est,
      label: est,
    }));
  }, [data, companyCode]);

  const baseFilteredDevices = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();

    return data.devices.filter((row) => {
      if (!matchesQuickStatus(row, statusFilter)) return false;
      if (!q) return true;
      return (
        row.deviceName.toLowerCase().includes(q) ||
        row.deviceId.toLowerCase().includes(q) ||
        row.block.toLowerCase().includes(q) ||
        row.estate.toLowerCase().includes(q) ||
        row.companyCode.toLowerCase().includes(q)
      );
    });
  }, [data, statusFilter, searchQuery]);

  const tableCompanyOptions = useMemo(
    () => collectUniqueOptions(baseFilteredDevices, (r) => r.companyCode),
    [baseFilteredDevices]
  );
  const activeTableCompany = resolveActiveOption(tableCompany, tableCompanyOptions);

  const devicesForEstate = useMemo(
    () =>
      filterByExactFields(baseFilteredDevices, [
        { selected: activeTableCompany, get: (r) => r.companyCode },
      ]),
    [baseFilteredDevices, activeTableCompany]
  );

  const tableEstateOptions = useMemo(
    () => collectUniqueOptions(devicesForEstate, (r) => r.estate),
    [devicesForEstate]
  );
  const activeTableEstate = resolveActiveOption(tableEstate, tableEstateOptions);

  const devicesForBlock = useMemo(
    () =>
      filterByExactFields(devicesForEstate, [
        { selected: activeTableEstate, get: (r) => r.estate },
      ]),
    [devicesForEstate, activeTableEstate]
  );

  const tableBlockOptions = useMemo(
    () => collectUniqueOptions(devicesForBlock, (r) => r.block),
    [devicesForBlock]
  );
  const activeTableBlock = resolveActiveOption(tableBlock, tableBlockOptions);

  const tableCategoryOptions = useMemo(
    () =>
      CATEGORY_FILTER_OPTIONS.filter((st) =>
        baseFilteredDevices.some((r) => r.status === st)
      ),
    [baseFilteredDevices]
  );
  const activeTableCategory = resolveActiveOption(
    tableCategory,
    tableCategoryOptions
  );

  const visibleDevices = useMemo(() => {
    const exactFiltered = filterByExactFields(baseFilteredDevices, [
      { selected: activeTableCompany, get: (r) => r.companyCode },
      { selected: activeTableEstate, get: (r) => r.estate },
      { selected: activeTableBlock, get: (r) => r.block },
      { selected: activeTableCategory, get: (r) => r.status },
    ]).filter((r) => matchesEmptyDayFilter(r, tableEmptyDay));

    return sortCompletenessDevices(exactFiltered, tableSort);
  }, [
    baseFilteredDevices,
    activeTableCompany,
    activeTableEstate,
    activeTableBlock,
    activeTableCategory,
    tableEmptyDay,
    tableSort,
  ]);

  const hasActiveTableControls = Boolean(
    activeTableCompany ||
      activeTableEstate ||
      activeTableBlock ||
      activeTableCategory ||
      tableEmptyDay ||
      tableSort
  );

  const footerMetrics = useMemo(() => {
    if (!data) {
      return {
        perDay: {} as Record<string, { filled: number; expected: number; pct: number; avgHours: number }>,
        totalFilled: 0,
        totalExpected: 0,
        overallPct: 0,
      };
    }

    const isClientFiltered =
      statusFilter !== "ALL" ||
      searchQuery.trim().length > 0 ||
      Boolean(
        activeTableCompany ||
          activeTableEstate ||
          activeTableBlock ||
          activeTableCategory ||
          tableEmptyDay
      );

    if (!isClientFiltered) {
      const perDay: Record<
        string,
        { filled: number; expected: number; pct: number; avgHours: number }
      > = {};
      const deviceCount = data.devices.length;
      for (const d of data.dates) {
        const dt = data.dailyTotals[d.date];
        const filled = dt?.filledHours ?? 0;
        const expected = dt?.expectedHours ?? 0;
        const pct = dt?.completenessPct ?? 0;
        const avgHours = deviceCount > 0 ? filled / deviceCount : 0;
        perDay[d.date] = { filled, expected, pct, avgHours };
      }
      return {
        perDay,
        totalFilled: data.summary.totalFilledHours,
        totalExpected: data.summary.totalExpectedHours,
        overallPct: data.summary.overallCompletenessPct,
      };
    }

    const perDay: Record<
      string,
      { filled: number; expected: number; pct: number; avgHours: number }
    > = {};
    let totalFilled = 0;
    const totalExpected = visibleDevices.length * data.dates.length * 24;

    for (const d of data.dates) {
      let dayFilled = 0;
      for (const dev of visibleDevices) {
        dayFilled += dev.dailyCounts[d.date] ?? 0;
      }
      const dayExpected = visibleDevices.length * 24;
      const pct = dayExpected > 0 ? (dayFilled / dayExpected) * 100 : 0;
      const avgHours =
        visibleDevices.length > 0 ? dayFilled / visibleDevices.length : 0;
      perDay[d.date] = { filled: dayFilled, expected: dayExpected, pct, avgHours };
      totalFilled += dayFilled;
    }

    const overallPct = totalExpected > 0 ? (totalFilled / totalExpected) * 100 : 0;
    return { perDay, totalFilled, totalExpected, overallPct };
  }, [
    data,
    visibleDevices,
    statusFilter,
    searchQuery,
    activeTableCompany,
    activeTableEstate,
    activeTableBlock,
    activeTableCategory,
    tableEmptyDay,
  ]);

  const handleExportExcel = async () => {
    if (!data || visibleDevices.length === 0) return;
    await exportCompletenessExcel(data, visibleDevices, displayMode);
  };

  const handleCopyTable = async (): Promise<boolean> => {
    if (!data || visibleDevices.length === 0) return false;
    const { html, tsv } = buildCompletenessClipboardData(
      data,
      visibleDevices,
      displayMode
    );
    return copyTableToClipboard(html, tsv);
  };

  const hasActiveFilters =
    companyCode !== "ALL" ||
    estate !== "ALL" ||
    includeInactive ||
    statusFilter !== "ALL" ||
    searchQuery.trim().length > 0 ||
    hasActiveTableControls;

  const summary = data?.summary;
  const dates = data?.dates ?? [];
  const monthGroups = data?.monthGroups ?? [];
  const weekGroups = data?.weekGroups ?? [];
  const activeSortLabel = useMemo(
    () => formatActiveSortLabel(tableSort, dates),
    [tableSort, dates]
  );

  return (
    <main className="min-w-0 w-full flex-1 pb-12">
      <PageHeader
        title="Kelengkapan data IoT"
        subtitle="Pantau kiriman data TMAT per jam. Target 24 jam per hari (00.00 sampai 23.00 WIB)."
        icon={<ClipboardCheck className="h-5 w-5" />}
        iconBg="#FBCFE8"
        actions={
          <>
            <button
              type="button"
              onClick={() => fetchMatrix()}
              disabled={isLoading || Boolean(dateValidationError)}
              className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3.5 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFE600] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              <span>Segarkan</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSyncOpen(true)}
              className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sinkronkan TMAT</span>
            </button>
          </>
        }
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6 min-w-0">
        {/* Filter PanelCard */}
        <PanelCard
          title="Filter periode dan perangkat"
          icon={<Filter className="h-4 w-4" />}
          headerBg="#FFE600"
          actions={
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex min-h-[40px] sm:min-h-[32px] items-center gap-1.5 rounded-md border-2 border-black bg-white px-3 py-1 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFD1D1] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset filter</span>
            </button>
          }
        >
          <div className="space-y-4">
            {/* Row 1: Presets + Dates + Selects */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
              {/* Presets */}
              <div className="lg:col-span-3 space-y-1.5">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-black">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Rentang cepat</span>
                </span>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Pilih rentang hari cepat">
                  {(
                    [
                      { key: "7D", label: "7 hari", days: 7 },
                      { key: "14D", label: "14 hari", days: 14 },
                      { key: "30D", label: "30 hari", days: 30 },
                    ] as const
                  ).map((item) => {
                    const active = activePreset === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handlePresetClick(item.key, item.days)}
                        className={`min-h-[44px] sm:min-h-[38px] rounded-md border-2 border-black px-2 py-1.5 text-xs font-black uppercase transition ${
                          active
                            ? "bg-[#FFE600] text-black shadow-[2px_2px_0px_0px_#000]"
                            : "bg-white text-black hover:bg-[#FFF385]"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start Date */}
              <div className="lg:col-span-2 space-y-1.5">
                <label
                  htmlFor={startInputId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black"
                >
                  Tanggal mulai
                </label>
                <input
                  id={startInputId}
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setActivePreset("CUSTOM");
                    setStartDate(e.target.value);
                  }}
                  className="w-full min-h-[44px] sm:min-h-[38px] rounded-md border-2 border-black bg-white px-3 py-1.5 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
                />
              </div>

              {/* End Date */}
              <div className="lg:col-span-2 space-y-1.5">
                <label
                  htmlFor={endInputId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black"
                >
                  Tanggal akhir
                </label>
                <input
                  id={endInputId}
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setActivePreset("CUSTOM");
                    setEndDate(e.target.value);
                  }}
                  className="w-full min-h-[44px] sm:min-h-[38px] rounded-md border-2 border-black bg-white px-3 py-1.5 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
                />
              </div>

              {/* Company Select */}
              <div className="lg:col-span-2">
                <SearchableSelect
                  label="Perusahaan"
                  icon={Building2}
                  options={companyOptions}
                  value={companyCode}
                  onChange={handleCompanyChange}
                  allOptionLabel="Semua perusahaan"
                />
              </div>

              {/* Estate Select */}
              <div className="lg:col-span-3">
                <SearchableSelect
                  label="Estate"
                  icon={MapPin}
                  options={estateOptions}
                  value={estate}
                  onChange={setEstate}
                  allOptionLabel="Semua estate"
                />
              </div>
            </div>

            {dateValidationError && (
              <InlineAlert
                variant="warning"
                title="Rentang tanggal perlu diperbaiki"
                message={dateValidationError}
              />
            )}

            {/* Row 2: Status filter buttons + search + inactive toggle */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end pt-2 border-t-2 border-black/15">
              <div className="lg:col-span-5 space-y-1.5">
                <span className="block text-[11px] font-black uppercase tracking-wider text-black">
                  Status perangkat
                </span>
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Filter status kelengkapan perangkat"
                >
                  {(
                    [
                      { key: "ALL", label: "Semua", activeBg: "bg-[#FFE600]" },
                      {
                        key: "incomplete",
                        label: "Belum lengkap",
                        activeBg: "bg-[#FED7AA]",
                      },
                      { key: "complete", label: "Lengkap", activeBg: "bg-[#86EFAC]" },
                      { key: "empty", label: "Kosong", activeBg: "bg-[#FBCFE8]" },
                    ] as const
                  ).map((btn) => {
                    const active = statusFilter === btn.key;
                    return (
                      <button
                        key={btn.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStatusFilter(btn.key)}
                        className={`min-h-[44px] sm:min-h-[36px] rounded-md border-2 border-black px-3 py-1.5 text-xs font-black uppercase text-black transition ${
                          active
                            ? `${btn.activeBg} shadow-[2px_2px_0px_0px_#000]`
                            : "bg-white hover:bg-[#FFF385]"
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-1.5">
                <label
                  htmlFor={searchInputId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black"
                >
                  Cari perangkat
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-black"
                    aria-hidden="true"
                  />
                  <input
                    id={searchInputId}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari perangkat, ID, atau blok"
                    className="w-full min-h-[44px] sm:min-h-[36px] rounded-md border-2 border-black bg-white pl-8 pr-8 py-1.5 text-xs font-bold text-black placeholder:text-slate-600 shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus pencarian perangkat"
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded border border-black bg-white text-black hover:bg-[#FFD1D1]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-3 flex items-center">
                <label
                  htmlFor={inactiveCheckboxId}
                  className="inline-flex min-h-[44px] sm:min-h-[36px] w-full items-center gap-2.5 rounded-md border-2 border-black bg-white px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFF385] cursor-pointer select-none"
                >
                  <input
                    id={inactiveCheckboxId}
                    type="checkbox"
                    checked={includeInactive}
                    onChange={(e) => setIncludeInactive(e.target.checked)}
                    className="h-4 w-4 accent-black border-2 border-black rounded"
                  />
                  <span>Sertakan perangkat nonaktif</span>
                </label>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* 4-Card KPI Strip */}
        <section
          aria-label="Ringkasan kelengkapan perangkat"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {/* Card 1: Overall completeness */}
          <div className="rounded-xl border-[3px] border-black bg-[#93C5FD] p-4 text-black shadow-[5px_5px_0px_0px_#000]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-black">
                Kelengkapan total
              </span>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />
            </div>
            <div className="mt-2 font-mono text-2xl font-black tabular-nums text-black">
              {summary ? `${formatAngkaId(summary.overallCompletenessPct, 1)}%` : "-"}
            </div>
            <div className="mt-1 text-xs font-bold text-black">
              {summary
                ? `${formatAngkaId(summary.totalFilledHours)} dari ${formatAngkaId(summary.totalExpectedHours)} jam terisi`
                : "Menunggu data periode"}
            </div>
          </div>

          {/* Card 2: Complete devices (clickable filter toggle) */}
          <button
            type="button"
            aria-pressed={statusFilter === "complete"}
            onClick={() => toggleKpiStatus("complete")}
            className={`min-h-[44px] rounded-xl border-[3px] border-black bg-[#86EFAC] p-4 text-left text-black shadow-[5px_5px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0px_0px_#000] transition ${
              statusFilter === "complete" ? "ring-2 ring-black ring-offset-2 ring-offset-[#F4F0EA]" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-black">
                Perangkat lengkap
              </span>
              {statusFilter === "complete" && (
                <span className="rounded border border-black bg-white px-1.5 py-0.5 text-[9px] font-black uppercase text-black">
                  Filter aktif
                </span>
              )}
            </div>
            <div className="mt-2 font-mono text-2xl font-black tabular-nums text-black">
              {summary ? formatAngkaId(summary.devicesFullCount) : "-"}
            </div>
            <div className="mt-1 text-xs font-bold text-black">
              {summary
                ? `Dari ${formatAngkaId(summary.totalDevices)} perangkat aktif`
                : "Klik untuk saring perangkat lengkap"}
            </div>
          </button>

          {/* Card 3: Incomplete devices (clickable filter toggle) */}
          <button
            type="button"
            aria-pressed={statusFilter === "incomplete"}
            onClick={() => toggleKpiStatus("incomplete")}
            className={`min-h-[44px] rounded-xl border-[3px] border-black bg-[#FED7AA] p-4 text-left text-black shadow-[5px_5px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0px_0px_#000] transition ${
              statusFilter === "incomplete" ? "ring-2 ring-black ring-offset-2 ring-offset-[#F4F0EA]" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-black">
                Perangkat belum lengkap
              </span>
              {statusFilter === "incomplete" && (
                <span className="rounded border border-black bg-white px-1.5 py-0.5 text-[9px] font-black uppercase text-black">
                  Filter aktif
                </span>
              )}
            </div>
            <div className="mt-2 font-mono text-2xl font-black tabular-nums text-black">
              {summary ? formatAngkaId(summary.devicesIncompleteCount) : "-"}
            </div>
            <div className="mt-1 text-xs font-bold text-black">
              Memiliki celah kiriman harian
            </div>
          </button>

          {/* Card 4: Empty devices (clickable filter toggle) */}
          <button
            type="button"
            aria-pressed={statusFilter === "empty"}
            onClick={() => toggleKpiStatus("empty")}
            className={`min-h-[44px] rounded-xl border-[3px] border-black bg-[#FBCFE8] p-4 text-left text-black shadow-[5px_5px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0px_0px_#000] transition ${
              statusFilter === "empty" ? "ring-2 ring-black ring-offset-2 ring-offset-[#F4F0EA]" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-black">
                Perangkat tanpa data
              </span>
              {statusFilter === "empty" && (
                <span className="rounded border border-black bg-white px-1.5 py-0.5 text-[9px] font-black uppercase text-black">
                  Filter aktif
                </span>
              )}
            </div>
            <div className="mt-2 font-mono text-2xl font-black tabular-nums text-black">
              {summary ? formatAngkaId(summary.devicesEmptyCount) : "-"}
            </div>
            <div className="mt-1 text-xs font-bold text-black">
              Belum mengirim data pada periode ini
            </div>
          </button>
        </section>

        {/* Matrix PanelCard */}
        <PanelCard noPadding className="min-w-0">
          {/* Top Matrix Toolbar */}
          <div className="border-b-2 border-black bg-white px-4 sm:px-5 py-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar className="h-4 w-4 text-black shrink-0" aria-hidden="true" />
                <span className="text-xs font-black uppercase text-black">
                  Matriks kelengkapan harian ({formatAngkaId(visibleDevices.length)} perangkat,{" "}
                  {formatAngkaId(dates.length)} hari)
                </span>
                {summary?.latestDataDate && (
                  <span className="inline-block rounded border border-black bg-[#FFF385] px-2 py-0.5 text-[10px] font-black text-black">
                    Data terbaru: {summary.latestDataDate}
                    {summary.latestDataHour !== null
                      ? ` pukul ${String(summary.latestDataHour).padStart(2, "0")}.00 WIB`
                      : ""}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Segmented View Toggle */}
                <div
                  className="inline-flex rounded-lg border-2 border-black bg-[#F4F0EA] p-0.5 shadow-[2px_2px_0px_0px_#000]"
                  role="group"
                  aria-label="Mode tampilan sel matriks"
                >
                  <button
                    type="button"
                    aria-pressed={displayMode === "hours"}
                    onClick={() => setDisplayMode("hours")}
                    className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-black uppercase text-black transition ${
                      displayMode === "hours"
                        ? "bg-[#FFE600] border border-black"
                        : "bg-transparent hover:bg-white"
                    }`}
                  >
                    Jam (24/24)
                  </button>
                  <button
                    type="button"
                    aria-pressed={displayMode === "percent"}
                    onClick={() => setDisplayMode("percent")}
                    className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-black uppercase text-black transition ${
                      displayMode === "percent"
                        ? "bg-[#FFE600] border border-black"
                        : "bg-transparent hover:bg-white"
                    }`}
                  >
                    Persen (%)
                  </button>
                </div>

                <ExportCopyButtons
                  onExportExcel={handleExportExcel}
                  onCopyTable={handleCopyTable}
                  disabled={isLoading || visibleDevices.length === 0 || Boolean(error)}
                />
              </div>
            </div>

            {/* 4-tier Color + Number Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/15">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-black text-black">
                <span className="uppercase tracking-wider">Keterangan sel:</span>
                <span className="inline-flex items-center gap-1.5 rounded border-2 border-black bg-[#86EFAC] px-2 py-0.5">
                  24 jam (Lengkap)
                </span>
                <span className="inline-flex items-center gap-1.5 rounded border-2 border-black bg-[#FEF08A] px-2 py-0.5">
                  18 sampai 23 jam
                </span>
                <span className="inline-flex items-center gap-1.5 rounded border-2 border-black bg-[#FED7AA] px-2 py-0.5">
                  1 sampai 17 jam
                </span>
                <span className="inline-flex items-center gap-1.5 rounded border-2 border-black bg-[#FFD1D1] px-2 py-0.5">
                  0 jam (Kosong)
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-700">
                Klik sel harian untuk melihat rincian 24 jam.
              </span>
            </div>
          </div>

          {/* Table Quick Filters and Sort Summary */}
          {!error && !isLoading && data && data.devices.length > 0 && (
            <TableFilterBar
              fields={[
                {
                  id: `${tableFilterBaseId}-company`,
                  label: "Perusahaan",
                  value: activeTableCompany,
                  options: tableCompanyOptions,
                  allLabel: "Semua perusahaan",
                  onChange: (val) => {
                    setTableCompany(val);
                    setTableEstate("");
                    setTableBlock("");
                  },
                },
                {
                  id: `${tableFilterBaseId}-estate`,
                  label: "Estate",
                  value: activeTableEstate,
                  options: tableEstateOptions,
                  allLabel: "Semua estate",
                  onChange: (val) => {
                    setTableEstate(val);
                    setTableBlock("");
                  },
                },
                {
                  id: `${tableFilterBaseId}-block`,
                  label: "Blok",
                  value: activeTableBlock,
                  options: tableBlockOptions,
                  allLabel: "Semua blok",
                  onChange: setTableBlock,
                },
                {
                  id: `${tableFilterBaseId}-category`,
                  label: "Kategori kelengkapan",
                  value: activeTableCategory,
                  options: tableCategoryOptions,
                  allLabel: "Semua kategori",
                  optionLabels: CATEGORY_OPTION_LABELS,
                  onChange: setTableCategory,
                },
                {
                  id: `${tableFilterBaseId}-empty-day`,
                  label: "Kondisi hari",
                  value: tableEmptyDay,
                  options: EMPTY_DAY_FILTER_OPTIONS,
                  allLabel: "Semua kondisi hari",
                  optionLabels: EMPTY_DAY_OPTION_LABELS,
                  onChange: (val) => setTableEmptyDay(val as EmptyDayFilter),
                },
              ]}
              shownCount={visibleDevices.length}
              totalCount={baseFilteredDevices.length}
              itemLabel="perangkat"
              activeSortLabel={activeSortLabel}
              hasActiveControls={hasActiveTableControls}
              onReset={handleResetTableControls}
            />
          )}

          {/* Body States: Error / Loading / Empty / Table */}
          {error ? (
            <div className="p-5 bg-[#FFFDF5]">
              <InlineAlert
                variant="error"
                title="Gagal memuat matriks kelengkapan"
                message={error}
                action={{
                  label: "Coba lagi",
                  onClick: () => fetchMatrix(),
                }}
              />
            </div>
          ) : isLoading ? (
            <div className="p-5 space-y-4 bg-[#FFFDF5]" aria-busy="true">
              <div className="inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#FFF385] px-3.5 py-2 text-xs font-black text-black">
                <RefreshCw
                  className="h-4 w-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <span>Memuat matriks kelengkapan IoT...</span>
              </div>
              <div className="space-y-2">
                {Array.from({ length: 6 }, (_, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 rounded-lg border-2 border-black bg-white p-2.5"
                  >
                    <div className="col-span-2 h-5 rounded bg-[#F4F0EA] border border-black/30" />
                    <div className="col-span-2 h-5 rounded bg-[#F4F0EA] border border-black/30" />
                    <div className="col-span-3 h-5 rounded bg-[#F4F0EA] border border-black/30" />
                    <div className="col-span-5 h-5 rounded bg-[#F4F0EA] border border-black/30" />
                  </div>
                ))}
              </div>
            </div>
          ) : !data || data.devices.length === 0 ? (
            <div className="p-10 text-center bg-[#FFFDF5] space-y-3">
              <p className="text-sm font-black text-black">
                Belum ada data kelengkapan TMAT pada periode ini.
              </p>
              <p className="text-xs font-bold text-slate-700">
                Tarik data terbaru dari sensor TMAT atau ubah filter perusahaan dan estate.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsSyncOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] transition"
                >
                  <Radio className="h-4 w-4" aria-hidden="true" />
                  <span>Sinkronkan TMAT</span>
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFE600] transition"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Reset filter</span>
                  </button>
                )}
              </div>
            </div>
          ) : visibleDevices.length === 0 ? (
            <div className="p-10 text-center bg-[#FFFDF5] space-y-3">
              <p className="text-sm font-black text-black">
                Tidak ada perangkat yang cocok dengan filter saat ini.
              </p>
              <p className="text-xs font-bold text-slate-700">
                Ubah kata kunci pencarian atau pilih status perangkat lainnya.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border-2 border-black bg-[#FFE600] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFF385] transition"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset filter</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full overflow-x-auto max-h-[680px] overflow-y-auto">
              <table className="w-full text-left border-collapse border border-black text-xs">
                {/* 3-Tier Sticky Header: Bulan -> Minggu GIS -> Tanggal */}
                <thead className="sticky top-0 z-30 bg-white">
                  {/* Tier 1: Bulan */}
                  <tr className="border-b-2 border-black">
                    <SortableTh
                      variant="light"
                      rowSpan={3}
                      columnKey="companyCode"
                      label="Perusahaan"
                      sort={tableSort}
                      onSort={handleSort}
                      className="md:sticky md:left-0 md:z-40 bg-[#F4F0EA] border-r-[3px] border-b-[3px] border-black w-[104px] min-w-[104px] md:shadow-[2px_0px_0px_0px_#000]"
                    />
                    <SortableTh
                      variant="light"
                      rowSpan={3}
                      columnKey="estate"
                      label="Estate / Blok"
                      sort={tableSort}
                      onSort={handleSort}
                      className="md:sticky md:left-[104px] md:z-40 bg-[#F4F0EA] border-r-[3px] border-b-[3px] border-black w-[116px] min-w-[116px] md:shadow-[2px_0px_0px_0px_#000]"
                    />
                    <SortableTh
                      variant="light"
                      rowSpan={3}
                      columnKey="deviceName"
                      label="Perangkat"
                      sort={tableSort}
                      onSort={handleSort}
                      className="md:sticky md:left-[220px] md:z-40 bg-[#F4F0EA] border-r-[3px] border-b-[3px] border-black w-[190px] min-w-[190px] md:shadow-[2px_0px_0px_0px_#000]"
                    />

                    {monthGroups.map((mg, idx) => (
                      <th
                        key={`${mg.monthName}-${mg.year}-${idx}`}
                        colSpan={mg.colSpan}
                        className="px-2 py-1.5 text-center font-black text-xs uppercase tracking-wider text-black border-r-[3px] border-b-2 border-black bg-[#CBD5E1]"
                      >
                        {mg.monthName} {mg.year}
                      </th>
                    ))}

                    <SortableTh
                      variant="light"
                      rowSpan={3}
                      columnKey="totalFilledHours"
                      label="Total jam"
                      align="right"
                      sort={tableSort}
                      onSort={handleSort}
                      className="border-l-[3px] border-r-2 border-b-[3px] border-black bg-[#F4F0EA] min-w-[108px]"
                    />
                    <SortableTh
                      variant="light"
                      rowSpan={3}
                      columnKey="completenessPct"
                      label="Kelengkapan"
                      align="right"
                      sort={tableSort}
                      onSort={handleSort}
                      className="border-b-[3px] border-black bg-[#F4F0EA] min-w-[120px]"
                    />
                  </tr>

                  {/* Tier 2: Minggu GIS */}
                  <tr className="border-b-2 border-black bg-[#FEF08A]">
                    {weekGroups.map((wg, idx) => (
                      <th
                        key={`${wg.gisWeekId}-${idx}`}
                        colSpan={wg.colSpan}
                        className="px-1.5 py-1 text-center font-black text-[11px] text-black border-r-[3px] border-b border-black uppercase tracking-tight bg-[#FEF08A]"
                        title={`Periode ${wg.startDate} sampai ${wg.endDate}`}
                      >
                        <span className="inline-block px-1.5 py-0.5 bg-white/80 rounded border border-black/50 text-[10px]">
                          {wg.weekShortName}
                        </span>
                      </th>
                    ))}
                  </tr>

                  {/* Tier 3: Tanggal */}
                  <tr className="border-b-[3px] border-black bg-white">
                    {dates.map((d) => {
                      const dateSortKey: CompletenessSortKey = `date:${d.date}`;
                      const isDateSorted = tableSort?.key === dateSortKey;
                      const dateAriaSort: "ascending" | "descending" | "none" =
                        isDateSorted
                          ? tableSort.dir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none";
                      const sortStateHint = isDateSorted
                        ? tableSort.dir === "asc"
                          ? ", saat ini urut terendah ke tertinggi"
                          : ", saat ini urut tertinggi ke terendah"
                        : "";

                      return (
                        <th
                          key={d.date}
                          scope="col"
                          aria-sort={dateAriaSort}
                          className={`p-0 text-center min-w-[46px] ${
                            d.isEndOfWeek
                              ? "border-r-[3px] border-black"
                              : "border-r border-black/30"
                          }`}
                          title={`${d.date} (${d.weekShortName}). Klik untuk mengurutkan.`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSort(dateSortKey)}
                            aria-label={`Urutkan menurut tanggal ${d.day} ${d.monthName} ${d.year}${sortStateHint}`}
                            className={`w-full min-h-[44px] px-1 py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-black text-black transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-[-2px] ${
                              isDateSorted
                                ? "bg-[#FFE600] hover:bg-[#FFF385]"
                                : d.isTodayWib
                                  ? "bg-[#FFF385] hover:bg-[#FFE600]"
                                  : "bg-white hover:bg-[#FEF08A]"
                            }`}
                          >
                            <span className="inline-flex items-center justify-center gap-0.5 leading-none">
                              <span className="font-mono tabular-nums">{d.day}</span>
                              {isDateSorted &&
                                (tableSort.dir === "asc" ? (
                                  <ArrowUp
                                    className="h-3 w-3 shrink-0 stroke-[2.5]"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ArrowDown
                                    className="h-3 w-3 shrink-0 stroke-[2.5]"
                                    aria-hidden="true"
                                  />
                                ))}
                            </span>
                            {d.isTodayWib && (
                              <span className="rounded border border-black bg-[#FFE600] px-1 py-0.5 text-[8px] font-black uppercase leading-none text-black">
                                Hari ini
                              </span>
                            )}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                {/* Table Body */}
                <tbody className="bg-white">
                  {visibleDevices.map((device) => {
                    const statusBadge = DEVICE_STATUS_BADGE[device.status];
                    return (
                      <tr
                        key={device.id}
                        className="border-b border-black/40 hover:bg-[#FFFDF5] transition"
                      >
                        {/* Company */}
                        <td className="md:sticky md:left-0 md:z-20 bg-white px-2.5 py-2 text-center font-black text-xs text-black border-r-[3px] border-black w-[104px] min-w-[104px] md:shadow-[2px_0px_0px_0px_#000]">
                          <span className="inline-block rounded border-2 border-black bg-[#FFE600] px-2 py-0.5 text-[11px] font-black uppercase text-black shadow-[1.5px_1.5px_0px_0px_#000]">
                            {device.companyCode}
                          </span>
                        </td>

                        {/* Estate / Block */}
                        <td className="md:sticky md:left-[104px] md:z-20 bg-white px-2.5 py-2 text-center text-xs text-black border-r-[3px] border-black w-[116px] min-w-[116px] md:shadow-[2px_0px_0px_0px_#000]">
                          <div className="font-black">{device.estate}</div>
                          <div className="text-[11px] font-bold text-slate-700">
                            Blok {device.block || "-"}
                          </div>
                        </td>

                        {/* Device */}
                        <td className="md:sticky md:left-[220px] md:z-20 bg-white px-3 py-2 text-left text-xs text-black border-r-[3px] border-black w-[190px] min-w-[190px] md:shadow-[2px_0px_0px_0px_#000]">
                          <div className="font-black text-black leading-snug break-words">
                            {device.deviceName}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1">
                            <span className="font-mono text-[10px] font-bold text-slate-700">
                              {device.deviceId}
                            </span>
                            {!device.active && (
                              <span className="rounded border border-black bg-[#FFD1D1] px-1 py-0.5 text-[9px] font-black uppercase text-black">
                                Nonaktif
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Daily Clickable Cells */}
                        {dates.map((d) => {
                          const filled = device.dailyCounts[d.date] ?? 0;
                          const cellStatus = classifyDayCompleteness(filled);
                          const pct = Math.round((filled / 24) * 100);
                          const displayValue =
                            displayMode === "hours" ? String(filled) : `${pct}%`;

                          return (
                            <td
                              key={d.date}
                              className={`p-0 align-middle ${
                                d.isEndOfWeek
                                  ? "border-r-[3px] border-black"
                                  : "border-r border-black/30"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailTarget({
                                    deviceId: device.id,
                                    date: d.date,
                                    deviceName: device.deviceName,
                                  })
                                }
                                aria-label={`${device.deviceName}, ${d.date}: ${filled} dari 24 jam terisi (${pct}%). Buka rincian per jam`}
                                title={`${device.deviceName} (${d.date}): ${filled}/24 jam (${pct}%)`}
                                className={`w-full min-h-[44px] md:min-h-[38px] px-1 py-1 font-mono text-[11px] font-black tabular-nums text-black transition ${STATUS_CELL_BG[cellStatus]} focus-visible:outline focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-[-2px]`}
                              >
                                {displayValue}
                              </button>
                            </td>
                          );
                        })}

                        {/* Total Hours */}
                        <td className="px-2.5 py-2 text-center font-mono text-xs font-black tabular-nums text-black border-l-[3px] border-r-2 border-black bg-[#FFFDF5]">
                          {formatAngkaId(device.totalFilledHours)} /{" "}
                          {formatAngkaId(device.expectedHours)}
                        </td>

                        {/* Completeness % */}
                        <td className="px-2.5 py-2 text-center bg-[#FFFDF5]">
                          <span
                            className={`inline-block rounded border-2 border-black px-2 py-0.5 font-mono text-xs font-black tabular-nums text-black ${statusBadge.bg}`}
                          >
                            {formatAngkaId(device.completenessPct, 1)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Footer Row: Rata-rata harian */}
                <tfoot className="bg-[#F4F0EA] border-t-[3px] border-black font-black text-black">
                  <tr>
                    <td
                      colSpan={3}
                      className="md:sticky md:left-0 md:z-20 bg-[#F4F0EA] px-3 py-2.5 text-left text-xs font-black uppercase text-black border-r-[3px] border-black md:shadow-[2px_0px_0px_0px_#000]"
                    >
                      Rata-rata harian ({formatAngkaId(visibleDevices.length)} perangkat)
                    </td>

                    {dates.map((d) => {
                      const metric = footerMetrics.perDay[d.date];
                      const pct = metric?.pct ?? 0;
                      const avgHours = metric?.avgHours ?? 0;
                      const text =
                        displayMode === "hours"
                          ? formatAngkaId(avgHours, 1)
                          : `${formatAngkaId(pct, 0)}%`;
                      return (
                        <td
                          key={d.date}
                          className={`px-1 py-2 text-center font-mono text-[11px] font-black tabular-nums text-black bg-[#F4F0EA] ${
                            d.isEndOfWeek
                              ? "border-r-[3px] border-black"
                              : "border-r border-black/30"
                          }`}
                          title={`${d.date}: ${formatAngkaId(metric?.filled ?? 0)} / ${formatAngkaId(metric?.expected ?? 0)} jam (${formatAngkaId(pct, 1)}%)`}
                        >
                          {text}
                        </td>
                      );
                    })}

                    <td className="px-2.5 py-2 text-center font-mono text-xs font-black tabular-nums text-black border-l-[3px] border-r-2 border-black bg-[#FFE600]">
                      {formatAngkaId(footerMetrics.totalFilled)} /{" "}
                      {formatAngkaId(footerMetrics.totalExpected)}
                    </td>
                    <td className="px-2.5 py-2 text-center font-mono text-xs font-black tabular-nums text-black bg-[#FFE600]">
                      {formatAngkaId(footerMetrics.overallPct, 1)}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </PanelCard>
      </div>

      {/* 24-hour detail modal */}
      <IotCompletenessDetailModal
        isOpen={Boolean(detailTarget)}
        deviceId={detailTarget?.deviceId ?? null}
        date={detailTarget?.date ?? null}
        fallbackTitle={detailTarget?.deviceName}
        onClose={() => setDetailTarget(null)}
      />

      {/* TMAT sync modal */}
      <TmatSyncModal
        isOpen={isSyncOpen}
        onClose={() => setIsSyncOpen(false)}
        onSuccess={() => fetchMatrix()}
      />
    </main>
  );
}
