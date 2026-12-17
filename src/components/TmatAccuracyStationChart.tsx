"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { PanelCard } from "@/components/ui/PanelCard";
import { InlineAlert, type InlineAlertVariant } from "@/components/ui/InlineAlert";
import { buildTmatAccuracyChartSvg } from "@/lib/tmat-accuracy-chart-svg";
import {
  StationBundle,
  TMAT_DEPTH_ZONES,
  formatAngkaId,
  formatWaktuId,
  formatWaktuTabelId,
} from "@/lib/tmat-accuracy-engine";
import { exportTmatAccuracyPdf } from "@/lib/tmat-accuracy-pdf";

interface TmatAccuracyStationChartProps {
  bundle: StationBundle | null;
  isLoading: boolean;
  error: string | null;
  startDate: string;
  endDate: string;
  periodeId: string;
  generatedAt: string;
  onClose: () => void;
}

interface HoverReadout {
  svgX: number;
  timeLabel: string;
  iotCm: number | null;
  manualCm: number | null;
  rainMm: number | null;
}

export default function TmatAccuracyStationChart({
  bundle,
  isLoading,
  error,
  startDate,
  endDate,
  periodeId,
  generatedAt,
  onClose,
}: TmatAccuracyStationChartProps) {
  const [hoverInfo, setHoverInfo] = useState<HoverReadout | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    setHoverInfo(null);
    setPdfError(null);
  }, [bundle?.summary.pieRecordId, startDate, endDate]);

  const builtChart = useMemo(() => {
    if (!bundle) return null;
    return buildTmatAccuracyChartSvg(bundle, startDate, endDate);
  }, [bundle, startDate, endDate]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!bundle || !builtChart || !svgWrapRef.current) return;
    const rect = svgWrapRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;

    const { geometry } = builtChart;
    const relX = ((e.clientX - rect.left) / rect.width) * geometry.width;
    if (relX < geometry.pl || relX > geometry.pl + geometry.pw) {
      setHoverInfo(null);
      return;
    }

    const ratio = (relX - geometry.pl) / geometry.pw;
    const targetMs = geometry.t0Ms + ratio * (geometry.t1Ms - geometry.t0Ms);

    let nearestIot: { ms: number; val: number } | null = null;
    let bestIotDiff = 6 * 3_600_000;
    for (const p of bundle.iotPoints) {
      if (p.valueFinalCm === null) continue;
      const ms = new Date(p.recordAt).getTime();
      const diff = Math.abs(ms - targetMs);
      if (diff <= bestIotDiff) {
        bestIotDiff = diff;
        nearestIot = { ms, val: p.valueFinalCm };
      }
    }

    let nearestMan: number | null = null;
    let bestManDiff = 18 * 3_600_000;
    for (const p of bundle.manualPoints) {
      if (p.ketinggianCm === null) continue;
      const ms = new Date(p.measuredAt).getTime();
      const diff = Math.abs(ms - targetMs);
      if (diff <= bestManDiff) {
        bestManDiff = diff;
        nearestMan = p.ketinggianCm;
      }
    }

    let nearestRain: number | null = null;
    let bestRainDiff = 3_600_000;
    for (const p of bundle.rainHourly) {
      const ms = new Date(p.recordedAt).getTime();
      const diff = Math.abs(ms - targetMs);
      if (diff <= bestRainDiff) {
        bestRainDiff = diff;
        nearestRain = p.rainfallMm;
      }
    }

    setHoverInfo({
      svgX: relX,
      timeLabel: formatWaktuId(new Date(nearestIot?.ms ?? targetMs), true),
      iotCm: nearestIot?.val ?? null,
      manualCm: nearestMan,
      rainMm: nearestRain,
    });
  };

  const handleDownloadStationPdf = async () => {
    if (!bundle) return;
    setIsExportingPdf(true);
    setPdfError(null);
    try {
      await exportTmatAccuracyPdf(
        {
          meta: {
            coverage: bundle.summary.coverage,
            startDate,
            endDate,
            periodeId,
            generatedAt,
          },
          coverageRecaps: [],
          anomalies: [bundle],
        },
        `Laporan_Stasiun_${bundle.summary.pieRecordId}_${startDate}_${endDate}.pdf`
      );
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Gagal membuat PDF stasiun."
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (isLoading) {
    return (
      <PanelCard
        title="Memuat pergerakan stasiun..."
        headerBg="#FEF08A"
        actions={
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel grafik stasiun"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border-2 border-black bg-white hover:bg-[#FF6BB5]"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        }
      >
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-24 rounded-lg bg-slate-200 border-2 border-black" />
            <div className="h-24 rounded-lg bg-slate-200 border-2 border-black" />
          </div>
          <div className="h-72 rounded-lg bg-slate-200 border-2 border-black" />
        </div>
      </PanelCard>
    );
  }

  if (error) {
    return (
      <PanelCard
        title="Inspeksi pergerakan stasiun"
        headerBg="#FFD1D1"
        actions={
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel grafik stasiun"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border-2 border-black bg-white hover:bg-[#FF6BB5]"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        }
      >
        <InlineAlert
          variant="error"
          title="Detail stasiun belum bisa dimuat"
          message={error}
        />
      </PanelCard>
    );
  }

  if (!bundle || !builtChart) return null;

  const { station, summary, manualDetails, rainDetails } = bundle;
  const stLow = summary.statusKeseluruhan.toLowerCase();
  const statusTone =
    stLow.includes("kalibrasi") || stLow.includes("anomali")
      ? "bg-[#FF4D4D] text-black"
      : stLow.includes("kosong") || stLow.includes("belum")
        ? "bg-[#FFF385] text-black"
        : "bg-[#86EFAC] text-black";

  const diagVariant: InlineAlertVariant =
    stLow.includes("kalibrasi") || stLow.includes("anomali")
      ? "error"
      : stLow.includes("kosong") || stLow.includes("belum")
        ? "warning"
        : "success";

  const kalStr =
    summary.kalibrasiAktifM !== null
      ? `${formatAngkaId(summary.kalibrasiAktifM, 3)} m`
      : "-";
  const saranStr =
    summary.saranKalibrasiM !== null
      ? `${formatAngkaId(summary.saranKalibrasiM, 3)} m`
      : "-";

  return (
    <PanelCard
      title={`Inspeksi pergerakan TMAT: ${summary.pieRecordId}`}
      subtitle={`Coverage: ${summary.coverage} | Periode: ${periodeId}`}
      headerBg="#FFE600"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded border-2 border-black text-[11px] font-black uppercase shadow-[1px_1px_0px_0px_#000] ${statusTone}`}
          >
            {summary.statusKeseluruhan}
          </span>
          <button
            type="button"
            onClick={handleDownloadStationPdf}
            disabled={isExportingPdf}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#00E599] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 stroke-[2.5]" />
            {isExportingPdf ? "Menyusun PDF..." : "Unduh PDF stasiun"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel grafik stasiun"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border-2 border-black bg-white text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FF6BB5]"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {pdfError && (
          <InlineAlert
            variant="error"
            title="Ekspor PDF gagal"
            message={pdfError}
            onDismiss={() => setPdfError(null)}
          />
        )}

        {/* 2-Column Identity Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000] text-xs">
          <table className="w-full">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-1.5 font-black text-slate-800 w-36">
                  Piezometer ID
                </td>
                <td className="py-1.5 font-mono font-bold text-black">
                  {summary.pieRecordId}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-black text-slate-800">Kebun</td>
                <td className="py-1.5 font-bold text-black">
                  {summary.kebun || "-"}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-black text-slate-800">Block</td>
                <td className="py-1.5 font-mono font-bold text-black">
                  {summary.block || "-"}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-black text-slate-800">Jenis</td>
                <td className="py-1.5 font-bold text-black">
                  {summary.jenis || "-"}
                </td>
              </tr>
            </tbody>
          </table>

          <table className="w-full">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-1.5 font-black text-slate-800 w-36">
                  AWL TMAT
                </td>
                <td className="py-1.5 font-bold text-black">
                  {station.awlType || "-"}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-black text-slate-800">
                  ID perangkat
                </td>
                <td className="py-1.5 font-mono font-bold text-black">
                  {summary.deviceId || "-"}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-black text-slate-800">
                  Nama stasiun
                </td>
                <td className="py-1.5 font-bold text-black">
                  {summary.namaStation || "-"}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-black text-slate-800">
                  Kalibrasi / saran
                </td>
                <td className="py-1.5 font-mono font-bold text-black">
                  {kalStr} / {saranStr}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Interactive SVG Depth-Zone Chart */}
        <div className="rounded-xl border-2 border-black bg-white p-3 sm:p-4 shadow-[3px_3px_0px_0px_#000] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-black uppercase text-black">
              Grafik pergerakan TMAT IoT, manual, kalibrasi, dan curah hujan
            </div>
            <div className="min-h-[24px] text-xs font-mono font-bold text-slate-800 bg-[#FFF385] border border-black rounded px-2.5 py-0.5">
              {hoverInfo
                ? `${hoverInfo.timeLabel} | IoT: ${formatAngkaId(hoverInfo.iotCm, 1)} cm | Manual: ${formatAngkaId(hoverInfo.manualCm, 1)} cm | Hujan: ${formatAngkaId(hoverInfo.rainMm, 1)} mm`
                : "Arahkan kursor ke grafik untuk membaca titik waktu"}
            </div>
          </div>

          <div
            ref={svgWrapRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverInfo(null)}
            className="relative w-full overflow-x-auto select-none"
          >
            <div className="min-w-[680px] relative">
              <div
                className="[&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
                dangerouslySetInnerHTML={{ __html: builtChart.svg }}
              />
              {hoverInfo && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-[#FFE600] border-l border-black"
                  style={{
                    left: `${(hoverInfo.svgX / builtChart.geometry.width) * 100}%`,
                  }}
                />
              )}
            </div>
          </div>

          {/* Series & Zone Legends */}
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-bold text-slate-800 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#001F7A] border border-black" />
              Data IoT ({formatAngkaId(builtChart.iotCount, 0)} titik)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-4 h-0.5 bg-[#0F172A]" />
              Manual piezometer ({formatAngkaId(builtChart.manualCount, 0)} titik)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 bg-[#F59E0B] rotate-45 border border-black" />
              Kalibrasi ulang ({builtChart.calibCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 bg-[#E2E8F0] border border-slate-600" />
              Curah hujan (mm)
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-slate-200 text-[11px] font-bold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 bg-white border border-slate-400" />
              Tanpa data
            </span>
            {TMAT_DEPTH_ZONES.map((z) => (
              <span key={z.label} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block w-3 h-3 border border-slate-500"
                  style={{ backgroundColor: z.color }}
                />
                {z.label}
              </span>
            ))}
          </div>
        </div>

        {/* Diagnosis */}
        <InlineAlert
          variant={diagVariant}
          title="Diagnosis teknis"
          message={summary.diagnosis}
        />

        {/* Station Detail Tables */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="rounded-xl border-2 border-black bg-white overflow-hidden shadow-[3px_3px_0px_0px_#000]">
            <div className="border-b-2 border-black bg-[#FBF8F3] px-3.5 py-2.5 text-xs font-black uppercase text-black">
              Perbandingan manual dan IoT ({manualDetails.length} titik)
            </div>
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 border-b-2 border-black font-black uppercase text-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2 px-2.5">Waktu manual</th>
                    <th className="py-2 px-2.5 text-right">Manual</th>
                    <th className="py-2 px-2.5 text-right">IoT</th>
                    <th className="py-2 px-2.5 text-right">Selisih</th>
                    <th className="py-2 px-2.5 text-right">Saran (m)</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-bold">
                  {manualDetails.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-6 text-center text-slate-600"
                      >
                        Belum ada pengukuran manual pada rentang ini.
                      </td>
                    </tr>
                  ) : (
                    manualDetails.map((d, idx) => (
                      <tr key={`${d.waktuManual}-${idx}`} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2.5 font-mono whitespace-nowrap">
                          {formatWaktuTabelId(d.waktuManual)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right">
                          {formatAngkaId(d.manualCm, 1)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right">
                          {formatAngkaId(d.iotCm, 1)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right">
                          {formatAngkaId(d.selisihCm, 1, true)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right">
                          {formatAngkaId(d.saranKalibrasiM, 3)}
                        </td>
                        <td className="py-1.5 px-2.5">{d.statusTitik}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border-2 border-black bg-white overflow-hidden shadow-[3px_3px_0px_0px_#000]">
            <div className="border-b-2 border-black bg-[#FBF8F3] px-3.5 py-2.5 text-xs font-black uppercase text-black">
              Evaluasi respon hujan dalam 6 jam ({rainDetails.length} kejadian)
            </div>
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 border-b-2 border-black font-black uppercase text-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2 px-2.5">Mulai hujan</th>
                    <th className="py-2 px-2.5 text-right">Hujan (mm)</th>
                    <th className="py-2 px-2.5 text-right">Awal (cm)</th>
                    <th className="py-2 px-2.5 text-right">Naik (cm)</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-bold">
                  {rainDetails.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 text-center text-slate-600"
                      >
                        Tidak ada kejadian hujan minimal 1 mm pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    rainDetails.map((r) => (
                      <tr key={r.eventKe} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2.5 font-mono whitespace-nowrap">
                          {formatWaktuTabelId(r.mulaiHujan)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right">
                          {formatAngkaId(r.totalHujanMm, 1)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right">
                          {formatAngkaId(r.baselineTmatCm, 1)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right">
                          {formatAngkaId(r.kenaikanCm, 1, true)}
                        </td>
                        <td className="py-1.5 px-2.5">{r.statusRespon}</td>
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
  );
}
