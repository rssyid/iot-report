"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Save,
  Sliders,
} from "lucide-react";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  HourValueSource,
  InterpolationMethod,
  MonthlyMaxMeta,
  RawHourSlot,
  WhatsappStationConfig,
  WhatsappStationReport,
  buildWhatsappCaption,
  formatShortDateHourId,
  resolveEffectiveMaxLine,
} from "@/lib/whatsapp-daily-engine";
import { resolveTidalHourlySeries } from "@/lib/whatsapp-daily-tidal";
import { buildWhatsappDailyChartSvg } from "@/lib/whatsapp-daily-chart";
import {
  copyChartImageToClipboard,
  copyWhatsappTextToClipboard,
  downloadChartPng,
} from "@/lib/whatsapp-daily-export";

interface WhatsappStationCardProps {
  station: WhatsappStationReport;
  reportDate: string;
  interpolationMethod: InterpolationMethod;
  onOpenSettings: (
    config: WhatsappStationConfig,
    monthlyMax: MonthlyMaxMeta
  ) => void;
  onReportUpdated: (
    updatedReport: import("@/lib/whatsapp-daily-engine").WhatsappDailyReportResponse
  ) => void;
}

const SOURCE_BADGE: Record<HourValueSource, { label: string; bg: string }> = {
  sensor: { label: "Sensor", bg: "bg-[#86EFAC]" },
  interpolated: { label: "Interpolasi", bg: "bg-[#FEF08A]" },
  manual: { label: "Edit Manual", bg: "bg-[#93C5FD]" },
  missing: { label: "Kosong", bg: "bg-[#FFD1D1]" },
};

export default function WhatsappStationCard({
  station,
  reportDate,
  interpolationMethod,
  onOpenSettings,
  onReportUpdated,
}: WhatsappStationCardProps) {
  const idPrefix = useId();
  const { config, points } = station;

  const [captionText, setCaptionText] = useState(station.caption);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [draftManuals, setDraftManuals] = useState<Record<number, string>>({});
  const [isSavingValues, setIsSavingValues] = useState(false);
  const [isResettingValues, setIsResettingValues] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const [imageCopyState, setImageCopyState] = useState<
    "idle" | "copying" | "copied"
  >("idle");
  const [textCopyState, setTextCopyState] = useState<"idle" | "copied">("idle");
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const imgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const txtTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (imgTimerRef.current) clearTimeout(imgTimerRef.current);
      if (txtTimerRef.current) clearTimeout(txtTimerRef.current);
    };
  }, []);

  // Reset caption & draft edits when reportDate, config, or fresh server points arrive
  useEffect(() => {
    setCaptionText(
      buildWhatsappCaption(config.captionTemplate, config.locationLabel, reportDate)
    );
  }, [config.captionTemplate, config.locationLabel, reportDate]);

  useEffect(() => {
    const initial: Record<number, string> = {};
    for (const pt of points) {
      initial[pt.hour] =
        pt.manualValueM !== null ? pt.manualValueM.toFixed(2) : "";
    }
    setDraftManuals(initial);
    setSaveFeedback(null);
  }, [points, reportDate, config.stationKey]);

  const defaultCaption = useMemo(
    () =>
      buildWhatsappCaption(config.captionTemplate, config.locationLabel, reportDate),
    [config.captionTemplate, config.locationLabel, reportDate]
  );

  // Check if draft differs from saved manual values
  const dirtyHours = useMemo(() => {
    const changed: Array<{ hour: number; manualValueM: number | null }> = [];
    for (const pt of points) {
      const rawDraft = (draftManuals[pt.hour] ?? "").trim();
      const savedStr =
        pt.manualValueM !== null ? pt.manualValueM.toFixed(2) : "";
      if (rawDraft === savedStr) continue;

      if (rawDraft === "") {
        changed.push({ hour: pt.hour, manualValueM: null });
      } else {
        const num = Number(rawDraft);
        if (Number.isFinite(num)) {
          changed.push({ hour: pt.hour, manualValueM: num });
        }
      }
    }
    return changed;
  }, [draftManuals, points]);

  const hasInvalidDraft = useMemo(() => {
    for (const pt of points) {
      const rawDraft = (draftManuals[pt.hour] ?? "").trim();
      if (rawDraft === "") continue;
      const num = Number(rawDraft);
      if (!Number.isFinite(num) || num < -20 || num > 50) return true;
    }
    return false;
  }, [draftManuals, points]);

  // Live preview series incorporating unsaved manual edits
  const previewResolved = useMemo(() => {
    const slots: RawHourSlot[] = points.map((pt) => {
      const rawDraft = (draftManuals[pt.hour] ?? "").trim();
      let manualVal: number | null = pt.manualValueM;
      if (rawDraft === "") {
        manualVal = null;
      } else {
        const num = Number(rawDraft);
        if (Number.isFinite(num) && num >= -20 && num <= 50) {
          manualVal = num;
        }
      }
      return {
        hour: pt.hour,
        rawValueM: pt.rawValueM,
        manualValueM: manualVal,
        battery: pt.battery,
        signal: pt.signal,
        syncedAt: pt.syncedAt,
        updatedAt: pt.updatedAt,
      };
    });
    return resolveTidalHourlySeries({
      todaySlots: slots,
      neighborPoints: station.tidalNeighbors ?? [],
      method: interpolationMethod,
    });
  }, [points, draftManuals, station.tidalNeighbors, interpolationMethod]);

  const liveMaxLine = useMemo(
    () =>
      resolveEffectiveMaxLine({
        manualOverrideM: station.monthlyMax.manualOverrideM,
        autoExcludingTodayM: station.monthlyMax.autoExcludingReportDateM,
        todayMaxM: previewResolved.summary.maxValueM,
        fallbackMaxM: config.maxLineValue,
      }),
    [
      station.monthlyMax.manualOverrideM,
      station.monthlyMax.autoExcludingReportDateM,
      previewResolved.summary.maxValueM,
      config.maxLineValue,
    ]
  );

  const chartSvg = useMemo(
    () =>
      buildWhatsappDailyChartSvg(
        { ...config, maxLineValue: liveMaxLine.effectiveValueM },
        previewResolved.points,
        reportDate
      ),
    [config, liveMaxLine.effectiveValueM, previewResolved.points, reportDate]
  );

  const handleCopyImage = async () => {
    if (imageCopyState === "copying") return;
    setFeedbackError(null);
    setImageCopyState("copying");
    const res = await copyChartImageToClipboard(chartSvg);
    if (res.ok) {
      setImageCopyState("copied");
      if (imgTimerRef.current) clearTimeout(imgTimerRef.current);
      imgTimerRef.current = setTimeout(() => setImageCopyState("idle"), 2200);
    } else {
      setImageCopyState("idle");
      setFeedbackError(res.error ?? "Gagal menyalin gambar ke clipboard.");
    }
  };

  const handleCopyText = async () => {
    setFeedbackError(null);
    const ok = await copyWhatsappTextToClipboard(captionText);
    if (ok) {
      setTextCopyState("copied");
      if (txtTimerRef.current) clearTimeout(txtTimerRef.current);
      txtTimerRef.current = setTimeout(() => setTextCopyState("idle"), 2200);
    } else {
      setFeedbackError("Teks caption belum bisa disalin. Coba salin manual dari kotak teks.");
    }
  };

  const handleDownloadPng = async () => {
    setFeedbackError(null);
    try {
      setIsDownloadingPng(true);
      const safeLoc = config.locationLabel.replace(/[^A-Za-z0-9_-]+/g, "_");
      await downloadChartPng(chartSvg, `Pasang_Surut_${safeLoc}_${reportDate}.png`);
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Gagal mengunduh gambar PNG."
      );
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleSaveManualEdits = async () => {
    if (dirtyHours.length === 0 || hasInvalidDraft) return;
    setFeedbackError(null);
    setSaveFeedback(null);
    try {
      setIsSavingValues(true);
      const res = await fetch("/api/report/whatsapp-daily/values", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stationKey: config.stationKey,
          date: reportDate,
          updates: dirtyHours,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Gagal menyimpan editan 24 jam.");
      }
      if (json.report) {
        onReportUpdated(json.report);
      }
      setSaveFeedback("Editan 24 jam berhasil disimpan ke database.");
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Gagal menyimpan editan 24 jam."
      );
    } finally {
      setIsSavingValues(false);
    }
  };

  const handleCancelDraft = () => {
    const restored: Record<number, string> = {};
    for (const pt of points) {
      restored[pt.hour] =
        pt.manualValueM !== null ? pt.manualValueM.toFixed(2) : "";
    }
    setDraftManuals(restored);
    setSaveFeedback(null);
  };

  const handleConfirmResetAll = async () => {
    setFeedbackError(null);
    setSaveFeedback(null);
    try {
      setIsResettingValues(true);
      const res = await fetch("/api/report/whatsapp-daily/values", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stationKey: config.stationKey,
          date: reportDate,
          resetAll: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Gagal mereset nilai ke data asli sensor.");
      }
      if (json.report) {
        onReportUpdated(json.report);
      }
      setConfirmResetOpen(false);
      setSaveFeedback("Semua editan manual dikembalikan ke data asli sensor.");
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Gagal mereset ke data asli."
      );
    } finally {
      setIsResettingValues(false);
    }
  };

  const { summary } = previewResolved;
  const hasSavedManuals = points.some((p) => p.manualValueM !== null);

  return (
    <>
      <PanelCard
        title={config.locationLabel}
        subtitle={
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="inline-flex items-center rounded border border-black bg-[#93C5FD] px-1.5 py-0.5 font-mono text-[11px] font-black text-black">
              {config.deviceName}
            </span>
            <span className="text-xs font-bold text-slate-700">
              Maximal:{" "}
              <strong className="font-mono text-black">
                {liveMaxLine.effectiveValueM.toFixed(2)} m
              </strong>{" "}
              <span className="text-[11px]">
                {liveMaxLine.source === "manual"
                  ? "(Edit manual)"
                  : liveMaxLine.source === "auto_monthly"
                    ? (() => {
                        const when = formatShortDateHourId(
                          station.monthlyMax.autoOccurredDate,
                          station.monthlyMax.autoOccurredHour
                        );
                        return when
                          ? `(Otomatis bulan ini, ${when})`
                          : "(Otomatis bulan ini)";
                      })()
                    : "(Default)"}
              </span>
            </span>
            {summary.hasAnyData ? (
              <span className="text-xs font-bold text-slate-700">
                Min/Max:{" "}
                <strong className="font-mono text-black">
                  {summary.minValueM?.toFixed(2)} m / {summary.maxValueM?.toFixed(2)} m
                </strong>
              </span>
            ) : null}
          </div>
        }
        headerBg="#FFFDF5"
        actions={
          <button
            type="button"
            onClick={() => onOpenSettings(config, station.monthlyMax)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] px-3 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
          >
            <Sliders className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
            <span>Pengaturan Grafik</span>
          </button>
        }
      >
        <div className="space-y-4">
          {/* WhatsApp Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#F4F0EA] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyImage}
                disabled={imageCopyState === "copying"}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition ${
                  imageCopyState === "copied" ? "bg-[#86EFAC]" : "bg-[#00E599]"
                }`}
              >
                {imageCopyState === "copying" ? (
                  <Loader2 className="h-4 w-4 animate-spin stroke-[2.5]" aria-hidden="true" />
                ) : imageCopyState === "copied" ? (
                  <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                ) : (
                  <ImageIcon className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                )}
                <span>
                  {imageCopyState === "copying"
                    ? "Menyalin..."
                    : imageCopyState === "copied"
                      ? "Gambar Tersalin"
                      : "Copy Image"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyText}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition ${
                  textCopyState === "copied"
                    ? "bg-[#86EFAC]"
                    : "bg-white hover:bg-[#FFE600]"
                }`}
              >
                {textCopyState === "copied" ? (
                  <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                )}
                <span>{textCopyState === "copied" ? "Teks Tersalin" : "Copy Text"}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={isDownloadingPng}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-white hover:bg-slate-100 px-3.5 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 transition"
              >
                {isDownloadingPng ? (
                  <Loader2 className="h-4 w-4 animate-spin stroke-[2.5]" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                )}
                <span>Unduh PNG</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black uppercase">
              <span className="rounded border border-black bg-[#86EFAC] px-2 py-0.5 text-black">
                {summary.sensorCount} Sensor
              </span>
              {summary.interpolatedCount > 0 ? (
                <span className="rounded border border-black bg-[#FEF08A] px-2 py-0.5 text-black">
                  {summary.interpolatedCount}{" "}
                  {summary.interpolationMethodUsed === "tidal"
                    ? "Interpolasi Pasut"
                    : "Interpolasi Linear"}
                </span>
              ) : null}
              {summary.manualCount > 0 ? (
                <span className="rounded border border-black bg-[#93C5FD] px-2 py-0.5 text-black">
                  {summary.manualCount} Edit Manual
                </span>
              ) : null}
              {summary.missingCount > 0 ? (
                <span className="rounded border border-black bg-[#FFD1D1] px-2 py-0.5 text-black">
                  {summary.missingCount} Kosong
                </span>
              ) : null}
            </div>
          </div>

          <span className="sr-only" aria-live="polite">
            {imageCopyState === "copied"
              ? `Gambar grafik ${config.locationLabel} sudah disalin ke clipboard.`
              : textCopyState === "copied"
                ? `Teks caption ${config.locationLabel} sudah disalin ke clipboard.`
                : ""}
          </span>

          {feedbackError ? (
            <InlineAlert
              variant="error"
              title="Aksi belum berhasil"
              message={feedbackError}
              onDismiss={() => setFeedbackError(null)}
            />
          ) : null}

          {saveFeedback ? (
            <InlineAlert
              variant="success"
              message={saveFeedback}
              onDismiss={() => setSaveFeedback(null)}
            />
          ) : null}

          {dirtyHours.length > 0 ? (
            <InlineAlert
              variant="warning"
              title="Ada perubahan data belum disimpan"
              message="Grafik sudah menampilkan pratinjau editan Anda. Klik Simpan Editan di tabel 24 jam agar perubahan tersimpan permanen di database."
            />
          ) : null}

          {/* Chart Preview */}
          <div className="rounded-xl border-2 border-black bg-white p-2 sm:p-4 shadow-[3px_3px_0px_0px_#000]">
            <div
              className="w-full max-w-[900px] mx-auto [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
              dangerouslySetInnerHTML={{ __html: chartSvg }}
            />
          </div>

          {/* Caption Box */}
          <div className="rounded-xl border-2 border-black bg-white p-3.5 shadow-[2px_2px_0px_0px_#000] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`${idPrefix}-caption`}
                className="text-[11px] font-black uppercase tracking-wider text-black"
              >
                Teks Caption WhatsApp
              </label>
              {captionText !== defaultCaption ? (
                <button
                  type="button"
                  onClick={() => setCaptionText(defaultCaption)}
                  className="inline-flex items-center gap-1 rounded border-2 border-black bg-white hover:bg-[#FFD1D1] px-2 py-0.5 text-[11px] font-black uppercase text-black transition"
                >
                  <RotateCcw className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                  <span>Reset Teks</span>
                </button>
              ) : null}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id={`${idPrefix}-caption`}
                type="text"
                value={captionText}
                onChange={(e) => setCaptionText(e.target.value)}
                className="flex-1 min-h-[44px] rounded-lg border-2 border-black bg-white px-3 py-2 text-xs sm:text-sm font-bold text-black focus:bg-[#FFF385]"
              />
              <button
                type="button"
                onClick={handleCopyText}
                className={`min-h-[44px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-black px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition ${
                  textCopyState === "copied"
                    ? "bg-[#86EFAC]"
                    : "bg-[#FFE600] hover:bg-[#FFF385]"
                }`}
              >
                {textCopyState === "copied" ? (
                  <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                )}
                <span>{textCopyState === "copied" ? "Tersalin" : "Copy Text"}</span>
              </button>
            </div>
          </div>

          {/* Expandable 24-Hour Data Editor */}
          <div className="rounded-xl border-2 border-black bg-white overflow-hidden shadow-[2px_2px_0px_0px_#000]">
            <button
              type="button"
              aria-expanded={isEditorOpen}
              onClick={() => setIsEditorOpen((prev) => !prev)}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 px-4 py-3 bg-[#FBF8F3] hover:bg-[#FFF385] text-left transition"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase tracking-tight text-black">
                  Edit Data 24 Jam (00:00 sampai 23:00)
                </span>
                {dirtyHours.length > 0 ? (
                  <span className="rounded border border-black bg-[#FFE600] px-1.5 py-0.5 text-[10px] font-black uppercase text-black">
                    {dirtyHours.length} Belum Disimpan
                  </span>
                ) : null}
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-black stroke-[2.5] transition-transform duration-150 ${
                  isEditorOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {isEditorOpen ? (
              <div className="border-t-2 border-black p-4 space-y-4">
                <div className="text-xs font-bold text-slate-700">
                  Isi kolom <strong>Edit Manual (m)</strong> untuk menimpa nilai sensor atau mengisi jam kosong. Kosongkan kolom untuk kembali ke nilai sensor atau interpolasi linear.
                </div>

                {hasInvalidDraft ? (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#FFD1D1] px-3 py-1.5 text-xs font-bold text-black">
                    <AlertTriangle className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    <span>Nilai harus berupa angka antara -20 sampai 50 meter.</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {[previewResolved.points.slice(0, 12), previewResolved.points.slice(12, 24)].map(
                    (half, halfIdx) => (
                      <div
                        key={halfIdx}
                        className="overflow-x-auto border-2 border-black rounded-lg"
                      >
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-[#F4F0EA] border-b-2 border-black text-[11px] font-black uppercase text-black">
                            <tr>
                              <th className="py-2 px-2.5 border-r border-black">Jam</th>
                              <th className="py-2 px-2.5 border-r border-black text-right">
                                Sensor (m)
                              </th>
                              <th className="py-2 px-2.5 border-r border-black">
                                Edit Manual (m)
                              </th>
                              <th className="py-2 px-2.5">Grafik / Sumber</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black font-bold">
                            {half.map((pt) => {
                              const baseBadge = SOURCE_BADGE[pt.source];
                              const badgeLabel =
                                pt.source === "interpolated"
                                  ? summary.interpolationMethodUsed === "tidal"
                                    ? "Interpolasi Pasut"
                                    : "Interpolasi Linear"
                                  : baseBadge.label;
                              const draftVal = draftManuals[pt.hour] ?? "";
                              return (
                                <tr key={pt.hour} className="bg-white hover:bg-[#FFFDF5]">
                                  <td className="py-1.5 px-2.5 border-r border-black font-mono whitespace-nowrap">
                                    {pt.clockLabel}
                                  </td>
                                  <td className="py-1.5 px-2.5 border-r border-black font-mono text-right text-slate-700">
                                    {pt.rawValueM !== null
                                      ? pt.rawValueM.toFixed(2)
                                      : "-"}
                                  </td>
                                  <td className="py-1 px-2 border-r border-black">
                                    <input
                                      type="number"
                                      step="0.01"
                                      aria-label={`Nilai manual jam ${pt.clockLabel} untuk ${config.locationLabel}`}
                                      placeholder={
                                        pt.effectiveValueM !== null
                                          ? pt.effectiveValueM.toFixed(2)
                                          : "Kosong"
                                      }
                                      value={draftVal}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setDraftManuals((prev) => ({
                                          ...prev,
                                          [pt.hour]: v,
                                        }));
                                      }}
                                      className="w-24 rounded border border-black bg-white px-2 py-1 font-mono text-xs font-bold text-black focus:bg-[#FFF385]"
                                    />
                                  </td>
                                  <td className="py-1.5 px-2.5 whitespace-nowrap">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-mono font-black text-black">
                                        {pt.effectiveValueM !== null
                                          ? pt.effectiveValueM.toFixed(2)
                                          : "-"}
                                      </span>
                                      <span
                                        className={`rounded border border-black px-1.5 py-0.5 text-[10px] font-black uppercase text-black ${baseBadge.bg}`}
                                      >
                                        {badgeLabel}
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-black">
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    disabled={!hasSavedManuals || isSavingValues || isResettingValues}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white hover:bg-[#FFD1D1] px-3.5 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition"
                  >
                    <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    <span>Reset ke Data Asli</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {dirtyHours.length > 0 ? (
                      <button
                        type="button"
                        onClick={handleCancelDraft}
                        disabled={isSavingValues}
                        className="min-h-[44px] rounded-lg border-2 border-black bg-white hover:bg-slate-100 px-3.5 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] transition"
                      >
                        Batalkan Draft
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={handleSaveManualEdits}
                      disabled={
                        dirtyHours.length === 0 || hasInvalidDraft || isSavingValues
                      }
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition"
                    >
                      {isSavingValues ? (
                        <Loader2
                          className="h-4 w-4 animate-spin stroke-[2.5]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Save className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                      )}
                      <span>{isSavingValues ? "Menyimpan..." : "Simpan Editan"}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </PanelCard>

      <ConfirmDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Reset Nilai ke Data Asli Sensor"
        message={`Hapus seluruh editan manual untuk stasiun ${config.locationLabel} pada tanggal ${reportDate} dan kembalikan ke nilai sensor + interpolasi otomatis?`}
        confirmLabel="Ya, Reset ke Data Asli"
        confirmVariant="danger"
        onConfirm={handleConfirmResetAll}
        isLoading={isResettingValues}
      />
    </>
  );
}
