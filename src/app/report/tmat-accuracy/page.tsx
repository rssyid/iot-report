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
  SortableTh,
  TableFilterBar,
} from "@/components/TmatAccuracyTableControls";
import {
  SortState,
  SortValueType,
  collectUniqueOptions,
  filterByExactFields,
  nextSortState,
  resolveActiveOption,
  sortRows,
} from "@/lib/tmat-accuracy-table";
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

type SummarySortKey =
  | "coverage"
  | "estCode"
  | "kebun"
  | "pieRecordId"
  | "block"
  | "jenis"
  | "deviceId"
  | "namaStation"
  | "kalibrasiAktifM"
  | "tanggalKalibrasiTerakhir"
  | "jumlahDataIoT"
  | "jumlahManual"
  | "jumlahTerpasangkan"
  | "titikMelebihi3cm"
  | "maeCm"
  | "rataBiasCm"
  | "maxSelisihAbsCm"
  | "selisihTerakhirCm"
  | "saranKalibrasiM"
  | "statusKalibrasi"
  | "jumlahEventHujan"
  | "eventDievaluasi"
  | "eventMerespon"
  | "rasioResponHujanPct"
  | "statusHujan"
  | "statusKeseluruhan"
  | "diagnosis";

const SUMMARY_SORT_TYPES: Record<SummarySortKey, SortValueType> = {
  coverage: "text",
  estCode: "text",
  kebun: "text",
  pieRecordId: "text",
  block: "text",
  jenis: "text",
  deviceId: "text",
  namaStation: "text",
  kalibrasiAktifM: "number",
  tanggalKalibrasiTerakhir: "date",
  jumlahDataIoT: "number",
  jumlahManual: "number",
  jumlahTerpasangkan: "number",
  titikMelebihi3cm: "number",
  maeCm: "number",
  rataBiasCm: "number",
  maxSelisihAbsCm: "number",
  selisihTerakhirCm: "number",
  saranKalibrasiM: "number",
  statusKalibrasi: "text",
  jumlahEventHujan: "number",
  eventDievaluasi: "number",
  eventMerespon: "number",
  rasioResponHujanPct: "number",
  statusHujan: "text",
  statusKeseluruhan: "text",
  diagnosis: "text",
};

const SUMMARY_COL_LABELS: Record<SummarySortKey, string> = {
  coverage: "Coverage",
  estCode: "EstCode",
  kebun: "Kebun",
  pieRecordId: "Piezometer ID",
  block: "Block",
  jenis: "Jenis",
  deviceId: "ID perangkat",
  namaStation: "Nama stasiun",
  kalibrasiAktifM: "Kalibrasi aktif (m)",
  tanggalKalibrasiTerakhir: "Kalibrasi terakhir",
  jumlahDataIoT: "Data IoT",
  jumlahManual: "Manual",
  jumlahTerpasangkan: "Terpasangkan",
  titikMelebihi3cm: "Melebihi 3 cm",
  maeCm: "MAE (cm)",
  rataBiasCm: "Bias (cm)",
  maxSelisihAbsCm: "Maks (cm)",
  selisihTerakhirCm: "Terakhir (cm)",
  saranKalibrasiM: "Saran kalibrasi (m)",
  statusKalibrasi: "Status kalibrasi",
  jumlahEventHujan: "Event hujan",
  eventDievaluasi: "Dievaluasi",
  eventMerespon: "Merespon",
  rasioResponHujanPct: "Rasio (%)",
  statusHujan: "Status respon hujan",
  statusKeseluruhan: "Status keseluruhan",
  diagnosis: "Diagnosis teknis",
};

type ManualSortKey =
  | "coverage"
  | "kebun"
  | "pieRecordId"
  | "block"
  | "waktuManual"
  | "manualCm"
  | "waktuIoT"
  | "iotCm"
  | "jarakWaktuJam"
  | "keteranganMatch"
  | "selisihCm"
  | "absSelisihCm"
  | "kalibrasiSaatItuM"
  | "saranKalibrasiM"
  | "pascaKalibrasiTerakhir"
  | "statusTitik";

const MANUAL_SORT_TYPES: Record<ManualSortKey, SortValueType> = {
  coverage: "text",
  kebun: "text",
  pieRecordId: "text",
  block: "text",
  waktuManual: "date",
  manualCm: "number",
  waktuIoT: "date",
  iotCm: "number",
  jarakWaktuJam: "number",
  keteranganMatch: "text",
  selisihCm: "number",
  absSelisihCm: "number",
  kalibrasiSaatItuM: "number",
  saranKalibrasiM: "number",
  pascaKalibrasiTerakhir: "text",
  statusTitik: "text",
};

const MANUAL_COL_LABELS: Record<ManualSortKey, string> = {
  coverage: "Coverage",
  kebun: "Kebun",
  pieRecordId: "Piezometer ID",
  block: "Block",
  waktuManual: "Waktu manual (WIB)",
  manualCm: "Manual (cm)",
  waktuIoT: "Waktu IoT terdekat",
  iotCm: "IoT (cm)",
  jarakWaktuJam: "Jarak (jam)",
  keteranganMatch: "Kecocokan",
  selisihCm: "Selisih (cm)",
  absSelisihCm: "Mutlak (cm)",
  kalibrasiSaatItuM: "Kalibrasi (m)",
  saranKalibrasiM: "Saran (m)",
  pascaKalibrasiTerakhir: "Pasca kalibrasi",
  statusTitik: "Status titik",
};

type RainSortKey =
  | "coverage"
  | "kebun"
  | "pieRecordId"
  | "eventKe"
  | "mulaiHujan"
  | "selesaiHujan"
  | "totalHujanMm"
  | "puncakHujanMm"
  | "sumberHujan"
  | "baselineTmatCm"
  | "puncakNaikTmatCm"
  | "waktuPuncak"
  | "kenaikanCm"
  | "statusRespon";

const RAIN_SORT_TYPES: Record<RainSortKey, SortValueType> = {
  coverage: "text",
  kebun: "text",
  pieRecordId: "text",
  eventKe: "number",
  mulaiHujan: "date",
  selesaiHujan: "date",
  totalHujanMm: "number",
  puncakHujanMm: "number",
  sumberHujan: "text",
  baselineTmatCm: "number",
  puncakNaikTmatCm: "number",
  waktuPuncak: "date",
  kenaikanCm: "number",
  statusRespon: "text",
};

const RAIN_COL_LABELS: Record<RainSortKey, string> = {
  coverage: "Coverage",
  kebun: "Kebun",
  pieRecordId: "Piezometer ID",
  eventKe: "Event",
  mulaiHujan: "Mulai hujan (WIB)",
  selesaiHujan: "Selesai hujan (WIB)",
  totalHujanMm: "Total (mm)",
  puncakHujanMm: "Puncak (mm/jam)",
  sumberHujan: "Sumber hujan",
  baselineTmatCm: "TMAT awal (cm)",
  puncakNaikTmatCm: "Terdangkal 6j (cm)",
  waktuPuncak: "Waktu puncak",
  kenaikanCm: "Kenaikan (cm)",
  statusRespon: "Status respon",
};

type RecapSortKey = keyof CoverageRecap;

const RECAP_SORT_TYPES: Record<RecapSortKey, SortValueType> = {
  coverage: "text",
  totalStasiun: "number",
  akuratLolos: "number",
  perluKalibrasi: "number",
  anomaliHujan: "number",
  dataIoTKosong: "number",
  belumAdaManual: "number",
  totalStasiunAnomali: "number",
  persenAkurat: "number",
  persenAnomali: "number",
};

const RECAP_COL_LABELS: Record<RecapSortKey, string> = {
  coverage: "Coverage",
  totalStasiun: "Total stasiun",
  akuratLolos: "Akurat",
  perluKalibrasi: "Perlu kalibrasi",
  anomaliHujan: "Anomali hujan",
  dataIoTKosong: "IoT kosong",
  belumAdaManual: "Tanpa manual",
  totalStasiunAnomali: "Total anomali",
  persenAkurat: "Akurat (%)",
  persenAnomali: "Anomali (%)",
};

type TrendSortKey =
  | "weekStart"
  | "matchedPoints"
  | "exceedPoints"
  | "avgAbsErrorCm"
  | "avgBiasCm"
  | "rainEvaluated"
  | "rainResponded"
  | "rainResponsePct";

const TREND_SORT_TYPES: Record<TrendSortKey, SortValueType> = {
  weekStart: "date",
  matchedPoints: "number",
  exceedPoints: "number",
  avgAbsErrorCm: "number",
  avgBiasCm: "number",
  rainEvaluated: "number",
  rainResponded: "number",
  rainResponsePct: "number",
};

const TREND_COL_LABELS: Record<TrendSortKey, string> = {
  weekStart: "Minggu (Senin)",
  matchedPoints: "Titik cocok",
  exceedPoints: "Titik > 3 cm",
  avgAbsErrorCm: "MAE (cm)",
  avgBiasCm: "Bias (cm)",
  rainEvaluated: "Hujan dievaluasi",
  rainResponded: "Merespon",
  rainResponsePct: "Respon (%)",
};

function formatActiveSortLabel<K extends string>(
  sort: SortState<K> | null,
  labels: Record<K, string>
): string | null {
  if (!sort) return null;
  return `${labels[sort.key]} (${sort.dir === "asc" ? "naik" : "turun"})`;
}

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

  // Table-level filters & sorting per tab
  const [summaryKebun, setSummaryKebun] = useState("");
  const [summaryJenis, setSummaryJenis] = useState("");
  const [summaryStatusCalib, setSummaryStatusCalib] = useState("");
  const [summaryStatusRain, setSummaryStatusRain] = useState("");
  const [summaryStatusAll, setSummaryStatusAll] = useState("");
  const [summarySort, setSummarySort] = useState<SortState<SummarySortKey> | null>(null);

  const [manualKebun, setManualKebun] = useState("");
  const [manualMatch, setManualMatch] = useState("");
  const [manualPostCalib, setManualPostCalib] = useState("");
  const [manualStatus, setManualStatus] = useState("");
  const [manualSort, setManualSort] = useState<SortState<ManualSortKey> | null>(null);

  const [rainKebun, setRainKebun] = useState("");
  const [rainSource, setRainSource] = useState("");
  const [rainStatus, setRainStatus] = useState("");
  const [rainSort, setRainSort] = useState<SortState<RainSortKey> | null>(null);

  const [recapCoverage, setRecapCoverage] = useState("");
  const [recapCondition, setRecapCondition] = useState("");
  const [recapSort, setRecapSort] = useState<SortState<RecapSortKey> | null>(null);

  const [trendSort, setTrendSort] = useState<SortState<TrendSortKey> | null>(null);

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
  const tableIdPrefix = useId();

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

  // Tab 1 options, active fallbacks, local filters, and sort
  const summaryOptions = useMemo(
    () => ({
      kebun: collectUniqueOptions(filteredSummaries, (s) => s.kebun),
      jenis: collectUniqueOptions(filteredSummaries, (s) => s.jenis),
      statusKalibrasi: collectUniqueOptions(filteredSummaries, (s) => s.statusKalibrasi),
      statusHujan: collectUniqueOptions(filteredSummaries, (s) => s.statusHujan),
      statusKeseluruhan: collectUniqueOptions(filteredSummaries, (s) => s.statusKeseluruhan),
    }),
    [filteredSummaries]
  );

  const activeSummaryKebun = resolveActiveOption(summaryKebun, summaryOptions.kebun);
  const activeSummaryJenis = resolveActiveOption(summaryJenis, summaryOptions.jenis);
  const activeSummaryStatusCalib = resolveActiveOption(
    summaryStatusCalib,
    summaryOptions.statusKalibrasi
  );
  const activeSummaryStatusRain = resolveActiveOption(
    summaryStatusRain,
    summaryOptions.statusHujan
  );
  const activeSummaryStatusAll = resolveActiveOption(
    summaryStatusAll,
    summaryOptions.statusKeseluruhan
  );

  const visibleSummaries = useMemo(() => {
    const filtered = filterByExactFields(filteredSummaries, [
      { selected: activeSummaryKebun, get: (s) => s.kebun },
      { selected: activeSummaryJenis, get: (s) => s.jenis },
      { selected: activeSummaryStatusCalib, get: (s) => s.statusKalibrasi },
      { selected: activeSummaryStatusRain, get: (s) => s.statusHujan },
      { selected: activeSummaryStatusAll, get: (s) => s.statusKeseluruhan },
    ]);
    return sortRows(filtered, summarySort, SUMMARY_SORT_TYPES);
  }, [
    filteredSummaries,
    activeSummaryKebun,
    activeSummaryJenis,
    activeSummaryStatusCalib,
    activeSummaryStatusRain,
    activeSummaryStatusAll,
    summarySort,
  ]);

  const hasSummaryTableFilter = Boolean(
    activeSummaryKebun ||
      activeSummaryJenis ||
      activeSummaryStatusCalib ||
      activeSummaryStatusRain ||
      activeSummaryStatusAll
  );

  const resetSummaryTable = () => {
    setSummaryKebun("");
    setSummaryJenis("");
    setSummaryStatusCalib("");
    setSummaryStatusRain("");
    setSummaryStatusAll("");
    setSummarySort(null);
  };

  // Tab 2 options, active fallbacks, local filters, and sort
  const manualOptions = useMemo(
    () => ({
      kebun: collectUniqueOptions(filteredManualDetails, (d) => d.kebun),
      match: collectUniqueOptions(filteredManualDetails, (d) => d.keteranganMatch),
      postCalib: collectUniqueOptions(
        filteredManualDetails,
        (d) => d.pascaKalibrasiTerakhir
      ),
      status: collectUniqueOptions(filteredManualDetails, (d) => d.statusTitik),
    }),
    [filteredManualDetails]
  );

  const activeManualKebun = resolveActiveOption(manualKebun, manualOptions.kebun);
  const activeManualMatch = resolveActiveOption(manualMatch, manualOptions.match);
  const activeManualPostCalib = resolveActiveOption(
    manualPostCalib,
    manualOptions.postCalib
  );
  const activeManualStatus = resolveActiveOption(manualStatus, manualOptions.status);

  const visibleManualDetails = useMemo(() => {
    const filtered = filterByExactFields(filteredManualDetails, [
      { selected: activeManualKebun, get: (d) => d.kebun },
      { selected: activeManualMatch, get: (d) => d.keteranganMatch },
      { selected: activeManualPostCalib, get: (d) => d.pascaKalibrasiTerakhir },
      { selected: activeManualStatus, get: (d) => d.statusTitik },
    ]);
    return sortRows(filtered, manualSort, MANUAL_SORT_TYPES);
  }, [
    filteredManualDetails,
    activeManualKebun,
    activeManualMatch,
    activeManualPostCalib,
    activeManualStatus,
    manualSort,
  ]);

  const hasManualTableFilter = Boolean(
    activeManualKebun ||
      activeManualMatch ||
      activeManualPostCalib ||
      activeManualStatus
  );

  const resetManualTable = () => {
    setManualKebun("");
    setManualMatch("");
    setManualPostCalib("");
    setManualStatus("");
    setManualSort(null);
  };

  // Tab 3 options, active fallbacks, local filters, and sort
  const rainOptions = useMemo(
    () => ({
      kebun: collectUniqueOptions(filteredRainDetails, (r) => r.kebun),
      source: collectUniqueOptions(filteredRainDetails, (r) => r.sumberHujan),
      status: collectUniqueOptions(filteredRainDetails, (r) => r.statusRespon),
    }),
    [filteredRainDetails]
  );

  const activeRainKebun = resolveActiveOption(rainKebun, rainOptions.kebun);
  const activeRainSource = resolveActiveOption(rainSource, rainOptions.source);
  const activeRainStatus = resolveActiveOption(rainStatus, rainOptions.status);

  const visibleRainDetails = useMemo(() => {
    const filtered = filterByExactFields(filteredRainDetails, [
      { selected: activeRainKebun, get: (r) => r.kebun },
      { selected: activeRainSource, get: (r) => r.sumberHujan },
      { selected: activeRainStatus, get: (r) => r.statusRespon },
    ]);
    return sortRows(filtered, rainSort, RAIN_SORT_TYPES);
  }, [
    filteredRainDetails,
    activeRainKebun,
    activeRainSource,
    activeRainStatus,
    rainSort,
  ]);

  const hasRainTableFilter = Boolean(
    activeRainKebun || activeRainSource || activeRainStatus
  );

  const resetRainTable = () => {
    setRainKebun("");
    setRainSource("");
    setRainStatus("");
    setRainSort(null);
  };

  // Tab 4a options, local filters, sort, and dynamic totals
  const allCoverageRecaps = useMemo(
    () => reportData?.coverageRecaps ?? [],
    [reportData?.coverageRecaps]
  );

  const recapCoverageOptions = useMemo(
    () => collectUniqueOptions(allCoverageRecaps, (c) => c.coverage),
    [allCoverageRecaps]
  );

  const activeRecapCoverage = resolveActiveOption(
    recapCoverage,
    recapCoverageOptions
  );

  const visibleCoverageRecaps = useMemo(() => {
    const filtered = allCoverageRecaps.filter((c) => {
      if (activeRecapCoverage && c.coverage.trim() !== activeRecapCoverage) {
        return false;
      }
      if (recapCondition === "ANOMALY" && c.totalStasiunAnomali === 0) {
        return false;
      }
      if (recapCondition === "CLEAN" && c.totalStasiunAnomali > 0) {
        return false;
      }
      return true;
    });
    return sortRows(filtered, recapSort, RECAP_SORT_TYPES);
  }, [allCoverageRecaps, activeRecapCoverage, recapCondition, recapSort]);

  const recapTotals = useMemo(() => {
    const acc = {
      totalStasiun: 0,
      akuratLolos: 0,
      perluKalibrasi: 0,
      anomaliHujan: 0,
      dataIoTKosong: 0,
      belumAdaManual: 0,
      totalStasiunAnomali: 0,
    };
    for (const c of visibleCoverageRecaps) {
      acc.totalStasiun += c.totalStasiun;
      acc.akuratLolos += c.akuratLolos;
      acc.perluKalibrasi += c.perluKalibrasi;
      acc.anomaliHujan += c.anomaliHujan;
      acc.dataIoTKosong += c.dataIoTKosong;
      acc.belumAdaManual += c.belumAdaManual;
      acc.totalStasiunAnomali += c.totalStasiunAnomali;
    }
    return {
      ...acc,
      persenAkurat:
        acc.totalStasiun > 0 ? (acc.akuratLolos / acc.totalStasiun) * 100 : 0,
      persenAnomali:
        acc.totalStasiun > 0
          ? (acc.totalStasiunAnomali / acc.totalStasiun) * 100
          : 0,
    };
  }, [visibleCoverageRecaps]);

  const hasRecapTableFilter = Boolean(activeRecapCoverage || recapCondition);

  const resetRecapTable = () => {
    setRecapCoverage("");
    setRecapCondition("");
    setRecapSort(null);
  };

  // Tab 4b weekly trend table sorting (chart keeps chronological order)
  const visibleWeeklyTrend = useMemo(
    () => sortRows(reportData?.weeklyTrend ?? [], trendSort, TREND_SORT_TYPES),
    [reportData?.weeklyTrend, trendSort]
  );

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
                    label: `Ringkasan stasiun (${visibleSummaries.length})`,
                  },
                  {
                    id: "manual",
                    label: `Detail pengukuran mingguan (${visibleManualDetails.length})`,
                  },
                  {
                    id: "rain",
                    label: `Evaluasi respon hujan (${visibleRainDetails.length})`,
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
                <TableFilterBar
                  fields={[
                    {
                      id: `${tableIdPrefix}-sum-kebun`,
                      label: "Kebun",
                      value: activeSummaryKebun,
                      options: summaryOptions.kebun,
                      allLabel: "Semua kebun",
                      onChange: setSummaryKebun,
                    },
                    {
                      id: `${tableIdPrefix}-sum-jenis`,
                      label: "Jenis",
                      value: activeSummaryJenis,
                      options: summaryOptions.jenis,
                      allLabel: "Semua jenis",
                      onChange: setSummaryJenis,
                    },
                    {
                      id: `${tableIdPrefix}-sum-kalib`,
                      label: "Status kalibrasi",
                      value: activeSummaryStatusCalib,
                      options: summaryOptions.statusKalibrasi,
                      allLabel: "Semua status kalibrasi",
                      onChange: setSummaryStatusCalib,
                    },
                    {
                      id: `${tableIdPrefix}-sum-hujan`,
                      label: "Status respon hujan",
                      value: activeSummaryStatusRain,
                      options: summaryOptions.statusHujan,
                      allLabel: "Semua status hujan",
                      onChange: setSummaryStatusRain,
                    },
                    {
                      id: `${tableIdPrefix}-sum-all`,
                      label: "Status keseluruhan",
                      value: activeSummaryStatusAll,
                      options: summaryOptions.statusKeseluruhan,
                      allLabel: "Semua status akhir",
                      onChange: setSummaryStatusAll,
                    },
                  ]}
                  shownCount={visibleSummaries.length}
                  totalCount={filteredSummaries.length}
                  itemLabel="stasiun"
                  activeSortLabel={formatActiveSortLabel(summarySort, SUMMARY_COL_LABELS)}
                  hasActiveControls={hasSummaryTableFilter || summarySort !== null}
                  onReset={resetSummaryTable}
                />
                <div className="overflow-auto max-h-[650px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px] sticky top-0 z-20">
                      <tr>
                        <th
                          scope="col"
                          className="py-2.5 px-3 border-b-2 border-black whitespace-nowrap sticky left-0 bg-[#1E3A5F] z-30"
                        >
                          Grafik
                        </th>
                        <SortableTh columnKey="coverage" label="Coverage" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="estCode" label="EstCode" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="kebun" label="Kebun" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="pieRecordId" label="Piezometer ID" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="block" label="Block" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="jenis" label="Jenis" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="deviceId" label="ID perangkat" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="namaStation" label="Nama stasiun" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="kalibrasiAktifM" label="Kalibrasi aktif (m)" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="tanggalKalibrasiTerakhir" label="Kalibrasi terakhir" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="jumlahDataIoT" label="Data IoT" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="jumlahManual" label="Manual" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="jumlahTerpasangkan" label="Terpasangkan" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="titikMelebihi3cm" label="Melebihi 3 cm" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="maeCm" label="MAE (cm)" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="rataBiasCm" label="Bias (cm)" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="maxSelisihAbsCm" label="Maks (cm)" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="selisihTerakhirCm" label="Terakhir (cm)" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="saranKalibrasiM" label="Saran kalibrasi (m)" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="statusKalibrasi" label="Status kalibrasi" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="jumlahEventHujan" label="Event hujan" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="eventDievaluasi" label="Dievaluasi" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="eventMerespon" label="Merespon" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="rasioResponHujanPct" label="Rasio (%)" align="right" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="statusHujan" label="Status respon hujan" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="statusKeseluruhan" label="Status keseluruhan" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="diagnosis" label="Diagnosis teknis" className="min-w-[280px]" sort={summarySort} onSort={(k) => setSummarySort((c) => nextSortState(c, k))} />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold bg-white">
                      {visibleSummaries.length === 0 ? (
                        <tr>
                          <td
                            colSpan={28}
                            className="py-8 px-4 text-center text-slate-700"
                          >
                            <p className="mb-3">
                              {hasSummaryTableFilter
                                ? "Tidak ada stasiun yang cocok dengan kombinasi filter tabel saat ini."
                                : "Tidak ada stasiun yang cocok dengan filter global saat ini."}
                            </p>
                            {hasSummaryTableFilter && (
                              <button
                                type="button"
                                onClick={resetSummaryTable}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-md border-2 border-black bg-[#FFE600] px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFF385]"
                              >
                                Reset filter tabel
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        visibleSummaries.map((s) => {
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
                <TableFilterBar
                  fields={[
                    {
                      id: `${tableIdPrefix}-man-kebun`,
                      label: "Kebun",
                      value: activeManualKebun,
                      options: manualOptions.kebun,
                      allLabel: "Semua kebun",
                      onChange: setManualKebun,
                    },
                    {
                      id: `${tableIdPrefix}-man-match`,
                      label: "Kecocokan",
                      value: activeManualMatch,
                      options: manualOptions.match,
                      allLabel: "Semua kecocokan",
                      onChange: setManualMatch,
                    },
                    {
                      id: `${tableIdPrefix}-man-post`,
                      label: "Pasca kalibrasi",
                      value: activeManualPostCalib,
                      options: manualOptions.postCalib,
                      allLabel: "Semua (Ya & Tidak)",
                      onChange: setManualPostCalib,
                    },
                    {
                      id: `${tableIdPrefix}-man-status`,
                      label: "Status titik",
                      value: activeManualStatus,
                      options: manualOptions.status,
                      allLabel: "Semua status titik",
                      onChange: setManualStatus,
                    },
                  ]}
                  shownCount={visibleManualDetails.length}
                  totalCount={filteredManualDetails.length}
                  itemLabel="pengukuran"
                  activeSortLabel={formatActiveSortLabel(manualSort, MANUAL_COL_LABELS)}
                  hasActiveControls={hasManualTableFilter || manualSort !== null}
                  onReset={resetManualTable}
                />
                <div className="overflow-auto max-h-[650px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px] sticky top-0 z-20">
                      <tr>
                        <SortableTh columnKey="coverage" label="Coverage" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="kebun" label="Kebun" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="pieRecordId" label="Piezometer ID" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="block" label="Block" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="waktuManual" label="Waktu manual (WIB)" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="manualCm" label="Manual (cm)" align="right" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="waktuIoT" label="Waktu IoT terdekat" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="iotCm" label="IoT (cm)" align="right" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="jarakWaktuJam" label="Jarak (jam)" align="right" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="keteranganMatch" label="Kecocokan" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="selisihCm" label="Selisih (cm)" align="right" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="absSelisihCm" label="Mutlak (cm)" align="right" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="kalibrasiSaatItuM" label="Kalibrasi (m)" align="right" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="saranKalibrasiM" label="Saran (m)" align="right" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="pascaKalibrasiTerakhir" label="Pasca kalibrasi" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="statusTitik" label="Status titik" sort={manualSort} onSort={(k) => setManualSort((c) => nextSortState(c, k))} />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold bg-white">
                      {visibleManualDetails.length === 0 ? (
                        <tr>
                          <td
                            colSpan={16}
                            className="py-8 px-4 text-center text-slate-700"
                          >
                            <p className="mb-3">
                              {hasManualTableFilter
                                ? "Tidak ada pengukuran manual yang cocok dengan filter tabel saat ini."
                                : "Belum ada data pengukuran manual pada filter ini."}
                            </p>
                            {hasManualTableFilter && (
                              <button
                                type="button"
                                onClick={resetManualTable}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-md border-2 border-black bg-[#FFE600] px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFF385]"
                              >
                                Reset filter tabel
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        visibleManualDetails.map((d, idx) => (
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
                <TableFilterBar
                  fields={[
                    {
                      id: `${tableIdPrefix}-rain-kebun`,
                      label: "Kebun",
                      value: activeRainKebun,
                      options: rainOptions.kebun,
                      allLabel: "Semua kebun",
                      onChange: setRainKebun,
                    },
                    {
                      id: `${tableIdPrefix}-rain-sumber`,
                      label: "Sumber hujan",
                      value: activeRainSource,
                      options: rainOptions.source,
                      allLabel: "Semua sumber hujan",
                      onChange: setRainSource,
                    },
                    {
                      id: `${tableIdPrefix}-rain-status`,
                      label: "Status respon",
                      value: activeRainStatus,
                      options: rainOptions.status,
                      allLabel: "Semua status respon",
                      onChange: setRainStatus,
                    },
                  ]}
                  shownCount={visibleRainDetails.length}
                  totalCount={filteredRainDetails.length}
                  itemLabel="kejadian hujan"
                  activeSortLabel={formatActiveSortLabel(rainSort, RAIN_COL_LABELS)}
                  hasActiveControls={hasRainTableFilter || rainSort !== null}
                  onReset={resetRainTable}
                />
                <div className="overflow-auto max-h-[650px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px] sticky top-0 z-20">
                      <tr>
                        <SortableTh columnKey="coverage" label="Coverage" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="kebun" label="Kebun" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="pieRecordId" label="Piezometer ID" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="eventKe" label="Event" align="right" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="mulaiHujan" label="Mulai hujan (WIB)" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="selesaiHujan" label="Selesai hujan (WIB)" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="totalHujanMm" label="Total (mm)" align="right" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="puncakHujanMm" label="Puncak (mm/jam)" align="right" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="sumberHujan" label="Sumber hujan" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="baselineTmatCm" label="TMAT awal (cm)" align="right" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="puncakNaikTmatCm" label="Terdangkal 6j (cm)" align="right" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="waktuPuncak" label="Waktu puncak" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="kenaikanCm" label="Kenaikan (cm)" align="right" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                        <SortableTh columnKey="statusRespon" label="Status respon" sort={rainSort} onSort={(k) => setRainSort((c) => nextSortState(c, k))} />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold bg-white">
                      {visibleRainDetails.length === 0 ? (
                        <tr>
                          <td
                            colSpan={14}
                            className="py-8 px-4 text-center text-slate-700"
                          >
                            <p className="mb-3">
                              {hasRainTableFilter
                                ? "Tidak ada kejadian hujan yang cocok dengan filter tabel saat ini."
                                : "Belum ada kejadian hujan minimal 1 mm pada filter ini."}
                            </p>
                            {hasRainTableFilter && (
                              <button
                                type="button"
                                onClick={resetRainTable}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-md border-2 border-black bg-[#FFE600] px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFF385]"
                              >
                                Reset filter tabel
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        visibleRainDetails.map((r, idx) => (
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
                  <TableFilterBar
                    fields={[
                      {
                        id: `${tableIdPrefix}-recap-cov`,
                        label: "Coverage",
                        value: activeRecapCoverage,
                        options: recapCoverageOptions,
                        allLabel: "Semua coverage",
                        onChange: setRecapCoverage,
                      },
                      {
                        id: `${tableIdPrefix}-recap-cond`,
                        label: "Kondisi",
                        value: recapCondition,
                        options: ["ANOMALY", "CLEAN"],
                        allLabel: "Semua kondisi",
                        optionLabels: {
                          ANOMALY: "Ada anomali",
                          CLEAN: "Tanpa anomali",
                        },
                        onChange: setRecapCondition,
                      },
                    ]}
                    shownCount={visibleCoverageRecaps.length}
                    totalCount={allCoverageRecaps.length}
                    itemLabel="coverage"
                    activeSortLabel={formatActiveSortLabel(recapSort, RECAP_COL_LABELS)}
                    hasActiveControls={hasRecapTableFilter || recapSort !== null}
                    onReset={resetRecapTable}
                  />
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#1E3A5F] text-white font-black uppercase text-[11px]">
                        <tr>
                          <SortableTh columnKey="coverage" label="Coverage" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="totalStasiun" label="Total stasiun" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="akuratLolos" label="Akurat" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="perluKalibrasi" label="Perlu kalibrasi" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="anomaliHujan" label="Anomali hujan" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="dataIoTKosong" label="IoT kosong" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="belumAdaManual" label="Tanpa manual" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="totalStasiunAnomali" label="Total anomali" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="persenAkurat" label="Akurat (%)" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                          <SortableTh columnKey="persenAnomali" label="Anomali (%)" align="right" sort={recapSort} onSort={(k) => setRecapSort((c) => nextSortState(c, k))} />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-bold bg-white">
                        {visibleCoverageRecaps.length === 0 ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="py-8 px-4 text-center text-slate-700"
                            >
                              <p className="mb-3">
                                Tidak ada coverage yang cocok dengan filter tabel saat ini.
                              </p>
                              {hasRecapTableFilter && (
                                <button
                                  type="button"
                                  onClick={resetRecapTable}
                                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-md border-2 border-black bg-[#FFE600] px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFF385]"
                                >
                                  Reset filter tabel
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : (
                          visibleCoverageRecaps.map((c) => (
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
                          ))
                        )}
                      </tbody>
                      {visibleCoverageRecaps.length > 1 && (
                        <tfoot>
                          <tr className="bg-[#FEF08A] font-black border-t-2 border-black">
                            <td className="py-2.5 px-3">Total</td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {recapTotals.totalStasiun}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {recapTotals.akuratLolos}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {recapTotals.perluKalibrasi}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {recapTotals.anomaliHujan}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {recapTotals.dataIoTKosong}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {recapTotals.belumAdaManual}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {recapTotals.totalStasiunAnomali}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {formatAngkaId(recapTotals.persenAkurat, 1)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right">
                              {formatAngkaId(recapTotals.persenAnomali, 1)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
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
                        {trendSort && (
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F4F0EA] border-b-2 border-black px-3 py-2">
                            <p className="text-xs font-bold font-mono text-[#334155]">
                              Urutan tabel:{" "}
                              <span className="inline-block rounded border border-black bg-[#FFE600] px-1.5 py-0.5 text-[10px] font-black text-black">
                                {formatActiveSortLabel(trendSort, TREND_COL_LABELS)}
                              </span>
                            </p>
                            <button
                              type="button"
                              onClick={() => setTrendSort(null)}
                              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-md border-2 border-black bg-white px-3 py-1.5 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFD1D1] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
                            >
                              Reset urutan
                            </button>
                          </div>
                        )}
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-100 border-b-2 border-black font-black uppercase text-[11px]">
                            <tr>
                              <SortableTh variant="light" columnKey="weekStart" label="Minggu (Senin)" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                              <SortableTh variant="light" columnKey="matchedPoints" label="Titik cocok" align="right" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                              <SortableTh variant="light" columnKey="exceedPoints" label="Titik > 3 cm" align="right" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                              <SortableTh variant="light" columnKey="avgAbsErrorCm" label="MAE (cm)" align="right" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                              <SortableTh variant="light" columnKey="avgBiasCm" label="Bias (cm)" align="right" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                              <SortableTh variant="light" columnKey="rainEvaluated" label="Hujan dievaluasi" align="right" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                              <SortableTh variant="light" columnKey="rainResponded" label="Merespon" align="right" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                              <SortableTh variant="light" columnKey="rainResponsePct" label="Respon (%)" align="right" sort={trendSort} onSort={(k) => setTrendSort((c) => nextSortState(c, k))} />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 font-bold">
                            {visibleWeeklyTrend.map((w) => (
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
