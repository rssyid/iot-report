"use client";

import React, { useState, useRef, useEffect } from "react";
import { Copy, Download, Check, RefreshCw, AlertTriangle } from "lucide-react";

type ExportCopyButtonsProps = {
  onExportExcel: () => Promise<void> | void;
  onCopyTable: () => Promise<boolean> | boolean;
  disabled?: boolean;
};

export default function ExportCopyButtons({
  onExportExcel,
  onCopyTable,
  disabled = false,
}: ExportCopyButtonsProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  const clearError = () => {
    if (errorTimerRef.current) {
      clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }
    setFeedbackError(null);
  };

  const showError = (message: string) => {
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    setFeedbackError(message);
    errorTimerRef.current = setTimeout(() => {
      setFeedbackError(null);
      errorTimerRef.current = null;
    }, 5000);
  };

  const handleCopy = async () => {
    if (disabled || isCopied) return;
    clearError();
    try {
      const success = await onCopyTable();
      if (success) {
        setIsCopied(true);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          setIsCopied(false);
          copyTimerRef.current = null;
        }, 2000);
      } else {
        showError("Tabel belum bisa disalin. Coba lagi.");
      }
    } catch (err) {
      console.error("Copy table error:", err);
      showError("Tabel belum bisa disalin. Coba lagi.");
    }
  };

  const handleExport = async () => {
    if (disabled || isExporting) return;
    clearError();
    try {
      setIsExporting(true);
      await onExportExcel();
    } catch (err) {
      console.error("Export Excel error:", err);
      showError("File Excel belum bisa diunduh. Coba lagi.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Copy Button */}
      <button
        type="button"
        onClick={handleCopy}
        disabled={disabled}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-black text-xs font-black uppercase transition shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed ${
          isCopied
            ? "bg-[#86EFAC] text-black"
            : "bg-white text-black hover:bg-slate-100"
        }`}
        title="Salin tabel ke papan klip. Kamu bisa menempelnya langsung di Excel dengan Ctrl+V."
      >
        {isCopied ? (
          <>
            <Check className="h-3.5 w-3.5 stroke-[3] text-black" aria-hidden="true" />
            <span>Tersalin</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 text-black" aria-hidden="true" />
            <span>Salin tabel</span>
          </>
        )}
      </button>

      {/* Export Excel Button */}
      <button
        type="button"
        onClick={handleExport}
        disabled={disabled || isExporting}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-black bg-[#00E599] text-black text-xs font-black uppercase shadow-[2px_2px_0px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:opacity-50 disabled:cursor-not-allowed"
        title="Unduh tabel sebagai file Microsoft Excel (.xlsx)"
      >
        {isExporting ? (
          <RefreshCw className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{isExporting ? "Mengunduh..." : "Unduh Excel"}</span>
      </button>

      {/* Inline Error Chip */}
      {feedbackError && (
        <span
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-md border-2 border-black bg-[#FFD1D1] px-2.5 py-1 text-xs font-bold text-black"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-black" aria-hidden="true" />
          <span>{feedbackError}</span>
        </span>
      )}

      {/* Polite screen reader announcement for clipboard copy / export */}
      <span className="sr-only" aria-live="polite">
        {isCopied
          ? "Tabel sudah disalin ke papan klip"
          : isExporting
          ? "File Excel sedang diunduh"
          : ""}
      </span>
    </div>
  );
}
