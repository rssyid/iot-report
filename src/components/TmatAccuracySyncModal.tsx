"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import NeoModal from "@/components/ui/NeoModal";
import InlineAlert from "@/components/ui/InlineAlert";
import {
  CHUNK_DAYS,
  DEFAULT_COVERAGES,
  getDefault30DayRangeWib,
} from "@/lib/tmat-accuracy-engine";

interface TmatAccuracySyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  availableCoverages?: string[];
  credentialsConfigured?: boolean;
}

interface SyncProgressState {
  current: number;
  total: number;
  currentCoverage: string;
  stationsCount: number;
  iotRows: number;
  manualRows: number;
  rainRows: number;
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function buildClientDateChunks(
  startDateStr: string,
  endDateStr: string
): Array<{ start: string; end: string }> {
  const chunks: Array<{ start: string; end: string }> = [];
  let cur = startDateStr;
  while (cur <= endDateStr) {
    const cand = addDaysYmd(cur, CHUNK_DAYS - 1);
    const nxt = cand <= endDateStr ? cand : endDateStr;
    chunks.push({ start: cur, end: nxt });
    cur = addDaysYmd(nxt, 1);
  }
  return chunks;
}

async function readJsonSafe(
  res: Response,
  fallbackLabel: string
): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    if (res.status === 504 || res.status === 502) {
      throw new Error(
        `Permintaan ke server melebihi batas waktu (HTTP ${res.status}).`
      );
    }
    const cleanHead = text.replace(/<[^>]+>/g, " ").trim().slice(0, 140);
    throw new Error(
      cleanHead
        ? `${fallbackLabel} (HTTP ${res.status}): ${cleanHead}`
        : `${fallbackLabel} (HTTP ${res.status}).`
    );
  }
}

export default function TmatAccuracySyncModal({
  isOpen,
  onClose,
  onSuccess,
  availableCoverages,
  credentialsConfigured = true,
}: TmatAccuracySyncModalProps) {
  const defaults = useMemo(() => getDefault30DayRangeWib(), []);
  const coverageOptions = useMemo(() => {
    const merged = Array.from(
      new Set([...DEFAULT_COVERAGES, ...(availableCoverages || [])])
    ).sort();
    return ["Semua Coverage", ...merged];
  }, [availableCoverages]);

  const [coverage, setCoverage] = useState("Semua Coverage");
  const [dateMode, setDateMode] = useState<"30D" | "CUSTOM">("30D");
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<SyncProgressState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const cancelRef = useRef(false);
  const covSelectId = useId();
  const startId = useId();
  const endId = useId();

  useEffect(() => {
    if (isOpen && !isRunning) {
      setError(null);
      setWarnings([]);
      setProgress(null);
    }
  }, [isOpen, isRunning]);

  const handleClose = () => {
    if (isRunning) {
      cancelRef.current = true;
      return;
    }
    onClose();
  };

  const handleStartSync = async () => {
    const range =
      dateMode === "30D" ? getDefault30DayRangeWib() : { startDate, endDate };

    if (!range.startDate || !range.endDate) {
      setError("Isi tanggal mulai dan tanggal selesai terlebih dahulu.");
      return;
    }
    if (range.startDate > range.endDate) {
      setError(
        "Tanggal mulai harus sama dengan atau sebelum tanggal selesai."
      );
      return;
    }

    const diffMs =
      new Date(`${range.endDate}T00:00:00Z`).getTime() -
      new Date(`${range.startDate}T00:00:00Z`).getTime();
    if (Math.round(diffMs / 86_400_000) > 366) {
      setError("Rentang tanggal paling lama 366 hari per proses sinkronisasi.");
      return;
    }

    cancelRef.current = false;
    setIsRunning(true);
    setError(null);
    setWarnings([]);
    setProgress({
      current: 0,
      total: 1,
      currentCoverage: "Masuk ke sistem GIS-IoT...",
      stationsCount: 0,
      iotRows: 0,
      manualRows: 0,
      rainRows: 0,
    });

    let activeBatchId: string | null = null;
    let successCount = 0;
    let failedCount = 0;
    const stepErrors: string[] = [];

    try {
      const startRes = await fetch("/api/report/tmat-accuracy/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          coverage,
          startDate: range.startDate,
          endDate: range.endDate,
        }),
      });
      const startJson = await readJsonSafe(
        startRes,
        "Gagal memulai sesi sinkronisasi GIS-IoT"
      );
      if (!startRes.ok) {
        throw new Error(
          (typeof startJson.error === "string" && startJson.error) ||
            "Gagal memulai sesi sinkronisasi GIS-IoT."
        );
      }

      activeBatchId = String(startJson.batchId || "");
      const targetCoverages: string[] = Array.isArray(startJson.coverages)
        ? (startJson.coverages as string[])
        : [coverage];

      const chunks = buildClientDateChunks(range.startDate, range.endDate);
      const totalSteps = targetCoverages.length * chunks.length;
      let stepIndex = 0;

      let totals = {
        stationsCount: 0,
        iotRows: 0,
        manualRows: 0,
        rainRows: 0,
      };

      for (let i = 0; i < targetCoverages.length; i++) {
        if (cancelRef.current) {
          stepErrors.push("Sinkronisasi dihentikan oleh pengguna.");
          break;
        }

        const cov = targetCoverages[i];
        let covHadError = false;
        let latestCovStations = 0;

        for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
          if (cancelRef.current) {
            stepErrors.push("Sinkronisasi dihentikan oleh pengguna.");
            covHadError = true;
            break;
          }

          const chunk = chunks[cIdx];
          stepIndex += 1;
          const isLastChunk = cIdx === chunks.length - 1;

          setProgress({
            current: stepIndex,
            total: totalSteps,
            currentCoverage: `${cov} (${chunk.start} s.d. ${chunk.end})`,
            ...totals,
          });

          try {
            const covRes = await fetch("/api/report/tmat-accuracy/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "sync-coverage",
                batchId: activeBatchId,
                coverage: cov,
                startDate: chunk.start,
                endDate: chunk.end,
                countCoverageSuccess: isLastChunk && !covHadError,
              }),
            });
            const covJson = await readJsonSafe(
              covRes,
              `Gagal menarik data ${cov}`
            );
            if (!covRes.ok) {
              throw new Error(
                (typeof covJson.error === "string" && covJson.error) ||
                  `Gagal menarik data ${cov}.`
              );
            }

            const r = (covJson.result || {}) as Record<string, number>;
            if (r.stationsCount && r.stationsCount > latestCovStations) {
              totals.stationsCount += r.stationsCount - latestCovStations;
              latestCovStations = r.stationsCount;
            }
            totals = {
              stationsCount: totals.stationsCount,
              iotRows: totals.iotRows + (r.iotRows || 0),
              manualRows: totals.manualRows + (r.manualRows || 0),
              rainRows: totals.rainRows + (r.rainRows || 0),
            };
            setProgress({
              current: stepIndex,
              total: totalSteps,
              currentCoverage: `${cov} (${chunk.start} s.d. ${chunk.end})`,
              ...totals,
            });
          } catch (err) {
            covHadError = true;
            stepErrors.push(
              `${cov} (${chunk.start}..${chunk.end}): ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }

        if (covHadError) {
          failedCount += 1;
        } else {
          successCount += 1;
        }
      }

      const finalStatus =
        failedCount === 0 && !cancelRef.current
          ? "completed"
          : successCount > 0 || totals.iotRows > 0
            ? "partial"
            : "failed";

      await fetch("/api/report/tmat-accuracy/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "finish",
          batchId: activeBatchId,
          status: finalStatus,
          errorMessage:
            stepErrors.length > 0
              ? stepErrors.join(" | ").slice(0, 1000)
              : undefined,
        }),
      }).catch(() => {});

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("iot:sync-complete", {
            detail: { type: "tmat-accuracy", batchId: activeBatchId },
          })
        );
      }

      if (stepErrors.length > 0) {
        setWarnings(stepErrors);
        if (successCount > 0 || totals.iotRows > 0) {
          onSuccess();
        } else {
          setError(stepErrors[0]);
        }
      } else {
        onSuccess();
        onClose();
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Sinkronisasi akurasi TMAT gagal dijalankan.";
      if (activeBatchId) {
        await fetch("/api/report/tmat-accuracy/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "finish",
            batchId: activeBatchId,
            status: "failed",
            errorMessage: msg,
          }),
        }).catch(() => {});
      }
      setError(msg);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <NeoModal
      isOpen={isOpen}
      onClose={handleClose}
      title="Sinkronisasi akurasi TMAT"
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FFE600] border-2 border-black shadow-[2px_2px_0px_0px_#000]">
          <Activity className="h-4 w-4" />
        </div>
      }
      headerBg="#FFE600"
      maxWidth="md"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-slate-100 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            {isRunning ? "Hentikan setelah tahap ini" : "Batal"}
          </button>
          <button
            type="button"
            onClick={handleStartSync}
            disabled={isRunning}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-5 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw
              className={`h-4 w-4 stroke-[2.5] ${isRunning ? "animate-spin motion-reduce:animate-none" : ""}`}
            />
            {isRunning ? "Menyinkronkan..." : "Mulai sinkronisasi"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {!credentialsConfigured && (
          <InlineAlert
            variant="warning"
            title="Kredensial server belum terpasang"
            message="Isi GIS_IOT_USERNAME dan GIS_IOT_PASSWORD di environment variable server terlebih dahulu agar sinkronisasi dapat masuk ke sistem GIS-IoT."
          />
        )}

        {error && (
          <InlineAlert
            variant="error"
            title="Sinkronisasi belum berhasil"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        {warnings.length > 0 && !error && (
          <InlineAlert
            variant="warning"
            title="Sebagian tahap mengalami kendala"
            message={warnings.join(" | ")}
          />
        )}

        <p className="text-xs font-bold text-slate-700 leading-relaxed">
          Data stasiun KLHK, riwayat kalibrasi, bacaan sensor IoT, pengukuran manual mingguan, dan curah hujan diambil bertahap per 7 hari dari server GIS-IoT lalu disimpan idempoten ke database.
        </p>

        <div>
          <label
            htmlFor={covSelectId}
            className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5"
          >
            Pilih coverage
          </label>
          <select
            id={covSelectId}
            value={coverage}
            onChange={(e) => setCoverage(e.target.value)}
            disabled={isRunning}
            className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none disabled:opacity-60"
          >
            {coverageOptions.map((cov) => (
              <option key={cov} value={cov}>
                {cov}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5">
            Mode rentang tanggal
          </span>
          <div className="grid grid-cols-2 gap-2 rounded-xl border-2 border-black bg-[#F4F0EA] p-1.5">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setDateMode("30D")}
              className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-black transition ${
                dateMode === "30D"
                  ? "bg-[#FFE600] border-2 border-black text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-transparent text-slate-700 hover:bg-white"
              }`}
            >
              30 hari terakhir
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setDateMode("CUSTOM")}
              className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-black transition ${
                dateMode === "CUSTOM"
                  ? "bg-[#FFE600] border-2 border-black text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-transparent text-slate-700 hover:bg-white"
              }`}
            >
              Pilih tanggal sendiri
            </button>
          </div>
        </div>

        {dateMode === "CUSTOM" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                onChange={(e) => setStartDate(e.target.value)}
                disabled={isRunning}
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
                onChange={(e) => setEndDate(e.target.value)}
                disabled={isRunning}
                className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus:outline-none"
              />
            </div>
          </div>
        )}

        {progress && (
          <div className="rounded-xl border-2 border-black bg-[#FFF385] p-3.5 shadow-[3px_3px_0px_0px_#000] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-black text-black">
              <span className="truncate">
                {progress.current === 0
                  ? progress.currentCoverage
                  : `Mengambil ${progress.currentCoverage} (${progress.current} dari ${progress.total})`}
              </span>
              <span className="font-mono shrink-0">
                {progress.total > 0
                  ? `${Math.round((progress.current / progress.total) * 100)}%`
                  : "0%"}
              </span>
            </div>
            <div className="w-full h-3 bg-white border-2 border-black rounded-md overflow-hidden">
              <div
                className="h-full bg-[#00E599] transition-all duration-300"
                style={{
                  width: `${
                    progress.total > 0
                      ? Math.max(8, (progress.current / progress.total) * 100)
                      : 8
                  }%`,
                }}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] font-mono font-bold text-black">
              <div>Stasiun: {progress.stationsCount}</div>
              <div>IoT: {progress.iotRows.toLocaleString("id-ID")}</div>
              <div>Manual: {progress.manualRows.toLocaleString("id-ID")}</div>
              <div>Hujan: {progress.rainRows.toLocaleString("id-ID")}</div>
            </div>
          </div>
        )}
      </div>
    </NeoModal>
  );
}
