"use client";

import React, { useState, useEffect, useId, useRef } from "react";
import {
  MapPin,
  Navigation,
  ExternalLink,
  Trash2,
  Save,
  Compass,
} from "lucide-react";
import NeoModal from "@/components/ui/NeoModal";
import InlineAlert from "@/components/ui/InlineAlert";

export type StationItem = {
  id: string;
  stationId: string;
  companyId: string;
  companyCode: string;
  companyName: string;
  estateId: string;
  estCode: string;
  estAlias: string | null;
  estComplete: string;
  displayOrder: number;
  location: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  active: boolean;
  lastSeenAt: string | null;
};

type EditStationModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedStation: StationItem) => void;
  station: StationItem | null;
};

export default function EditStationModal({
  isOpen,
  onClose,
  onSuccess,
  station,
}: EditStationModalProps) {
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");
  const [location, setLocation] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formId = useId();
  const latId = useId();
  const lngId = useId();
  const locationId = useId();

  useEffect(() => {
    if (station) {
      setLatitude(
        station.latitude !== null && station.latitude !== undefined
          ? String(station.latitude)
          : ""
      );
      setLongitude(
        station.longitude !== null && station.longitude !== undefined
          ? String(station.longitude)
          : ""
      );
      setLocation(station.location || "");
      setError(null);
      setSuccessMsg(null);
    }

    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [station, isOpen]);

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError("Peramban ini tidak mendukung deteksi lokasi GPS. Isi lintang dan bujur secara manual.");
      return;
    }

    setIsDetectingGps(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(7));
        setLongitude(position.coords.longitude.toFixed(7));
        setIsDetectingGps(false);
      },
      (err) => {
        setIsDetectingGps(false);
        setError(`Lokasi GPS belum bisa dideteksi (${err.message}). Coba lagi atau isi secara manual.`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleClearCoordinates = () => {
    setLatitude("");
    setLongitude("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!station || isLoading || successMsg) return;
    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);

    // Validation
    let parsedLat: number | null = null;
    let parsedLng: number | null = null;

    if (latitude.trim() !== "") {
      parsedLat = Number(latitude);
      if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
        setError("Lintang harus berupa angka antara -90 hingga 90.");
        setIsLoading(false);
        return;
      }
    }

    if (longitude.trim() !== "") {
      parsedLng = Number(longitude);
      if (isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180) {
        setError("Bujur harus berupa angka antara -180 hingga 180.");
        setIsLoading(false);
        return;
      }
    }

    // Both or neither
    if ((parsedLat !== null && parsedLng === null) || (parsedLat === null && parsedLng !== null)) {
      setError("Isi nilai lintang dan bujur keduanya, atau kosongkan keduanya.");
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/stations/${station.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: parsedLat !== null ? parsedLat : null,
          longitude: parsedLng !== null ? parsedLng : null,
          location: location.trim(),
        }),
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Koordinat stasiun belum bisa disimpan. Coba lagi.");
      }

      setSuccessMsg("Koordinat stasiun sudah disimpan.");

      const updated: StationItem = {
        ...station,
        latitude: parsedLat !== null ? parsedLat : null,
        longitude: parsedLng !== null ? parsedLng : null,
        location: location.trim() || null,
      };

      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        onSuccess(updated);
        onClose();
      }, 600);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const hasCoordinates =
    latitude.trim() !== "" &&
    longitude.trim() !== "" &&
    !isNaN(Number(latitude)) &&
    !isNaN(Number(longitude));

  return (
    <NeoModal
      isOpen={isOpen && Boolean(station)}
      onClose={onClose}
      title="Ubah koordinat GPS stasiun"
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FFE600] font-black border-2 border-black shadow-[2px_2px_0px_0px_#000]">
          <MapPin className="h-4 w-4" />
        </div>
      }
      headerBg="#FFE600"
      maxWidth="xl"
      disableClose={isLoading}
      footer={
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[1px_1px_0px_0px_#000] transition active:shadow-none disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isLoading || Boolean(successMsg)}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-5 py-2 text-xs font-black uppercase text-black shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" />
            {isLoading ? "Menyimpan..." : "Simpan koordinat"}
          </button>
        </div>
      }
    >
      {station ? (
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <InlineAlert
              variant="error"
              title="Periksa isian"
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          {successMsg && (
            <InlineAlert
              variant="success"
              message={successMsg}
            />
          )}

          {/* Station Metadata Card */}
          <div className="rounded-lg bg-white border-2 border-black p-3.5 shadow-[3px_3px_0px_0px_#000] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[10px] font-black uppercase text-slate-700">ID stasiun:</span>
              <span className="font-mono font-black text-black bg-[#FFE600] border border-black px-2 py-0.5 rounded shadow-[1.5px_1.5px_0px_0px_#000]">
                {station.stationId}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span className="text-[10px] font-black uppercase text-slate-700">Perusahaan dan estate:</span>
              <span className="font-black text-black">
                {station.companyCode} &bull; #{station.displayOrder} {station.estComplete} ({station.estAlias || station.estCode})
              </span>
            </div>
          </div>

          {/* Latitude & Longitude Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor={latId}
                className="text-xs font-black uppercase text-black mb-1.5 flex items-center justify-between"
              >
                <span className="flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5" />
                  Lintang (latitude)
                </span>
                <span className="text-[10px] font-semibold text-slate-700">-90 hingga 90</span>
              </label>
              <input
                id={latId}
                type="text"
                value={latitude}
                placeholder="misalnya -0.3128456"
                disabled={isLoading}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold font-mono text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition disabled:opacity-50"
              />
            </div>

            <div>
              <label
                htmlFor={lngId}
                className="text-xs font-black uppercase text-black mb-1.5 flex items-center justify-between"
              >
                <span className="flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5" />
                  Bujur (longitude)
                </span>
                <span className="text-[10px] font-semibold text-slate-700">-180 hingga 180</span>
              </label>
              <input
                id={lngId}
                type="text"
                value={longitude}
                placeholder="misalnya 103.1458921"
                disabled={isLoading}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold font-mono text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition disabled:opacity-50"
              />
            </div>
          </div>

          {/* Location Description Input */}
          <div>
            <label
              htmlFor={locationId}
              className="block text-xs font-black uppercase text-black mb-1.5"
            >
              Lokasi atau keterangan sensor (opsional)
            </label>
            <input
              id={locationId}
              type="text"
              value={location}
              placeholder="misalnya Afdeling 02, lapangan kantor estate"
              disabled={isLoading}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition disabled:opacity-50"
            />
          </div>

          {/* Helper Tools Bar */}
          <div className="space-y-1.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isLoading || isDetectingGps}
                onClick={handleGetCurrentLocation}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#93C5FD] px-3 py-1.5 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_0px_#000] transition active:shadow-none disabled:opacity-50"
              >
                <Navigation className={`h-3.5 w-3.5 ${isDetectingGps ? "animate-spin motion-reduce:animate-none" : ""}`} />
                {isDetectingGps ? "Mencari GPS..." : "Deteksi lokasi GPS"}
              </button>

              {hasCoordinates && (
                <a
                  href={`https://www.google.com/maps?q=${latitude},${longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#FED7AA] px-3 py-1.5 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_0px_#000] transition active:shadow-none"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Lihat di Google Maps
                </a>
              )}

              {(latitude || longitude) && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleClearCoordinates}
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white text-red-700 hover:text-black px-3 py-1.5 text-[11px] font-black uppercase shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFD1D1] transition active:shadow-none disabled:opacity-50 ml-auto"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Kosongkan
                </button>
              )}
            </div>
            <p className="text-[11px] font-semibold text-slate-700">
              Gunakan hanya saat berada di lokasi stasiun
            </p>
          </div>
        </form>
      ) : null}
    </NeoModal>
  );
}
