"use client";

import React, { useState, useMemo, useId, useRef, useEffect } from "react";
import { format, differenceInDays, parseISO } from "date-fns";
import {
  RefreshCw,
  Calendar,
  Building2,
  Sliders,
  Sparkles,
  ChevronDown,
} from "lucide-react";
import NeoModal from "@/components/ui/NeoModal";
import InlineAlert from "@/components/ui/InlineAlert";

type CompanyOption = {
  company_code: string;
  company_name: string;
};

type SyncModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  companies: CompanyOption[];
};

export default function SyncModal({
  isOpen,
  onClose,
  onSuccess,
  companies,
}: SyncModalProps) {
  const todayStr = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const defaultStartStr = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    d.setDate(1);
    return format(d, "yyyy-MM-dd");
  }, []);
  const [startDate, setStartDate] = useState(defaultStartStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [selectedCompanies, setSelectedCompanies] = useState<string[]>(
    companies.length > 0 ? [companies[0].company_code] : []
  );
  const [arsiran, setArsiran] = useState(7);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef(false);
  const pendingRequestIdRef = useRef<string | null>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;
  const startId = useId();
  const endId = useId();
  const arsiranId = useId();
  const arsiranHelpId = useId();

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

  // Reset inline error whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setShowAdvanced(false);
    }
  }, [isOpen]);

  // Auto-select first company only once when companies first arrive
  useEffect(() => {
    if (!initializedRef.current && companies.length > 0) {
      initializedRef.current = true;
      setSelectedCompanies([companies[0].company_code]);
    }
  }, [companies]);

  // Estimate requests
  const estimatedRequests = useMemo(() => {
    try {
      const s = parseISO(startDate);
      const e = parseISO(endDate);
      const days = differenceInDays(e, s);
      if (days < 0) return 0;
      const windows = Math.max(1, Math.ceil(days / 28));
      return windows * selectedCompanies.length;
    } catch {
      return 0;
    }
  }, [startDate, endDate, selectedCompanies.length]);

  const handleToggleCompany = (code: string) => {
    setError(null);
    if (selectedCompanies.includes(code)) {
      setSelectedCompanies(selectedCompanies.filter((c) => c !== code));
    } else {
      setSelectedCompanies([...selectedCompanies, code]);
    }
  };

  const handleSelectAll = () => {
    setError(null);
    setSelectedCompanies(companies.map((c) => c.company_code));
  };

  const handleDeselectAll = () => {
    setError(null);
    setSelectedCompanies([]);
  };

  const handleStartSync = () => {
    if (selectedCompanies.length === 0) {
      setError("Pilih minimal satu perusahaan sebelum memulai sinkronisasi.");
      return;
    }
    if (startDate > endDate) {
      setError("Tanggal mulai harus sama dengan atau sebelum tanggal akhir. Ubah salah satu tanggal.");
      return;
    }

    const payload = {
      startDate,
      endDate,
      companyCodes: selectedCompanies,
      arsiran,
    };

    const requestId = `rainfall-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    pendingRequestIdRef.current = requestId;
    setError(null);
    // Close modal immediately so user is not blocked
    onClose();

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("iot:sync-request", {
          detail: {
            requestId,
            type: "rainfall",
            endpoint: "/api/sync",
            payload,
            meta: {
              startDate,
              endDate,
              companyCount: selectedCompanies.length,
            },
          },
        })
      );
    }
  };

  return (
    <NeoModal
      isOpen={isOpen}
      onClose={onClose}
      title="Sinkronisasi curah hujan"
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FFE600] font-black border-2 border-black shadow-[2px_2px_0px_0px_#000]">
          <RefreshCw className="h-4 w-4" />
        </div>
      }
      headerBg="#FFE600"
      maxWidth="xl"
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
            disabled={selectedCompanies.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-5 py-2 text-xs font-black uppercase text-black shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className="h-4 w-4" />
            Mulai sinkronisasi
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {error && (
          <InlineAlert
            variant="error"
            title="Periksa isian"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        {/* Date Range Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={startId}
              className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
            >
              <Calendar className="h-3.5 w-3.5" />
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
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition"
            />
          </div>
          <div>
            <label
              htmlFor={endId}
              className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
            >
              <Calendar className="h-3.5 w-3.5" />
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
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition"
            />
          </div>
        </div>

        {/* Arsiran (Opsi Lanjutan) */}
        <div className="rounded-lg border-2 border-black bg-white shadow-[3px_3px_0px_0px_#000] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            aria-expanded={showAdvanced}
            className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-black uppercase text-black hover:bg-slate-50 transition"
          >
            <span className="flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5" />
              Opsi lanjutan
            </span>
            <ChevronDown
              className={`h-4 w-4 text-black stroke-[2.5] transition-transform duration-200 ${
                showAdvanced ? "rotate-180" : ""
              }`}
            />
          </button>

          {showAdvanced && (
            <div className="border-t-2 border-black bg-[#FBF8F3] p-3 space-y-2">
              <label
                htmlFor={arsiranId}
                className="text-xs font-black uppercase text-black block"
              >
                Parameter arsiran
              </label>
              <input
                id={arsiranId}
                type="number"
                value={arsiran}
                min={1}
                max={30}
                aria-describedby={arsiranHelpId}
                onChange={(e) => {
                  setArsiran(Number(e.target.value) || 7);
                  setError(null);
                }}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] transition"
              />
              <p id={arsiranHelpId} className="text-[11px] font-semibold text-slate-700 leading-relaxed">
                Mengatur interval arsiran pada API GIS untuk tarikan data 4 minggu (bawaan 7, rentang 1 sampai 30). Biarkan 7 untuk sinkronisasi biasa.
              </p>
            </div>
          )}
        </div>

        {/* Company Selection */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black uppercase text-black flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              Perusahaan ({selectedCompanies.length}/{companies.length})
            </span>
            <div className="flex items-center gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={handleSelectAll}
                className="px-2 py-0.5 rounded border border-black bg-white hover:bg-[#FFE600] transition shadow-[1px_1px_0px_0px_#000]"
              >
                Pilih semua
              </button>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="px-2 py-0.5 rounded border border-black bg-white hover:bg-slate-100 transition shadow-[1px_1px_0px_0px_#000]"
              >
                Atur ulang
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2.5 rounded-lg border-2 border-black bg-white shadow-[3px_3px_0px_0px_#000]">
            {companies.map((c) => {
              const isChecked = selectedCompanies.includes(c.company_code);
              return (
                <button
                  key={c.company_code}
                  type="button"
                  aria-pressed={isChecked}
                  onClick={() => handleToggleCompany(c.company_code)}
                  className={`flex items-center gap-2 p-2 rounded-lg text-left text-xs font-bold border-2 border-black transition ${
                    isChecked
                      ? "bg-[#FFE600] shadow-[2px_2px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                      : "bg-white hover:bg-slate-100 shadow-none"
                  }`}
                >
                  <div
                    className={`h-4 w-4 rounded border-2 border-black flex items-center justify-center shrink-0 ${
                      isChecked ? "bg-black text-white" : "bg-white"
                    }`}
                  >
                    {isChecked && <span className="text-[10px] leading-none">✓</span>}
                  </div>
                  <span className="truncate font-black">{c.company_code}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Estimate Card */}
        <div className="rounded-lg bg-[#E9D5FF] border-2 border-black p-3.5 flex items-center justify-between text-xs font-bold shadow-[3px_3px_0px_0px_#000]">
          <span className="flex items-center gap-1.5 uppercase font-black text-black">
            <Sparkles className="h-4 w-4" />
            Perkiraan permintaan API:
          </span>
          <span className="font-black text-black bg-white border border-black px-2.5 py-1 rounded shadow-[2px_2px_0px_0px_#000]">
            Sekitar {estimatedRequests} permintaan (jendela 28 hari)
          </span>
        </div>
      </div>
    </NeoModal>
  );
}
