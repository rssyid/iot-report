"use client";

import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";
import WhatsappStationCard from "@/components/WhatsappStationCard";
import WhatsappChartConfigModal from "@/components/WhatsappChartConfigModal";
import WlrReportCard from "@/components/WlrReportCard";
import {
  InterpolationMethod,
  MonthlyMaxMeta,
  WhatsappDailyReportResponse,
  WhatsappStationConfig,
  formatIndonesianDate,
  formatWibDateTimeId,
  isValidYmd,
  shiftYmdDate,
} from "@/lib/whatsapp-daily-engine";
import { resolveTidalHourlySeries } from "@/lib/whatsapp-daily-tidal";
import {
  REGION_REGISTRY,
  WlrDailyReportResponse,
  deriveWhatsappDailyDates,
  formatShortWlrDateLabel,
  getDefaultWlrReportDateWib,
} from "@/lib/wlr-daily-engine";

export default function WhatsappDailyReportPage() {
  const reportDateInputId = useId();

  const [activeRegion, setActiveRegion] = useState<string>(
    REGION_REGISTRY[0]?.code ?? "region_1"
  );

  // Unified Report Date (defaults to today WIB; Pasang Surut TMAS = D-1, WLP = D)
  const [defaultReportDate] = useState<string>(() =>
    getDefaultWlrReportDateWib()
  );
  const [reportDate, setReportDate] = useState<string>(() =>
    getDefaultWlrReportDateWib()
  );

  const { tmasDate, wlrDate } = useMemo(
    () => deriveWhatsappDailyDates(reportDate),
    [reportDate]
  );

  // Pasang Surut TMAS State
  const [tmasReport, setTmasReport] =
    useState<WhatsappDailyReportResponse | null>(null);
  const [isLoadingTmas, setIsLoadingTmas] = useState<boolean>(true);
  const [tmasErrorMsg, setTmasErrorMsg] = useState<string | null>(null);
  const [interpolationMethod, setInterpolationMethod] =
    useState<InterpolationMethod>("tidal");
  const [editingTarget, setEditingTarget] = useState<{
    config: WhatsappStationConfig;
    monthlyMax: MonthlyMaxMeta;
  } | null>(null);

  // WLP Flow Utama State
  const [wlrReport, setWlrReport] = useState<WlrDailyReportResponse | null>(
    null
  );
  const [isLoadingWlr, setIsLoadingWlr] = useState<boolean>(true);
  const [wlrErrorMsg, setWlrErrorMsg] = useState<string | null>(null);

  // Unified Sync State
  const [isSyncingAll, setIsSyncingAll] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<{
    variant: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const fetchTmasReport = useCallback(async (targetDate: string) => {
    setIsLoadingTmas(true);
    setTmasErrorMsg(null);
    try {
      const res = await fetch(
        `/api/report/whatsapp-daily?date=${encodeURIComponent(targetDate)}&_t=${Date.now()}`,
        { cache: "no-store" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json?.error || `Gagal memuat data laporan TMAS (kode ${res.status}).`
        );
      }
      setTmasReport(json as WhatsappDailyReportResponse);
    } catch (err) {
      setTmasErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal memuat data laporan pasang surut TMAS."
      );
    } finally {
      setIsLoadingTmas(false);
    }
  }, []);

  const fetchWlrReport = useCallback(
    async (targetDate: string, regionCode: string) => {
      setIsLoadingWlr(true);
      setWlrErrorMsg(null);
      try {
        const res = await fetch(
          `/api/report/whatsapp-daily/wlr?date=${encodeURIComponent(targetDate)}&region=${encodeURIComponent(regionCode)}&_t=${Date.now()}`,
          { cache: "no-store" }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            json?.error || `Gagal memuat data laporan WLP (kode ${res.status}).`
          );
        }
        setWlrReport(json as WlrDailyReportResponse);
      } catch (err) {
        setWlrErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal memuat data laporan WLP Flow Utama."
        );
      } finally {
        setIsLoadingWlr(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchTmasReport(tmasDate);
  }, [fetchTmasReport, tmasDate]);

  useEffect(() => {
    void fetchWlrReport(wlrDate, activeRegion);
  }, [fetchWlrReport, wlrDate, activeRegion]);

  const runTmasSync = async (): Promise<{
    ok: boolean;
    summaryText: string;
    hasWarning: boolean;
  }> => {
    setTmasErrorMsg(null);
    try {
      const res = await fetch("/api/report/whatsapp-daily/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: tmasDate, mode: "month" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Sinkronisasi data GIS-IoT gagal.");
      }
      if (json.report) {
        setTmasReport(json.report as WhatsappDailyReportResponse);
      } else {
        await fetchTmasReport(tmasDate);
      }
      const syncInfo = json.sync;
      if (syncInfo?.warningMessage) {
        return {
          ok: true,
          hasWarning: true,
          summaryText: `TMAS: ${syncInfo.rowsUpserted ?? 0} baris (${syncInfo.warningMessage})`,
        };
      }
      return {
        ok: true,
        hasWarning: false,
        summaryText: `TMAS: ${syncInfo?.rowsUpserted ?? 0} baris diperbarui`,
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Sinkronisasi data GIS-IoT gagal.";
      return { ok: false, hasWarning: true, summaryText: `TMAS gagal: ${msg}` };
    }
  };

  const runWlrSync = async (): Promise<{
    ok: boolean;
    summaryText: string;
    hasWarning: boolean;
  }> => {
    setWlrErrorMsg(null);
    try {
      const res = await fetch("/api/report/whatsapp-daily/wlr/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: wlrDate, regionCode: activeRegion }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Sinkronisasi data WLP gagal.");
      }
      if (json.report) {
        setWlrReport(json.report as WlrDailyReportResponse);
      } else {
        await fetchWlrReport(wlrDate, activeRegion);
      }
      const syncInfo = json.sync;
      const warnings: string[] = Array.isArray(syncInfo?.warnings)
        ? syncInfo.warnings
        : [];
      const counts = `WLP: ${syncInfo?.stationRowsUpserted ?? 0} rambu air, ${syncInfo?.rainRowsUpserted ?? 0} curah hujan`;
      if (warnings.length > 0) {
        return {
          ok: true,
          hasWarning: true,
          summaryText: `${counts} (${warnings.join("; ")})`,
        };
      }
      return { ok: true, hasWarning: false, summaryText: counts };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Sinkronisasi data WLP gagal.";
      return { ok: false, hasWarning: true, summaryText: `WLP gagal: ${msg}` };
    }
  };

  const handleSyncAll = async () => {
    if (isSyncingAll) return;
    setIsSyncingAll(true);
    setSyncNotice(null);
    try {
      // Run sequentially so TMAS and 22 WLR calls do not saturate app.gis-div.com concurrently
      const tmasRes = await runTmasSync();
      const wlrRes = await runWlrSync();
      const variant =
        !tmasRes.ok && !wlrRes.ok
          ? "error"
          : !tmasRes.ok || !wlrRes.ok || tmasRes.hasWarning || wlrRes.hasWarning
            ? "warning"
            : "success";
      setSyncNotice({
        variant,
        text: `${tmasRes.summaryText} | ${wlrRes.summaryText}`,
      });
    } finally {
      setIsSyncingAll(false);
    }
  };

  const handleChangeReportDate = (nextDate: string) => {
    if (!isValidYmd(nextDate)) return;
    setSyncNotice(null);
    setReportDate(nextDate);
  };

  const handleConfigSaved = (
    updated: WhatsappStationConfig,
    updatedReport?: WhatsappDailyReportResponse
  ) => {
    if (updatedReport) {
      setTmasReport(updatedReport);
      return;
    }
    setTmasReport((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        stations: prev.stations.map((st) =>
          st.config.stationKey === updated.stationKey
            ? { ...st, config: updated }
            : st
        ),
      };
    });
  };

  const tmasDataAvailable =
    tmasReport?.stations.some((st) => st.summary.hasAnyData) ?? false;

  const totalInterpolated = useMemo(() => {
    if (!tmasReport) return 0;
    return tmasReport.stations.reduce((acc, st) => {
      const resolved = resolveTidalHourlySeries({
        todaySlots: st.points.map((p) => ({
          hour: p.hour,
          rawValueM: p.rawValueM,
          manualValueM: p.manualValueM,
          battery: p.battery,
          signal: p.signal,
          syncedAt: p.syncedAt,
          updatedAt: p.updatedAt,
        })),
        neighborPoints: st.tidalNeighbors ?? [],
        method: interpolationMethod,
      });
      return acc + resolved.summary.interpolatedCount;
    }, 0);
  }, [tmasReport, interpolationMethod]);

  const tmasShort = formatShortWlrDateLabel(tmasDate).dayMonth;
  const wlrShort = formatShortWlrDateLabel(wlrDate).dayMonth;

  return (
    <div className="min-h-screen pb-16 text-black">
      <PageHeader
        title="Laporan Harian WhatsApp"
        subtitle="Pasang Surut TMAS (H-1) & Laporan WLP Flow Utama siap salin ke WhatsApp"
        icon={<MessageSquare className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#FBCFE8"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Single Unified Date Picker */}
            <div className="inline-flex items-center rounded-lg border-2 border-black bg-white shadow-[2px_2px_0px_0px_#000] overflow-hidden">
              <button
                type="button"
                aria-label="Tanggal laporan sebelumnya"
                onClick={() =>
                  handleChangeReportDate(shiftYmdDate(reportDate, -1))
                }
                className="min-h-[44px] min-w-[38px] flex items-center justify-center border-r-2 border-black hover:bg-[#FFE600] text-black transition"
              >
                <ChevronLeft className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              </button>
              <label htmlFor={reportDateInputId} className="sr-only">
                Tanggal Laporan
              </label>
              <div className="flex items-center gap-1.5 px-2.5">
                <Calendar className="h-3.5 w-3.5 text-black shrink-0" aria-hidden="true" />
                <input
                  id={reportDateInputId}
                  type="date"
                  value={reportDate}
                  onChange={(e) => handleChangeReportDate(e.target.value)}
                  className="min-h-[40px] bg-transparent text-xs font-mono font-black text-black focus:outline-none"
                />
              </div>
              <button
                type="button"
                aria-label="Tanggal laporan berikutnya"
                onClick={() =>
                  handleChangeReportDate(shiftYmdDate(reportDate, 1))
                }
                className="min-h-[44px] min-w-[38px] flex items-center justify-center border-l-2 border-black hover:bg-[#FFE600] text-black transition"
              >
                <ChevronRight className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>

            {reportDate !== defaultReportDate ? (
              <button
                type="button"
                onClick={() => handleChangeReportDate(defaultReportDate)}
                className="min-h-[44px] rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] px-3 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] transition"
              >
                Hari Ini
              </button>
            ) : null}

            {/* Single Unified Sync Data CTA */}
            <button
              type="button"
              onClick={() => void handleSyncAll()}
              disabled={isSyncingAll}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition"
            >
              <RefreshCw
                className={`h-4 w-4 stroke-[2.5] ${
                  isSyncingAll ? "animate-spin motion-reduce:animate-none" : ""
                }`}
                aria-hidden="true"
              />
              <span>{isSyncingAll ? "Menyinkronkan..." : "Sync Data"}</span>
            </button>
          </div>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8">
        {/* Region Tabs, Quick Section Links & Sync Telemetry Strip */}
        <section
          aria-label="Pilih region, navigasi seksi, dan status sinkronisasi"
          className="rounded-xl border-[3px] border-black bg-[#FFFDF5] shadow-[4px_4px_0px_0px_#000] overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#F4F0EA] border-b-2 border-black">
            <div
              role="tablist"
              aria-label="Region laporan WhatsApp"
              className="flex flex-wrap items-center gap-2"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-black mr-1">
                <Layers className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                Region:
              </span>
              {REGION_REGISTRY.map((reg) => {
                const isActive = activeRegion === reg.code;
                return (
                  <button
                    key={reg.code}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveRegion(reg.code)}
                    className={`min-h-[38px] rounded-lg border-2 border-black px-3 py-1.5 text-xs font-black uppercase text-black transition ${
                      isActive
                        ? "bg-[#FFE600] shadow-[2px_2px_0px_0px_#000]"
                        : "bg-white hover:bg-slate-100"
                    }`}
                  >
                    {reg.label}
                  </button>
                );
              })}
            </div>

            <nav
              aria-label="Lompat ke seksi laporan"
              className="flex flex-wrap items-center gap-2 tabular-nums"
            >
              <a
                href="#pasang-surut"
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white hover:bg-[#93C5FD] px-2.5 py-1 text-[11px] font-black uppercase text-black transition"
              >
                <span>1. Pasang Surut</span>
                <span className="font-mono text-slate-700">({tmasShort})</span>
              </a>
              <a
                href="#wlp-flow"
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white hover:bg-[#BBF7D0] px-2.5 py-1 text-[11px] font-black uppercase text-black transition"
              >
                <span>2. WLP KUT</span>
                <span className="font-mono text-slate-700">({wlrShort})</span>
              </a>
            </nav>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#FFFDF5] text-xs font-bold text-black tabular-nums">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <div className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Last Sync TMAS:</span>
                <span className="font-mono font-black">
                  {tmasReport
                    ? formatWibDateTimeId(tmasReport.syncMeta.upstreamLastSyncAt)
                    : "-"}
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Last Sync WLP:</span>
                <span className="font-mono font-black">
                  {wlrReport?.lastSyncedAt
                    ? formatWibDateTimeId(wlrReport.lastSyncedAt)
                    : "-"}
                </span>
              </div>
            </div>
            <div className="text-[11px] font-mono font-bold text-slate-700">
              Laporan {formatIndonesianDate(wlrDate)} (TMAS otomatis {tmasShort})
            </div>
          </div>

          {syncNotice ? (
            <div className="p-3 bg-white border-t-2 border-black">
              <InlineAlert
                variant={syncNotice.variant}
                title={
                  syncNotice.variant === "success"
                    ? "Sinkronisasi selesai"
                    : syncNotice.variant === "error"
                      ? "Sinkronisasi gagal"
                      : "Sinkronisasi selesai dengan catatan"
                }
                message={syncNotice.text}
                onDismiss={() => setSyncNotice(null)}
              />
            </div>
          ) : null}
        </section>

        {/* SECTION 1: PASANG SURUT TMAS (D-1) */}
        <section id="pasang-surut" className="space-y-5 scroll-mt-6">
          <div className="pb-3 border-b-[3px] border-black flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border-2 border-black bg-[#93C5FD] px-2 py-0.5 font-mono text-[11px] font-black uppercase text-black">
                  Seksi 1
                </span>
                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-black">
                  Grafik Pasang Surut TMAS (24 Jam)
                </h2>
              </div>
              <p className="text-xs font-bold text-slate-700">
                Data H-1 ({formatIndonesianDate(tmasDate)}) untuk Simpang Kanan &amp; Sungai Guntung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-black">
                Interpolasi:
              </span>
              <div
                role="group"
                aria-label="Metode interpolasi jam kosong"
                className="inline-flex rounded-lg border-2 border-black bg-white p-0.5 shadow-[2px_2px_0px_0px_#000]"
              >
                <button
                  type="button"
                  aria-pressed={interpolationMethod === "tidal"}
                  onClick={() => setInterpolationMethod("tidal")}
                  className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-black uppercase text-black transition ${
                    interpolationMethod === "tidal"
                      ? "bg-[#FFE600] border border-black"
                      : "bg-transparent hover:bg-slate-100"
                  }`}
                >
                  Harmonik Pasut
                </button>
                <button
                  type="button"
                  aria-pressed={interpolationMethod === "linear"}
                  onClick={() => setInterpolationMethod("linear")}
                  className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-black uppercase text-black transition ${
                    interpolationMethod === "linear"
                      ? "bg-[#FFE600] border border-black"
                      : "bg-transparent hover:bg-slate-100"
                  }`}
                >
                  Linear
                </button>
              </div>
            </div>
          </div>

          {!isLoadingTmas && !tmasErrorMsg && totalInterpolated > 0 ? (
            <InlineAlert
              variant="warning"
              title={
                interpolationMethod === "tidal"
                  ? "Ada jam kosong yang terisi interpolasi Harmonik Pasut"
                  : "Ada jam kosong yang terisi interpolasi Linear"
              }
              message={`${totalInterpolated} titik jam kosong pada tanggal ini diisi otomatis memakai model ${
                interpolationMethod === "tidal" ? "Harmonik Pasut" : "Linear"
              }.`}
            />
          ) : null}

          {isLoadingTmas ? (
            <div className="space-y-6" aria-busy="true" aria-live="polite">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-xl border-[3px] border-black bg-[#FFFDF5] p-5 shadow-[6px_6px_0px_0px_#000] space-y-4 animate-pulse"
                >
                  <div className="h-6 w-56 rounded bg-slate-200 border border-black" />
                  <div className="h-64 w-full rounded-lg bg-slate-200 border border-black" />
                </div>
              ))}
            </div>
          ) : null}

          {!isLoadingTmas && tmasErrorMsg ? (
            <InlineAlert
              variant="error"
              title="Data TMAS belum bisa dimuat"
              message={tmasErrorMsg}
              action={{
                label: "Coba Lagi",
                onClick: () => void fetchTmasReport(tmasDate),
              }}
            />
          ) : null}

          {!isLoadingTmas && !tmasErrorMsg && tmasReport && !tmasDataAvailable ? (
            <PanelCard
              title={`Belum ada data TMAS untuk ${tmasReport.formattedDateId}`}
              headerBg="#FEF08A"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs sm:text-sm font-bold text-black">
                  Database belum memiliki bacaan TMAS pada tanggal{" "}
                  <strong>{tmasReport.formattedDateId}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSyncAll()}
                  disabled={isSyncingAll}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] disabled:opacity-50 transition"
                >
                  <RefreshCw
                    className={`h-4 w-4 stroke-[2.5] ${
                      isSyncingAll ? "animate-spin motion-reduce:animate-none" : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>Sync Data Sekarang</span>
                </button>
              </div>
            </PanelCard>
          ) : null}

          {!isLoadingTmas && !tmasErrorMsg && tmasReport && tmasDataAvailable ? (
            <div className="space-y-6">
              {tmasReport.stations.map((st) => (
                <WhatsappStationCard
                  key={st.config.stationKey}
                  station={st}
                  reportDate={tmasReport.reportDate}
                  interpolationMethod={interpolationMethod}
                  onOpenSettings={(cfg, monthlyMax) =>
                    setEditingTarget({ config: cfg, monthlyMax })
                  }
                  onReportUpdated={(updated) => setTmasReport(updated)}
                />
              ))}
            </div>
          ) : null}
        </section>

        {/* SECTION 2: WLP FLOW UTAMA (WLR = Report Date) */}
        <section id="wlp-flow" className="space-y-5 scroll-mt-6">
          <div className="pb-3 border-b-[3px] border-black flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border-2 border-black bg-[#BBF7D0] px-2 py-0.5 font-mono text-[11px] font-black uppercase text-black">
                  Seksi 2
                </span>
                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-black">
                  Laporan WLP Flow Utama (30 Hari + Teks WA)
                </h2>
              </div>
              <p className="text-xs font-bold text-slate-700">
                Tanggal laporan {formatIndonesianDate(wlrDate)} (perbandingan Kemaren{" "}
                {shiftYmdDate(wlrDate, -1)} vs Hari Ini {wlrDate}).
              </p>
            </div>
          </div>

          {isLoadingWlr ? (
            <div className="space-y-6" aria-busy="true" aria-live="polite">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-xl border-[3px] border-black bg-[#FFFDF5] p-5 shadow-[6px_6px_0px_0px_#000] space-y-4 animate-pulse"
                >
                  <div className="h-6 w-64 rounded bg-slate-200 border border-black" />
                  <div className="h-64 w-full rounded-lg bg-slate-200 border border-black" />
                </div>
              ))}
            </div>
          ) : null}

          {!isLoadingWlr && wlrErrorMsg ? (
            <InlineAlert
              variant="error"
              title="Data WLP belum bisa dimuat"
              message={wlrErrorMsg}
              action={{
                label: "Coba Lagi",
                onClick: () => void fetchWlrReport(wlrDate, activeRegion),
              }}
            />
          ) : null}

          {!isLoadingWlr && !wlrErrorMsg && wlrReport ? (
            <div className="space-y-6">
              {wlrReport.graphs.map((graph) => (
                <WlrReportCard
                  key={graph.config.graphKey}
                  graph={graph}
                  onReportUpdated={(updated) => setWlrReport(updated)}
                />
              ))}
            </div>
          ) : null}
        </section>
      </main>

      <WhatsappChartConfigModal
        isOpen={Boolean(editingTarget)}
        station={editingTarget?.config ?? null}
        monthlyMax={editingTarget?.monthlyMax ?? null}
        reportDate={tmasDate}
        onClose={() => setEditingTarget(null)}
        onSaved={handleConfigSaved}
      />
    </div>
  );
}
