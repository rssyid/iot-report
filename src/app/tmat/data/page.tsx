"use client";

import React, { useState, useEffect, useMemo, useRef, useId } from "react";
import {
  Radio,
  Search,
  Filter,
  Calendar,
  Download,
  RefreshCw,
  MapPin,
  Clock,
  Battery,
  Wifi,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Activity,
  Maximize2,
  Sliders,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Brush,
  ReferenceLine,
  Legend,
} from "recharts";
import ExcelJS from "exceljs";
import { format, subDays, subHours, parseISO } from "date-fns";
import { PageHeader } from "@/components/ui/PageHeader";
import { PanelCard } from "@/components/ui/PanelCard";
import { InlineAlert } from "@/components/ui/InlineAlert";

interface TmatDevice {
  id: string;
  companyCode: string;
  deviceId: string;
  deviceName: string;
  estate: string;
  block: string;
  latitude: string | null;
  longitude: string | null;
  active: boolean;
  latestDate: string | null;
  latestHour: number | null;
  latestTmat: string | null;
  latestBattery: string | null;
  latestSignal: string | null;
  latestCh: string | null;
}

interface HourlyRecord {
  id: number;
  recordDate: string;
  recordHour: number;
  tmatValue: number | null;
  battery: number | null;
  signal: number | null;
  chRainfall: number | null;
  rawDateKey: string;
}

interface DeviceStats {
  totalRecords: number;
  validRecords: number;
  avgTmat: number | null;
  minTmat: number | null;
  maxTmat: number | null;
}

type RangePreset = "24H" | "7D" | "30D" | "YTD" | "CUSTOM";

export default function TmatDataPage() {
  const [devices, setDevices] = useState<TmatDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<TmatDevice | null>(null);
  const [isDevicesLoading, setIsDevicesLoading] = useState(true);

  // Filters for device list
  const [searchQuery, setSearchQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [estateFilter, setEstateFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE">("ACTIVE");

  // Chart Date Range & Data states
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const [preset, setPreset] = useState<RangePreset>("30D");
  const [startDate, setStartDate] = useState(
    format(subDays(new Date(), 30), "yyyy-MM-dd")
  );
  const [endDate, setEndDate] = useState(todayStr);

  const [hourlyData, setHourlyData] = useState<HourlyRecord[]>([]);
  const [deviceStats, setDeviceStats] = useState<DeviceStats | null>(null);
  const [isChartLoading, setIsChartLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [chartError, setChartError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [chartRetryTick, setChartRetryTick] = useState(0);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const guidePanelId = useId();

  // 1. Fetch devices list on load
  const loadDevices = async () => {
    setIsDevicesLoading(true);
    setFetchError(null);
    try {
      const res = await fetch(`/api/tmat/devices?_t=${Date.now()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Daftar sensor TMAT gagal dimuat. Coba lagi sebentar lagi.");
      }
      if (json.data && Array.isArray(json.data)) {
        setDevices(json.data);
        // Default select first active device if none selected
        if (!selectedDevice && json.data.length > 0) {
          const first = json.data.find((d: TmatDevice) => d.active) || json.data[0];
          setSelectedDevice(first);
        }
      }
    } catch (err: any) {
      setFetchError(err?.message || "Daftar sensor TMAT gagal dimuat. Coba lagi sebentar lagi.");
    } finally {
      setIsDevicesLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  // 2. Fetch chart data when selectedDevice, startDate, or endDate changes
  useEffect(() => {
    if (!selectedDevice) return;

    if (!startDate || !endDate || startDate > endDate) {
      setChartError("Tanggal mulai harus sama dengan atau sebelum tanggal akhir. Ubah salah satu tanggal.");
      setIsChartLoading(false);
      return;
    }

    let isMounted = true;
    const fetchChartData = async () => {
      setIsChartLoading(true);
      setChartError(null);
      try {
        const queryParams = new URLSearchParams({
          deviceId: selectedDevice.id,
          startDate,
          endDate,
          _t: String(Date.now()),
        });
        const res = await fetch(`/api/tmat/data?${queryParams.toString()}`);
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || "Data grafik TMAT gagal dimuat. Coba lagi sebentar lagi.");
        }
        if (isMounted && json.records) {
          setHourlyData(json.records);
          setDeviceStats(json.stats || null);
        }
      } catch (err: any) {
        if (isMounted) {
          setChartError(err?.message || "Data grafik TMAT gagal dimuat. Coba lagi sebentar lagi.");
        }
      } finally {
        if (isMounted) setIsChartLoading(false);
      }
    };

    fetchChartData();

    return () => {
      isMounted = false;
    };
  }, [selectedDevice, startDate, endDate, chartRetryTick]);

  // Handle Preset changes
  const applyPreset = (newPreset: RangePreset) => {
    setPreset(newPreset);
    setChartError(null);
    const today = new Date();
    const currentTodayStr = format(today, "yyyy-MM-dd");

    if (newPreset === "24H") {
      setStartDate(format(subDays(today, 1), "yyyy-MM-dd"));
      setEndDate(currentTodayStr);
    } else if (newPreset === "7D") {
      setStartDate(format(subDays(today, 7), "yyyy-MM-dd"));
      setEndDate(currentTodayStr);
    } else if (newPreset === "30D") {
      setStartDate(format(subDays(today, 30), "yyyy-MM-dd"));
      setEndDate(currentTodayStr);
    } else if (newPreset === "YTD") {
      setStartDate(`${today.getFullYear()}-01-01`);
      setEndDate(currentTodayStr);
    }
  };

  // Companies & Estates dropdown list
  const companiesList = useMemo(() => {
    const set = new Set<string>();
    devices.forEach((d) => set.add(d.companyCode));
    return Array.from(set).sort();
  }, [devices]);

  const estatesList = useMemo(() => {
    const set = new Set<string>();
    devices
      .filter((d) => companyFilter === "ALL" || d.companyCode === companyFilter)
      .forEach((d) => set.add(d.estate));
    return Array.from(set).sort();
  }, [devices, companyFilter]);

  // Filtered devices list for the left sidebar
  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (companyFilter !== "ALL" && d.companyCode !== companyFilter) return false;
      if (estateFilter !== "ALL" && d.estate !== estateFilter) return false;
      if (statusFilter === "ACTIVE" && !d.active) return false;

      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        return (
          d.deviceName.toLowerCase().includes(q) ||
          d.deviceId.toLowerCase().includes(q) ||
          d.estate.toLowerCase().includes(q) ||
          d.block.toLowerCase().includes(q) ||
          d.companyCode.toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [devices, companyFilter, estateFilter, statusFilter, searchQuery]);

  // Prepare chart formatted data
  const chartPoints = useMemo(() => {
    return hourlyData.map((d) => {
      const timeStr = `${String(d.recordHour).padStart(2, "0")}:00`;
      const dateParts = d.recordDate.split("-");
      const shortDate = `${dateParts[2]}/${dateParts[1]}`;
      return {
        ...d,
        label: `${shortDate} ${timeStr}`,
        fullTimestamp: `${d.recordDate} ${timeStr}`,
        displayTmat: d.tmatValue !== null ? Number(d.tmatValue.toFixed(2)) : null,
      };
    });
  }, [hourlyData]);

  // Export Excel
  const handleExportExcel = async () => {
    if (!selectedDevice || hourlyData.length === 0) return;
    setIsExporting(true);
    setActionError(null);

    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "IoT Water Management";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet("Data TMAT", {
        views: [{ showGridLines: true }],
      });

      // Title & Meta headers
      sheet.addRow(["LAPORAN TELEMETRI TINGGI MUKA AIR TANAH (TMAT)"]);
      sheet.addRow([`Nama perangkat: ${selectedDevice.deviceName}`]);
      sheet.addRow([
        `PT: ${selectedDevice.companyCode} | Estate: ${selectedDevice.estate} | Blok: ${selectedDevice.block} | ID perangkat: ${selectedDevice.deviceId}`,
      ]);
      sheet.addRow([`Periode: ${startDate} sampai ${endDate}`]);
      sheet.addRow([
        `Rata-rata TMAT: ${deviceStats?.avgTmat ?? "-"} cm | Terendah: ${deviceStats?.minTmat ?? "-"} cm | Tertinggi: ${deviceStats?.maxTmat ?? "-"} cm`,
      ]);
      sheet.addRow([]); // Blank row

      // Table Header
      const headerRow = sheet.addRow([
        "No",
        "Tanggal",
        "Jam",
        "Waktu lengkap",
        "TMAT (cm)",
        "Baterai (V)",
        "Sinyal",
        "Curah hujan (mm)",
      ]);

      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF0F172A" },
        };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      });

      // Add Data Rows
      hourlyData.forEach((row, idx) => {
        const timeStr = `${String(row.recordHour).padStart(2, "0")}:00`;
        const r = sheet.addRow([
          idx + 1,
          row.recordDate,
          row.recordHour,
          `${row.recordDate} ${timeStr}`,
          row.tmatValue !== null ? Number(row.tmatValue.toFixed(2)) : "",
          row.battery !== null ? row.battery : "",
          row.signal !== null ? row.signal : "",
          row.chRainfall !== null ? row.chRainfall : "",
        ]);

        r.alignment = { vertical: "middle" };
        r.getCell(1).alignment = { horizontal: "center" };
        r.getCell(2).alignment = { horizontal: "center" };
        r.getCell(3).alignment = { horizontal: "center" };
        r.getCell(5).alignment = { horizontal: "right" };
        r.getCell(6).alignment = { horizontal: "right" };
        r.getCell(7).alignment = { horizontal: "right" };
        r.getCell(8).alignment = { horizontal: "right" };
      });

      // Format column widths
      sheet.columns = [
        { width: 8 },
        { width: 14 },
        { width: 8 },
        { width: 20 },
        { width: 16 },
        { width: 14 },
        { width: 12 },
        { width: 18 },
      ];

      // Download buffer
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `TMAT_${selectedDevice.companyCode}_${selectedDevice.deviceId}_${startDate}_${endDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setActionError(err?.message || "File Excel gagal dibuat. Coba unduh lagi.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Data TMAT"
        subtitle="Pantau tinggi muka air tanah (Holykell)"
        icon={<Radio className="h-5 w-5" />}
        iconBg="#86EFAC"
        actions={
          <button
            type="button"
            onClick={loadDevices}
            disabled={isDevicesLoading}
            className="px-3.5 py-2 border-2 border-black rounded-xl bg-white hover:bg-[#FFE600] font-black text-xs uppercase text-black shadow-[2.5px_2.5px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none flex items-center gap-2 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-4 w-4 ${isDevicesLoading ? "animate-spin motion-reduce:animate-none" : ""}`} />
            <span>Segarkan</span>
          </button>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        {fetchError && (
          <InlineAlert
            variant="error"
            title="Daftar sensor gagal dimuat"
            message={fetchError}
            action={{ label: "Coba lagi", onClick: loadDevices }}
            onDismiss={() => setFetchError(null)}
          />
        )}

        {actionError && (
          <InlineAlert
            variant="error"
            title="Data gagal diunduh"
            message={actionError}
            onDismiss={() => setActionError(null)}
          />
        )}

        {/* Filter Bar */}
        <PanelCard noPadding>
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
              {/* Search Device */}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-600" />
                <input
                  type="text"
                  aria-label="Cari nama sensor, ID perangkat, Estate, atau blok"
                  placeholder="Cari nama sensor, ID perangkat, Estate, blok"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white border border-black rounded-lg text-xs font-bold text-black placeholder:text-slate-600 focus:bg-[#FFF385]"
                />
              </div>

              {/* Company Filter */}
              <select
                aria-label="Saring perusahaan"
                value={companyFilter}
                onChange={(e) => {
                  setCompanyFilter(e.target.value);
                  setEstateFilter("ALL");
                }}
                className="bg-white border border-black rounded-lg px-3 py-2 text-xs font-black uppercase text-black focus:bg-[#FFF385]"
              >
                <option value="ALL">Semua perusahaan</option>
                {companiesList.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              {/* Estate Filter */}
              <select
                aria-label="Saring Estate"
                value={estateFilter}
                onChange={(e) => setEstateFilter(e.target.value)}
                className="bg-white border border-black rounded-lg px-3 py-2 text-xs font-black uppercase text-black focus:bg-[#FFF385]"
              >
                <option value="ALL">Semua Estate</option>
                {estatesList.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>

              {/* Status Filter */}
              <select
                aria-label="Saring status sensor"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="bg-white border border-black rounded-lg px-3 py-2 text-xs font-black uppercase text-black focus:bg-[#FFF385]"
              >
                <option value="ACTIVE">Hanya sensor aktif</option>
                <option value="ALL">Semua sensor</option>
              </select>
            </div>

            <div className="text-xs font-black text-slate-700 uppercase tracking-wider">
              {filteredDevices.length} dari {devices.length} sensor
            </div>
          </div>
        </PanelCard>

        {/* Master-Detail Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Devices List Panel (4 Columns) */}
          <PanelCard
            title="Daftar sensor TMAT"
            subtitle="Pilih sensor untuk melihat grafik"
            icon={<Radio className="h-4 w-4" />}
            headerBg="#F4F0EA"
            noPadding
            className="lg:col-span-4"
          >
            {/* Scrollable list items */}
            <div className="overflow-y-auto max-h-[720px] divide-y divide-black/15 p-2 space-y-1">
              {isDevicesLoading ? (
                <div className="py-12 text-center text-slate-700">
                  <RefreshCw className="h-5 w-5 animate-spin motion-reduce:animate-none mx-auto mb-2 text-black" />
                  <span className="text-xs font-bold">Memuat daftar sensor...</span>
                </div>
              ) : filteredDevices.length === 0 ? (
                <div className="py-12 text-center text-slate-600 text-xs font-bold">
                  Tidak ada sensor yang cocok. Ubah kata kunci atau saringan.
                </div>
              ) : (
                filteredDevices.map((dev) => {
                  const isSelected = selectedDevice?.id === dev.id;
                  return (
                    <button
                      type="button"
                      key={dev.id}
                      onClick={() => setSelectedDevice(dev)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors flex flex-col gap-1.5 ${
                        isSelected
                          ? "bg-[#FFE600] border-black"
                          : "bg-white border-transparent hover:border-black/40 hover:bg-[#F4F0EA]"
                      }`}
                    >
                      {/* Top Row: Company & Estate Badges */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded font-black text-[10px] border ${
                              isSelected
                                ? "bg-black text-white border-black"
                                : "bg-[#F4F0EA] text-black border-black/30"
                            }`}
                          >
                            {dev.companyCode}
                          </span>
                          <span className="px-1.5 py-0.5 rounded font-bold text-[10px] bg-blue-100 text-blue-900 border border-black/25">
                            Estate: {dev.estate}
                          </span>
                          <span className="px-1.5 py-0.5 rounded font-bold text-[10px] bg-amber-100 text-amber-900 border border-black/25">
                            Blok: {dev.block}
                          </span>
                        </div>

                        {/* Status indicator */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`inline-block w-2.5 h-2.5 rounded-full border border-black ${
                              dev.active ? "bg-emerald-500" : "bg-slate-300"
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`border border-black rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${
                              dev.active
                                ? "bg-[#86EFAC] text-black"
                                : "bg-slate-200 text-slate-800"
                            }`}
                          >
                            {dev.active ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                      </div>

                      {/* Middle: Device Name */}
                      <div className="font-mono text-xs font-black truncate text-black">
                        {dev.deviceName}
                      </div>

                      {/* Bottom: ID & Latest Value */}
                      <div className="flex items-center justify-between text-[11px] pt-0.5">
                        <span className="font-mono font-bold text-slate-600">
                          ID: {dev.deviceId}
                        </span>

                        {dev.latestTmat !== null ? (
                          <span className="font-black text-black">
                            {Number(dev.latestTmat).toFixed(1)} cm
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-600 italic">Belum ada data</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </PanelCard>

          {/* RIGHT: Detail View & Interactive Line Chart (8 Columns) */}
          <div className="lg:col-span-8 space-y-5">
            {selectedDevice ? (
              <>
                {/* Device Info Card */}
                <PanelCard>
                  <div className="space-y-4">
                    {/* Header row */}
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/20 pb-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-md border border-black bg-[#FFE600] font-black text-xs uppercase text-black">
                            {selectedDevice.companyCode}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md border border-black bg-blue-50 font-bold text-xs text-blue-900">
                            Estate: {selectedDevice.estate}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md border border-black bg-amber-50 font-bold text-xs text-amber-900">
                            Blok: {selectedDevice.block}
                          </span>
                        </div>

                        <h2 className="text-lg font-black font-mono mt-1.5 text-black">
                          {selectedDevice.deviceName}
                        </h2>
                        <p className="text-xs font-mono text-slate-600">
                          ID Holykell: <span className="font-bold text-black">{selectedDevice.deviceId}</span>
                        </p>
                      </div>

                      {/* Telemetri Snapshot Header */}
                      <div className="flex items-center gap-3">
                        {selectedDevice.latitude && selectedDevice.longitude && (
                          <div className="text-right text-[11px] font-mono text-slate-700 hidden sm:block">
                            <div className="flex items-center gap-1 justify-end font-bold text-emerald-900">
                              <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                              {Number(selectedDevice.latitude).toFixed(4)}, {Number(selectedDevice.longitude).toFixed(4)}
                            </div>
                          </div>
                        )}

                        <div className="p-2.5 rounded-lg border border-black bg-[#86EFAC] text-right">
                          <span className="block text-[10px] font-black uppercase text-black">
                            TMAT terkini
                          </span>
                          <span className="text-xl font-black text-black">
                            {selectedDevice.latestTmat !== null
                              ? `${Number(selectedDevice.latestTmat).toFixed(1)} cm`
                              : "-"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 4 Summary Stats Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 bg-[#F4F0EA] border border-black rounded-lg">
                        <span className="text-[10px] font-black uppercase text-slate-700 block">
                          Rata-rata periode
                        </span>
                        <span className="text-base font-black text-black mt-0.5 block">
                          {deviceStats?.avgTmat !== null && deviceStats?.avgTmat !== undefined
                            ? `${deviceStats.avgTmat} cm`
                            : "-"}
                        </span>
                      </div>

                      <div className="p-3 bg-[#F4F0EA] border border-black rounded-lg">
                        <span className="text-[10px] font-black uppercase text-slate-700 block">
                          TMAT maksimum
                        </span>
                        <span className="text-base font-black text-blue-800 mt-0.5 block">
                          {deviceStats?.maxTmat !== null && deviceStats?.maxTmat !== undefined
                            ? `${deviceStats.maxTmat} cm`
                            : "-"}
                        </span>
                        <span className="text-[10px] font-bold text-slate-600 block mt-0.5">
                          Air paling dekat permukaan
                        </span>
                      </div>

                      <div className="p-3 bg-[#F4F0EA] border border-black rounded-lg">
                        <span className="text-[10px] font-black uppercase text-slate-700 block">
                          TMAT minimum
                        </span>
                        <span className="text-base font-black text-rose-800 mt-0.5 block">
                          {deviceStats?.minTmat !== null && deviceStats?.minTmat !== undefined
                            ? `${deviceStats.minTmat} cm`
                            : "-"}
                        </span>
                        <span className="text-[10px] font-bold text-slate-600 block mt-0.5">
                          Air paling dalam
                        </span>
                      </div>

                      <div className="p-3 bg-[#F4F0EA] border border-black rounded-lg">
                        <span className="text-[10px] font-black uppercase text-slate-700 block">
                          Total titik jam
                        </span>
                        <span className="text-base font-black text-black mt-0.5 block">
                          {deviceStats?.totalRecords ?? 0} Jam
                        </span>
                      </div>
                    </div>
                  </div>
                </PanelCard>

                {/* Chart & Timeline Controls Card */}
                <PanelCard>
                  <div className="space-y-4">
                    {/* Control bar: Presets & Date Range */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/20 pb-3">
                      {/* Presets */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black uppercase text-slate-700 mr-1 flex items-center gap-1">
                          <Sliders className="h-3.5 w-3.5" />
                          Rentang:
                        </span>
                        {(["24H", "7D", "30D", "YTD"] as RangePreset[]).map((p) => {
                          const labels: Record<RangePreset, string> = {
                            "24H": "24 Jam",
                            "7D": "7 Hari",
                            "30D": "30 Hari",
                            YTD: `Tahun ${new Date().getFullYear()}`,
                            CUSTOM: "Atur sendiri",
                          };
                          const isActive = preset === p;
                          return (
                            <button
                              type="button"
                              key={p}
                              onClick={() => applyPreset(p)}
                              className={`px-3 py-1.5 rounded-lg border border-black text-xs font-black uppercase transition ${
                                isActive
                                  ? "bg-[#FFE600] text-black shadow-[2px_2px_0px_0px_#000]"
                                  : "bg-white text-black hover:bg-[#F4F0EA]"
                              }`}
                            >
                              {labels[p]}
                            </button>
                          );
                        })}
                      </div>

                      {/* Custom Date Pickers & Export */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 bg-white border border-black rounded-lg px-2.5 py-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-700" />
                          <input
                            type="date"
                            aria-label="Tanggal mulai"
                            min="2025-01-01"
                            max={endDate}
                            value={startDate}
                            onChange={(e) => {
                              setStartDate(e.target.value);
                              setPreset("CUSTOM");
                            }}
                            className="bg-transparent rounded px-1 text-xs font-bold text-black focus:bg-[#FFF385]"
                          />
                          <span className="text-slate-600 font-bold text-xs">sampai</span>
                          <input
                            type="date"
                            aria-label="Tanggal akhir"
                            min={startDate}
                            max={todayStr}
                            value={endDate}
                            onChange={(e) => {
                              setEndDate(e.target.value);
                              setPreset("CUSTOM");
                            }}
                            className="bg-transparent rounded px-1 text-xs font-bold text-black focus:bg-[#FFF385]"
                          />
                        </div>

                        {/* Export Excel Button */}
                        <button
                          type="button"
                          onClick={handleExportExcel}
                          disabled={isExporting || hourlyData.length === 0}
                          className="px-3.5 py-1.5 border-2 border-black rounded-lg bg-[#00E599] hover:bg-emerald-300 text-black font-black text-xs uppercase shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none flex items-center gap-1.5 disabled:opacity-50 transition"
                          title="Unduh rekaman per jam ke file Excel"
                        >
                          <Download className="h-3.5 w-3.5 text-black" />
                          <span className="hidden sm:inline">
                            {isExporting ? "Mengunduh..." : "Unduh Excel"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {chartError && (
                      <InlineAlert
                        variant="error"
                        title="Grafik gagal dimuat"
                        message={chartError}
                        action={{
                          label: "Coba lagi",
                          onClick: () => setChartRetryTick((t) => t + 1),
                        }}
                        onDismiss={() => setChartError(null)}
                      />
                    )}

                    {/* Instruction banner for Zoom & Pan */}
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 bg-[#FFF385]/60 border border-black rounded-lg px-3 py-1.5">
                      <span className="flex items-center gap-1.5 text-black">
                        <Maximize2 className="h-3.5 w-3.5 text-black" />
                        <strong>Zoom dan geser grafik:</strong> Geser pegangan slider di bawah grafik untuk memperbesar rentang jam tertentu.
                      </span>
                      <span className="text-[10px] text-slate-700 hidden md:inline">
                        {hourlyData.length} titik data terbaca
                      </span>
                    </div>

                    {/* Panduan Zonasi & Polaritas TMAT (Collapsible) */}
                    <div className="border-2 border-black rounded-lg bg-[#F4F0EA] overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={isGuideOpen}
                        aria-controls={guidePanelId}
                        onClick={() => setIsGuideOpen((prev) => !prev)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs font-black uppercase tracking-tight text-black hover:bg-[#FFF385] transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <HelpCircle className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />
                          <span>Panduan zona dan arah angka TMAT</span>
                        </span>
                        <ChevronRight
                          className={`h-4 w-4 shrink-0 text-black transition-transform ${
                            isGuideOpen ? "rotate-90" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isGuideOpen && (
                        <div
                          id={guidePanelId}
                          className="border-t-2 border-black bg-[#FFFDF5] p-3 space-y-2.5 text-[11px] font-bold text-slate-800"
                        >
                          <div className="space-y-1">
                            <p className="text-black font-black uppercase text-[10px]">
                              Cara membaca kedalaman (sumbu Y dibalik):
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-800">
                              <li>
                                <span className="font-black text-black">Garis acuan 0 cm</span> menandakan permukaan tanah gambut.
                              </li>
                              <li>
                                <span className="font-black text-black">Nilai negatif (&lt; 0 cm)</span> berarti air meluap di atas permukaan tanah (banjir atau tergenang di atas lahan).
                              </li>
                              <li>
                                <span className="font-black text-black">Nilai positif (&gt; 0 cm)</span> berarti muka air berada di bawah permukaan tanah. Semakin besar angkanya, semakin dalam dan kering kondisi lahan.
                              </li>
                            </ul>
                          </div>

                          <div className="space-y-1">
                            <span className="text-black font-black uppercase text-[10px] block">
                              Zona ambang batas TMAT:
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono font-black">
                              <span className="px-2 py-0.5 rounded border border-black bg-[#000000] text-white">
                                Banjir (&lt; 0 cm)
                              </span>
                              <span className="px-2 py-0.5 rounded border border-black bg-[#2563EB] text-white">
                                Tergenang (0-40 cm)
                              </span>
                              <span className="px-2 py-0.5 rounded border border-black bg-[#06B6D4] text-black">
                                A Tergenang (41-45 cm)
                              </span>
                              <span className="px-2 py-0.5 rounded border border-black bg-[#4D7C0F] text-white">
                                Normal (46-60 cm)
                              </span>
                              <span className="px-2 py-0.5 rounded border border-black bg-[#FFE600] text-black">
                                A Kering (61-65 cm)
                              </span>
                              <span className="px-2 py-0.5 rounded border border-black bg-[#DC2626] text-white">
                                Kering (&gt; 65 cm)
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Main Interactive Recharts Line Chart */}
                    <div className="w-full h-[420px] pt-2">
                      {isChartLoading ? (
                        <div className="h-full flex flex-col items-center justify-center text-slate-700">
                          <RefreshCw className="h-7 w-7 animate-spin motion-reduce:animate-none mb-2 text-black" />
                          <span className="text-xs font-bold">Memuat data per jam...</span>
                        </div>
                      ) : hourlyData.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-slate-600">
                          <AlertCircle className="h-8 w-8 mb-2 stroke-[1.5]" />
                          <span className="text-xs font-bold">
                            Tidak ada rekaman telemetri pada rentang tanggal ini. Pilih rentang tanggal lain.
                          </span>
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            data={chartPoints}
                            margin={{ top: 10, right: 15, left: -10, bottom: 25 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 10, fill: "#334155", fontWeight: 700 }}
                              interval="preserveStartEnd"
                              minTickGap={40}
                            />
                            <YAxis
                              reversed={true}
                              domain={[(dataMin: number) => Math.min(0, Math.floor(dataMin || 0)), "auto"]}
                              tick={{ fontSize: 10, fill: "#334155", fontWeight: 700 }}
                              unit=" cm"
                            />
                            <ReferenceLine
                              y={0}
                              stroke="#0F172A"
                              strokeWidth={2}
                              strokeDasharray="4 4"
                              label={{
                                value: "Permukaan Tanah (0 cm)",
                                position: "insideTopLeft",
                                fill: "#0F172A",
                                fontSize: 10,
                                fontWeight: 800,
                              }}
                            />
                            <Tooltip
                              content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                  const p = payload[0].payload as any;
                                  return (
                                    <div className="bg-[#FFFDF5] border-2 border-black rounded-xl p-3 shadow-[4px_4px_0px_0px_#000] text-xs space-y-1.5 min-w-[200px]">
                                      <div className="font-mono font-black text-black border-b border-black/20 pb-1 flex items-center justify-between">
                                        <span>{p.fullTimestamp} WIB</span>
                                      </div>
                                      <div className="flex items-center justify-between text-blue-900 font-bold">
                                        <span>TMAT Air:</span>
                                        <span className="font-black text-sm">
                                          {p.displayTmat !== null ? `${p.displayTmat} cm` : "-"}
                                        </span>
                                      </div>
                                      {p.battery !== null && (
                                        <div className="flex items-center justify-between text-slate-700 text-[11px]">
                                          <span className="flex items-center gap-1">
                                            <Battery className="h-3 w-3" /> Baterai:
                                          </span>
                                          <span className="font-bold">{p.battery} V</span>
                                        </div>
                                      )}
                                      {p.signal !== null && (
                                        <div className="flex items-center justify-between text-slate-700 text-[11px]">
                                          <span className="flex items-center gap-1">
                                            <Wifi className="h-3 w-3" /> Sinyal:
                                          </span>
                                          <span className="font-bold">{p.signal}</span>
                                        </div>
                                      )}
                                      {p.chRainfall !== null && (
                                        <div className="flex items-center justify-between text-slate-700 text-[11px]">
                                          <span>Curah Hujan (CH):</span>
                                          <span className="font-bold">{p.chRainfall} mm</span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                }
                                return null;
                              }}
                            />
                            <Legend
                              verticalAlign="top"
                              align="right"
                              wrapperStyle={{ paddingBottom: 8, fontSize: 11, fontWeight: 700 }}
                            />
                            <Line
                              type="monotone"
                              name="Kedalaman TMAT (cm)"
                              dataKey="displayTmat"
                              stroke="#0284C7"
                              strokeWidth={2.5}
                              dot={false}
                              activeDot={{ r: 5, stroke: "#000", strokeWidth: 2, fill: "#FFE600" }}
                            />
                            {/* Interactive Zoom Brush (Mini-map timeline) */}
                            <Brush
                              dataKey="label"
                              height={28}
                              stroke="#000000"
                              fill="#F1F5F9"
                              travellerWidth={10}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                </PanelCard>
              </>
            ) : (
              <PanelCard className="text-center">
                <div className="py-8">
                  <Radio className="h-10 w-10 mx-auto text-slate-600 mb-3" />
                  <p className="font-black text-sm text-slate-700">
                    Pilih sensor dari daftar di sebelah kiri untuk melihat informasi lengkap dan grafik fluktuasi TMAT.
                  </p>
                </div>
              </PanelCard>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
