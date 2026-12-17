"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";
import WhatsappStationCard from "@/components/WhatsappStationCard";
import WhatsappChartConfigModal from "@/components/WhatsappChartConfigModal";
import {
  BACKFILL_START_DATE,
  MonthlyMaxMeta,
  WhatsappDailyReportResponse,
  WhatsappStationConfig,
  formatIndonesianDate,
  formatWibDateTimeId,
  getDefaultWhatsappReportDateWib,
  isValidYmd,
  shiftYmdDate,
} from "@/lib/whatsapp-daily-engine";

export default function WhatsappDailyReportPage() {
  const dateInputId = useId();
  const [defaultDate] = useState<string>(() => getDefaultWhatsappReportDateWib());
  const [reportDate, setReportDate] = useState<string>(() =>
    getDefaultWhatsappReportDateWib()
  );

  const [report, setReport] = useState<WhatsappDailyReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncModeActive, setSyncModeActive] = useState<"month" | "backfill" | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<{
    variant: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const [editingTarget, setEditingTarget] = useState<{
    config: WhatsappStationConfig;
    monthlyMax: MonthlyMaxMeta;
  } | null>(null);

  const fetchReport = useCallback(async (targetDate: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/report/whatsapp-daily?date=${encodeURIComponent(targetDate)}&_t=${Date.now()}`,
        { cache: "no-store" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json?.error || `Gagal memuat data laporan (kode ${res.status}).`
        );
      }
      setReport(json as WhatsappDailyReportResponse);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal memuat data laporan harian WhatsApp."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReport(reportDate);
  }, [fetchReport, reportDate]);

  const handleSyncAndLoad = async (mode: "month" | "backfill" = "month") => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncModeActive(mode);
    setErrorMsg(null);
    setSyncNotice(null);
    try {
      const payload =
        mode === "backfill"
          ? { date: reportDate, mode: "backfill", startDate: BACKFILL_START_DATE }
          : { date: reportDate, mode: "month" };
      const res = await fetch("/api/report/whatsapp-daily/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Sinkronisasi data GIS-IoT gagal.");
      }

      if (json.report) {
        setReport(json.report as WhatsappDailyReportResponse);
      } else {
        await fetchReport(reportDate);
      }

      const syncInfo = json.sync;
      const prefix = mode === "backfill" ? "Backfill sejak Nov 2026" : "Sinkronisasi";
      if (syncInfo?.warningMessage) {
        setSyncNotice({
          variant: "warning",
          text: `${prefix}: ${syncInfo.rowsUpserted ?? 0} baris ditarik. Catatan: ${syncInfo.warningMessage}`,
        });
      } else {
        setSyncNotice({
          variant: "success",
          text: `${prefix} selesai (${syncInfo?.rowsUpserted ?? 0} baris diperbarui, upstream sync: ${
            syncInfo?.upstreamSyncTriggered ? "terpicu" : "dilewati"
          }).`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Sinkronisasi data GIS-IoT gagal.";
      if (report) {
        setSyncNotice({ variant: "error", text: msg });
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setIsSyncing(false);
      setSyncModeActive(null);
    }
  };

  const handleChangeDate = (nextDate: string) => {
    if (!isValidYmd(nextDate)) return;
    setSyncNotice(null);
    setReportDate(nextDate);
  };

  const handleConfigSaved = (
    updated: WhatsappStationConfig,
    updatedReport?: WhatsappDailyReportResponse
  ) => {
    if (updatedReport) {
      setReport(updatedReport);
      return;
    }
    setReport((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        stations: prev.stations.map((st) =>
          st.config.stationKey === updated.stationKey
            ? {
                ...st,
                config: updated,
              }
            : st
        ),
      };
    });
  };

  const anyDataAvailable =
    report?.stations.some((st) => st.summary.hasAnyData) ?? false;
  const totalInterpolated =
    report?.stations.reduce((acc, st) => acc + st.summary.interpolatedCount, 0) ??
    0;

  return (
    <div className="min-h-screen pb-16 text-black">
      <PageHeader
        title="Laporan Harian WhatsApp"
        subtitle="Grafik pasang surut TMAS harian siap salin gambar dan teks ke WhatsApp"
        icon={<MessageSquare className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#FBCFE8"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border-2 border-black bg-white shadow-[2px_2px_0px_0px_#000] overflow-hidden">
              <button
                type="button"
                aria-label="Hari sebelumnya"
                onClick={() => handleChangeDate(shiftYmdDate(reportDate, -1))}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center border-r-2 border-black hover:bg-[#FFE600] text-black transition"
              >
                <ChevronLeft className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              </button>
              <label htmlFor={dateInputId} className="sr-only">
                Tanggal Data Laporan
              </label>
              <div className="flex items-center gap-1.5 px-2.5">
                <Calendar className="h-3.5 w-3.5 text-black shrink-0" aria-hidden="true" />
                <input
                  id={dateInputId}
                  type="date"
                  value={reportDate}
                  onChange={(e) => handleChangeDate(e.target.value)}
                  className="min-h-[40px] bg-transparent text-xs font-mono font-black text-black focus:outline-none"
                />
              </div>
              <button
                type="button"
                aria-label="Hari berikutnya"
                onClick={() => handleChangeDate(shiftYmdDate(reportDate, 1))}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center border-l-2 border-black hover:bg-[#FFE600] text-black transition"
              >
                <ChevronRight className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>

            {reportDate !== defaultDate ? (
              <button
                type="button"
                onClick={() => handleChangeDate(defaultDate)}
                className="min-h-[44px] rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] px-3 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] transition"
              >
                Kemarin (H-1)
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => void handleSyncAndLoad("backfill")}
              disabled={isSyncing}
              title="Unduh semua data TMAS mulai 1 November 2026 sampai kemarin"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] px-3.5 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition"
            >
              <Database
                className={`h-4 w-4 stroke-[2.5] ${
                  isSyncing && syncModeActive === "backfill"
                    ? "animate-pulse motion-reduce:animate-none"
                    : ""
                }`}
                aria-hidden="true"
              />
              <span>
                {isSyncing && syncModeActive === "backfill"
                  ? "Mengunduh Nov..."
                  : "Backfill Nov 2026"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleSyncAndLoad("month")}
              disabled={isSyncing}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition"
            >
              <RefreshCw
                className={`h-4 w-4 stroke-[2.5] ${
                  isSyncing && syncModeActive === "month"
                    ? "animate-spin motion-reduce:animate-none"
                    : ""
                }`}
                aria-hidden="true"
              />
              <span>
                {isSyncing && syncModeActive === "month"
                  ? "Menyinkronkan..."
                  : "Sync & Muat Data"}
              </span>
            </button>
          </div>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Sync & Date Status Strip */}
        <section
          aria-label="Ringkasan status sinkronisasi"
          className="rounded-xl border-[3px] border-black bg-[#FFFDF5] p-4 shadow-[4px_4px_0px_0px_#000] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border-2 border-black bg-[#FFE600] px-3 py-1.5 text-xs font-black uppercase text-black">
              Data Tanggal: {formatIndonesianDate(reportDate)}
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-black">
              <Clock className="h-4 w-4 text-black shrink-0" aria-hidden="true" />
              <span>Last Sync GIS-IoT:</span>
              <span className="font-mono font-black">
                {report
                  ? formatWibDateTimeId(report.syncMeta.upstreamLastSyncAt)
                  : "-"}
              </span>
            </div>
          </div>

          <div className="text-xs font-bold text-slate-700">
            Default laporan otomatis memilih H-1 (kemarin WIB).
          </div>
        </section>

        {syncNotice ? (
          <InlineAlert
            variant={syncNotice.variant}
            title={
              syncNotice.variant === "success"
                ? "Sinkronisasi berhasil"
                : syncNotice.variant === "error"
                  ? "Sinkronisasi gagal"
                  : "Sinkronisasi selesai dengan catatan"
            }
            message={syncNotice.text}
            onDismiss={() => setSyncNotice(null)}
          />
        ) : null}

        {!isLoading && !errorMsg && totalInterpolated > 0 ? (
          <InlineAlert
            variant="warning"
            title="Ada jam kosong yang terisi interpolasi linear"
            message={`Sebanyak ${totalInterpolated} titik jam pada tanggal ini kosong dari sensor dan diisi otomatis dengan interpolasi linear. Anda dapat memeriksa atau mengubah angkanya lewat panel Edit Data 24 Jam di setiap stasiun.`}
          />
        ) : null}

        {/* State 1: Loading */}
        {isLoading ? (
          <div className="space-y-6" aria-busy="true" aria-live="polite">
            <InlineAlert
              variant="info"
              title="Memuat laporan harian WhatsApp"
              message="Sedang mengambil data TMAS 24 jam dan konfigurasi grafik dari server..."
            />
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="rounded-xl border-[3px] border-black bg-[#FFFDF5] p-5 shadow-[6px_6px_0px_0px_#000] space-y-4 animate-pulse"
              >
                <div className="h-6 w-56 rounded bg-slate-200 border border-black" />
                <div className="h-12 w-full rounded-lg bg-slate-200 border border-black" />
                <div className="h-72 w-full rounded-lg bg-slate-200 border border-black" />
              </div>
            ))}
          </div>
        ) : null}

        {/* State 2: Error */}
        {!isLoading && errorMsg ? (
          <InlineAlert
            variant="error"
            title="Data laporan belum bisa dimuat"
            message={errorMsg}
            action={{
              label: "Coba Lagi",
              onClick: () => void fetchReport(reportDate),
            }}
          />
        ) : null}

        {/* State 3: Empty (No Data Synced Yet for Selected Date) */}
        {!isLoading && !errorMsg && report && !anyDataAvailable ? (
          <PanelCard
            title={`Belum ada data untuk ${report.formattedDateId}`}
            headerBg="#FEF08A"
          >
            <div className="space-y-4">
              <p className="text-xs sm:text-sm font-bold text-black leading-relaxed">
                Database belum memiliki bacaan TMAS untuk tanggal{" "}
                <strong>{report.formattedDateId}</strong>. Tekan tombol{" "}
                <strong>Sync &amp; Muat Data</strong> untuk memicu sinkronisasi
                upstream di GIS-IoT dan menarik data terbaru untuk Simpang Kanan
                serta Sungai Guntung.
              </p>
              <button
                type="button"
                onClick={() => void handleSyncAndLoad("month")}
                disabled={isSyncing}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2.5 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition"
              >
                <RefreshCw
                  className={`h-4 w-4 stroke-[2.5] ${
                    isSyncing ? "animate-spin motion-reduce:animate-none" : ""
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isSyncing ? "Menyinkronkan..." : "Sync & Muat Data Sekarang"}
                </span>
              </button>
            </div>
          </PanelCard>
        ) : null}

        {/* Populated Station Cards */}
        {!isLoading && !errorMsg && report && anyDataAvailable ? (
          <div className="space-y-6">
            {report.stations.map((st) => (
              <WhatsappStationCard
                key={st.config.stationKey}
                station={st}
                reportDate={report.reportDate}
                onOpenSettings={(cfg, monthlyMax) =>
                  setEditingTarget({ config: cfg, monthlyMax })
                }
                onReportUpdated={(updated) => setReport(updated)}
              />
            ))}
          </div>
        ) : null}
      </main>

      <WhatsappChartConfigModal
        isOpen={editingTarget !== null}
        station={editingTarget?.config ?? null}
        monthlyMax={editingTarget?.monthlyMax ?? null}
        reportDate={reportDate}
        onClose={() => setEditingTarget(null)}
        onSaved={handleConfigSaved}
      />
    </div>
  );
}
