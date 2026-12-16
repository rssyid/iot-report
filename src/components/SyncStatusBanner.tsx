"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, CheckCircle2, AlertTriangle, X, ArrowRight } from "lucide-react";

type SyncKind = "rainfall" | "tmat";

type SyncEventDetail = {
  type?: string;
  message?: string;
  rowsUpserted?: number;
  totalRows?: number;
  error?: string;
};

type BannerState =
  | { status: "idle" }
  | { status: "running"; syncType: SyncKind }
  | { status: "complete"; summary: string }
  | { status: "error"; error: string };

export default function SyncStatusBanner() {
  const [banner, setBanner] = useState<BannerState>({ status: "idle" });

  useEffect(() => {
    const handleStarted = (e: Event) => {
      const detail = (e as CustomEvent<SyncEventDetail>).detail;
      const syncType: SyncKind = detail?.type === "tmat" ? "tmat" : "rainfall";
      setBanner({ status: "running", syncType });
    };

    const handleComplete = (e: Event) => {
      const detail = (e as CustomEvent<SyncEventDetail>).detail;
      const syncType =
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
        syncType === "tmat"
          ? "Sinkronisasi TMAT selesai"
          : syncType === "rainfall"
            ? "Sinkronisasi Curah Hujan selesai"
            : detail?.message || "Sinkronisasi selesai";

      const summary =
        rows !== null
          ? `${baseLabel} (${rows.toLocaleString("id-ID")} baris disimpan)`
          : detail?.message || baseLabel;

      setBanner({ status: "complete", summary });
    };

    const handleError = (e: Event) => {
      const detail = (e as CustomEvent<SyncEventDetail>).detail;
      const rawError =
        typeof detail?.error === "string" && detail.error.trim().length > 0
          ? detail.error.trim()
          : "Terjadi kesalahan saat sinkronisasi.";

      const prefix =
        detail?.type === "tmat"
          ? "Sinkronisasi TMAT gagal: "
          : detail?.type === "rainfall"
            ? "Sinkronisasi Curah Hujan gagal: "
            : "Sinkronisasi gagal: ";

      setBanner({ status: "error", error: `${prefix}${rawError}` });
    };

    window.addEventListener("iot:sync-started", handleStarted);
    window.addEventListener("iot:sync-complete", handleComplete);
    window.addEventListener("iot:sync-error", handleError);

    return () => {
      window.removeEventListener("iot:sync-started", handleStarted);
      window.removeEventListener("iot:sync-complete", handleComplete);
      window.removeEventListener("iot:sync-error", handleError);
    };
  }, []);

  if (banner.status === "idle") return null;

  const isError = banner.status === "error";
  const bgClass =
    banner.status === "complete"
      ? "bg-[#86EFAC]"
      : banner.status === "running"
        ? "bg-[#FFF385]"
        : "bg-[#FFD1D1]";

  const messageText =
    banner.status === "running"
      ? banner.syncType === "tmat"
        ? "Sinkronisasi TMAT sedang berjalan..."
        : "Sinkronisasi Curah Hujan sedang berjalan..."
      : banner.status === "complete"
        ? banner.summary
        : banner.error;

  const canDismiss = banner.status === "complete" || banner.status === "error";

  return (
    <div
      className="w-full px-4 sm:px-6 lg:px-8 pt-3"
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
    >
      <div
        className={`max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 rounded-lg ${bgClass} border-2 border-black px-4 py-2.5 text-black shadow-[4px_4px_0px_0px_#000]`}
      >
        <div
          className={`flex items-center gap-2.5 text-xs min-w-0 ${
            isError ? "font-bold" : "font-black"
          }`}
        >
          {banner.status === "running" && (
            <RefreshCw
              className="h-4 w-4 shrink-0 animate-spin text-black"
              aria-hidden="true"
            />
          )}
          {banner.status === "complete" && (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />
          )}
          {banner.status === "error" && (
            <AlertTriangle className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />
          )}
          <span className={isError ? "break-words" : "truncate"}>
            {messageText}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/setting/sync"
            className="inline-flex items-center gap-1.5 rounded-md border border-black bg-[#FFFDF5] px-2.5 py-1 text-[11px] font-black uppercase text-black hover:bg-[#FFE600] transition-colors"
          >
            Lihat Riwayat
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {canDismiss && (
            <button
              type="button"
              onClick={() => setBanner({ status: "idle" })}
              aria-label="Tutup notifikasi"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-black bg-[#FFFDF5] text-black hover:bg-[#FF6BB5] transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
