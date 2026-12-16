"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Server,
  Sliders,
  Database,
  Globe,
  Calendar,
  Cpu,
  RefreshCw,
  CloudRain,
  Radio,
  Clock,
  ArrowRight,
} from "lucide-react";
import SettingNavTabs from "@/components/SettingNavTabs";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";

interface SystemStatus {
  database: string;
  error?: string;
  ombrometer: {
    activeStations: number;
    lastSyncAt: string | null;
    lastSyncStatus: string | null;
    latestDataDate: string | null;
  };
  tmat: {
    activeDevices: number;
    lastSyncAt: string | null;
    lastSyncStatus: string | null;
    latestDataDate: string | null;
    latestDataHour: number | null;
  };
}

type StatusState = "loading" | "connected" | "error";

const STATUS_BADGE: Record<StatusState, { label: string; className: string }> = {
  loading: {
    label: "MEMERIKSA...",
    className: "bg-[#FEF08A] text-black",
  },
  connected: {
    label: "CONNECTED",
    className: "bg-[#86EFAC] text-black",
  },
  error: {
    label: "OFFLINE",
    className: "bg-[#FFD1D1] text-black",
  },
};

function formatSyncTime(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "-";
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return "-";
  }
}

export default function SettingConfigPage() {
  const [statusData, setStatusData] = useState<SystemStatus | null>(null);
  const [statusState, setStatusState] = useState<StatusState>("loading");
  const [statusError, setStatusError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const fetchStatus = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setStatusState("loading");
    setStatusError(null);
    try {
      const res = await fetch(`/api/system/status?_t=${Date.now()}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      });
      const json = await res.json().catch(() => ({}));
      if (requestId !== requestIdRef.current) return;

      if (!res.ok || json?.database !== "CONNECTED") {
        setStatusState("error");
        setStatusData(null);
        setStatusError(
          json?.error || `Koneksi database gagal diperiksa (HTTP ${res.status}).`
        );
        return;
      }

      setStatusData(json as SystemStatus);
      setStatusState("connected");
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setStatusState("error");
      setStatusData(null);
      setStatusError(
        err instanceof Error ? err.message : "Gagal memeriksa status sistem."
      );
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const badge = STATUS_BADGE[statusState];

  return (
    <div className="min-h-screen pb-16 text-black">
      {/* Top Navbar */}
      <PageHeader
        title="Konfigurasi Sistem"
        subtitle="Parameter Lingkungan, Konektivitas Database & Web Services IoT"
        icon={<Sliders className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#FED7AA"
        actions={
          <>
            <button
              type="button"
              onClick={() => void fetchStatus()}
              disabled={statusState === "loading"}
              aria-label="Segarkan status sistem"
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFE600] hover:translate-x-[1px] hover:translate-y-[1px] active:shadow-none transition disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  statusState === "loading" ? "animate-spin motion-reduce:animate-none" : ""
                }`}
              />
              Segarkan
            </button>
            <Link
              href="/setting/sync"
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:translate-x-[1px] hover:translate-y-[1px] active:shadow-none transition"
            >
              Sync Center
              <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
            </Link>
          </>
        }
      />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Navigation Tabs */}
        <SettingNavTabs />

        {statusError && (
          <InlineAlert
            variant="error"
            title="Gagal Memeriksa Status Sistem"
            message={statusError}
            action={{ label: "Coba Lagi", onClick: () => void fetchStatus() }}
            onDismiss={() => setStatusError(null)}
          />
        )}

        {/* Live Telemetry & Database Status Card */}
        <PanelCard noPadding>
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-black pb-4">
              <div>
                <span className="inline-block bg-[#E9D5FF] border-2 border-black text-black text-[11px] font-black uppercase px-2.5 py-1 rounded shadow-[2px_2px_0px_0px_#000] mb-2">
                  Live Diagnostics
                </span>
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-black flex items-center gap-2">
                  <Database className="h-6 w-6" />
                  Status Database &amp; Telemetri Terkini
                </h2>
              </div>
              <span
                className={`${badge.className} text-[11px] font-black uppercase border-2 border-black px-3 py-1 rounded shadow-[2px_2px_0px_0px_#000] font-mono`}
              >
                DB: {badge.label}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-bold">
              <div className="rounded-xl border-2 border-black bg-[#93C5FD]/35 p-4 shadow-[3px_3px_0px_0px_#000] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase font-black text-black flex items-center gap-1.5">
                    <CloudRain className="h-4 w-4 text-black" />
                    Ombrometer (Curah Hujan)
                  </span>
                  <span className="font-mono font-black text-sm text-black bg-white border border-black px-2 py-0.5 rounded">
                    {statusState === "connected" && statusData
                      ? `${statusData.ombrometer.activeStations} Aktif`
                      : "--"}
                  </span>
                </div>
                <div className="bg-white rounded-lg border border-black p-2.5 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Sinkronisasi Terakhir:
                    </span>
                    <span className="font-mono font-black text-black">
                      {statusState === "connected" && statusData
                        ? formatSyncTime(statusData.ombrometer.lastSyncAt)
                        : "--"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700">Tanggal Data Terbaru:</span>
                    <span className="font-mono font-black text-black">
                      {statusState === "connected" && statusData
                        ? statusData.ombrometer.latestDataDate || "-"
                        : "--"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border-2 border-black bg-[#86EFAC]/35 p-4 shadow-[3px_3px_0px_0px_#000] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase font-black text-black flex items-center gap-1.5">
                    <Radio className="h-4 w-4 text-black" />
                    Sensor TMAT (Holykell)
                  </span>
                  <span className="font-mono font-black text-sm text-black bg-white border border-black px-2 py-0.5 rounded">
                    {statusState === "connected" && statusData
                      ? `${statusData.tmat.activeDevices} Aktif`
                      : "--"}
                  </span>
                </div>
                <div className="bg-white rounded-lg border border-black p-2.5 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Sinkronisasi Terakhir:
                    </span>
                    <span className="font-mono font-black text-black">
                      {statusState === "connected" && statusData
                        ? formatSyncTime(statusData.tmat.lastSyncAt)
                        : "--"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700">Data Jam Terbaru:</span>
                    <span className="font-mono font-black text-black">
                      {statusState === "connected" && statusData
                        ? statusData.tmat.latestDataDate
                          ? `${statusData.tmat.latestDataDate} ${String(
                              statusData.tmat.latestDataHour ?? 0
                            ).padStart(2, "0")}:00`
                          : "-"
                        : "--"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* System Configuration Details Card */}
        <PanelCard noPadding>
          <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-black pb-4">
            <div>
              <span className="inline-block bg-[#FED7AA] border-2 border-black text-black text-[11px] font-black uppercase px-2.5 py-1 rounded shadow-[2px_2px_0px_0px_#000] mb-2">
                Runtime Environment
              </span>
              <h2 className="text-2xl font-black uppercase tracking-tight text-black flex items-center gap-2">
                <Server className="h-6 w-6" />
                Parameter Konfigurasi Lingkungan
              </h2>
            </div>
            <Link
              href="/setting/sync"
              className="text-[11px] font-black uppercase bg-[#00E599] border-2 border-black px-3 py-1.5 rounded-lg shadow-[2px_2px_0px_0px_#000] hover:translate-x-[1px] hover:translate-y-[1px] active:shadow-none transition flex items-center gap-1.5"
            >
              Buka Sync Center
              <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-bold">
            <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] space-y-1.5">
              <span className="text-[10px] uppercase font-black text-slate-600 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-black" />
                Endpoint Web Service Curah Hujan (Ombrometer)
              </span>
              <div className="font-mono text-xs text-black break-all bg-[#F4F0EA] p-2 rounded border border-black">
                https://app.gis-div.com/iot/Service/webservice.asmx/GetArsStation4Weeks
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] space-y-1.5">
              <span className="text-[10px] uppercase font-black text-slate-600 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-black" />
                Endpoint Web Service TMAT (Holykell)
              </span>
              <div className="font-mono text-xs text-black break-all bg-[#F4F0EA] p-2 rounded border border-black">
                https://app.gis-div.com/iot/Service/webservice.asmx/GetMonthlyTMATHolykell
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] space-y-1.5">
              <span className="text-[10px] uppercase font-black text-slate-600 flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-black" />
                Database Engine
              </span>
              <div className="text-xs text-black font-black flex items-center justify-between bg-[#F4F0EA] p-2 rounded border border-black">
                <span>Neon PostgreSQL (Serverless)</span>
                <span className="bg-[#93C5FD] border border-black px-1.5 py-0.5 rounded text-[10px]">drizzle-orm</span>
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] space-y-1.5">
              <span className="text-[10px] uppercase font-black text-slate-600 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-black" />
                Parameter Arsiran Default
              </span>
              <div className="text-xs text-black font-black bg-[#F4F0EA] p-2 rounded border border-black">
                7 (Kerapatan visualisasi curah hujan)
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] space-y-1.5">
              <span className="text-[10px] uppercase font-black text-slate-600 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-black" />
                Zona Waktu Aplikasi
              </span>
              <div className="text-xs text-black font-black flex items-center justify-between bg-[#F4F0EA] p-2 rounded border border-black">
                <span>Asia/Jakarta (WIB, UTC+7)</span>
                <span className="bg-[#FED7AA] border border-black px-1.5 py-0.5 rounded text-[10px]">Non-UTC Shift</span>
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] space-y-1.5">
              <span className="text-[10px] uppercase font-black text-slate-600 flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-black" />
                Batas Request Paralel (Concurrency)
              </span>
              <div className="text-xs text-black font-black bg-[#F4F0EA] p-2 rounded border border-black">
                Max 2 requests (Proteksi throttling endpoint eksternal)
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] space-y-1.5 md:col-span-2">
              <span className="text-[10px] uppercase font-black text-slate-600 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-black" />
                Kalender Kerja Perkebunan
              </span>
              <div className="text-xs text-black font-black flex items-center justify-between bg-[#F4F0EA] p-2 rounded border border-black">
                <span>GIS Week Calendar 2025-2026 (105 Minggu)</span>
                <span className="bg-[#E9D5FF] border border-black px-1.5 py-0.5 rounded text-[10px]">SQL View</span>
              </div>
            </div>
          </div>
          </div>
        </PanelCard>
      </main>
    </div>
  );
}
