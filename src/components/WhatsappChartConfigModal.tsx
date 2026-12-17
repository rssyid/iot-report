"use client";

import React, { useEffect, useId, useState } from "react";
import { Loader2, Save, Sliders } from "lucide-react";
import NeoModal from "@/components/ui/NeoModal";
import InlineAlert from "@/components/ui/InlineAlert";
import {
  MonthlyMaxMeta,
  WhatsappDailyReportResponse,
  WhatsappStationConfig,
  formatShortDateHourId,
  getYearMonth,
} from "@/lib/whatsapp-daily-engine";

interface WhatsappChartConfigModalProps {
  isOpen: boolean;
  station: WhatsappStationConfig | null;
  monthlyMax: MonthlyMaxMeta | null;
  reportDate: string;
  onClose: () => void;
  onSaved: (
    updated: WhatsappStationConfig,
    updatedReport?: WhatsappDailyReportResponse
  ) => void;
}

export default function WhatsappChartConfigModal({
  isOpen,
  station,
  monthlyMax,
  reportDate,
  onClose,
  onSaved,
}: WhatsappChartConfigModalProps) {
  const idPrefix = useId();
  const [locationLabel, setLocationLabel] = useState("");
  const [chartTitle, setChartTitle] = useState("");
  const [captionTemplate, setCaptionTemplate] = useState("");
  const [maxLineMode, setMaxLineMode] = useState<"auto" | "manual">("auto");
  const [maxLineValue, setMaxLineValue] = useState("2.35");
  const [bandMin, setBandMin] = useState("2.00");
  const [bandMax, setBandMax] = useState("2.10");
  const [yMin, setYMin] = useState("0.00");
  const [yMax, setYMax] = useState("3.00");
  const [yStep, setYStep] = useState("0.25");
  const [showRightAxis, setShowRightAxis] = useState(false);
  const [showZeroLine, setShowZeroLine] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!station || !isOpen) return;
    setLocationLabel(station.locationLabel);
    setChartTitle(station.chartTitle);
    setCaptionTemplate(station.captionTemplate);
    const initialMode: "auto" | "manual" =
      monthlyMax?.source === "manual" ? "manual" : "auto";
    setMaxLineMode(initialMode);
    const initialMaxVal =
      monthlyMax?.effectiveValueM ?? station.maxLineValue;
    setMaxLineValue(initialMaxVal.toFixed(2));
    setBandMin(station.bandMin.toFixed(2));
    setBandMax(station.bandMax.toFixed(2));
    setYMin(station.yMin.toFixed(2));
    setYMax(station.yMax.toFixed(2));
    setYStep(station.yStep.toFixed(2));
    setShowRightAxis(station.showRightAxis);
    setShowZeroLine(station.showZeroLine);
    setErrorMsg(null);
  }, [station, monthlyMax, isOpen]);

  if (!station) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedYMin = Number(yMin);
    const parsedYMax = Number(yMax);
    const parsedYStep = Number(yStep);
    const parsedMaxLine = Number(maxLineValue);
    const parsedBandMin = Number(bandMin);
    const parsedBandMax = Number(bandMax);

    if (!chartTitle.trim()) {
      setErrorMsg("Judul grafik wajib diisi.");
      return;
    }
    if (!locationLabel.trim()) {
      setErrorMsg("Nama lokasi untuk caption wajib diisi.");
      return;
    }
    if (!captionTemplate.trim()) {
      setErrorMsg("Template caption wajib diisi.");
      return;
    }
    if (
      !Number.isFinite(parsedYMin) ||
      !Number.isFinite(parsedYMax) ||
      !Number.isFinite(parsedYStep) ||
      !Number.isFinite(parsedMaxLine) ||
      !Number.isFinite(parsedBandMin) ||
      !Number.isFinite(parsedBandMax)
    ) {
      setErrorMsg("Semua nilai angka sumbu dan threshold harus valid.");
      return;
    }
    if (parsedYMax <= parsedYMin) {
      setErrorMsg("Batas atas sumbu Y harus lebih besar dari batas bawah.");
      return;
    }
    if (parsedYStep <= 0) {
      setErrorMsg("Step sumbu Y harus lebih besar dari 0.");
      return;
    }
    if (parsedBandMax < parsedBandMin) {
      setErrorMsg("Batas atas pita biru harus lebih besar atau sama dengan batas bawah.");
      return;
    }

    try {
      setIsSaving(true);
      const res = await fetch("/api/report/whatsapp-daily/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stationKey: station.stationKey,
          locationLabel: locationLabel.trim(),
          chartTitle: chartTitle.trim(),
          captionTemplate: captionTemplate.trim(),
          yMin: parsedYMin,
          yMax: parsedYMax,
          yStep: parsedYStep,
          showRightAxis,
          showZeroLine,
          maxLineValue:
            maxLineMode === "auto" && monthlyMax?.autoValueM !== null && monthlyMax?.autoValueM !== undefined
              ? monthlyMax.autoValueM
              : parsedMaxLine,
          bandMin: parsedBandMin,
          bandMax: parsedBandMax,
          yearMonth: getYearMonth(reportDate),
          maxLineMode,
          date: reportDate,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Gagal menyimpan pengaturan grafik.");
      }

      onSaved(
        json.station as WhatsappStationConfig,
        json.report as WhatsappDailyReportResponse | undefined
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan grafik."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <NeoModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Pengaturan Grafik: ${station.locationLabel}`}
      icon={<Sliders className="h-4 w-4 stroke-[2.5]" />}
      headerBg="#FFE600"
      maxWidth="xl"
      disableClose={isSaving}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-[44px] rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition"
          >
            Batal
          </button>
          <button
            type="submit"
            form={`${idPrefix}-form`}
            disabled={isSaving}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin stroke-[2.5]" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            )}
            <span>{isSaving ? "Menyimpan..." : "Simpan Pengaturan"}</span>
          </button>
        </div>
      }
    >
      <form id={`${idPrefix}-form`} onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <InlineAlert
            variant="error"
            title="Validasi pengaturan"
            message={errorMsg}
            onDismiss={() => setErrorMsg(null)}
          />
        ) : null}

        <div className="rounded-lg border-2 border-black bg-[#F4F0EA] px-3 py-2 text-xs font-bold text-black flex flex-wrap items-center justify-between gap-2">
          <span>Perangkat Terhubung:</span>
          <span className="font-mono font-black bg-white border border-black px-2 py-0.5 rounded">
            {station.deviceName} (ID {station.deviceId})
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-chartTitle`}
              className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
            >
              Judul Grafik
            </label>
            <input
              id={`${idPrefix}-chartTitle`}
              type="text"
              value={chartTitle}
              onChange={(e) => setChartTitle(e.target.value)}
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
            />
          </div>

          <div className="sm:col-span-2 rounded-xl border-2 border-black bg-[#F4F0EA] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-black">
                Garis Hitam Maximal ({getYearMonth(reportDate)})
              </span>
              {monthlyMax?.autoValueM !== null && monthlyMax?.autoValueM !== undefined ? (
                <span className="text-[11px] font-bold text-slate-700">
                  Otomatis MTD:{" "}
                  <strong className="font-mono text-black">
                    {monthlyMax.autoValueM.toFixed(2)} m
                  </strong>
                  {formatShortDateHourId(
                    monthlyMax.autoOccurredDate,
                    monthlyMax.autoOccurredHour
                  )
                    ? ` (${formatShortDateHourId(
                        monthlyMax.autoOccurredDate,
                        monthlyMax.autoOccurredHour
                      )})`
                    : ""}
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMaxLineMode("auto");
                  if (
                    monthlyMax?.autoValueM !== null &&
                    monthlyMax?.autoValueM !== undefined
                  ) {
                    setMaxLineValue(monthlyMax.autoValueM.toFixed(2));
                  }
                }}
                className={`min-h-[44px] rounded-lg border-2 border-black px-3 py-2 text-xs font-black uppercase text-black text-left transition ${
                  maxLineMode === "auto"
                    ? "bg-[#FFE600] shadow-[2px_2px_0px_0px_#000]"
                    : "bg-white hover:bg-slate-100"
                }`}
              >
                Otomatis (Maksimal Bulan Ini)
              </button>
              <button
                type="button"
                onClick={() => setMaxLineMode("manual")}
                className={`min-h-[44px] rounded-lg border-2 border-black px-3 py-2 text-xs font-black uppercase text-black text-left transition ${
                  maxLineMode === "manual"
                    ? "bg-[#FFE600] shadow-[2px_2px_0px_0px_#000]"
                    : "bg-white hover:bg-slate-100"
                }`}
              >
                Edit Manual (Override Bulan Ini)
              </button>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-maxLine`}
                className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
              >
                Nilai Garis Maximal (m)
              </label>
              <input
                id={`${idPrefix}-maxLine`}
                type="number"
                step="0.01"
                disabled={maxLineMode === "auto"}
                value={maxLineValue}
                onChange={(e) => setMaxLineValue(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] disabled:bg-slate-100 disabled:text-slate-700"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-locationLabel`}
              className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
            >
              Nama Lokasi (untuk Caption)
            </label>
            <input
              id={`${idPrefix}-locationLabel`}
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-bandMin`}
              className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
            >
              Pita Biru Bawah (m)
            </label>
            <input
              id={`${idPrefix}-bandMin`}
              type="number"
              step="0.01"
              value={bandMin}
              onChange={(e) => setBandMin(e.target.value)}
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-bandMax`}
              className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
            >
              Pita Biru Atas (m)
            </label>
            <input
              id={`${idPrefix}-bandMax`}
              type="number"
              step="0.01"
              value={bandMax}
              onChange={(e) => setBandMax(e.target.value)}
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
            />
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={`${idPrefix}-yMin`}
                className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
              >
                Sumbu Y Min (m)
              </label>
              <input
                id={`${idPrefix}-yMin`}
                type="number"
                step="0.05"
                value={yMin}
                onChange={(e) => setYMin(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-yMax`}
                className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
              >
                Sumbu Y Max (m)
              </label>
              <input
                id={`${idPrefix}-yMax`}
                type="number"
                step="0.05"
                value={yMax}
                onChange={(e) => setYMax(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-yStep`}
                className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
              >
                Step Sumbu Y (m)
              </label>
              <input
                id={`${idPrefix}-yStep`}
                type="number"
                step="0.05"
                min="0.05"
                value={yStep}
                onChange={(e) => setYStep(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-captionTemplate`}
              className="block text-[11px] font-black uppercase tracking-wider text-black mb-1"
            >
              Template Caption WhatsApp
            </label>
            <input
              id={`${idPrefix}-captionTemplate`}
              type="text"
              value={captionTemplate}
              onChange={(e) => setCaptionTemplate(e.target.value)}
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
            />
            <p className="mt-1 text-[11px] font-bold text-slate-700">
              Gunakan placeholder <code className="font-mono bg-slate-200 px-1 rounded">{"{location}"}</code> dan{" "}
              <code className="font-mono bg-slate-200 px-1 rounded">{"{date}"}</code>.
            </p>
          </div>

          <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-black">
              <input
                type="checkbox"
                checked={showRightAxis}
                onChange={(e) => setShowRightAxis(e.target.checked)}
                className="h-4 w-4 accent-black border-2 border-black"
              />
              <span>Tampilkan angka sumbu Y kanan</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-black">
              <input
                type="checkbox"
                checked={showZeroLine}
                onChange={(e) => setShowZeroLine(e.target.checked)}
                className="h-4 w-4 accent-black border-2 border-black"
              />
              <span>Tampilkan garis nol (0.00)</span>
            </label>
          </div>
        </div>
      </form>
    </NeoModal>
  );
}
