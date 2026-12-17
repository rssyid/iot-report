"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Calendar, Clock, Radio, Wifi, Battery } from "lucide-react";
import NeoModal from "@/components/ui/NeoModal";
import InlineAlert from "@/components/ui/InlineAlert";
import {
  CompletenessDetailResponse,
  HourlySlotState,
  formatAngkaId,
} from "@/lib/iot-completeness";

export interface IotCompletenessDetailModalProps {
  isOpen: boolean;
  deviceId: string | null;
  date: string | null;
  fallbackTitle?: string;
  onClose: () => void;
}

const SLOT_CARD_STYLES: Record<
  HourlySlotState,
  { bg: string; label: string }
> = {
  filled: {
    bg: "bg-[#86EFAC]",
    label: "Terisi",
  },
  null_value: {
    bg: "bg-[#FEF08A]",
    label: "Nilai kosong",
  },
  missing: {
    bg: "bg-[#FFD1D1]",
    label: "Tidak ada data",
  },
};

export default function IotCompletenessDetailModal({
  isOpen,
  deviceId,
  date,
  fallbackTitle,
  onClose,
}: IotCompletenessDetailModalProps) {
  const [detail, setDetail] = useState<CompletenessDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const loadDetail = useCallback(
    async (signal: AbortSignal) => {
      if (!deviceId || !date) return;

      setIsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          deviceId,
          date,
        });
        const res = await fetch(
          `/api/report/iot-completeness/detail?${params.toString()}`,
          {
            cache: "no-store",
            signal,
          }
        );
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            payload?.error || `Permintaan gagal dengan status ${res.status}.`
          );
        }
        setDetail(payload as CompletenessDetailResponse);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Terjadi gangguan saat mengambil data dari server.";
        setDetail(null);
        setError(`Rincian 24 jam gagal dimuat. ${message}`);
      } finally {
        if (!signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [deviceId, date]
  );

  useEffect(() => {
    if (!isOpen || !deviceId || !date) {
      setDetail(null);
      setError(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    loadDetail(controller.signal);

    return () => {
      controller.abort();
    };
  }, [isOpen, deviceId, date, retryCount, loadDetail]);

  const modalTitle =
    detail?.device.deviceName || fallbackTitle || "Rincian kiriman 24 jam";

  return (
    <NeoModal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FFE600] border-2 border-black shadow-[2px_2px_0px_0px_#000]">
          <Clock className="h-4 w-4" />
        </div>
      }
      headerBg="#FFE600"
      maxWidth="2xl"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-bold text-black">
            Target harian: 24 slot (00.00 sampai 23.00 WIB)
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFE600] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"
          >
            Tutup
          </button>
        </div>
      }
    >
      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="flex items-center gap-2 rounded-lg border-2 border-black bg-[#FFF385] px-3.5 py-2.5 text-xs font-black text-black">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Memuat rincian 24 jam...</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="h-16 rounded-lg border-2 border-black bg-[#F4F0EA]" />
            <div className="h-16 rounded-lg border-2 border-black bg-[#F4F0EA]" />
            <div className="h-16 rounded-lg border-2 border-black bg-[#F4F0EA]" />
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {Array.from({ length: 24 }, (_, idx) => (
              <div
                key={idx}
                className="h-16 rounded-lg border-2 border-black bg-white"
              />
            ))}
          </div>
        </div>
      ) : error ? (
        <InlineAlert
          variant="error"
          title="Rincian belum tersedia"
          message={error}
          action={{
            label: "Coba lagi",
            onClick: () => setRetryCount((c) => c + 1),
          }}
        />
      ) : detail ? (
        <div className="space-y-4">
          {/* Device identity and date header */}
          <div className="rounded-xl border-2 border-black bg-white p-3.5 shadow-[3px_3px_0px_0px_#000] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-block rounded border-2 border-black bg-[#FFE600] px-2 py-0.5 text-[11px] font-black uppercase text-black">
                  {detail.device.companyCode}
                </span>
                <span className="inline-block rounded border-2 border-black bg-[#93C5FD] px-2 py-0.5 text-[11px] font-black uppercase text-black">
                  {detail.device.estate}
                </span>
                <span className="inline-block rounded border-2 border-black bg-[#F4F0EA] px-2 py-0.5 text-[11px] font-black uppercase text-black">
                  Blok {detail.device.block || "-"}
                </span>
                {!detail.device.active && (
                  <span className="inline-block rounded border-2 border-black bg-[#FFD1D1] px-2 py-0.5 text-[11px] font-black uppercase text-black">
                    Nonaktif
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-black">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{detail.dateLabelId}</span>
                </span>
                {detail.isTodayWib && (
                  <span className="inline-block rounded border-2 border-black bg-[#FFE600] px-2 py-0.5 text-[10px] font-black uppercase text-black">
                    Hari ini
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/20 text-xs font-bold text-black">
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ID perangkat: {detail.device.deviceId}</span>
              </span>
              <span className="font-mono font-black">
                Kelengkapan: {formatAngkaId(detail.completenessPct, 1)}%
              </span>
            </div>
          </div>

          {/* 3 Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border-2 border-black bg-[#86EFAC] p-3 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[11px] font-black uppercase tracking-wider text-black">
                Terisi
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums text-black">
                {formatAngkaId(detail.filledHours)} / 24 jam
              </div>
            </div>

            <div className="rounded-lg border-2 border-black bg-[#FEF08A] p-3 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[11px] font-black uppercase tracking-wider text-black">
                Nilai kosong
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums text-black">
                {formatAngkaId(detail.nullValueHours)} jam
              </div>
            </div>

            <div className="rounded-lg border-2 border-black bg-[#FFD1D1] p-3 shadow-[3px_3px_0px_0px_#000]">
              <div className="text-[11px] font-black uppercase tracking-wider text-black">
                Tidak terkirim
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums text-black">
                {formatAngkaId(detail.missingHours)} jam
              </div>
            </div>
          </div>

          {/* Plain-Indonesian missing hours summary */}
          <div
            className={`rounded-lg border-2 border-black px-3.5 py-2.5 text-xs font-bold text-black ${
              detail.missingHourRanges.length === 0
                ? "bg-[#86EFAC]"
                : "bg-[#FFF385]"
            }`}
          >
            {detail.missingHourRanges.length === 0 ? (
              <span>Semua 24 jam terisi lengkap.</span>
            ) : (
              <span>
                <strong className="font-black">Jam belum lengkap:</strong>{" "}
                {detail.missingHourRanges.join(", ")}
              </span>
            )}
          </div>

          {/* 24-hour slot grid */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wide text-black">
                Rincian slot per jam (00.00 sampai 23.00 WIB)
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase text-black">
                <span className="inline-flex items-center gap-1 rounded border border-black bg-[#86EFAC] px-1.5 py-0.5">
                  Terisi
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-black bg-[#FEF08A] px-1.5 py-0.5">
                  Nilai kosong
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-black bg-[#FFD1D1] px-1.5 py-0.5">
                  Tidak ada data
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {detail.slots.map((slot) => {
                const style = SLOT_CARD_STYLES[slot.state];
                return (
                  <div
                    key={slot.hour}
                    className={`rounded-lg border-2 border-black ${style.bg} p-2 text-black flex flex-col justify-between min-h-[76px]`}
                  >
                    <div className="flex items-center justify-between gap-1 border-b border-black/30 pb-1">
                      <span className="font-mono text-xs font-black tabular-nums">
                        {slot.timeLabel}
                      </span>
                    </div>

                    {slot.state === "filled" ? (
                      <div className="mt-1.5 space-y-0.5">
                        <div className="font-mono text-xs font-black tabular-nums">
                          {slot.tmatValue !== null
                            ? `${formatAngkaId(slot.tmatValue, 1)} cm`
                            : "Terisi"}
                        </div>
                        {(slot.battery !== null || slot.signal !== null) && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold text-black">
                            {slot.battery !== null && (
                              <span className="inline-flex items-center gap-0.5">
                                <Battery className="h-2.5 w-2.5" aria-hidden="true" />
                                {formatAngkaId(slot.battery, 0)}%
                              </span>
                            )}
                            {slot.signal !== null && (
                              <span className="inline-flex items-center gap-0.5">
                                <Wifi className="h-2.5 w-2.5" aria-hidden="true" />
                                {formatAngkaId(slot.signal, 0)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-1.5 text-[11px] font-bold leading-tight text-black">
                        {style.label}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </NeoModal>
  );
}
