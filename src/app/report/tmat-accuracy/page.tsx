"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  LineChart as LineChartIcon,
  RefreshCw,
  Search,
  AlertTriangle,
  Radio,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/ui/PageHeader";
import { PanelCard } from "@/components/ui/PanelCard";
import { InlineAlert } from "@/components/ui/InlineAlert";
import TmatAccuracySyncModal from "@/components/TmatAccuracySyncModal";
import TmatAccuracyStationChart from "@/components/TmatAccuracyStationChart";
import {
  CoverageRecap,
  DEFAULT_COVERAGES,
  ManualDetailRow,
  RainDetailRow,
  StationBundle,
  StationSummary,
  TmatAccuracyKpi,
  WeeklyTrendPoint,
  formatAngkaId,
  formatWaktuTabelId,
  getDefault30DayRangeWib,
  getWibDateString,
  wibDayStartUtc,
} from "@/lib/tmat-accuracy-engine";
import { exportTmatAccuracyExcel } from "@/lib/tmat-accuracy-excel";
import { exportTmatAccuracyPdf } from "@/lib/tmat-accuracy-pdf";

interface ReportApiResponse {
  meta: {
    coverage: string;
    startDate: string;
    endDate: string;
    rainEstateOnly: boolean;
    periodeId: string;
    generatedAt: string;
  };
  kpi: TmatAccuracyKpi;
  stationSummaries: StationSummary[];
  manualDetails: ManualDetailRow[];
  rainDetails: RainDetailRow[];
  coverageRecaps: CoverageRecap[];
  weeklyTrend: WeeklyTrendPoint[];
  anomalousIds: string[];
  availableCoverages: string[];
  lastSync: {
    id: string;
    status: string;
    coverageFilter: string;
    requestedStartDate: string;
    requestedEndDate: string;
    startedAt: string;
    finishedAt: string | null;
    iotRows: number;
    manualRows: number;
    rainRows: number;
  } | null;
  credentialsConfigured: boolean;
}

type ActiveTab = "summary" | "manual" | "rain" | "recap";
type DatePreset = "30D" | "60D" | "90D" | "CUSTOM";
type StatusFilter =
  | "ALL"
  | "ANOMALY"
  | "CALIBRATION"
  | "RAIN"
  | "PASS"
  | "INCOMPLETE";

function getStatusBadgeClass(val: string): string {
  const v = val.toLowerCase();
  if (
    v.includes("tidak merespon") ||
    v.includes("perlu kalibrasi") ||
    v.includes("anomali") ||
    v.includes("melebihi")
  ) {
    return "bg-[#FFD1D1] text-black";
  }
  if (
    v.includes("kosong") ||
    v.includes("belum") ||
    v.includes("kurang") ||
    v.includes("tidak lengkap") ||
    v.includes("terlalu jauh") ||
    v.includes("tidak ada data")
  ) {
    return "bg-[#FFF385] text-black";
  }
  if (
    v.includes("lolos") ||
    v.includes("normal") ||
    v.includes("akurat") ||
    v.includes("merespon")
  ) {
    return "bg-[#86EFAC] text-black";
  }
  return "bg-white text-black";
}

function makePresetRange(days: number): { startDate: string; endDate: string } {
  const now = new Date();
  const endDate = getWibDateString(now);
  const startUtc = new Date(wibDayStartUtc(endDate).getTime() - days * 86_400_000);
  return { startDate: getWibDateString(startUtc), endDate };
}

export default function TmatAccuracyReportPage() {
  const defaults = useMemo(() => getDefault30DayRangeWib(), []);

  const [coverage, setCoverage] = useState("Semua Coverage");
  const [datePreset, setDatePreset] = useState<DatePreset>("30D");
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const [rainEstateOnly, setRainEstateOnly] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("summary");

  const [reportData, setReportData] = useState<ReportApiResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<string | null>(null);

  const [selectedPid, setSelectedPid] = useState<string | null>(null);
  const [stationBundle, setStationBundle] = useState<StationBundle | null>(null);
  const [isStationLoading, setIsStationLoading] = useState(false);
  const [stationError, setStationError] = useState<string | null>(null);

  const inspectorRef = useRef<HTMLDivElement | null>(null);
  const covId = useId();
  const startId = useId();
  const endId = useId();
  const statusId = useId();
  const searchId = useId();
  const rainToggleId = useId();

  const loadReport = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const qs = new URLSearchParams({
        coverage,
        startDate,
        endDate,
        rainEstateOnly: String(rainEstateOnly),
        _t: String(Date.now()),
      });
      const res = await fetch(`/api/report/tmat-accuracy?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Laporan akurasi TMAT gagal dimuat.");
      }
      setReportData(json);
    } catch (err) {
      setFetchError(
        err instanceof Error
          ? err.message
          : "Laporan akurasi TMAT gagal dimuat."
      );
    } finally {
      setIsLoading(false);
    }
  }, [coverage, startDate, endDate, rainEstateOnly]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const loadStationInspector = useCallback(
    async (pid: string) => {
      setSelectedPid(pid);
      setIsStationLoading(true);
      setStationError(null);
      setStationBundle(null);
      try {
        const qs = new URLSearchParams({
          startDate,
          endDate,
          rainEstateOnly: String(rainEstateOnly),
          _t: String(Date.now()),
        });
        const res = await fetch(
          `/api/report/tmat-accuracy/station/${encodeURIComponent(pid)}?${qs.toString()}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Detail stasiun gagal dimuat.");
        }
        setStationBundle(json.bundle);
        setTimeout(() => {
          inspectorRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
          });
        }, 60);
      } catch (err) {
        setStationError(
          err instanceof Error ? err.message : "Detail stasiun gagal dimuat."
        );
      } finally {
        setIsStationLoading(false);
      }
    },
    [startDate, endDate, rainEstateOnly]
  );

  useEffect(() => {
    if (selectedPid) {
      void loadStationInspector(selectedPid);
    }
    // Reload selected station when period/rain toggle changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, rainEstateOnly]);

  const handlePresetChange = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === "30D") {
      const r = makePresetRange(30);
      setStartDate(r.startDate);
      setEndDate(r.endDate);
    } else if (preset === "60D") {
      const r = makePresetRange(60);
      setStartDate(r.startDate);
      setEndDate(r.endDate);
    } else if (preset === "90D") {
      const r = makePresetRange(90);
      setStartDate(r.startDate);
      setEndDate(r.endDate);
    }
  };

  const coverageOptions = useMemo(() => {
    const covs = reportData?.availableCoverages?.length
      ? reportData.availableCoverages
      : [...DEFAULT_COVERAGES];
    return ["Semua Coverage", ...covs];
  }, [reportData?.availableCoverages]);

  const filteredSummaries = useMemo(() => {
    const list = reportData?.stationSummaries ?? [];
    const q = searchQuery.trim().toLowerCase();

    return list.filter((s) => {
      if (statusFilter === "ANOMALY") {
        if (
          s.statusKalibrasi !== "Perlu kalibrasi ulang" &&
          s.statusHujan !== "Anomali respon hujan"
        ) {
          return false;
        }
      } else if (statusFilter === "CALIBRATION") {
        if (s.statusKalibrasi !== "Perlu kalibrasi ulang") return false;
      } else if (statusFilter === "RAIN") {
        if (s.statusHujan !== "Anomali respon hujan") return false;
      } else if (statusFilter === "PASS") {
        if (s.statusKeseluruhan !== "Lolos") return false;
      } else if (statusFilter === "INCOMPLETE") {
        if (
          s.statusKalibrasi !== "Data IoT kosong" &&
          s.statusKalibrasi !== "Belum ada data manual"
        ) {
          return false;
        }
      }

      if (!q) return true;
      return (
        s.pieRecordId.toLowerCase().includes(q) ||
        s.kebun.toLowerCase().includes(q) ||
        s.estCode.toLowerCase().includes(q) ||
        s.block.toLowerCase().includes(q) ||
        s.deviceId.toLowerCase().includes(q) ||
        s.namaStation.toLowerCase().includes(q)
      );
    });
  }, [reportData?.stationSummaries, statusFilter, searchQuery]);

  const filteredPidSet = useMemo(
    () => new Set(filteredSummaries.map((s) => s.pieRecordId)),
    [filteredSummaries]
  );

  const filteredManualDetails = useMemo(() => {
    const list = reportData?.manualDetails ?? [];
    if (!searchQuery.trim() && statusFilter === "ALL") return list;
    return list.filter((d) => filteredPidSet.has(d.pieRecordId));
  }, [reportData?.manualDetails, filteredPidSet, searchQuery, statusFilter]);

  const filteredRainDetails = useMemo(() => {
    const list = reportData?.rainDetails ?? [];
    if (!searchQuery.trim() && statusFilter === "ALL") return list;
    return list.filter((d) => filteredPidSet.has(d.pieRecordId));
  }, [reportData?.rainDetails, filteredPidSet, searchQuery, statusFilter]);

  const handleDownloadExcel = async () => {
    if (!reportData) return;
    setIsExportingExcel(true);
    setActionError(null);
    try {
      const slug = coverage.replace(/[^A-Za-z0-9._-]+/g, "_");
      await exportTmatAccuracyExcel(
        reportData,
        `Laporan_Akurasi_TMAT_${slug}_${startDate}_${endDate}.xlsx`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal mengekspor file Excel."
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleDownloadAnomalyPdf = async () => {
    if (!reportData || reportData.anomalousIds.length === 0) return;
    setPdfProgress("Mengambil data grafik...");
    setActionError(null);
    try {
      const qs = new URLSearchParams({
        coverage,
        startDate,
        endDate,
        rainEstateOnly: String(rainEstateOnly),
        _t: String(Date.now()),
      });
      const res = await fetch(
        `/api/report/tmat-accuracy/anomalies?${qs.toString()}`,
        { cache: "no-store" }
      );
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gagal mengambil data stasiun anomali.");
      }
      const slug = coverage.replace(/[^A-Za-z0-9._-]+/g, "_");
      await exportTmatAccuracyPdf(
        payload,
        `Laporan_Anomali_TMAT_${slug}_${startDate}_${endDate}.pdf`,
        (cur, tot) => {
          setPdfProgress(`Menyusun PDF (${cur}/${tot})...`);
        }
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal membuat file PDF anomali."
      );
    } finally {
      setPdfProgress(null);
    }
  };

  const hasStations = (reportData?.stationSummaries.length ?? 0) > 0;
  const kpi = reportData?.kpi ?? {
    totalStasiun: 0,
    akurat: 0,
    perluKalibrasiUlang: 0,
    anomaliResponHujan: 0,
    totalAnomaliUnik: 0,
  };

  const subtitleText = reportData
    ? `Periode ${reportData.meta.periodeId}${
        reportData.lastSync
          ? ` | Sinkron terakhir: ${formatWaktuTabelId(reportData.lastSync.finishedAt || reportData.lastSync.startedAt)} WIB`
          : " | Belum pernah disinkronkan"
      }`
    : "Evaluasi selisih bacaan IoT terhadap manual mingguan (batas 3 cm) dan respon hujan 6 jam";

  return (
    <div className="min-h-screen pb-16 text-black">
      <PageHeader
        title="Akurasi TMAT"
        subtitle={subtitleText}
        icon={<Activity className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#FBCFE8"
        actions={
          <>
            <button
              type="button"
              onClick={() => setIsSyncModalOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#FFE600] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
            >
              <RefreshCw className="h-4 w-4 stroke-[2.5]" />
              Sinkronkan data
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={!hasStations || isExportingExcel}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              <FileSpreadsheet className="h-4 w-4 stroke-[2.5]" />
              {isExportingExcel ? "Menyiapkan Excel..." : "Unduh Excel"}
            </button>
            <button
              type="button"
              onClick={handleDownloadAnomalyPdf}
              disabled={
                !hasStations ||
                kpi.totalAnomaliUnik === 0 ||
                Boolean(pdfProgress)
              }
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFF385] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              <Download className="h-4 w-4 stroke-[2.5]" />
              {pdfProgress || `Unduh PDF anomali (${kpi.totalAnomaliUnik})`}
            </button>
          </>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {fetchError && (
          <InlineAlert
            variant="error"
            title="Laporan belum bisa dimuat"
            message={fetchError}
            action={{ label: "Muat ulang", onClick: loadReport }}
          />
        )}

        {actionError && (
          <InlineAlert
            variant="error"
            title="Proses gagal"
            message={actionError}
            onDismiss={() => setActionError(null)}
          />
        )}

        {/* Filter Panel */}
        <PanelCard
          title="Filter periode dan cakupan stasiun"
          icon={<Filter className="h-4 w-4 stroke-[2.5]" />}
          headerBg="#FFFDF5"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label
                  htmlFor={covId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
                >
                  Coverage
                </label>
                <select
                  id={covId}
                  value={coverage}
                  onChange={(e) => setCoverage(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
                >
                  {coverageOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-[11px] font-black uppercase tracking-wider text-black mb-1">
                  Rentang cepat
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-lg border-2 border-black bg-[#F4F0EA] p-1 min-h-[44px]">
                  {(
                    [
                      { key: "30D", label: "30H" },
                      { key: "60D", label: "60H" },
                      { key: "90D", label: "90H" },
                      { key: "CUSTOM", label: "Lain" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handlePresetChange(item.key)}
                      className={`rounded-md text-[11px] font-black transition ${
                        datePreset === item.key
                          ? "bg-[#FFE600] border border-black text-black shadow-[1px_1px_0px_0px_#000]"
                          : "text-slate-800 hover:bg-white"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor={startId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
                >
                  Tanggal mulai
                </label>
                <input
                  id={startId}
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setDatePreset("CUSTOM");
                    setStartDate(e.target.value);
                  }}
                  className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={endId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
                >
                  Tanggal selesai
                </label>
                <input
                  id={endId}
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setDatePreset("CUSTOM");
                    setEndDate(e.target.value);
                  }}
                  className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={statusId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
                >
                  Status stasiun
                </label>
                <select
                  id={statusId}
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as StatusFilter)
                  }
                  className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
                >
                  <option value="ALL">Semua status</option>
                  <option value="ANOMALY">Semua stasiun anomali</option>
                  <option value="CALIBRATION">Perlu kalibrasi ulang</option>
                  <option value="RAIN">Anomali respon hujan</option>
                  <option value="PASS">Lolos / akurat</option>
                  <option value="INCOMPLETE">Data IoT / manual kosong</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="relative flex-1 max-w-md">
                <Search className="h-4 w-4 text-slate-700 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id={searchId}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari Piezometer ID, kebun, blok, atau ID perangkat..."
                  aria-label="Cari stasiun TMAT"
                  className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white pl-9 pr-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none placeholder:text-slate-600"
                />
              </div>

              <label
                htmlFor={rainToggleId}
                className="min-h-[44px] inline-flex items-center gap-2.5 rounded-lg border-2 border-black bg-white px-3.5 py-2 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] cursor-pointer select-none hover:bg-[#FFF385]"
              >
                <input
                  id={rainToggleId}
                  type="checkbox"
                  checked={rainEstateOnly}
                  onChange={(e) => setRainEstateOnly(e.target.checked)}
                  className="h-4 w-4 accent-black"
                />
                Hujan per kebun saja (nonaktifkan untuk fallback coverage)
              </label>
            </div>
          </div>
        </PanelCard>

        {/* 5 KPI Cards */}
        <section
          aria-label="Ringkasan indikator akurasi TMAT"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
        >
          <div className="rounded-xl border-[3px] border-black bg-[#93C5FD] p-4 shadow-[5px_5px_0px_0px_#000]">
            <div className="text-[11px] font-black uppercase tracking-wider text-black flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 stroke-[2.5]" />
              Total stasiun
            </div>
            <div className="text-2xl font-black text-black mt-1 font-mono">
              {formatAngkaId(kpi.totalStasiun, 0)}
            </div>
            <div className="text-xs font-bold text-black mt-0.5">
              Stasiun KLHK aktif
            </div>
          </div>

          <div className="rounded-xl border-[3px] border-black bg-[#86EFAC] p-4 shadow-[5px_5px_0px_0px_#000]">
            <div className="text-[11px] font-black uppercase tracking-wider text-black flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5]" />
              Akurat
            </div>
            <div className="text-2xl font-black text-black mt-1 font-mono">
              {formatAngkaId(kpi.akurat, 0)}
            </div>
            <div className="text-xs font-bold text-black mt-0.5">
              Selisih 3 cm atau kurang
            </div>
          </div>

          <div className="rounded-xl border-[3px] border-black bg-[#FED7AA] p-4 shadow-[5px_5px_0px_0px_#000]">
            <div className="text-[11px] font-black uppercase tracking-wider text-black flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 stroke-[2.5]" />
              Perlu kalibrasi ulang
            </div>
            <div className="text-2xl font-black text-black mt-1 font-mono">
              {formatAngkaId(kpi.perluKalibrasiUlang, 0)}
            </div>
            <div className="text-xs font-bold text-black mt-0.5">
              Melebihi batas toleransi 3 cm
            </div>
          </div>

          <div className="rounded-xl border-[3px] border-black bg-[#FBCFE8] p-4 shadow-[5px_5px_0px_0px_#000]">
            <div className="text-[11px] font-black uppercase tracking-wider text-black flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 stroke-[2.5]" />
              Anomali respon hujan
            </div>
            <div className="text-2xl font-black text-black mt-1 font-mono">
              {formatAngkaId(kpi.anomaliResponHujan, 0)}
            </div>
            <div className="text-xs font-bold text-black mt-0.5">
              Kurang merespon hujan 6 jam
            </div>
          </div>

          <div className="rounded-xl border-[3px] border-black bg-[#FFD1D1] p-4 shadow-[5px_5px_0px_0px_#000]">
            <div className="text-[11px] font-black uppercase tracking-wider text-black flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 stroke-[2.5]" />
              Total stasiun anomali
            </div>
            <div className="text-2xl font-black text-black mt-1 font-mono">
              {formatAngkaId(kpi.totalAnomaliUnik, 0)}
            </div>
            <div className="text-xs font-bold text-black mt-0.5">
              Masuk laporan PDF anomali
            </div>
          </div>
        </section>

        {/* Loading / Empty / Content */}
        {isLoading ? (
          <PanelCard title="Memuat data akurasi TMAT...">
            <div className="space-y-3 animate-pulse">
              <div className="h-10 rounded-lg bg-slate-200 border-2 border-black" />
              <div className="h-64 rounded-lg bg-slate-200 border-2 border-black" />
            </div>
          </PanelCard>
        ) : !hasStations ? (
          <PanelCard
            title="Belum ada data akurasi TMAT di database"
            headerBg="#FFF385"
          >
            <div className="space-y-4 py-4">
              <p className="text-sm font-bold text-black max-w-2xl leading-relaxed">
                Database belum menyimpan data stasiun dan pengukuran akurasi TMAT untuk filter ini. Tekan tombol <strong>Sinkronkan data</strong> untuk menarik data stasiun KLHK, bacaan IoT, pengukuran manual mingguan, dan curah hujan dari sistem GIS-IoT.
              </p>
              <button
                type="button"
                onClick={() => setIsSyncModalOpen(true)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-5 py-2.5 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px]"
              >
                <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                Sinkronkan data sekarang
              </button>
            </div>
          </PanelCard>
        ) : (
          <div className="space-y-6">
            {/* Segmented Tab Bar */}
            <div
              role="tablist"
              aria-label="Tampilan laporan akurasi TMAT"
              className="flex flex-wrap gap-2 rounded-xl border-[3px] border-black bg-white p-1.5 shadow-[4px_4px_0px_0px_#000]"
            >
              {(
                [
                  {
                    id: "summary",
                    label: `Ringkasan stasiun (${filteredSummaries.length})`,
                  },
                  {
                    id: "manual",
                    label: `Detail pengukuran mingguan (${filteredManualDetails.length})`,
                  },
                  {
                    id: "rain",
                    label: `Evaluasi respon hujan (${filteredRainDetails.length})`,
                  },
                  {
                    id: "recap",
                    label: "Rekap & tren",
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] rounded-lg px-4 py-2 text-xs font-black uppercase transition ${
                    activeTab === tab.id
                      ? "bg-[#FFE600] border-2 border-black text-black shadow-[2px_2px_0px_0px_#000]"
                      : "bg-transparent text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Inline Station Inspector */}
            {activeTab === "summary" && selectedPid && (
              <div ref={inspectorRef}>
                <TmatAccuracyStationChart
                  bundle={stationBundle}
                  isLoading={isStationLoading}
                  error={stationError}
                  startDate={startDate}
                  endDate={endDate}
                  periodeId={reportData?.meta.periodeId || ""}
                  generatedAt={reportData?.meta.generatedAt || ""}
                  onClose={() => {
                    setSelectedPid(null);
                    setStationBundle(null);
                    setStationError(null);
                  }}
                />
              </div>
            )}

            {/* Tab 1: Ringkasan stasiun */}
            {activeTab === "summary" && (
              <PanelCard
                title="Ringkasan seluruh stasiun"
                subtitle="Klik salah satu stasiun atau tombol Lihat grafik untuk melihat pergerakan TMAT IoT, manual, kalibrasi, dan curah hujan."
                noPadding
              >
                <div className="overflow-auto max-h-[650px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px] sticky top-0 z-20">
                      <tr>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap sticky left-0 bg-[#1E3A5F] z-30">
                          Grafik
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Coverage
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          EstCode
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Kebun
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Piezometer ID
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Block
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Jenis
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          ID perangkat
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Nama stasiun
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Kalibrasi aktif (m)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Kalibrasi terakhir
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Data IoT
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Manual
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Terpasangkan
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Melebihi 3 cm
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          MAE (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Bias (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Maks (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Terakhir (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Saran kalibrasi (m)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Status kalibrasi
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Event hujan
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Dievaluasi
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Merespon
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Rasio (%)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Status respon hujan
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Status keseluruhan
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black min-w-[280px]">
                          Diagnosis teknis
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold bg-white">
                      {filteredSummaries.length === 0 ? (
                        <tr>
                          <td
                            colSpan={28}
                            className="py-8 text-center text-slate-700"
                          >
                            Tidak ada stasiun yang cocok dengan filter saat ini.
                          </td>
                        </tr>
                      ) : (
                        filteredSummaries.map((s) => {
                          const isSelected = selectedPid === s.pieRecordId;
                          return (
                            <tr
                              key={s.pieRecordId}
                              onClick={() =>
                                void loadStationInspector(s.pieRecordId)
                              }
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? "bg-[#FFF385]"
                                  : "hover:bg-[#FBF8F3]"
                              }`}
                            >
                              <td className="py-2 px-3 sticky left-0 bg-inherit border-r border-slate-200">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void loadStationInspector(s.pieRecordId);
                                  }}
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-md border-2 border-black bg-white px-2.5 py-1 text-[11px] font-black text-black shadow-[1px_1px_0px_0px_#000] hover:bg-[#FFE600] whitespace-nowrap"
                                >
                                  <LineChartIcon className="h-3.5 w-3.5" />
                                  Lihat grafik
                                </button>
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {s.coverage}
                              </td>
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                {s.estCode || "-"}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {s.kebun || "-"}
                              </td>
                              <td className="py-2 px-3 font-mono font-black whitespace-nowrap">
                                {s.pieRecordId}
                              </td>
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                {s.block || "-"}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {s.jenis || "-"}
                              </td>
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                {s.deviceId || "-"}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {s.namaStation || "-"}
                              </td>
                              <td className="py-2 px-3 font-mono text-right whitespace-nowrap">
                                {formatAngkaId(s.kalibrasiAktifM, 3)}
                              </td>
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                {formatWaktuTabelId(s.tanggalKalibrasiTerakhir)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.jumlahDataIoT, 0)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.jumlahManual, 0)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.jumlahTerpasangkan, 0)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.titikMelebihi3cm, 0)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.maeCm, 2)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.rataBiasCm, 2, true)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.maxSelisihAbsCm, 2)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.selisihTerakhirCm, 2, true)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.saranKalibrasiM, 3)}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {s.statusKalibrasi}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.jumlahEventHujan, 0)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.eventDievaluasi, 0)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.eventMerespon, 0)}
                              </td>
                              <td className="py-2 px-3 font-mono text-right">
                                {formatAngkaId(s.rasioResponHujanPct, 1)}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {s.statusHujan}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block rounded border border-black px-2 py-0.5 text-[11px] font-black ${getStatusBadgeClass(s.statusKeseluruhan)}`}
                                >
                                  {s.statusKeseluruhan}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-[11px] leading-snug">
                                {s.diagnosis}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </PanelCard>
            )}

            {/* Tab 2: Detail pengukuran mingguan */}
            {activeTab === "manual" && (
              <PanelCard
                title="Detail pengukuran manual mingguan dan titik IoT terdekat"
                noPadding
              >
                <div className="overflow-auto max-h-[650px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px] sticky top-0 z-20">
                      <tr>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Coverage
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Kebun
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Piezometer ID
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Block
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Waktu manual (WIB)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Manual (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Waktu IoT terdekat
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          IoT (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Jarak (jam)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Kecocokan
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Selisih (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Mutlak (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Kalibrasi (m)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Saran (m)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Pasca kalibrasi
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Status titik
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold bg-white">
                      {filteredManualDetails.length === 0 ? (
                        <tr>
                          <td
                            colSpan={16}
                            className="py-8 text-center text-slate-700"
                          >
                            Belum ada data pengukuran manual pada filter ini.
                          </td>
                        </tr>
                      ) : (
                        filteredManualDetails.map((d, idx) => (
                          <tr
                            key={`${d.pieRecordId}-${d.waktuManual}-${idx}`}
                            className="hover:bg-[#FBF8F3]"
                          >
                            <td className="py-2 px-3 whitespace-nowrap">
                              {d.coverage}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {d.kebun || "-"}
                            </td>
                            <td className="py-2 px-3 font-mono font-black whitespace-nowrap">
                              {d.pieRecordId}
                            </td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">
                              {d.block || "-"}
                            </td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">
                              {formatWaktuTabelId(d.waktuManual)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(d.manualCm, 2)}
                            </td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">
                              {formatWaktuTabelId(d.waktuIoT)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(d.iotCm, 2)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(d.jarakWaktuJam, 2)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {d.keteranganMatch}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(d.selisihCm, 2, true)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(d.absSelisihCm, 2)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(d.kalibrasiSaatItuM, 3)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(d.saranKalibrasiM, 3)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {d.pascaKalibrasiTerakhir}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className={`inline-block rounded border border-black px-2 py-0.5 text-[11px] font-black ${getStatusBadgeClass(d.statusTitik)}`}
                              >
                                {d.statusTitik}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </PanelCard>
            )}

            {/* Tab 3: Evaluasi respon hujan */}
            {activeTab === "rain" && (
              <PanelCard
                title="Evaluasi respon muka air terhadap kejadian hujan (jendela 6 jam)"
                noPadding
              >
                <div className="overflow-auto max-h-[650px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px] sticky top-0 z-20">
                      <tr>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Coverage
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Kebun
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Piezometer ID
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Event
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Mulai hujan (WIB)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Selesai hujan (WIB)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Total (mm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Puncak (mm/jam)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Sumber hujan
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          TMAT awal (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Terdangkal 6j (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Waktu puncak
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap text-right">
                          Kenaikan (cm)
                        </th>
                        <th className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap">
                          Status respon
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold bg-white">
                      {filteredRainDetails.length === 0 ? (
                        <tr>
                          <td
                            colSpan={14}
                            className="py-8 text-center text-slate-700"
                          >
                            Belum ada kejadian hujan minimal 1 mm pada filter ini.
                          </td>
                        </tr>
                      ) : (
                        filteredRainDetails.map((r, idx) => (
                          <tr
                            key={`${r.pieRecordId}-${r.eventKe}-${idx}`}
                            className="hover:bg-[#FBF8F3]"
                          >
                            <td className="py-2 px-3 whitespace-nowrap">
                              {r.coverage}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {r.kebun || "-"}
                            </td>
                            <td className="py-2 px-3 font-mono font-black whitespace-nowrap">
                              {r.pieRecordId}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {r.eventKe}
                            </td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">
                              {formatWaktuTabelId(r.mulaiHujan)}
                            </td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">
                              {formatWaktuTabelId(r.selesaiHujan)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(r.totalHujanMm, 1)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(r.puncakHujanMm, 1)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {r.sumberHujan}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(r.baselineTmatCm, 2)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(r.puncakNaikTmatCm, 2)}
                            </td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">
                              {formatWaktuTabelId(r.waktuPuncak)}
                            </td>
                            <td className="py-2 px-3 font-mono text-right">
                              {formatAngkaId(r.kenaikanCm, 2, true)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className={`inline-block rounded border border-black px-2 py-0.5 text-[11px] font-black ${getStatusBadgeClass(r.statusRespon)}`}
                              >
                                {r.statusRespon}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </PanelCard>
            )}

            {/* Tab 4: Rekap & tren */}
            {activeTab === "recap" && (
              <div className="space-y-6">
                <PanelCard title="Rekap akurasi per coverage" noPadding>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3 border-b-2 border-black">
                            Coverage
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Total stasiun
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Akurat
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Perlu kalibrasi
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Anomali hujan
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            IoT kosong
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Tanpa manual
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Total anomali
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Akurat (%)
                          </th>
                          <th className="py-2.5 px-3 border-b-2 border-black text-right">
                            Anomali (%)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-bold bg-white">
                        {(reportData?.coverageRecaps ?? []).map((c) => (
                          <tr key={c.coverage} className="hover:bg-[#FBF8F3]">
                            <td className="py-2.5 px-3 font-black">
                              {c.coverage}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {c.totalStasiun}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {c.akuratLolos}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {c.perluKalibrasi}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {c.anomaliHujan}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {c.dataIoTKosong}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {c.belumAdaManual}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {c.totalStasiunAnomali}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {formatAngkaId(c.persenAkurat, 1)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {formatAngkaId(c.persenAnomali, 1)}
                            </td>
                          </tr>
                        ))}
                        {(reportData?.coverageRecaps.length ?? 0) > 1 && (
                          <tr className="bg-[#FEF08A] font-black border-t-2 border-black">
                            <td className="py-2.5 px-3">Total</td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {kpi.totalStasiun}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {kpi.akurat}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {kpi.perluKalibrasiUlang}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {kpi.anomaliResponHujan}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {reportData?.coverageRecaps.reduce(
                                (s, c) => s + c.dataIoTKosong,
                                0
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {reportData?.coverageRecaps.reduce(
                                (s, c) => s + c.belumAdaManual,
                                0
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {kpi.totalAnomaliUnik}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {kpi.totalStasiun > 0
                                ? formatAngkaId(
                                    (kpi.akurat / kpi.totalStasiun) * 100,
                                    1
                                  )
                                : "0,0"}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {kpi.totalStasiun > 0
                                ? formatAngkaId(
                                    (kpi.totalAnomaliUnik / kpi.totalStasiun) *
                                      100,
                                    1
                                  )
                                : "0,0"}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </PanelCard>

                <PanelCard
                  title="Tren pergerakan akurasi dan respon hujan mingguan"
                  subtitle="Pergerakan rata-rata selisih (MAE), titik melebihi 3 cm, dan persentase respon hujan per minggu."
                >
                  {(reportData?.weeklyTrend.length ?? 0) === 0 ? (
                    <p className="text-xs font-bold text-slate-700 py-8 text-center">
                      Belum ada titik perbandingan mingguan untuk menyusun grafik tren pada rentang tanggal ini.
                    </p>
                  ) : (
                    <div className="space-y-5">
                      <div className="w-full h-80 bg-white rounded-xl border-2 border-black p-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={reportData?.weeklyTrend ?? []}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#CBD5E1" />
                            <XAxis
                              dataKey="weekLabel"
                              tick={{ fontSize: 11, fontWeight: 700, fill: "#0F172A" }}
                            />
                            <YAxis
                              yAxisId="left"
                              tick={{ fontSize: 11, fontWeight: 700, fill: "#0F172A" }}
                              label={{
                                value: "MAE (cm) / Titik > 3 cm",
                                angle: -90,
                                position: "insideLeft",
                                style: { fontSize: 11, fontWeight: 700, fill: "#0F172A" },
                              }}
                            />
                            <YAxis
                              yAxisId="right"
                              orientation="right"
                              domain={[0, 100]}
                              tick={{ fontSize: 11, fontWeight: 700, fill: "#0F172A" }}
                              label={{
                                value: "Respon hujan (%)",
                                angle: 90,
                                position: "insideRight",
                                style: { fontSize: 11, fontWeight: 700, fill: "#0F172A" },
                              }}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "#FFFDF5",
                                border: "2px solid #000000",
                                borderRadius: "8px",
                                fontSize: "12px",
                                fontWeight: 700,
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: "12px", fontWeight: 700 }} />
                            <Bar
                              yAxisId="left"
                              dataKey="exceedPoints"
                              name="Titik > 3 cm"
                              fill="#FCA5A5"
                              stroke="#000000"
                              strokeWidth={1.5}
                            />
                            <Line
                              yAxisId="left"
                              type="monotone"
                              dataKey="avgAbsErrorCm"
                              name="Rata-rata selisih (cm)"
                              stroke="#1E3A5F"
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: "#FFE600", stroke: "#000000", strokeWidth: 1.5 }}
                            />
                            <Line
                              yAxisId="right"
                              type="monotone"
                              dataKey="rainResponsePct"
                              name="Respon hujan (%)"
                              stroke="#15803D"
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: "#00E599", stroke: "#000000", strokeWidth: 1.5 }}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="overflow-x-auto rounded-xl border-2 border-black bg-white">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-100 border-b-2 border-black font-black uppercase text-[11px]">
                            <tr>
                              <th className="py-2 px-3">Minggu (Senin)</th>
                              <th className="py-2 px-3 text-right">Titik cocok</th>
                              <th className="py-2 px-3 text-right">Titik &gt; 3 cm</th>
                              <th className="py-2 px-3 text-right">MAE (cm)</th>
                              <th className="py-2 px-3 text-right">Bias (cm)</th>
                              <th className="py-2 px-3 text-right">Hujan dievaluasi</th>
                              <th className="py-2 px-3 text-right">Merespon</th>
                              <th className="py-2 px-3 text-right">Respon (%)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 font-bold">
                            {(reportData?.weeklyTrend ?? []).map((w) => (
                              <tr key={w.weekStart} className="hover:bg-[#FBF8F3]">
                                <td className="py-2 px-3 font-mono">{w.weekStart}</td>
                                <td className="py-2 px-3 font-mono text-right">{w.matchedPoints}</td>
                                <td className="py-2 px-3 font-mono text-right">{w.exceedPoints}</td>
                                <td className="py-2 px-3 font-mono text-right">
                                  {formatAngkaId(w.avgAbsErrorCm, 2)}
                                </td>
                                <td className="py-2 px-3 font-mono text-right">
                                  {formatAngkaId(w.avgBiasCm, 2, true)}
                                </td>
                                <td className="py-2 px-3 font-mono text-right">{w.rainEvaluated}</td>
                                <td className="py-2 px-3 font-mono text-right">{w.rainResponded}</td>
                                <td className="py-2 px-3 font-mono text-right">
                                  {formatAngkaId(w.rainResponsePct, 1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </PanelCard>
              </div>
            )}
          </div>
        )}
      </main>

      <TmatAccuracySyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onSuccess={() => {
          void loadReport();
        }}
        availableCoverages={reportData?.availableCoverages}
        credentialsConfigured={reportData?.credentialsConfigured ?? true}
      />
    </div>
  );
}
