"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, useId } from "react";
import { format, subDays } from "date-fns";
import {
  CloudRain,
  Calendar,
  Building2,
  MapPin,
  Radio,
  RefreshCw,
  TrendingUp,
  Droplets,
  CalendarDays,
  Clock,
  Layers,
  Search,
  ChevronLeft,
  ChevronRight,
  Filter,
  BarChart3,
  AlertTriangle,
  HelpCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import SyncModal from "./SyncModal";
import SearchableSelect from "./SearchableSelect";
import CompanyWeeklyMatrix from "./CompanyWeeklyMatrix";
import StationWeeklyMatrix from "./StationWeeklyMatrix";
import DailyRainfallMatrix from "./DailyRainfallMatrix";
import ExportCopyButtons from "./ExportCopyButtons";
import PageHeader from "./ui/PageHeader";
import PanelCard from "./ui/PanelCard";
import InlineAlert from "./ui/InlineAlert";
import {
  exportWeeklyGisExcel,
  buildWeeklyGisClipboardData,
} from "@/lib/excel-generators";
import { copyTableToClipboard } from "@/lib/export-utils";

type EstateItem = {
  id: string;
  estCode: string;
  estAlias: string | null;
  estComplete: string;
  wilayah: string | null;
  displayOrder: number;
};

type CompanyItem = {
  id: string;
  company_code: string;
  company_name: string;
  region: string | null;
  estate_count: number;
  station_count: number;
  estates: EstateItem[];
};

type StationCatalogItem = {
  id: string;
  stationId: string;
  companyCode: string | null;
  estCode: string | null;
  location: string | null;
  active: boolean;
};

type DailyRecord = {
  id: number;
  rainDate: string;
  companyCode: string;
  companyName: string;
  estCode: string;
  estAlias: string | null;
  estComplete: string;
  stationId: string;
  location: string | null;
  rainfallMm: number;
  sourceMtd: number | null;
  sourceEndingDate: string | null;
  rawDateKey: string | null;
};

type WeeklyRecord = {
  gisWeekId: number;
  year: number;
  month: number;
  week: number;
  weekName: string;
  formattedName: string;
  startDate: string;
  endDate: string;
  companyCode: string;
  companyName: string;
  estCode: string;
  estAlias: string | null;
  estComplete: string;
  stationId: string;
  location: string | null;
  rainfallMm: number;
  observedDays: number;
  rainyDays: number;
};

type SummaryKPI = {
  totalRainfall: number;
  averageDaily: number;
  rainyDays: number;
  totalRecords: number;
  stationCount: number;
  latestObservedDate: string | null;
  latestWeekName: string | null;
  latestWeekRainfall: number;
};

const numberFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

const VALID_TABS = ["daily", "weekly", "company-weekly", "station-weekly"] as const;
type DashboardTab = (typeof VALID_TABS)[number];

function isValidIsoDate(val: string | null): val is string {
  if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function deriveWeeksFromDates(start: string, end: string): 4 | 8 | 12 {
  const diffDays =
    Math.round(
      (new Date(`${end}T00:00:00Z`).getTime() -
        new Date(`${start}T00:00:00Z`).getTime()) /
        86400000
    ) + 1;
  if (diffDays > 65) return 12;
  if (diffDays > 35) return 8;
  return 4;
}

export default function Dashboard() {
  const startDateId = useId();
  const endDateId = useId();

  const todayStr = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const yesterdayDate = useMemo(() => subDays(new Date(), 1), []);
  const yesterdayStr = useMemo(() => format(yesterdayDate, "yyyy-MM-dd"), [yesterdayDate]);
  const defaultStartStr = useMemo(
    () => format(subDays(yesterdayDate, 29), "yyyy-MM-dd"),
    [yesterdayDate]
  );

  // Filter States (Default: 30 hari kebelakang sampai kemarin T-1)
  const [startDate, setStartDate] = useState(defaultStartStr);
  const [endDate, setEndDate] = useState(yesterdayStr);
  const [selectedCompany, setSelectedCompany] = useState<string>("ALL");
  const [selectedEstate, setSelectedEstate] = useState<string>("ALL");
  const [selectedStation, setSelectedStation] = useState<string>("ALL");
  const [weeklySpan, setWeeklySpan] = useState<4 | 8 | 12>(4);

  // Tab State
  const [activeTab, setActiveTab] = useState<DashboardTab>("daily");

  const isUrlReadyRef = useRef(false);

  // Hydrate filters and tab from URL query params on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);

    const rawTab = params.get("tab");
    if (rawTab && (VALID_TABS as readonly string[]).includes(rawTab)) {
      setActiveTab(rawTab as DashboardTab);
    }

    const rawStart = params.get("startDate");
    const rawEnd = params.get("endDate");
    const validStart = isValidIsoDate(rawStart) && rawStart >= "2025-01-01" && rawStart <= todayStr ? rawStart : null;
    const validEnd = isValidIsoDate(rawEnd) && rawEnd >= "2025-01-01" && rawEnd <= todayStr ? rawEnd : null;

    if (validStart && validEnd) {
      if (validStart <= validEnd) {
        setStartDate(validStart);
        setEndDate(validEnd);
      }
    } else if (validStart && validStart <= yesterdayStr) {
      setStartDate(validStart);
    } else if (validEnd && validEnd >= defaultStartStr) {
      setEndDate(validEnd);
    }

    const rawCompany = params.get("company")?.trim();
    if (rawCompany && rawCompany !== "ALL") {
      setSelectedCompany(rawCompany);
    }

    const rawEstate = params.get("estate")?.trim();
    if (rawEstate && rawEstate !== "ALL") {
      setSelectedEstate(rawEstate);
    }

    const rawStation = params.get("station")?.trim();
    if (rawStation && rawStation !== "ALL") {
      setSelectedStation(rawStation);
    }

    const rawWeeks = params.get("weeks");
    if (rawWeeks === "4" || rawWeeks === "8" || rawWeeks === "12") {
      setWeeklySpan(Number(rawWeeks) as 4 | 8 | 12);
    } else if (validStart && validEnd && validStart <= validEnd) {
      setWeeklySpan(deriveWeeksFromDates(validStart, validEnd));
    }

    return () => {
      isUrlReadyRef.current = false;
    };
  }, [defaultStartStr, todayStr, yesterdayStr]);

  // Sync filters and tab back to URL without page reload
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isUrlReadyRef.current) {
      isUrlReadyRef.current = true;
      return;
    }

    const params = new URLSearchParams(window.location.search);
    params.set("tab", activeTab);
    params.set("startDate", startDate);
    params.set("endDate", endDate);
    params.set("weeks", String(weeklySpan));

    if (selectedCompany !== "ALL") {
      params.set("company", selectedCompany);
    } else {
      params.delete("company");
    }

    if (selectedEstate !== "ALL") {
      params.set("estate", selectedEstate);
    } else {
      params.delete("estate");
    }

    if (selectedStation !== "ALL") {
      params.set("station", selectedStation);
    } else {
      params.delete("station");
    }

    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }, [activeTab, startDate, endDate, selectedCompany, selectedEstate, selectedStation, weeklySpan]);

  // Modal State
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  // Data States
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [stationsCatalog, setStationsCatalog] = useState<StationCatalogItem[]>([]);
  const [syncVersion, setSyncVersion] = useState(0);
  const [dailyData, setDailyData] = useState<DailyRecord[]>([]);
  const [weeklyData, setWeeklyData] = useState<WeeklyRecord[]>([]);
  const [summary, setSummary] = useState<SummaryKPI>({
    totalRainfall: 0,
    averageDaily: 0,
    rainyDays: 0,
    totalRecords: 0,
    stationCount: 0,
    latestObservedDate: null,
    latestWeekName: null,
    latestWeekRainfall: 0,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Check if yesterday's observation is missing in database (only when range reaches yesterday or later)
  const isYesterdayDataMissing = useMemo(() => {
    if (isLoading || fetchError) return false;
    if (endDate < yesterdayStr) return false;
    if (!summary.latestObservedDate) return true;
    return summary.latestObservedDate < yesterdayStr;
  }, [isLoading, fetchError, endDate, summary.latestObservedDate, yesterdayStr]);
  const [tableSearch, setTableSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showObservedHelp, setShowObservedHelp] = useState(false);
  const observedHelpId = useId();
  const pageSize = 15;

  // Fetch Companies and Station Catalog once on mount
  useEffect(() => {
    async function loadReferenceCatalog() {
      try {
        const [compRes, stnRes] = await Promise.all([
          fetch("/api/companies"),
          fetch("/api/stations"),
        ]);
        const [compJson, stnJson] = await Promise.all([
          compRes.json().catch(() => ({})),
          stnRes.json().catch(() => ({})),
        ]);
        if (compJson?.data) {
          setCompanies(compJson.data);
        }
        if (stnJson?.data) {
          setStationsCatalog(stnJson.data);
        }
      } catch (err) {
        console.error("Failed to load companies/stations:", err);
      }
    }
    loadReferenceCatalog();
  }, []);

  // Filtered estates for current company selection (sorted by displayOrder)
  const availableEstates = useMemo(() => {
    let list: EstateItem[] = [];
    if (selectedCompany === "ALL") {
      list = companies.flatMap((c) => c.estates || []);
    } else {
      const comp = companies.find((c) => c.company_code === selectedCompany);
      list = comp?.estates || [];
    }
    return [...list].sort(
      (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0) || a.estComplete.localeCompare(b.estComplete)
    );
  }, [companies, selectedCompany]);

  const companyOptions = useMemo(() => {
    return [...companies]
      .sort((a, b) => a.company_code.localeCompare(b.company_code))
      .map((c) => ({
        value: c.company_code,
        label: c.company_code,
        subLabel: c.company_name || undefined,
      }));
  }, [companies]);

  const estateOptions = useMemo(() => {
    const seen = new Map<string, EstateItem>();
    for (const est of availableEstates) {
      if (!est.estCode) continue;
      if (!seen.has(est.estCode)) {
        seen.set(est.estCode, est);
      }
    }
    return Array.from(seen.values()).map((est) => ({
      value: est.estCode,
      label: est.estAlias || est.estComplete || est.estCode,
      subLabel: est.estComplete && est.estAlias && est.estComplete !== est.estAlias ? est.estComplete : undefined,
      badge: est.estCode,
    }));
  }, [availableEstates]);

  // Available stations from unfiltered station catalog (filtered only by company & estate, never by selectedStation)
  const stationOptions = useMemo(() => {
    if (stationsCatalog.length > 0) {
      const seen = new Map<string, StationCatalogItem>();
      for (const st of stationsCatalog) {
        if (!st.stationId) continue;
        if (selectedCompany !== "ALL" && st.companyCode !== selectedCompany) continue;
        if (selectedEstate !== "ALL" && st.estCode !== selectedEstate) continue;
        if (!seen.has(st.stationId)) {
          seen.set(st.stationId, st);
        }
      }
      return Array.from(seen.values())
        .sort((a, b) => a.stationId.localeCompare(b.stationId))
        .map((st) => ({
          value: st.stationId,
          label: st.stationId,
          subLabel: st.location || undefined,
          badge: st.estCode || st.companyCode || undefined,
        }));
    }

    const set = new Set<string>();
    dailyData.forEach((d) => {
      if (d.stationId) set.add(d.stationId);
    });
    return Array.from(set)
      .sort()
      .map((st) => ({
        value: st,
        label: st,
      }));
  }, [stationsCatalog, selectedCompany, selectedEstate, dailyData]);

  // Load KPI Summary, Daily Data, and Weekly Data
  const fetchData = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) {
      setIsLoading(true);
    }
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (selectedCompany !== "ALL") params.set("companyCode", selectedCompany);
      if (selectedEstate !== "ALL") params.set("estCode", selectedEstate);
      if (selectedStation !== "ALL") params.set("stationId", selectedStation);

      const [sumRes, dailyRes, weeklyRes] = await Promise.all([
        fetch(`/api/rainfall/summary?${params.toString()}`),
        fetch(`/api/rainfall/daily?${params.toString()}&limit=5000`),
        fetch(`/api/rainfall/weekly?${params.toString()}&limit=1000`),
      ]);

      if (!sumRes.ok || !dailyRes.ok || !weeklyRes.ok) {
        const failedRes = !sumRes.ok ? sumRes : !dailyRes.ok ? dailyRes : weeklyRes;
        const errJson = await failedRes.json().catch(() => null);
        throw new Error(
          errJson?.error || `Server belum bisa mengirim data (kode ${failedRes.status}). Coba lagi sebentar lagi.`
        );
      }

      const [sumJson, dailyJson, weeklyJson] = await Promise.all([
        sumRes.json(),
        dailyRes.json(),
        weeklyRes.json(),
      ]);

      if (sumJson?.error) throw new Error(sumJson.error);
      if (dailyJson?.error) throw new Error(dailyJson.error);
      if (weeklyJson?.error) throw new Error(weeklyJson.error);

      if (sumJson) {
        setSummary(sumJson);
      }
      if (dailyJson && dailyJson.data) {
        setDailyData(dailyJson.data);
      }
      if (weeklyJson && weeklyJson.data) {
        setWeeklyData(weeklyJson.data);
      }
    } catch (err: unknown) {
      console.error("Error loading dashboard data:", err);
      const msg = err instanceof Error ? err.message : String(err);
      setFetchError(`Data curah hujan belum bisa dimuat (${msg}). Ini bukan kesalahanmu. Coba lagi sebentar lagi.`);
    } finally {
      if (!silent) {
        setIsLoading(false);
        setCurrentPage(1);
      }
    }
  }, [startDate, endDate, selectedCompany, selectedEstate, selectedStation]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Listen to background sync completion for silent/clean refresh
  useEffect(() => {
    const handleSyncComplete = (e: Event) => {
      const detail = (e as CustomEvent<{ type?: string }>).detail;
      if (detail?.type && detail.type !== "rainfall") return;
      fetchData({ silent: true });
      setSyncVersion((v) => v + 1);
    };

    window.addEventListener("iot:sync-complete", handleSyncComplete);
    return () => {
      window.removeEventListener("iot:sync-complete", handleSyncComplete);
    };
  }, [fetchData]);

  // Chart Data Preparation: Daily aggregate per date
  const dailyChartData = useMemo(() => {
    const map = new Map<string, { rainDate: string; totalMm: number; count: number }>();
    for (const d of dailyData) {
      const current = map.get(d.rainDate) || {
        rainDate: d.rainDate,
        totalMm: 0,
        count: 0,
      };
      current.totalMm += d.rainfallMm;
      current.count += 1;
      map.set(d.rainDate, current);
    }

    return Array.from(map.values())
      .sort((a, b) => a.rainDate.localeCompare(b.rainDate))
      .map((item) => ({
        date: item.rainDate,
        totalMm: Number(item.totalMm.toFixed(2)),
        avgMm: Number((item.totalMm / (item.count || 1)).toFixed(2)),
      }));
  }, [dailyData]);

  // Chart Data Preparation: Weekly aggregate per formatted week
  const weeklyChartData = useMemo(() => {
    const map = new Map<
      number,
      {
        gisWeekId: number;
        formattedName: string;
        startDate: string;
        rainfallMm: number;
      }
    >();

    for (const w of weeklyData) {
      const cur = map.get(w.gisWeekId) || {
        gisWeekId: w.gisWeekId,
        formattedName: w.formattedName,
        startDate: w.startDate,
        rainfallMm: 0,
      };
      cur.rainfallMm += w.rainfallMm;
      map.set(w.gisWeekId, cur);
    }

    return Array.from(map.values())
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((item) => ({
        weekName: item.formattedName,
        startDate: item.startDate,
        rainfallMm: Number(item.rainfallMm.toFixed(2)),
      }));
  }, [weeklyData]);

  // Filtered Table Data
  const filteredDailyTable = useMemo(() => {
    if (!tableSearch) return dailyData;
    const q = tableSearch.toLowerCase();
    return dailyData.filter(
      (d) =>
        d.rainDate.includes(q) ||
        d.companyCode.toLowerCase().includes(q) ||
        d.estCode.toLowerCase().includes(q) ||
        d.estComplete.toLowerCase().includes(q) ||
        d.stationId.toLowerCase().includes(q) ||
        (d.location && d.location.toLowerCase().includes(q))
    );
  }, [dailyData, tableSearch]);

  const filteredWeeklyTable = useMemo(() => {
    if (!tableSearch) return weeklyData;
    const q = tableSearch.toLowerCase();
    return weeklyData.filter(
      (w) =>
        w.formattedName.toLowerCase().includes(q) ||
        w.companyCode.toLowerCase().includes(q) ||
        w.estCode.toLowerCase().includes(q) ||
        w.estComplete.toLowerCase().includes(q) ||
        w.stationId.toLowerCase().includes(q)
    );
  }, [weeklyData, tableSearch]);

  const totalTableItems =
    activeTab === "daily" ? filteredDailyTable.length : filteredWeeklyTable.length;
  const totalPages = Math.max(1, Math.ceil(totalTableItems / pageSize));
  const paginatedDaily = useMemo(
    () =>
      filteredDailyTable.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize
      ),
    [filteredDailyTable, currentPage]
  );
  const paginatedWeekly = useMemo(
    () =>
      filteredWeeklyTable.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize
      ),
    [filteredWeeklyTable, currentPage]
  );

  return (
    <div className="min-h-screen pb-16 text-black">
      {/* Neobrutalism Top Navbar */}
      <PageHeader
        title="Data curah hujan"
        subtitle="Pemantauan curah hujan harian dan mingguan"
        icon={<CloudRain className="h-6 w-6 stroke-[2.5]" />}
        iconBg="#FFE600"
        actions={
          <button
            type="button"
            onClick={() => fetchData()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border-2 border-black px-3.5 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none transition disabled:opacity-50"
            title="Segarkan data saat ini"
          >
            <RefreshCw className={`h-3.5 w-3.5 stroke-[2.5] ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>
        }
      />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Warning Banner: Data Kemarin Belum Terupdate */}
        {isYesterdayDataMissing && (
          <div className="rounded-xl bg-[#FFF385] p-4 sm:p-5 border-[3px] border-black shadow-[6px_6px_0px_0px_#000] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black text-[#FFE600] border-2 border-black">
                <AlertTriangle className="h-6 w-6 stroke-[2.5]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-[#DC2626] text-white border border-black text-[10px] font-black uppercase px-2 py-0.5 rounded">
                    Data belum diperbarui
                  </span>
                  <span className="text-[11px] font-black text-black uppercase">
                    Tanggal data: {format(yesterdayDate, "dd-MM-yyyy")}
                  </span>
                </div>
                <h3 className="text-sm font-black uppercase text-black tracking-tight mt-1">
                  Data curah hujan kemarin ({format(yesterdayDate, "dd MMMM yyyy")}) belum tersedia
                </h3>
                <p className="text-xs font-bold text-slate-800 mt-0.5">
                  Pengamatan 24 jam (07:00 kemarin sampai 07:00 hari ini) belum tercatat. Data terakhir di sistem bertanggal{" "}
                  <strong>{summary.latestObservedDate || "belum ada"}</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setIsSyncModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-black bg-[#00E599] text-black text-xs font-black uppercase shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
              >
                <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                Sinkronkan sekarang
              </button>
            </div>
          </div>
        )}

        {(activeTab === "daily" || activeTab === "weekly") && (
          <>
            {/* Neobrutalism Filter Box */}
            <section className="rounded-xl bg-[#FFFDF5] p-5 border-[3px] border-black shadow-[6px_6px_0px_0px_#000] space-y-4">
              <div className="flex items-center justify-between border-b border-black pb-3">
                <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-black bg-[#FFE600] border border-black px-2.5 py-1 rounded-md">
                  <Filter className="h-3.5 w-3.5 stroke-[2.5]" />
                  Filter data
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setStartDate(defaultStartStr);
                      setEndDate(yesterdayStr);
                      setSelectedCompany("ALL");
                      setSelectedEstate("ALL");
                      setSelectedStation("ALL");
                      setWeeklySpan(4);
                    }}
                    className="text-xs font-black uppercase px-2.5 py-1 rounded-md border border-black bg-white hover:bg-[#FFD1D1] transition"
                  >
                    Atur ulang filter
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* Start Date */}
                <div>
                  <label
                    htmlFor={startDateId}
                    className="block text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Tanggal mulai
                  </label>
                  <input
                    id={startDateId}
                    type="date"
                    value={startDate}
                    min="2025-01-01"
                    max={endDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setStartDate(nextStart);
                      if (nextStart && endDate && nextStart <= endDate) {
                        setWeeklySpan(deriveWeeksFromDates(nextStart, endDate));
                      }
                    }}
                    className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385]"
                  />
                </div>

                {/* End Date */}
                <div>
                  <label
                    htmlFor={endDateId}
                    className="block text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Tanggal akhir
                  </label>
                  <input
                    id={endDateId}
                    type="date"
                    value={endDate}
                    min={startDate}
                    max={todayStr}
                    onChange={(e) => {
                      const nextEnd = e.target.value;
                      setEndDate(nextEnd);
                      if (startDate && nextEnd && startDate <= nextEnd) {
                        setWeeklySpan(deriveWeeksFromDates(startDate, nextEnd));
                      }
                    }}
                    className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385]"
                  />
                </div>

                {/* Company Searchable Dropdown */}
                <SearchableSelect
                  label="Perusahaan"
                  icon={Building2}
                  value={selectedCompany}
                  options={companyOptions}
                  allOptionLabel="Semua perusahaan"
                  placeholder="Cari perusahaan..."
                  onChange={(val) => {
                    setSelectedCompany(val);
                    setSelectedEstate("ALL");
                    setSelectedStation("ALL");
                  }}
                />

                {/* Estate Searchable Dropdown */}
                <SearchableSelect
                  label="Estate"
                  icon={MapPin}
                  value={selectedEstate}
                  options={estateOptions}
                  allOptionLabel="Semua estate"
                  placeholder="Cari estate..."
                  onChange={(val) => {
                    setSelectedEstate(val);
                    setSelectedStation("ALL");
                  }}
                />

                {/* Station Searchable Dropdown */}
                <SearchableSelect
                  label="Ombrometer"
                  icon={Radio}
                  value={selectedStation}
                  options={stationOptions}
                  allOptionLabel="Semua ombrometer"
                  placeholder="Cari ombrometer..."
                  onChange={(val) => setSelectedStation(val)}
                />
              </div>
            </section>

            {fetchError ? (
              <InlineAlert
                variant="error"
                title="Data belum bisa dimuat"
                message={fetchError}
                action={{ label: "Coba lagi", onClick: fetchData }}
              />
            ) : (
              /* 5 Bold Neobrutalist KPI Cards */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {/* Card 1: Total Curah Hujan (Blue) */}
                <div className="rounded-xl bg-[#93C5FD] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase text-black tracking-wider">
                      Total curah hujan
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#93C5FD] border-2 border-black">
                      <Droplets className="h-4 w-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-black tracking-tight">
                      {numberFormatter.format(summary.totalRainfall)}
                      <span className="text-xs font-black ml-1 uppercase">mm</span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-800 mt-1">Akumulasi yang teramati</p>
                  </div>
                </div>

                {/* Card 2: Rata-Rata Harian (Green) */}
                <div className="rounded-xl bg-[#86EFAC] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase text-black tracking-wider">
                      Rata-rata harian
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#86EFAC] border-2 border-black">
                      <TrendingUp className="h-4 w-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-black tracking-tight">
                      {numberFormatter.format(summary.averageDaily)}
                      <span className="text-xs font-black ml-1 uppercase">mm</span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-800 mt-1">Rata-rata hujan per hari</p>
                  </div>
                </div>

                {/* Card 3: Hari Hujan (Pink) */}
                <div className="rounded-xl bg-[#FBCFE8] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase text-black tracking-wider">
                      Hari hujan
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FBCFE8] border-2 border-black">
                      <CalendarDays className="h-4 w-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-black tracking-tight">
                      {summary.rainyDays.toLocaleString("id-ID")}
                      <span className="text-xs font-bold text-slate-800 ml-1">
                        / {summary.totalRecords.toLocaleString("id-ID")}
                      </span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-800 mt-1">Hari dengan hujan di atas 0 mm</p>
                  </div>
                </div>

                {/* Card 4: Stasiun Aktif (Orange) */}
                <div className="rounded-xl bg-[#FED7AA] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase text-black tracking-wider">
                      Stasiun terhubung
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FED7AA] border-2 border-black">
                      <Radio className="h-4 w-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-black tracking-tight">
                      {summary.stationCount.toLocaleString("id-ID")}
                      <span className="text-xs font-black ml-1 uppercase">stasiun</span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-800 mt-1">Ombrometer aktif</p>
                  </div>
                </div>

                {/* Card 5: Data Terakhir (Purple) */}
                <div className="rounded-xl bg-[#E9D5FF] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase text-black tracking-wider">
                      Data terakhir
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#E9D5FF] border-2 border-black">
                      <Clock className="h-4 w-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-lg font-black text-black tracking-tight truncate">
                      {summary.latestObservedDate || "Belum ada"}
                    </div>
                    {summary.latestWeekName && (
                      <div className="text-[10px] font-black text-black mt-1 bg-white/80 px-1.5 py-0.5 rounded border border-black inline-block">
                        {summary.latestWeekName} ({numberFormatter.format(summary.latestWeekRainfall)} mm)
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Tab Selection Segments */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Tampilan data curah hujan"
            className="inline-flex p-1.5 rounded-xl border-[3px] border-black bg-white shadow-[4px_4px_0px_0px_#000] flex-wrap gap-1 sm:gap-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "daily"}
              onClick={() => {
                setActiveTab("daily");
                setCurrentPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black uppercase transition ${
                activeTab === "daily"
                  ? "bg-[#FFE600] border-2 border-black text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-transparent text-black hover:bg-slate-100"
              }`}
            >
              <Calendar className="h-4 w-4" />
              Catatan harian
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "weekly"}
              onClick={() => {
                setActiveTab("weekly");
                setCurrentPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black uppercase transition ${
                activeTab === "weekly"
                  ? "bg-[#FFE600] border-2 border-black text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-transparent text-black hover:bg-slate-100"
              }`}
            >
              <Layers className="h-4 w-4" />
              Mingguan GIS
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "company-weekly"}
              onClick={() => {
                setActiveTab("company-weekly");
                setCurrentPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black uppercase transition ${
                activeTab === "company-weekly"
                  ? "bg-[#FFE600] border-2 border-black text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-transparent text-black hover:bg-slate-100"
              }`}
            >
              <Building2 className="h-4 w-4" />
              Mingguan perusahaan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "station-weekly"}
              onClick={() => {
                setActiveTab("station-weekly");
                setCurrentPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black uppercase transition ${
                activeTab === "station-weekly"
                  ? "bg-[#FFE600] border-2 border-black text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-transparent text-black hover:bg-slate-100"
              }`}
            >
              <Radio className="h-4 w-4" />
              Mingguan stasiun
            </button>
          </div>

          {activeTab !== "company-weekly" && activeTab !== "station-weekly" && !fetchError && (
            <div className="text-xs font-black uppercase bg-white border-2 border-black px-3 py-1.5 rounded-lg shadow-[3px_3px_0px_0px_#000]">
              {isLoading
                ? "Memuat data..."
                : `Total: ${totalTableItems.toLocaleString("id-ID")} data`}
            </div>
          )}
        </div>

        {activeTab === "company-weekly" ? (
          <CompanyWeeklyMatrix
            company={selectedCompany}
            estate={selectedEstate}
            weeks={weeklySpan}
            onCompanyChange={(val) => {
              setSelectedCompany(val);
              setSelectedEstate("ALL");
              setSelectedStation("ALL");
            }}
            onWeeksChange={setWeeklySpan}
            refreshKey={syncVersion}
          />
        ) : activeTab === "station-weekly" ? (
          <StationWeeklyMatrix
            companies={companies}
            company={selectedCompany}
            estate={selectedEstate}
            weeks={weeklySpan}
            onCompanyChange={(val) => {
              setSelectedCompany(val);
              setSelectedEstate("ALL");
              setSelectedStation("ALL");
            }}
            onEstateChange={(val) => {
              setSelectedEstate(val);
              setSelectedStation("ALL");
            }}
            onWeeksChange={setWeeklySpan}
            refreshKey={syncVersion}
          />
        ) : (
          <>
            {/* Neobrutalism Chart Box */}
            {!fetchError && (
            <PanelCard
              title={
                activeTab === "daily"
                  ? "Grafik curah hujan harian (mm)"
                  : "Grafik curah hujan mingguan GIS (mm)"
              }
              subtitle={
                activeTab === "daily"
                  ? "Perubahan curah hujan setiap hari pengamatan"
                  : "Perbandingan total curah hujan tiap minggu di perkebunan"
              }
              icon={<BarChart3 className="h-4 w-4" />}
              actions={
                <span className="hidden sm:inline-block text-[10px] font-black uppercase bg-[#00E599] border border-black px-2 py-1 rounded">
                  Data curah hujan
                </span>
              }
            >
              <div className="h-80 w-full pt-2">
                {isLoading ? (
                  <div className="h-full w-full flex items-center justify-center text-xs font-black uppercase">
                    <RefreshCw className="h-6 w-6 animate-spin motion-reduce:animate-none text-black mb-2 mr-2" />
                    Memuat grafik...
                  </div>
                ) : activeTab === "daily" ? (
                  dailyChartData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs font-black text-slate-600 uppercase">
                      Belum ada data untuk rentang tanggal ini. Coba pilih tanggal lain.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dailyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#000" strokeOpacity={0.15} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11, fill: "#000", fontWeight: 700 }}
                          axisLine={{ stroke: "#000", strokeWidth: 2 }}
                          tickLine={{ stroke: "#000", strokeWidth: 2 }}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#000", fontWeight: 700 }}
                          axisLine={{ stroke: "#000", strokeWidth: 2 }}
                          tickLine={{ stroke: "#000", strokeWidth: 2 }}
                        />
                        <Tooltip
                          formatter={(val: number) => [`${numberFormatter.format(val)} mm`, "Curah hujan"]}
                          labelFormatter={(label) => `Tanggal: ${label}`}
                          contentStyle={{
                            borderRadius: "8px",
                            border: "2px solid #000",
                            boxShadow: "3px 3px 0px 0px #000",
                            backgroundColor: "#FFE600",
                            fontWeight: 900,
                            fontSize: "12px",
                            color: "#000",
                          }}
                        />
                        <Bar
                          dataKey="totalMm"
                          fill="#3B82F6"
                          stroke="#000"
                          strokeWidth={2}
                          name="Curah hujan (mm)"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )
                ) : weeklyChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs font-black text-slate-600 uppercase">
                    Belum ada data mingguan pada rentang ini. Coba ubah filter.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#000" strokeOpacity={0.15} />
                      <XAxis
                        dataKey="weekName"
                        tick={{ fontSize: 11, fill: "#000", fontWeight: 700 }}
                        axisLine={{ stroke: "#000", strokeWidth: 2 }}
                        tickLine={{ stroke: "#000", strokeWidth: 2 }}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#000", fontWeight: 700 }}
                        axisLine={{ stroke: "#000", strokeWidth: 2 }}
                        tickLine={{ stroke: "#000", strokeWidth: 2 }}
                      />
                      <Tooltip
                        formatter={(val: number) => [`${numberFormatter.format(val)} mm`, "Total mingguan"]}
                        labelFormatter={(label) => `Minggu: ${label}`}
                        contentStyle={{
                          borderRadius: "8px",
                          border: "2px solid #000",
                          boxShadow: "3px 3px 0px 0px #000",
                          backgroundColor: "#FFE600",
                          fontWeight: 900,
                          fontSize: "12px",
                          color: "#000",
                        }}
                      />
                      <Bar
                        dataKey="rainfallMm"
                        fill="#00E599"
                        stroke="#000"
                        strokeWidth={2}
                        name="Curah hujan mingguan (mm)"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </PanelCard>
            )}

            {/* Data Table Section */}
            {activeTab === "daily" ? (
              <DailyRainfallMatrix
                startDate={startDate}
                endDate={endDate}
                selectedCompany={selectedCompany}
                selectedEstate={selectedEstate}
                selectedStation={selectedStation}
                refreshKey={syncVersion}
              />
            ) : !fetchError ? (
              <PanelCard
                title="Tabel mingguan GIS Week"
                subtitle="Hari teramati adalah jumlah hari yang punya catatan sensor dalam satu minggu GIS."
                icon={<Layers className="h-4 w-4" />}
                headerBg="#F4F0EA"
                noPadding
                actions={
                  <div className="flex items-center gap-3 flex-wrap">
                    <ExportCopyButtons
                      onExportExcel={() => exportWeeklyGisExcel(filteredWeeklyTable, startDate, endDate)}
                      onCopyTable={async () => {
                        const { html, tsv } = buildWeeklyGisClipboardData(filteredWeeklyTable);
                        return await copyTableToClipboard(html, tsv);
                      }}
                      disabled={filteredWeeklyTable.length === 0}
                    />

                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-black" />
                      <input
                        type="text"
                        aria-label="Cari stasiun, estate, atau kode"
                        placeholder="Cari stasiun, estate, kode..."
                        value={tableSearch}
                        onChange={(e) => {
                          setTableSearch(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="w-full rounded-lg border-2 border-black pl-8 pr-3 py-1.5 text-xs font-bold text-black placeholder-slate-600 bg-white shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
                      />
                    </div>
                  </div>
                }
              >
                {showObservedHelp && (
                  <div
                    id={observedHelpId}
                    className="mx-4 mt-3 mb-2 rounded-lg border-2 border-black bg-[#FFF385] px-3 py-2 text-[11px] font-bold text-black shadow-[2px_2px_0px_0px_#000]"
                  >
                    <strong>Hari teramati:</strong> jumlah hari dalam minggu GIS yang punya data sensor curah hujan tersimpan (paling banyak tujuh hari).
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FFE600] border-b-2 border-black text-black font-black uppercase">
                        <th className="py-3 px-4 border-r border-black/20">Minggu GIS</th>
                        <th className="py-3 px-4 border-r border-black/20">Periode</th>
                        <th className="py-3 px-4 border-r border-black/20">Perusahaan</th>
                        <th className="py-3 px-4 border-r border-black/20">Estate</th>
                        <th className="py-3 px-4 border-r border-black/20">ID stasiun</th>
                        <th className="py-3 px-4 text-right border-r border-black/20">Total curah hujan</th>
                        <th
                          className="py-3 px-4 text-center border-r border-black/20"
                          title="Jumlah hari dengan catatan curah hujan pada minggu GIS ini (paling banyak tujuh hari)"
                        >
                          <span className="inline-flex items-center justify-center gap-1">
                            <span>Hari teramati</span>
                            <button
                              type="button"
                              onClick={() => setShowObservedHelp((prev) => !prev)}
                              aria-expanded={showObservedHelp}
                              aria-controls={observedHelpId}
                              aria-label="Keterangan hari teramati: jumlah hari dengan catatan sensor dalam satu minggu GIS"
                              title="Tampilkan keterangan kolom hari teramati"
                              className="inline-flex items-center justify-center rounded border border-black bg-white/80 p-0.5 text-black hover:bg-white transition"
                            >
                              <HelpCircle className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </span>
                        </th>
                        <th className="py-3 px-4 text-center">Hari hujan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10 text-black font-medium">
                      {paginatedWeekly.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-600 font-bold uppercase text-xs">
                            Belum ada data mingguan yang cocok. Coba ubah kata pencarian atau filter.
                          </td>
                        </tr>
                      ) : (
                        paginatedWeekly.map((row) => (
                          <tr key={`${row.gisWeekId}-${row.stationId}`} className="hover:bg-[#FFFDEB] transition">
                            <td className="py-3 px-4 font-black border-r border-black/10">
                              <span className="bg-[#E9D5FF] border border-black px-2 py-0.5 rounded">
                                {row.formattedName}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] font-bold border-r border-black/10">
                              {row.startDate} sampai {row.endDate}
                            </td>
                            <td className="py-3 px-4 font-black border-r border-black/10">
                              {row.companyCode}
                            </td>
                            <td className="py-3 px-4 border-r border-black/10">
                              <span className="font-black">{row.estCode}</span>
                              <span className="block text-[11px] text-slate-600 font-bold">
                                {row.estComplete}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono font-bold border-r border-black/10">
                              {row.stationId}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black border-r border-black/10">
                              <span
                                className={
                                  row.rainfallMm > 0
                                    ? "bg-[#00E599] border border-black px-2 py-0.5 rounded"
                                    : "text-slate-600"
                                }
                              >
                                {numberFormatter.format(row.rainfallMm)} mm
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-bold border-r border-black/10">
                              {row.observedDays} hari
                            </td>
                            <td className="py-3 px-4 text-center font-black">
                              <span className="bg-[#FBCFE8] border border-black px-2 py-0.5 rounded">
                                {row.rainyDays} hari
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Neobrutalism Pagination */}
                <div className="flex items-center justify-between p-4 border-t-2 border-black bg-[#F4F0EA] text-xs font-black uppercase">
                  <div>
                    Halaman {currentPage} dari {totalPages} ({totalTableItems.toLocaleString("id-ID")} total baris)
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Halaman sebelumnya"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="flex items-center justify-center h-8 w-8 rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] disabled:opacity-40 disabled:hover:bg-white shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="h-4 w-4 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      aria-label="Halaman berikutnya"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="flex items-center justify-center h-8 w-8 rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] disabled:opacity-40 disabled:hover:bg-white shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="h-4 w-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </PanelCard>
            ) : null}
          </>
        )}
      </main>

      {/* Sync Modal */}
      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onSuccess={() => {}}
        companies={companies}
      />
    </div>
  );
}
