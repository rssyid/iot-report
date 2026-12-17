"use client";

import React, { useState, useEffect } from "react";
import {
  RefreshCw,
  Database,
  Radio,
  Building2,
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Timer,
} from "lucide-react";
import SyncModal from "@/components/SyncModal";
import TmatSyncModal from "@/components/TmatSyncModal";
import TmatAccuracySyncModal from "@/components/TmatAccuracySyncModal";
import SettingNavTabs from "@/components/SettingNavTabs";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";

type CompanyOption = {
  company_code: string;
  company_name: string;
};

interface RainBatch {
  id: string;
  requestedStartDate: string;
  requestedEndDate: string;
  companyCount: number;
  successCount: number;
  failedCount: number;
  totalRows: number;
  status: "running" | "completed" | "partial" | "failed";
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

interface TmatBatch {
  id: string;
  requestedStartDate: string;
  requestedEndDate: string;
  deviceCount: number;
  successCount: number;
  failedCount: number;
  totalRows: number;
  status: "running" | "completed" | "partial" | "failed";
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

interface TmatAccuracyBatch {
  id: string;
  requestedStartDate: string;
  requestedEndDate: string;
  coverageFilter: string;
  coverageCount: number;
  successCount: number;
  failedCount: number;
  stationsCount: number;
  iotRows: number;
  manualRows: number;
  rainRows: number;
  status: "running" | "completed" | "partial" | "failed";
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export default function SettingSyncPage() {
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isTmatModalOpen, setIsTmatModalOpen] = useState(false);
  const [isAccuracyModalOpen, setIsAccuracyModalOpen] = useState(false);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [stats, setStats] = useState<{
    records: number;
    stations: number;
    companiesCount: number;
    latestDate: string | null;
  }>({
    records: 0,
    stations: 0,
    companiesCount: 0,
    latestDate: null,
  });

  const [tmatStats, setTmatStats] = useState<{
    totalHourly: number;
    devicesCount: number;
    companiesCount: number;
    latestDate: string;
  }>({
    totalHourly: 0,
    devicesCount: 0,
    companiesCount: 0,
    latestDate: "-",
  });

  const [rainBatches, setRainBatches] = useState<RainBatch[]>([]);
  const [tmatBatches, setTmatBatches] = useState<TmatBatch[]>([]);
  const [accBatches, setAccBatches] = useState<TmatAccuracyBatch[]>([]);
  const [accStats, setAccStats] = useState<{
    stationsCount: number;
    iotRows: number;
    manualRows: number;
    rainRows: number;
    latestRecordAt: string | null;
    credentialsConfigured: boolean;
    needsMigration: boolean;
  }>({
    stationsCount: 0,
    iotRows: 0,
    manualRows: 0,
    rainRows: 0,
    latestRecordAt: null,
    credentialsConfigured: true,
    needsMigration: false,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocalSyncingRain, setIsLocalSyncingRain] = useState(false);
  const [isLocalSyncingTmat, setIsLocalSyncingTmat] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const loadInfo = async () => {
    setIsRefreshing(true);
    setFetchError(null);
    try {
      const now = Date.now();
      const [cRes, sRes, tRes, bRes, rRes, accRes] = await Promise.all([
        fetch("/api/companies"),
        fetch(`/api/rainfall/summary?_t=${now}`),
        fetch("/api/tmat/devices"),
        fetch(`/api/tmat/sync?_t=${now}`),
        fetch(`/api/sync?_t=${now}`),
        fetch(`/api/report/tmat-accuracy/sync?_t=${now}`),
      ]);
      const responses = [
        { name: "perusahaan", res: cRes },
        { name: "ringkasan curah hujan", res: sRes },
        { name: "perangkat TMAT", res: tRes },
        { name: "riwayat TMAT", res: bRes },
        { name: "riwayat sinkronisasi", res: rRes },
      ];
      const failed = responses.filter((item) => !item.res.ok);
      if (failed.length > 0) {
        throw new Error(
          `Data ${failed.map((f) => f.name).join(", ")} belum bisa dimuat (HTTP ${failed[0].res.status}). Coba lagi sebentar lagi.`
        );
      }
      const cJson = await cRes.json();
      const sJson = await sRes.json();
      const tJson = await tRes.json();
      const bJson = await bRes.json();
      const rJson = await rRes.json();

      if (cJson.data) {
        setCompanies(cJson.data);
        setStats((prev) => ({
          ...prev,
          companiesCount: cJson.data.length,
        }));
      }
      if (sJson && !sJson.error) {
        setStats((prev) => ({
          ...prev,
          records: sJson.totalRecords ?? prev.records,
          stations: sJson.stationCount ?? prev.stations,
          latestDate: sJson.latestObservedDate ?? prev.latestDate,
        }));
      }
      let tmatCompanyCount = 0;
      if (Array.isArray(tJson.data)) {
        const companySet = new Set(
          (tJson.data as Array<{ companyCode?: string }>)
            .map((d) => d.companyCode)
            .filter((code): code is string => Boolean(code))
        );
        tmatCompanyCount = companySet.size;
        setTmatStats((prev) => ({
          ...prev,
          devicesCount: tJson.data.length,
          companiesCount: tmatCompanyCount,
        }));
      }
      if (bJson.summary) {
        setTmatStats((prev) => ({
          totalHourly: bJson.summary.totalHourlyRecords,
          devicesCount: bJson.summary.activeDevicesCount,
          companiesCount: tmatCompanyCount || prev.companiesCount,
          latestDate: bJson.summary.latestDate
            ? `${bJson.summary.latestDate} ${String(bJson.summary.latestHour ?? 0).padStart(2, "0")}:00`
            : "-",
        }));
      }
      if (bJson.data && Array.isArray(bJson.data)) {
        setTmatBatches(bJson.data);
      }
      if (rJson.data && Array.isArray(rJson.data)) {
        setRainBatches(rJson.data);
      }
      if (accRes.ok) {
        const accJson = await accRes.json();
        if (Array.isArray(accJson.data)) {
          setAccBatches(accJson.data);
        }
        if (accJson.summary) {
          setAccStats({
            stationsCount: accJson.summary.stationsCount ?? 0,
            iotRows: accJson.summary.iotRows ?? 0,
            manualRows: accJson.summary.manualRows ?? 0,
            rainRows: accJson.summary.rainRows ?? 0,
            latestRecordAt: accJson.summary.latestRecordAt ?? null,
            credentialsConfigured: accJson.summary.credentialsConfigured ?? true,
            needsMigration: false,
          });
        }
      } else if (accRes.status === 503) {
        setAccStats((prev) => ({ ...prev, needsMigration: true }));
      }
    } catch (err) {
      console.error("Error loading sync info:", err);
      setFetchError(
        err instanceof Error ? err.message : "Status sinkronisasi belum bisa dimuat. Coba lagi sebentar lagi."
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadInfo();

    const handleSyncStarted = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const type = detail?.type;
      setSyncError(null);
      if (type === "rainfall") setIsLocalSyncingRain(true);
      if (type === "tmat") setIsLocalSyncingTmat(true);
    };

    const handleSyncComplete = () => {
      setSyncError(null);
      setIsLocalSyncingRain(false);
      setIsLocalSyncingTmat(false);
      loadInfo();
    };

    const handleSyncError = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const errMsg =
        typeof detail?.error === "string" && detail.error.trim().length > 0
          ? detail.error.trim()
          : "Sinkronisasi terhenti karena ada masalah. Coba jalankan lagi.";
      setSyncError(errMsg);
      setIsLocalSyncingRain(false);
      setIsLocalSyncingTmat(false);
      loadInfo();
    };

    window.addEventListener("iot:sync-started", handleSyncStarted);
    window.addEventListener("iot:sync-complete", handleSyncComplete);
    window.addEventListener("iot:sync-error", handleSyncError);

    return () => {
      window.removeEventListener("iot:sync-started", handleSyncStarted);
      window.removeEventListener("iot:sync-complete", handleSyncComplete);
      window.removeEventListener("iot:sync-error", handleSyncError);
    };
  }, []);

  // Check if any TMAT or Rainfall sync is currently running (with 10-minute freshness guard)
  const isRecent = (dateStr: string) => {
    try {
      return Date.now() - new Date(dateStr).getTime() < 10 * 60 * 1000;
    } catch {
      return false;
    }
  };
  const runningBatch = tmatBatches.find((b) => b.status === "running" && isRecent(b.startedAt));
  const runningRainBatch = rainBatches.find((b) => b.status === "running" && isRecent(b.startedAt));

  // Auto-poll if a TMAT batch is running
  useEffect(() => {
    if (!runningBatch) return;

    const timer = setInterval(() => {
      fetch(`/api/tmat/sync?_t=${Date.now()}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.data) setTmatBatches(json.data);
          if (json.summary) {
            setTmatStats((prev) => ({
              ...prev,
              totalHourly: json.summary.totalHourlyRecords,
              devicesCount: json.summary.activeDevicesCount,
              latestDate: json.summary.latestDate
                ? `${json.summary.latestDate} ${String(json.summary.latestHour ?? 0).padStart(2, "0")}:00`
                : "-",
            }));
          }
        })
        .catch(console.error);
    }, 2000);

    return () => clearInterval(timer);
  }, [runningBatch?.id, runningBatch?.status, runningBatch?.successCount]);

  // Auto-poll if a Rainfall batch is running
  useEffect(() => {
    if (!runningRainBatch) return;

    const timer = setInterval(() => {
      fetch(`/api/sync?_t=${Date.now()}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.data) setRainBatches(json.data);
        })
        .catch(console.error);
    }, 2000);

    return () => clearInterval(timer);
  }, [runningRainBatch?.id, runningRainBatch?.status, runningRainBatch?.successCount]);

  const calculateDuration = (startedAt: string, finishedAt: string | null) => {
    if (!finishedAt) return "-";
    const start = new Date(startedAt).getTime();
    const end = new Date(finishedAt).getTime();
    const sec = Math.round((end - start) / 1000);
    if (sec < 60) return `${sec} detik`;
    const min = Math.floor(sec / 60);
    const remSec = sec % 60;
    return `${min} menit ${remSec} detik`;
  };

  return (
    <div className="min-h-screen pb-16 text-black">
      {/* Top Navbar */}
      <PageHeader
        title="Sinkronisasi data IoT"
        subtitle="Data curah hujan dan muka air tanah (TMAT) dari sensor lapangan"
        icon={<RefreshCw className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#00E599"
      />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Navigation Tabs */}
        <SettingNavTabs />

        {fetchError && (
          <InlineAlert
            variant="error"
            title="Data belum bisa dimuat"
            message={fetchError}
            action={{ label: "Coba lagi", onClick: loadInfo }}
            onDismiss={() => setFetchError(null)}
          />
        )}

        {syncError && (
          <InlineAlert
            variant="error"
            title="Sinkronisasi terhenti"
            message={syncError}
            onDismiss={() => setSyncError(null)}
          />
        )}

        {/* 1. Rainfall Sync Card */}
        <PanelCard noPadding>
          <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-black pb-5">
            <div>
              <span className="inline-block bg-[#FFE600] border-2 border-black text-black text-[11px] font-black uppercase px-2.5 py-1 rounded shadow-[2px_2px_0px_0px_#000] mb-2">
                Telemetri curah hujan
              </span>
              <h2 className="text-2xl font-black uppercase text-black tracking-tight">
                Sinkronisasi data curah hujan
              </h2>
              <p className="text-xs font-bold text-slate-700 max-w-xl mt-1">
                Ambil data pengamatan harian dari layanan web ASP.NET eksternal (<code>GetArsStation4Weeks</code>), samakan format tanggalnya, lalu simpan ke database Neon PostgreSQL tanpa menggandakan data.
              </p>
            </div>

            <div>
              <button
                onClick={() => setIsSyncModalOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E599] border-2 border-black px-6 py-3.5 text-xs font-black uppercase text-black shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition"
              >
                <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                Sinkronisasi curah hujan
              </button>
            </div>
          </div>

          {/* Live Progress Banner when running */}
          {(runningRainBatch || isLocalSyncingRain) && (
            <div className="p-4 bg-[#FFF385] border-2 border-black rounded-xl shadow-[3px_3px_0px_0px_#000] space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-black text-xs uppercase text-black">
                  <RefreshCw className="h-4 w-4 animate-spin motion-reduce:animate-none text-black" />
                  Sinkronisasi curah hujan sedang berjalan...
                </span>
                <span className="text-xs font-black font-mono">
                  {runningRainBatch
                    ? `${runningRainBatch.successCount} / ${runningRainBatch.companyCount} permintaan (${runningRainBatch.companyCount > 0 ? Math.round((runningRainBatch.successCount / runningRainBatch.companyCount) * 100) : 0}%)`
                    : "Menyinkronkan data..."}
                </span>
              </div>
              <div className="w-full bg-slate-200 border border-black rounded-full h-3 overflow-hidden">
                <div
                  className="bg-[#00E599] h-full transition-all duration-300"
                  style={{
                    width:
                      runningRainBatch && runningRainBatch.companyCount > 0
                        ? `${(runningRainBatch.successCount / runningRainBatch.companyCount) * 100}%`
                        : "70%",
                  }}
                />
              </div>
              <p className="text-[11px] font-bold text-slate-600">
                {runningRainBatch
                  ? `${runningRainBatch.totalRows.toLocaleString("id-ID")} baris data harian sudah tersimpan. Halaman ini diperbarui otomatis.`
                  : "Mengambil data telemetri dari layanan web ASP.NET dan menyimpannya ke Neon PostgreSQL..."}
              </p>
            </div>
          )}

          {/* Quick Metrics Rainfall */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border-2 border-black bg-[#93C5FD] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Database className="h-3 w-3 text-black" />
                Data tersimpan
              </div>
              <div className="text-xl font-black text-black mt-1">
                {stats.records.toLocaleString("id-ID")}
              </div>
              <div className="text-[10px] font-bold text-black">Baris data harian</div>
            </div>

            <div className="rounded-xl border-2 border-black bg-[#86EFAC] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Radio className="h-3 w-3 text-black" />
                Ombrometer terhubung
              </div>
              <div className="text-xl font-black text-black mt-1">
                {stats.stations}
              </div>
              <div className="text-[10px] font-bold text-black">Sensor aktif di data master</div>
            </div>

            <div className="rounded-xl border-2 border-black bg-[#FBCFE8] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Building2 className="h-3 w-3 text-black" />
                Perusahaan
              </div>
              <div className="text-xl font-black text-black mt-1">
                {stats.companiesCount}
              </div>
              <div className="text-[10px] font-bold text-black">
                {stats.stations > 0 ? `${stats.stations} stasiun terdaftar` : "Perusahaan terdaftar"}
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-[#FED7AA] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Clock className="h-3 w-3 text-black" />
                Data terbaru
              </div>
              <div className="text-base font-black text-black mt-1.5 truncate">
                {stats.latestDate || "-"}
              </div>
              <div className="text-[10px] font-bold text-black">Tanggal data terakhir</div>
            </div>
          </div>

          {/* Riwayat Sinkronisasi Curah Hujan Table */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-xs uppercase tracking-tight flex items-center gap-2">
                <Timer className="h-4 w-4" />
                Riwayat sinkronisasi curah hujan (ombrometer)
              </h3>
              <button
                type="button"
                onClick={loadInfo}
                disabled={isRefreshing}
                aria-label="Muat ulang riwayat sinkronisasi curah hujan"
                className="px-2.5 py-1 border-2 border-black rounded-lg bg-white hover:bg-slate-100 text-[11px] font-bold shadow-[1.5px_1.5px_0px_0px_#000] flex items-center gap-1 active:translate-x-[0.5px] active:translate-y-[0.5px] disabled:opacity-50"
                title="Muat ulang status dan riwayat"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isRefreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
                />
                Muat ulang
              </button>
            </div>

            <div className="bg-white border-2 border-black rounded-xl overflow-hidden shadow-[3px_3px_0px_0px_#000]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b-2 border-black font-black uppercase tracking-tight text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Waktu mulai</th>
                      <th className="py-2.5 px-3">Periode data</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Permintaan berhasil / total</th>
                      <th className="py-2.5 px-3">Total baris</th>
                      <th className="py-2.5 px-3">Durasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-bold">
                    {rainBatches.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-600">
                          Belum ada riwayat sinkronisasi curah hujan.
                        </td>
                      </tr>
                    ) : (
                      rainBatches.map((batch) => {
                        const isDone = batch.status === "completed";
                        const isRunning = batch.status === "running";
                        const isPartial = batch.status === "partial";
                        const isErr = batch.status === "failed";

                        return (
                          <tr key={batch.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-[11px]">
                              {new Date(batch.startedAt).toLocaleString("id-ID", {
                                dateStyle: "short",
                                timeStyle: "medium",
                              })}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                              {batch.requestedStartDate} sampai {batch.requestedEndDate}
                            </td>
                            <td className="py-2.5 px-3">
                              {isRunning && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FEF08A] text-black font-black text-[10px]">
                                  <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                                  Berjalan
                                </span>
                              )}
                              {isDone && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#86EFAC] text-black font-black text-[10px]">
                                  <CheckCircle2 className="h-3 w-3 text-black" />
                                  Selesai
                                </span>
                              )}
                              {isPartial && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FEF08A] text-black font-black text-[10px]">
                                  <AlertCircle className="h-3 w-3 text-black" />
                                  Sebagian
                                </span>
                              )}
                              {isErr && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FFD1D1] text-black font-black text-[10px]">
                                  <XCircle className="h-3 w-3 text-black" />
                                  Gagal
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              <span className="text-emerald-700 font-black">
                                {batch.successCount}
                              </span>{" "}
                              / {batch.companyCount} perusahaan
                              {batch.failedCount > 0 && (
                                <span className="text-rose-700 font-bold ml-1.5">
                                  ({batch.failedCount} gagal)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-black">
                              {batch.totalRows.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 text-[11px]">
                              {calculateDuration(batch.startedAt, batch.finishedAt)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          </div>
        </PanelCard>

        {/* 2. TMAT Synchronization Card */}
        <PanelCard noPadding>
          <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-black pb-5">
            <div>
              <span className="inline-block bg-[#86EFAC] border-2 border-black text-black text-[11px] font-black uppercase px-2.5 py-1 rounded shadow-[2px_2px_0px_0px_#000] mb-2">
                Telemetri piezometer Holykell
              </span>
              <h2 className="text-2xl font-black uppercase text-black tracking-tight flex items-center gap-2">
                Sinkronisasi data TMAT (tinggi muka air tanah)
              </h2>
              <p className="text-xs font-bold text-slate-700 max-w-xl mt-1">
                Ambil data perubahan muka air per jam dari layanan <code>GetMonthlyTMATHolykell</code>{" "}
                {tmatStats.devicesCount > 0
                  ? `untuk ${tmatStats.devicesCount} sensor aktif`
                  : "untuk semua sensor aktif"}
                . Pengambilan dimulai dari tanggal dan jam data terakhir sampai sekarang.
              </p>
            </div>

            <div>
              <button
                onClick={() => setIsTmatModalOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E599] border-2 border-black px-6 py-3.5 text-xs font-black uppercase text-black shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition"
              >
                <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                Sinkronisasi TMAT
              </button>
            </div>
          </div>

          {/* Live Progress Banner when running */}
          {(runningBatch || isLocalSyncingTmat) && (
            <div className="p-4 bg-[#FFF385] border-2 border-black rounded-xl shadow-[3px_3px_0px_0px_#000] space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-black text-xs uppercase text-black">
                  <RefreshCw className="h-4 w-4 animate-spin motion-reduce:animate-none text-black" />
                  Sinkronisasi TMAT sedang berjalan...
                </span>
                <span className="text-xs font-black font-mono">
                  {runningBatch
                    ? `${runningBatch.successCount} / ${runningBatch.deviceCount} perangkat (${runningBatch.deviceCount > 0 ? Math.round((runningBatch.successCount / runningBatch.deviceCount) * 100) : 0}%)`
                    : tmatStats.devicesCount > 0
                      ? `Menyinkronkan ${tmatStats.devicesCount} sensor...`
                      : "Menyinkronkan sensor..."}
                </span>
              </div>
              <div className="w-full bg-slate-200 border border-black rounded-full h-3 overflow-hidden">
                <div
                  className="bg-[#00E599] h-full transition-all duration-300"
                  style={{
                    width:
                      runningBatch && runningBatch.deviceCount > 0
                        ? `${(runningBatch.successCount / runningBatch.deviceCount) * 100}%`
                        : "70%",
                  }}
                />
              </div>
              <p className="text-[11px] font-bold text-slate-600">
                {runningBatch
                  ? `${runningBatch.totalRows.toLocaleString("id-ID")} titik data per jam sudah tersimpan. Halaman ini diperbarui otomatis.`
                  : "Mengambil data muka air per jam dari piezometer Holykell dan menyimpannya ke Neon PostgreSQL..."}
              </p>
            </div>
          )}

          {/* Quick Metrics TMAT */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border-2 border-black bg-[#93C5FD] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Database className="h-3 w-3 text-black" />
                Data per jam
              </div>
              <div className="text-xl font-black text-black mt-1">
                {tmatStats.totalHourly.toLocaleString("id-ID")}
              </div>
              <div className="text-[10px] font-bold text-black">Titik data per jam tersimpan</div>
            </div>

            <div className="rounded-xl border-2 border-black bg-[#86EFAC] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Radio className="h-3 w-3 text-black" />
                Sensor terhubung
              </div>
              <div className="text-xl font-black text-black mt-1">
                {tmatStats.devicesCount}
              </div>
              <div className="text-[10px] font-bold text-black">Piezometer Holykell</div>
            </div>

            <div className="rounded-xl border-2 border-black bg-[#FBCFE8] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Building2 className="h-3 w-3 text-black" />
                Cakupan perusahaan
              </div>
              <div className="text-xl font-black text-black mt-1">
                {tmatStats.companiesCount > 0 ? `${tmatStats.companiesCount} perusahaan` : "-"}
              </div>
              <div className="text-[10px] font-bold text-black">
                {tmatStats.companiesCount > 0
                  ? "Perusahaan dengan sensor TMAT"
                  : "Memuat cakupan perusahaan..."}
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-[#FED7AA] p-3.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                <Clock className="h-3 w-3 text-black" />
                Data terakhir diambil
              </div>
              <div className="text-base font-black text-black mt-1.5 truncate">
                {tmatStats.latestDate}
              </div>
              <div className="text-[10px] font-bold text-black">Tanggal dan jam data terakhir</div>
            </div>
          </div>

          {/* Riwayat Sinkronisasi TMAT Table */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-xs uppercase tracking-tight flex items-center gap-2">
                <Timer className="h-4 w-4" />
                Riwayat sinkronisasi TMAT
              </h3>
              <button
                type="button"
                onClick={loadInfo}
                disabled={isRefreshing}
                aria-label="Muat ulang riwayat sinkronisasi TMAT"
                className="px-2.5 py-1 border-2 border-black rounded-lg bg-white hover:bg-slate-100 text-[11px] font-bold shadow-[1.5px_1.5px_0px_0px_#000] flex items-center gap-1 active:translate-x-[0.5px] active:translate-y-[0.5px] disabled:opacity-50"
                title="Muat ulang status dan riwayat"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isRefreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
                />
                Muat ulang
              </button>
            </div>

            <div className="bg-white border-2 border-black rounded-xl overflow-hidden shadow-[3px_3px_0px_0px_#000]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b-2 border-black font-black uppercase tracking-tight text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Waktu mulai</th>
                      <th className="py-2.5 px-3">Periode data</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Perangkat berhasil / total</th>
                      <th className="py-2.5 px-3">Total baris</th>
                      <th className="py-2.5 px-3">Durasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-bold">
                    {tmatBatches.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-600">
                          Belum ada riwayat sinkronisasi TMAT.
                        </td>
                      </tr>
                    ) : (
                      tmatBatches.map((batch) => {
                        const isDone = batch.status === "completed";
                        const isRunning = batch.status === "running";
                        const isPartial = batch.status === "partial";
                        const isErr = batch.status === "failed";

                        return (
                          <tr key={batch.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-[11px]">
                              {new Date(batch.startedAt).toLocaleString("id-ID", {
                                dateStyle: "short",
                                timeStyle: "medium",
                              })}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                              {batch.requestedStartDate} sampai {batch.requestedEndDate}
                            </td>
                            <td className="py-2.5 px-3">
                              {isRunning && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FEF08A] text-black font-black text-[10px]">
                                  <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                                  Berjalan
                                </span>
                              )}
                              {isDone && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#86EFAC] text-black font-black text-[10px]">
                                  <CheckCircle2 className="h-3 w-3 text-black" />
                                  Selesai
                                </span>
                              )}
                              {isPartial && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FEF08A] text-black font-black text-[10px]">
                                  <AlertCircle className="h-3 w-3 text-black" />
                                  Sebagian
                                </span>
                              )}
                              {isErr && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FFD1D1] text-black font-black text-[10px]">
                                  <XCircle className="h-3 w-3 text-black" />
                                  Gagal
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              <span className="text-emerald-700 font-black">
                                {batch.successCount}
                              </span>{" "}
                              / {batch.deviceCount}
                              {batch.failedCount > 0 && (
                                <span className="text-rose-700 font-bold ml-1.5">
                                  ({batch.failedCount} gagal)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-black">
                              {batch.totalRows.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 text-[11px]">
                              {calculateDuration(batch.startedAt, batch.finishedAt)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          </div>
        </PanelCard>

        {/* 3. Akurasi TMAT KLHK Synchronization Card */}
        <PanelCard noPadding>
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-black pb-5">
              <div>
                <span className="inline-block bg-[#FBCFE8] border-2 border-black text-black text-[11px] font-black uppercase px-2.5 py-1 rounded shadow-[2px_2px_0px_0px_#000] mb-2">
                  Laporan akurasi TMAT
                </span>
                <h2 className="text-2xl font-black uppercase text-black tracking-tight">
                  Sinkronisasi akurasi TMAT (GIS-IoT)
                </h2>
                <p className="text-xs font-bold text-slate-700 max-w-xl mt-1">
                  Ambil data stasiun KLHK, riwayat kalibrasi, bacaan IoT, pengukuran manual mingguan, dan curah hujan dari layanan <code>getAllIotTMATByRegionAllData</code> untuk evaluasi akurasi 3 cm dan respon hujan.
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setIsAccuracyModalOpen(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E599] border-2 border-black px-6 py-3.5 text-xs font-black uppercase text-black shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition"
                >
                  <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                  Sinkronkan Akurasi TMAT
                </button>
              </div>
            </div>

            {accStats.needsMigration && (
              <InlineAlert
                variant="warning"
                title="Tabel akurasi TMAT belum dimigrasi"
                message="Jalankan skrip npx tsx scripts/migrate-tmat-accuracy-tables.ts pada database Neon PostgreSQL terlebih dahulu."
              />
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border-2 border-black bg-[#93C5FD] p-3.5 shadow-[3px_3px_0px_0px_#000]">
                <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                  <Radio className="h-3 w-3 text-black" />
                  Stasiun KLHK
                </div>
                <div className="text-xl font-black text-black mt-1">
                  {accStats.stationsCount.toLocaleString("id-ID")}
                </div>
                <div className="text-[10px] font-bold text-black">Piezometer terdaftar</div>
              </div>

              <div className="rounded-xl border-2 border-black bg-[#86EFAC] p-3.5 shadow-[3px_3px_0px_0px_#000]">
                <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                  <Database className="h-3 w-3 text-black" />
                  Bacaan IoT
                </div>
                <div className="text-xl font-black text-black mt-1">
                  {accStats.iotRows.toLocaleString("id-ID")}
                </div>
                <div className="text-[10px] font-bold text-black">Titik sensor tersimpan</div>
              </div>

              <div className="rounded-xl border-2 border-black bg-[#FBCFE8] p-3.5 shadow-[3px_3px_0px_0px_#000]">
                <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                  <Database className="h-3 w-3 text-black" />
                  Manual dan hujan
                </div>
                <div className="text-xl font-black text-black mt-1">
                  {accStats.manualRows.toLocaleString("id-ID")} / {accStats.rainRows.toLocaleString("id-ID")}
                </div>
                <div className="text-[10px] font-bold text-black">Baris manual / baris hujan</div>
              </div>

              <div className="rounded-xl border-2 border-black bg-[#FED7AA] p-3.5 shadow-[3px_3px_0px_0px_#000]">
                <div className="text-[10px] font-black uppercase text-black flex items-center gap-1.5">
                  <Clock className="h-3 w-3 text-black" />
                  Data terbaru
                </div>
                <div className="text-base font-black text-black mt-1.5 truncate">
                  {accStats.latestRecordAt
                    ? new Date(accStats.latestRecordAt).toLocaleString("id-ID", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : "-"}
                </div>
                <div className="text-[10px] font-bold text-black">Waktu bacaan IoT terakhir</div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-xs uppercase tracking-tight flex items-center gap-2">
                  <Timer className="h-4 w-4" />
                  Riwayat sinkronisasi akurasi TMAT
                </h3>
                <button
                  type="button"
                  onClick={loadInfo}
                  disabled={isRefreshing}
                  aria-label="Muat ulang riwayat sinkronisasi akurasi TMAT"
                  className="px-2.5 py-1 border-2 border-black rounded-lg bg-white hover:bg-slate-100 text-[11px] font-bold shadow-[1.5px_1.5px_0px_0px_#000] flex items-center gap-1 active:translate-x-[0.5px] active:translate-y-[0.5px] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isRefreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
                  />
                  Muat ulang
                </button>
              </div>

              <div className="bg-white border-2 border-black rounded-xl overflow-hidden shadow-[3px_3px_0px_0px_#000]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 border-b-2 border-black font-black uppercase tracking-tight text-slate-700">
                      <tr>
                        <th className="py-2.5 px-3">Waktu mulai</th>
                        <th className="py-2.5 px-3">Periode dan cakupan</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Coverage berhasil</th>
                        <th className="py-2.5 px-3">Baris IoT / manual / hujan</th>
                        <th className="py-2.5 px-3">Durasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-bold">
                      {accBatches.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-600">
                            Belum ada riwayat sinkronisasi akurasi TMAT.
                          </td>
                        </tr>
                      ) : (
                        accBatches.map((batch) => (
                          <tr key={batch.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-[11px]">
                              {new Date(batch.startedAt).toLocaleString("id-ID", {
                                dateStyle: "short",
                                timeStyle: "medium",
                              })}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                              {batch.requestedStartDate} sampai {batch.requestedEndDate} ({batch.coverageFilter})
                            </td>
                            <td className="py-2.5 px-3">
                              {batch.status === "running" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FEF08A] text-black font-black text-[10px]">
                                  <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                                  Berjalan
                                </span>
                              )}
                              {batch.status === "completed" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#86EFAC] text-black font-black text-[10px]">
                                  <CheckCircle2 className="h-3 w-3 text-black" />
                                  Selesai
                                </span>
                              )}
                              {batch.status === "partial" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FEF08A] text-black font-black text-[10px]">
                                  <AlertCircle className="h-3 w-3 text-black" />
                                  Sebagian
                                </span>
                              )}
                              {batch.status === "failed" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#FFD1D1] text-black font-black text-[10px]">
                                  <XCircle className="h-3 w-3 text-black" />
                                  Gagal
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              <span className="text-emerald-700 font-black">
                                {batch.successCount}
                              </span>{" "}
                              / {batch.coverageCount}
                              {batch.failedCount > 0 && (
                                <span className="text-rose-700 font-bold ml-1.5">
                                  ({batch.failedCount} gagal)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px]">
                              {batch.iotRows.toLocaleString("id-ID")} / {batch.manualRows.toLocaleString("id-ID")} / {batch.rainRows.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 text-[11px]">
                              {calculateDuration(batch.startedAt, batch.finishedAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </PanelCard>
      </main>

      {/* Rainfall Sync Modal */}
      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onSuccess={() => {
          loadInfo();
        }}
        companies={companies}
      />

      {/* TMAT Sync Modal */}
      <TmatSyncModal
        isOpen={isTmatModalOpen}
        onClose={() => setIsTmatModalOpen(false)}
        onSuccess={() => {
          loadInfo();
        }}
      />

      {/* Akurasi TMAT Sync Modal */}
      <TmatAccuracySyncModal
        isOpen={isAccuracyModalOpen}
        onClose={() => setIsAccuracyModalOpen(false)}
        onSuccess={() => {
          loadInfo();
        }}
        credentialsConfigured={accStats.credentialsConfigured}
      />
    </div>
  );
}
