"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, CheckCircle2, AlertTriangle, X, ArrowRight } from "lucide-react";

type SyncKind = "rainfall" | "tmat";

type SyncRequestDetail = {
  requestId?: string;
  type?: string;
  endpoint?: string;
  payload?: Record<string, unknown>;
  meta?: Record<string, unknown>;
};

type SyncEventDetail = {
  requestId?: string;
  type?: string;
  message?: string;
  rowsUpserted?: number;
  totalRows?: number;
  error?: string;
  meta?: Record<string, unknown>;
};

type BannerState =
  | { status: "idle" }
  | { status: "running"; syncType: SyncKind }
  | { status: "complete"; summary: string }
  | { status: "error"; error: string };

type ActiveBannerState = Exclude<BannerState, { status: "idle" }>;

export default function SyncStatusBanner() {
  const [jobs, setJobs] = useState<Record<SyncKind, BannerState>>({
    rainfall: { status: "idle" },
    tmat: { status: "idle" },
  });

  useEffect(() => {
    const handleStarted = (e: Event) => {
      const detail = (e as CustomEvent<SyncEventDetail>).detail;
      const syncType: SyncKind = detail?.type === "tmat" ? "tmat" : "rainfall";
      setJobs((prev) => ({
        ...prev,
        [syncType]: { status: "running", syncType },
      }));
    };

    const handleComplete = (e: Event) => {
      const detail = (e as CustomEvent<SyncEventDetail>).detail;
      const syncType: SyncKind = detail?.type === "tmat" ? "tmat" : "rainfall";
      const explicitType =
        detail?.type === "tmat" || detail?.type === "rainfall"
          ? detail.type
          : undefined;
      const rows =
        typeof detail?.rowsUpserted === "number"
          ? detail.rowsUpserted
          : typeof detail?.totalRows === "number"
            ? detail.totalRows
            : null;

      const baseLabel =
        explicitType === "tmat"
          ? "Sinkronisasi TMAT selesai"
          : explicitType === "rainfall"
            ? "Sinkronisasi curah hujan selesai"
            : detail?.message || "Sinkronisasi selesai";

      const summary =
        rows !== null
          ? `${baseLabel} (${rows.toLocaleString("id-ID")} baris disimpan)`
          : detail?.message || baseLabel;

      setJobs((prev) => ({
        ...prev,
        [syncType]: { status: "complete", summary },
      }));
    };

    const handleError = (e: Event) => {
      const detail = (e as CustomEvent<SyncEventDetail>).detail;
      const syncType: SyncKind = detail?.type === "tmat" ? "tmat" : "rainfall";
      const rawError =
        typeof detail?.error === "string" && detail.error.trim().length > 0
          ? detail.error.trim()
          : "Sinkronisasi gagal karena ada kesalahan di server. Coba lagi sebentar lagi.";

      const prefix =
        detail?.type === "tmat"
          ? "Sinkronisasi TMAT gagal: "
          : detail?.type === "rainfall"
            ? "Sinkronisasi curah hujan gagal: "
            : "Sinkronisasi gagal: ";

      setJobs((prev) => ({
        ...prev,
        [syncType]: { status: "error", error: `${prefix}${rawError}` },
      }));
    };

    const handleSyncRequest = async (e: Event) => {
      const detail = (e as CustomEvent<SyncRequestDetail>).detail;
      if (!detail?.endpoint) return;

      const syncType: SyncKind = detail.type === "tmat" ? "tmat" : "rainfall";
      const requestId = detail.requestId;
      const meta = detail.meta;

      window.dispatchEvent(
        new CustomEvent("iot:sync-started", {
          detail: { type: syncType, requestId, meta },
        })
      );

      try {
        const res = await fetch(detail.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(detail.payload ?? {}),
        });

        const rawText = await res.text();
        let data: Record<string, unknown> = {};
        if (rawText) {
          try {
            data = JSON.parse(rawText);
          } catch {
            if (!res.ok) {
              throw new Error(
                `Sinkronisasi gagal (HTTP ${res.status}): ${rawText.slice(0, 160)}`
              );
            }
            throw new Error("Server mengirim jawaban yang tidak bisa dibaca. Coba lagi, atau hubungi tim teknis jika masalah berulang.");
          }
        }

        if (!res.ok) {
          const errMsg =
            typeof data.error === "string" && data.error
              ? data.error
              : `Sinkronisasi gagal (HTTP ${res.status})`;
          throw new Error(errMsg);
        }

        window.dispatchEvent(
          new CustomEvent("iot:sync-complete", {
            detail: { type: syncType, requestId, meta, ...data },
          })
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`${syncType.toUpperCase()} sync error:`, msg);
        window.dispatchEvent(
          new CustomEvent("iot:sync-error", {
            detail: { type: syncType, requestId, meta, error: msg },
          })
        );
      }
    };

    window.addEventListener("iot:sync-request", handleSyncRequest);
    window.addEventListener("iot:sync-started", handleStarted);
    window.addEventListener("iot:sync-complete", handleComplete);
    window.addEventListener("iot:sync-error", handleError);

    return () => {
      window.removeEventListener("iot:sync-request", handleSyncRequest);
      window.removeEventListener("iot:sync-started", handleStarted);
      window.removeEventListener("iot:sync-complete", handleComplete);
      window.removeEventListener("iot:sync-error", handleError);
    };
  }, []);

  const activeEntries = (Object.entries(jobs) as Array<[SyncKind, BannerState]>).filter(
    (entry): entry is [SyncKind, ActiveBannerState] => entry[1].status !== "idle"
  );

  if (activeEntries.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[460px] z-50 pointer-events-none flex flex-col gap-2">
      {activeEntries.map(([kind, item]) => {
        const isError = item.status === "error";
        const bgClass =
          item.status === "complete"
            ? "bg-[#86EFAC]"
            : item.status === "running"
              ? "bg-[#FFF385]"
              : "bg-[#FFD1D1]";

        const messageText =
          item.status === "running"
            ? item.syncType === "tmat"
              ? "Sinkronisasi TMAT sedang berjalan."
              : "Sinkronisasi curah hujan sedang berjalan."
            : item.status === "complete"
              ? item.summary
              : item.error;

        const canDismiss = item.status === "complete" || item.status === "error";

        return (
          <div
            key={kind}
            role={isError ? "alert" : "status"}
            aria-live={isError ? "assertive" : "polite"}
            className={`pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-lg ${bgClass} border-2 border-black px-4 py-2.5 text-black shadow-[4px_4px_0px_0px_#000]`}
          >
            <div
              className={`flex items-center gap-2.5 text-xs min-w-0 flex-1 ${
                isError ? "font-bold" : "font-black"
              }`}
            >
              {item.status === "running" && (
                <RefreshCw
                  className="h-4 w-4 shrink-0 animate-spin text-black"
                  aria-hidden="true"
                />
              )}
              {item.status === "complete" && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />
              )}
              {item.status === "error" && (
                <AlertTriangle className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />
              )}
              <span className={isError ? "break-words" : "truncate"}>
                {messageText}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/setting/sync"
                className="inline-flex items-center gap-1.5 rounded-md border border-black bg-[#FFFDF5] px-2.5 py-1 text-[11px] font-black uppercase text-black hover:bg-[#FFE600] transition-colors"
              >
                Lihat riwayat
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              {canDismiss && (
                <button
                  type="button"
                  onClick={() =>
                    setJobs((prev) => ({ ...prev, [kind]: { status: "idle" } }))
                  }
                  aria-label={`Tutup pemberitahuan sinkronisasi ${kind}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-black bg-[#FFFDF5] text-black hover:bg-[#FF6BB5] transition-colors"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
