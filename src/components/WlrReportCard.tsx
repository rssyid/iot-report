"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";
import {
  buildWlrWhatsappText,
  calculateDiffCm,
  formatShortWlrDateLabel,
  type WlrDailyReportResponse,
  type WlrGraphPayload,
  type WlrGroupSummary,
} from "@/lib/wlr-daily-engine";
import { buildWlrDailyChartSvg } from "@/lib/wlr-daily-chart";
import {
  copyChartImageToClipboard,
  copyWhatsappTextToClipboard,
  downloadChartPng,
} from "@/lib/whatsapp-daily-export";

interface WlrReportCardProps {
  graph: WlrGraphPayload;
  onReportUpdated: (updated: WlrDailyReportResponse) => void;
}

const WLR_PNG_WIDTH = 2560;
const WLR_PNG_HEIGHT = 1080;

export default function WlrReportCard({
  graph,
  onReportUpdated,
}: WlrReportCardProps) {
  const idPrefix = useId();
  const { config, dates, yesterdayDate, todayDate } = graph;

  // Draft map keyed by `${stationId}::${recordDate}` -> string input
  const [draftLevels, setDraftLevels] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState<string[]>(config.outletNotes);

  const [isSavingLevels, setIsSavingLevels] = useState(false);
  const [isResettingLevels, setIsResettingLevels] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);

  const [imageCopyState, setImageCopyState] = useState<"idle" | "copying" | "copied">("idle");
  const [textCopyState, setTextCopyState] = useState<"idle" | "copied">("idle");
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Sync draft state when upstream report reloads or date changes
  useEffect(() => {
    const initial: Record<string, string> = {};
    for (const grp of graph.waSummaryGroups) {
      for (const st of grp.stations) {
        initial[`${st.stationId}::${yesterdayDate}`] =
          st.manualYesterdayMdpl !== null ? st.manualYesterdayMdpl.toFixed(2) : "";
        initial[`${st.stationId}::${todayDate}`] =
          st.manualTodayMdpl !== null ? st.manualTodayMdpl.toFixed(2) : "";
      }
    }
    setDraftLevels(initial);
    setDraftNotes(config.outletNotes);
  }, [graph.waSummaryGroups, config.outletNotes, yesterdayDate, todayDate]);

  // Identify dirty manual level keys & validation state
  const { dirtyKeys, hasInvalidLevel } = useMemo(() => {
    const dirty: string[] = [];
    let invalid = false;
    for (const grp of graph.waSummaryGroups) {
      for (const st of grp.stations) {
        const yKey = `${st.stationId}::${yesterdayDate}`;
        const tKey = `${st.stationId}::${todayDate}`;
        const origY =
          st.manualYesterdayMdpl !== null ? st.manualYesterdayMdpl.toFixed(2) : "";
        const origT =
          st.manualTodayMdpl !== null ? st.manualTodayMdpl.toFixed(2) : "";

        for (const [key, orig] of [
          [yKey, origY],
          [tKey, origT],
        ]) {
          const cur = (draftLevels[key] ?? "").trim();
          if (cur !== orig) dirty.push(key);
          if (cur !== "") {
            const num = Number(cur);
            if (!Number.isFinite(num) || num < -10 || num > 50) {
              invalid = true;
            }
          }
        }
      }
    }
    return { dirtyKeys: dirty, hasInvalidLevel: invalid };
  }, [graph.waSummaryGroups, draftLevels, yesterdayDate, todayDate]);

  const notesDirty = useMemo(() => {
    const cleanDraft = draftNotes.map((n) => n.trim()).filter((n) => n.length > 0);
    const cleanOrig = config.outletNotes.map((n) => n.trim()).filter((n) => n.length > 0);
    if (cleanDraft.length !== cleanOrig.length) return true;
    return cleanDraft.some((val, idx) => val !== cleanOrig[idx]);
  }, [draftNotes, config.outletNotes]);

  const hasSavedManuals = useMemo(() => {
    return graph.waSummaryGroups.some((grp) =>
      grp.stations.some(
        (st) => st.manualYesterdayMdpl !== null || st.manualTodayMdpl !== null
      )
    );
  }, [graph.waSummaryGroups]);

  // Build live WA summary & chart series reflecting draft edits
  const { liveGroups, liveSeriesByStation, missingReadingCount } = useMemo(() => {
    const seriesClone: Record<string, (number | null)[]> = {};
    for (const st of config.chartStations) {
      seriesClone[st.stationId] = [...(graph.seriesByStation[st.stationId] ?? [])];
    }

    const yIdx = dates.indexOf(yesterdayDate);
    const tIdx = dates.indexOf(todayDate);
    let missingCount = 0;

    const groups: WlrGroupSummary[] = graph.waSummaryGroups.map((grp) => ({
      targetLabel: grp.targetLabel,
      targetMdpl: grp.targetMdpl,
      stations: grp.stations.map((st) => {
        const yDraft = (draftLevels[`${st.stationId}::${yesterdayDate}`] ?? "").trim();
        const tDraft = (draftLevels[`${st.stationId}::${todayDate}`] ?? "").trim();

        const yParsed = yDraft !== "" ? Number(yDraft) : NaN;
        const tParsed = tDraft !== "" ? Number(tDraft) : NaN;

        const effectiveY = Number.isFinite(yParsed)
          ? yParsed
          : st.rawYesterdayMdpl;
        const effectiveT = Number.isFinite(tParsed)
          ? tParsed
          : st.rawTodayMdpl;

        if (effectiveY === null) missingCount += 1;
        if (effectiveT === null) missingCount += 1;

        if (yIdx >= 0 && seriesClone[st.stationId]) {
          seriesClone[st.stationId][yIdx] = effectiveY;
        }
        if (tIdx >= 0 && seriesClone[st.stationId]) {
          seriesClone[st.stationId][tIdx] = effectiveT;
        }

        const diff = calculateDiffCm(effectiveY, effectiveT);
        return {
          ...st,
          yesterdayMdpl: effectiveY,
          todayMdpl: effectiveT,
          diffCm: diff.diffCm,
          diffFormatted: diff.formatted,
        };
      }),
    }));

    return {
      liveGroups: groups,
      liveSeriesByStation: seriesClone,
      missingReadingCount: missingCount,
    };
  }, [
    config.chartStations,
    graph.seriesByStation,
    graph.waSummaryGroups,
    dates,
    yesterdayDate,
    todayDate,
    draftLevels,
  ]);

  const liveWhatsappText = useMemo(() => {
    return buildWlrWhatsappText(
      { ...config, outletNotes: draftNotes },
      liveGroups
    );
  }, [config, draftNotes, liveGroups]);

  const chartSvg = useMemo(() => {
    return buildWlrDailyChartSvg({
      config,
      dates,
      seriesByStation: liveSeriesByStation,
      avgRainfallByDate: graph.avgRainfallByDate,
    });
  }, [config, dates, liveSeriesByStation, graph.avgRainfallByDate]);

  const handleCopyImage = async () => {
    setFeedbackError(null);
    setImageCopyState("copying");
    const res = await copyChartImageToClipboard(
      chartSvg,
      WLR_PNG_WIDTH,
      WLR_PNG_HEIGHT
    );
    if (res.ok) {
      setImageCopyState("copied");
      setTimeout(() => setImageCopyState("idle"), 2400);
    } else {
      setImageCopyState("idle");
      setFeedbackError(res.error ?? "Gagal menyalin gambar grafik WLP ke clipboard.");
    }
  };

  const handleCopyText = async () => {
    setFeedbackError(null);
    const ok = await copyWhatsappTextToClipboard(liveWhatsappText);
    if (ok) {
      setTextCopyState("copied");
      setTimeout(() => setTextCopyState("idle"), 2400);
    } else {
      setFeedbackError("Gagal menyalin teks laporan WLP ke clipboard.");
    }
  };

  const handleDownloadPng = async () => {
    setFeedbackError(null);
    setIsDownloadingPng(true);
    try {
      await downloadChartPng(
        chartSvg,
        `wlp-${config.graphKey}-${todayDate}.png`,
        WLR_PNG_WIDTH,
        WLR_PNG_HEIGHT
      );
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Gagal mengunduh PNG grafik WLP."
      );
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleSaveLevels = async () => {
    if (dirtyKeys.length === 0 || hasInvalidLevel) return;
    setFeedbackError(null);
    setSaveFeedback(null);
    try {
      setIsSavingLevels(true);
      const stationMap = new Map<string, string>();
      for (const grp of graph.waSummaryGroups) {
        for (const st of grp.stations) {
          stationMap.set(st.stationId, st.stationName);
        }
      }

      const updates = dirtyKeys.map((key) => {
        const [stationId, recordDate] = key.split("::");
        const rawStr = (draftLevels[key] ?? "").trim();
        return {
          stationId,
          stationName: stationMap.get(stationId) ?? "",
          recordDate,
          manualLevelMdpl: rawStr === "" ? null : Number(rawStr),
        };
      });

      const res = await fetch("/api/report/whatsapp-daily/wlr/values", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          graphKey: config.graphKey,
          reportDate: todayDate,
          updates,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Gagal menyimpan koreksi elevasi WLP.");
      }
      if (json.report) {
        onReportUpdated(json.report as WlrDailyReportResponse);
      }
      setSaveFeedback("Nilai elevasi WLP disimpan ke database.");
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Gagal menyimpan koreksi elevasi."
      );
    } finally {
      setIsSavingLevels(false);
    }
  };

  const handleResetLevels = async () => {
    setFeedbackError(null);
    setSaveFeedback(null);
    try {
      setIsResettingLevels(true);
      const res = await fetch("/api/report/whatsapp-daily/wlr/values", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          graphKey: config.graphKey,
          reportDate: todayDate,
          resetAll: true,
          resetDates: [yesterdayDate, todayDate],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Gagal mereset nilai ke data WLR asli.");
      }
      if (json.report) {
        onReportUpdated(json.report as WlrDailyReportResponse);
      }
      setSaveFeedback("Editan manual WLP dikembalikan ke bacaan WLR asli.");
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Gagal mereset nilai WLP."
      );
    } finally {
      setIsResettingLevels(false);
    }
  };

  const handleSaveOutletNotes = async () => {
    if (!notesDirty) return;
    setFeedbackError(null);
    setSaveFeedback(null);
    try {
      setIsSavingNotes(true);
      const cleaned = draftNotes.map((n) => n.trim()).filter((n) => n.length > 0);
      const res = await fetch("/api/report/whatsapp-daily/wlr/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          graphKey: config.graphKey,
          reportDate: todayDate,
          outletNotes: cleaned,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Gagal menyimpan daftar outlet WLP.");
      }
      if (json.report) {
        onReportUpdated(json.report as WlrDailyReportResponse);
      }
      setSaveFeedback("Daftar kondisi pintu air / outlet tersimpan.");
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Gagal menyimpan kondisi outlet."
      );
    } finally {
      setIsSavingNotes(false);
    }
  };

  const yShort = formatShortWlrDateLabel(yesterdayDate).dayMonth;
  const tShort = formatShortWlrDateLabel(todayDate).dayMonth;
  const totalStations = config.waGroups.reduce((acc, g) => acc + g.stations.length, 0);

  return (
    <PanelCard
      noPadding
      title={config.title}
      headerBg="#FFFDF5"
      subtitle={
        <div className="flex flex-wrap items-center gap-2 mt-1 tabular-nums">
          <span className="inline-flex items-center rounded border border-black bg-[#BBF7D0] px-1.5 py-0.5 font-mono text-[11px] font-black text-black">
            {config.waGroups
              .map((g) => `${g.targetLabel}: ${g.targetMdpl.toFixed(2)} Mdpl`)
              .join("  |  ")}
          </span>
          <span className="text-xs font-bold text-slate-700">
            Rentang 30 Hari:{" "}
            <strong className="font-mono text-black">
              {formatShortWlrDateLabel(dates[0] ?? yesterdayDate).dayMonth} s/d {tShort}
            </strong>
          </span>
        </div>
      }
    >
      <div>
        {/* Band 1: Single Canonical WhatsApp Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F4F0EA] px-4 py-3">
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

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black uppercase tabular-nums">
            <span className="rounded border border-black bg-white px-2 py-0.5 text-black">
              {totalStations} Stasiun WA
            </span>
            <span className="rounded border border-black bg-[#FDE68A] px-2 py-0.5 text-black">
              {config.rainEstates.length} Ombrometer
            </span>
            {missingReadingCount > 0 ? (
              <span className="rounded border border-black bg-[#FFD1D1] px-2 py-0.5 text-black">
                {missingReadingCount} Sel Kosong
              </span>
            ) : (
              <span className="rounded border border-black bg-[#86EFAC] px-2 py-0.5 text-black">
                Data Lengkap
              </span>
            )}
          </div>
        </div>

        <span className="sr-only" aria-live="polite">
          {imageCopyState === "copied"
            ? `Grafik ${config.title} tersalin ke clipboard.`
            : textCopyState === "copied"
              ? `Teks laporan ${config.title} tersalin ke clipboard.`
              : ""}
        </span>

        {feedbackError || saveFeedback || dirtyKeys.length > 0 ? (
          <div className="border-t-2 border-black bg-[#FFFDF5] p-3 space-y-2">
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
            {dirtyKeys.length > 0 ? (
              <InlineAlert
                variant="warning"
                title="Perubahan elevasi belum disimpan"
                message="Grafik, selisih, dan teks WhatsApp sudah diperbarui sebagai pratinjau. Klik Simpan Elevasi untuk menyimpan permanen."
              />
            ) : null}
          </div>
        ) : null}

        {/* Band 2: 30-Day WLR Chart SVG Preview */}
        <div className="border-t-2 border-black bg-white p-2 sm:p-4">
          <div
            className="w-full [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: chartSvg }}
          />
        </div>

        {/* Band 3: Flat-Ruled Two-Column Workbench (Inline Station Table & Outlets | Live WA Text) */}
        <div className="border-t-2 border-black bg-white grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Inline Comparison Table + Outlet Conditions */}
          <div className="lg:col-span-7 p-4 space-y-5 lg:border-r-2 border-black">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-black">
                  Perbandingan Kemaren ({yShort}) vs Hari Ini ({tShort})
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasSavedManuals ? (
                    <button
                      type="button"
                      onClick={handleResetLevels}
                      disabled={isResettingLevels || isSavingLevels}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded border-2 border-black bg-white hover:bg-[#FFD1D1] px-2.5 py-1 text-[11px] font-black uppercase text-black transition"
                    >
                      <RotateCcw className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                      <span>Reset Manual</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleSaveLevels}
                    disabled={dirtyKeys.length === 0 || hasInvalidLevel || isSavingLevels}
                    className="min-h-[34px] inline-flex items-center gap-1 rounded border-2 border-black bg-[#00E599] px-3 py-1 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-45 transition"
                  >
                    {isSavingLevels ? (
                      <Loader2 className="h-3 w-3 animate-spin stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <Save className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                    )}
                    <span>Simpan Elevasi</span>
                  </button>
                </div>
              </div>

              {hasInvalidLevel ? (
                <div className="inline-flex items-center gap-1.5 rounded border-2 border-black bg-[#FFD1D1] px-2.5 py-1 text-[11px] font-bold text-black">
                  <AlertTriangle className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                  <span>Elevasi harus angka antara -10 hingga 50 Mdpl.</span>
                </div>
              ) : null}

              <div className="overflow-x-auto border-2 border-black rounded-lg">
                <table className="w-full text-left text-[11px] sm:text-xs border-collapse tabular-nums">
                  <thead className="bg-[#F4F0EA] border-b-2 border-black text-[10px] sm:text-[11px] font-black uppercase text-black">
                    <tr>
                      <th className="py-2 px-1.5 sm:px-2.5 border-r border-black">Stasiun</th>
                      <th className="py-2 px-1.5 sm:px-2.5 border-r border-black">Kemaren ({yShort})</th>
                      <th className="py-2 px-1.5 sm:px-2.5 border-r border-black">Hari Ini ({tShort})</th>
                      <th className="py-2 px-1.5 sm:px-2.5 text-right">Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black font-bold">
                    {liveGroups.map((grp) => (
                      <React.Fragment key={grp.targetLabel}>
                        <tr className="bg-[#FAF8F3]">
                          <td
                            colSpan={4}
                            className="py-1.5 px-1.5 sm:px-2.5 text-[10px] sm:text-[11px] font-black uppercase text-slate-800"
                          >
                            {grp.targetLabel}: {grp.targetMdpl.toFixed(2)} Mdpl
                          </td>
                        </tr>
                        {grp.stations.map((st) => {
                          const yKey = `${st.stationId}::${yesterdayDate}`;
                          const tKey = `${st.stationId}::${todayDate}`;
                          const diffColor =
                            st.diffCm === null
                              ? "text-slate-600"
                              : st.diffCm > 0
                                ? "text-emerald-700"
                                : st.diffCm < 0
                                  ? "text-rose-700"
                                  : "text-black";
                          return (
                            <tr key={st.stationId} className="bg-white hover:bg-[#FFFDF5]">
                              <td className="py-1.5 px-1.5 sm:px-2.5 border-r border-black">
                                <div className="font-black text-black leading-tight">{st.label}</div>
                                <div className="font-mono text-[9px] sm:text-[10px] text-slate-600">
                                  {st.stationName}
                                </div>
                              </td>
                              <td className="py-1 px-1 sm:px-2 border-r border-black">
                                <input
                                  type="number"
                                  step="0.01"
                                  aria-label={`${st.label} Kemaren (${yesterdayDate})`}
                                  placeholder={
                                    st.rawYesterdayMdpl !== null
                                      ? st.rawYesterdayMdpl.toFixed(2)
                                      : "-"
                                  }
                                  value={draftLevels[yKey] ?? ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDraftLevels((prev) => ({
                                      ...prev,
                                      [yKey]: val,
                                    }));
                                  }}
                                  className="w-[62px] sm:w-24 rounded border border-black bg-white px-1.5 sm:px-2 py-1 font-mono text-[11px] sm:text-xs font-bold text-black focus:bg-[#FFF385]"
                                />
                              </td>
                              <td className="py-1 px-1 sm:px-2 border-r border-black">
                                <input
                                  type="number"
                                  step="0.01"
                                  aria-label={`${st.label} Hari ini (${todayDate})`}
                                  placeholder={
                                    st.rawTodayMdpl !== null
                                      ? st.rawTodayMdpl.toFixed(2)
                                      : "-"
                                  }
                                  value={draftLevels[tKey] ?? ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDraftLevels((prev) => ({
                                      ...prev,
                                      [tKey]: val,
                                    }));
                                  }}
                                  className="w-[62px] sm:w-24 rounded border border-black bg-white px-1.5 sm:px-2 py-1 font-mono text-[11px] sm:text-xs font-bold text-black focus:bg-[#FFF385]"
                                />
                              </td>
                              <td
                                className={`py-1.5 px-1.5 sm:px-2.5 text-right font-mono font-black whitespace-nowrap ${diffColor}`}
                              >
                                {st.diffFormatted}
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Inline Outlet Conditions Editor */}
            <div className="pt-4 border-t-2 border-black space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={`${idPrefix}-outlet-0`}
                  className="text-xs font-black uppercase tracking-wider text-black"
                >
                  Kondisi Pintu Air / Weir / Outlet
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDraftNotes((prev) => [...prev, ""])}
                    className="min-h-[34px] inline-flex items-center gap-1 rounded border-2 border-black bg-white hover:bg-[#FFE600] px-2.5 py-1 text-[11px] font-black uppercase text-black transition"
                  >
                    <Plus className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                    <span>Tambah Baris</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveOutletNotes}
                    disabled={!notesDirty || isSavingNotes}
                    className="min-h-[34px] inline-flex items-center gap-1 rounded border-2 border-black bg-[#00E599] px-3 py-1 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-45 transition"
                  >
                    {isSavingNotes ? (
                      <Loader2 className="h-3 w-3 animate-spin stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <Save className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                    )}
                    <span>Simpan Outlet</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {draftNotes.map((note, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      id={idx === 0 ? `${idPrefix}-outlet-0` : undefined}
                      type="text"
                      aria-label={`Kondisi outlet baris ${idx + 1}`}
                      value={note}
                      placeholder="Contoh: Sentigi : Pintu air KSU terbuka 2 pintu"
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftNotes((prev) =>
                          prev.map((item, i) => (i === idx ? val : item))
                        );
                      }}
                      className="flex-1 min-h-[38px] rounded border-2 border-black bg-white px-2.5 py-1 text-xs font-bold text-black focus:bg-[#FFF385]"
                    />
                    <button
                      type="button"
                      aria-label={`Hapus kondisi outlet baris ${idx + 1}`}
                      onClick={() =>
                        setDraftNotes((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded border-2 border-black bg-white hover:bg-[#FFD1D1] text-black transition"
                    >
                      <Trash2 className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Live WhatsApp Text Preview */}
          <div className="lg:col-span-5 p-4 bg-[#FAF8F3] space-y-2 border-t-2 lg:border-t-0 border-black">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-black">
                Pratinjau Teks WhatsApp
              </span>
              <span className="text-[10px] font-mono font-bold text-slate-700">
                Otomatis terhitung
              </span>
            </div>
            <pre className="whitespace-pre-wrap break-words rounded-lg border-2 border-black bg-white p-3.5 font-mono text-xs font-bold leading-relaxed text-black tabular-nums select-all">
              {liveWhatsappText}
            </pre>
          </div>
        </div>
      </div>
    </PanelCard>
  );
}
