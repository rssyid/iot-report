"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { format } from "date-fns";
import { RefreshCw, Radio } from "lucide-react";
import NeoModal from "@/components/ui/NeoModal";
import InlineAlert from "@/components/ui/InlineAlert";

interface TmatSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function TmatSyncModal({
  isOpen,
  onClose,
  onSuccess,
}: TmatSyncModalProps) {
  const [syncMode, setSyncMode] = useState<"AUTO" | "CUSTOM">("AUTO");
  const todayStr = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const defaultStartStr = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    return format(d, "yyyy-MM-dd");
  }, []);
  const [startDate, setStartDate] = useState(defaultStartStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [error, setError] = useState<string | null>(null);
  const startId = useId();
  const endId = useId();

  useEffect(() => {
    if (isOpen) {
      setError(null);
    }
  }, [isOpen]);

  const handleStartSync = async () => {
    if (syncMode === "CUSTOM") {
      if (!startDate || !endDate) {
        setError("Tanggal mulai dan tanggal akhir wajib diisi.");
        return;
      }
      if (startDate > endDate) {
        setError("Tanggal mulai tidak boleh lebih besar dari tanggal akhir.");
        return;
      }
    }

    const payload: Record<string, string> = {};
    if (syncMode === "CUSTOM") {
      payload.startDate = startDate;
      payload.endDate = endDate;
    }

    setError(null);
    // Close modal immediately so user is not blocked
    onClose();

    try {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("iot:sync-started", { detail: { type: "tmat" } })
        );
      }

      const res = await fetch("/api/tmat/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let json: Record<string, unknown> = {};
      if (rawText) {
        try {
          json = JSON.parse(rawText);
        } catch {
          if (!res.ok) {
            throw new Error(
              `Gagal memulai sinkronisasi (HTTP ${res.status}): ${rawText.slice(0, 160)}`
            );
          }
          throw new Error("Respons server tidak valid (bukan JSON).");
        }
      }

      if (!res.ok) {
        const errMsg =
          typeof json.error === "string" && json.error
            ? json.error
            : `Gagal memulai sinkronisasi (HTTP ${res.status})`;
        throw new Error(errMsg);
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("iot:sync-complete", { detail: { type: "tmat", ...json } })
        );
      }
      onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("TMAT sync error:", msg);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("iot:sync-error", { detail: { type: "tmat", error: msg } })
        );
      }
    }
  };

  return (
    <NeoModal
      isOpen={isOpen}
      onClose={onClose}
      title="Sinkronisasi Telemetri TMAT"
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FFE600] font-black border-2 border-black shadow-[2px_2px_0px_0px_#000]">
          <Radio className="h-4 w-4" />
        </div>
      }
      headerBg="#FFE600"
      maxWidth="md"
      footer={
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[1px_1px_0px_0px_#000] transition active:shadow-none"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleStartSync}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-5 py-2 text-xs font-black uppercase text-black shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition"
          >
            <RefreshCw className="h-4 w-4" />
            Mulai Sinkronisasi
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-xs font-bold text-slate-700">
          Pilih metode penarikan data dari Web Service Holykell untuk sensor TMAT aktif:
        </p>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSyncMode("AUTO");
              setError(null);
            }}
            className={`p-3 rounded-xl border-2 border-black text-left flex flex-col justify-between transition ${
              syncMode === "AUTO"
                ? "bg-[#FFE600] shadow-[2.5px_2.5px_0px_0px_#000]"
                : "bg-white hover:bg-slate-50"
            }`}
          >
            <span className="text-xs font-black uppercase text-black">
              Otomatis (Gap Data)
            </span>
            <span className="text-[10px] font-bold text-slate-700 mt-1">
              Tarik data kosong saja dari tanggal terakhir s/d hari ini
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSyncMode("CUSTOM");
              setError(null);
            }}
            className={`p-3 rounded-xl border-2 border-black text-left flex flex-col justify-between transition ${
              syncMode === "CUSTOM"
                ? "bg-[#FFE600] shadow-[2.5px_2.5px_0px_0px_#000]"
                : "bg-white hover:bg-slate-50"
            }`}
          >
            <span className="text-xs font-black uppercase text-black">
              Kustom Tanggal
            </span>
            <span className="text-[10px] font-bold text-slate-700 mt-1">
              Tentukan rentang tanggal manual yang ingin ditarik ulang
            </span>
          </button>
        </div>

        {/* Custom Date Inputs */}
        {syncMode === "CUSTOM" && (
          <div className="p-3 bg-white border-2 border-black rounded-xl space-y-3 shadow-[3px_3px_0px_0px_#000]">
            <span className="text-[11px] font-black uppercase text-black block">
              Rentang Tanggal Penarikan
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={startId}
                  className="block text-[10px] font-bold uppercase text-slate-700 mb-1"
                >
                  Tanggal Mulai
                </label>
                <input
                  id={startId}
                  type="date"
                  value={startDate}
                  min="2025-01-01"
                  max={endDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setError(null);
                  }}
                  className="w-full px-2.5 py-1.5 border-2 border-black rounded-lg bg-white text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] transition"
                />
              </div>
              <div>
                <label
                  htmlFor={endId}
                  className="block text-[10px] font-bold uppercase text-slate-700 mb-1"
                >
                  Tanggal Akhir
                </label>
                <input
                  id={endId}
                  type="date"
                  value={endDate}
                  min={startDate}
                  max={todayStr}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setError(null);
                  }}
                  className="w-full px-2.5 py-1.5 border-2 border-black rounded-lg bg-white text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] transition"
                />
              </div>
            </div>
          </div>
        )}

        {/* Inline Error Alert */}
        {error && (
          <InlineAlert
            variant="error"
            title="Error"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}
      </div>
    </NeoModal>
  );
}
