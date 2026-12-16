"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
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
  const pendingRequestIdRef = useRef<string | null>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;
  const startId = useId();
  const endId = useId();

  useEffect(() => {
    const handleComplete = (e: Event) => {
      const detail = (e as CustomEvent<{ requestId?: string }>).detail;
      if (pendingRequestIdRef.current && detail?.requestId === pendingRequestIdRef.current) {
        pendingRequestIdRef.current = null;
        onSuccessRef.current();
      }
    };

    const handleError = (e: Event) => {
      const detail = (e as CustomEvent<{ requestId?: string }>).detail;
      if (pendingRequestIdRef.current && detail?.requestId === pendingRequestIdRef.current) {
        pendingRequestIdRef.current = null;
      }
    };

    window.addEventListener("iot:sync-complete", handleComplete);
    window.addEventListener("iot:sync-error", handleError);

    return () => {
      window.removeEventListener("iot:sync-complete", handleComplete);
      window.removeEventListener("iot:sync-error", handleError);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setError(null);
    }
  }, [isOpen]);

  const handleStartSync = () => {
    if (syncMode === "CUSTOM") {
      if (!startDate || !endDate) {
        setError("Isi tanggal mulai dan tanggal akhir dulu.");
        return;
      }
      if (startDate > endDate) {
        setError("Tanggal mulai harus sama dengan atau sebelum tanggal akhir. Ubah salah satu tanggal.");
        return;
      }
    }

    const payload: Record<string, string> = {};
    if (syncMode === "CUSTOM") {
      payload.startDate = startDate;
      payload.endDate = endDate;
    }

    const requestId = `tmat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    pendingRequestIdRef.current = requestId;
    setError(null);
    // Close modal immediately so user is not blocked
    onClose();

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("iot:sync-request", {
          detail: {
            requestId,
            type: "tmat",
            endpoint: "/api/tmat/sync",
            payload,
            meta: { mode: syncMode },
          },
        })
      );
    }
  };

  return (
    <NeoModal
      isOpen={isOpen}
      onClose={onClose}
      title="Sinkronisasi data TMAT"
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
            Mulai sinkronisasi
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-xs font-bold text-slate-700">
          Pilih cara menarik data sensor TMAT aktif dari layanan Holykell:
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
              Otomatis (isi jeda)
            </span>
            <span className="text-[10px] font-bold text-slate-700 mt-1">
              Tarik data yang kosong saja dari tanggal terakhir sampai hari ini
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
              Pilih tanggal sendiri
            </span>
            <span className="text-[10px] font-bold text-slate-700 mt-1">
              Tentukan rentang tanggal yang ingin ditarik ulang
            </span>
          </button>
        </div>

        {/* Custom Date Inputs */}
        {syncMode === "CUSTOM" && (
          <div className="p-3 bg-white border-2 border-black rounded-xl space-y-3 shadow-[3px_3px_0px_0px_#000]">
            <span className="text-[11px] font-black uppercase text-black block">
              Rentang tanggal penarikan
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={startId}
                  className="block text-[10px] font-bold uppercase text-slate-700 mb-1"
                >
                  Tanggal mulai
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
                  Tanggal akhir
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
            title="Periksa isian"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}
      </div>
    </NeoModal>
  );
}
