"use client";

import React, { useState, useRef, useEffect, useId } from "react";
import {
  UploadCloud,
  FileCheck,
  Building2,
  Trash2,
  Layers,
  Sparkles,
} from "lucide-react";
import { sanitizeAndValidateGeoJson, SanitizeResult } from "@/lib/geojson";
import NeoModal from "@/components/ui/NeoModal";
import InlineAlert from "@/components/ui/InlineAlert";

type CompanyItem = {
  company_code: string;
  company_name: string;
  hasBoundary?: boolean;
};

type UploadBoundaryModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  company: CompanyItem | null;
};

export default function UploadBoundaryModal({
  isOpen,
  onClose,
  onSuccess,
  company,
}: UploadBoundaryModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedResult, setParsedResult] = useState<SanitizeResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputId = useId();

  useEffect(() => {
    setSelectedFile(null);
    setParsedResult(null);
    setError(null);
    setSuccessMsg(null);
    setIsConfirmingDelete(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, company?.company_code]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isLoading || successMsg) return;
    setError(null);
    setSuccessMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".geojson") && !file.name.toLowerCase().endsWith(".json")) {
      setError("Pilih file berakhiran .geojson atau .json.");
      setSelectedFile(null);
      setParsedResult(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const result = sanitizeAndValidateGeoJson(text);

        setSelectedFile(file);
        setParsedResult(result);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(`File GeoJSON belum bisa dibaca (${msg}). Periksa isi file, lalu coba lagi.`);
        setSelectedFile(null);
        setParsedResult(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    };
    reader.readAsText(file);
  };

  const handleUpload = async () => {
    if (!company || isLoading || successMsg) return;
    if (!parsedResult) {
      setError("Pilih file GeoJSON dulu.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(`/api/companies/${encodeURIComponent(company.company_code)}/boundary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ geojson: parsedResult.geojson }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Batas GeoJSON belum bisa diunggah. Coba lagi.");
      }

      setSuccessMsg(data.message || `Batas GeoJSON untuk ${company.company_code} sudah disimpan.`);
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        onSuccess();
        onClose();
      }, 900);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteBoundary = async () => {
    if (!company || isLoading || successMsg) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/companies/${encodeURIComponent(company.company_code)}/boundary`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Batas GeoJSON belum bisa dihapus. Coba lagi.");
      }

      setSuccessMsg("Batas GeoJSON sudah dihapus.");
      setIsConfirmingDelete(false);
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        onSuccess();
        onClose();
      }, 700);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <NeoModal
      isOpen={isOpen && Boolean(company)}
      onClose={onClose}
      title="Batas wilayah GeoJSON"
      icon={
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black text-[#FFE600] font-black border-2 border-black shadow-[2px_2px_0px_0px_#000]">
          <Layers className="h-4 w-4" />
        </div>
      }
      headerBg="#FFE600"
      maxWidth="lg"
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
            type="button"
            onClick={handleUpload}
            disabled={isLoading || Boolean(successMsg) || !parsedResult}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-black bg-[#00E599] px-5 py-2 text-xs font-black uppercase text-black shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <UploadCloud className="h-4 w-4" />
            {isLoading ? "Mengunggah..." : "Simpan batas GeoJSON"}
          </button>
        </div>
      }
    >
      {company ? (
        <div className="space-y-4">
          {error && (
            <InlineAlert
              variant="error"
              title="File tidak bisa dipakai"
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

          {/* Company Target Card */}
          <div className="rounded-lg bg-white border-2 border-black p-3.5 shadow-[3px_3px_0px_0px_#000] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Building2 className="h-4 w-4 text-black shrink-0" />
              <span className="font-black text-black text-sm uppercase truncate">
                {company.company_code} - {company.company_name}
              </span>
            </div>
            {company.hasBoundary ? (
              <span className="text-[10px] font-black uppercase text-black bg-[#86EFAC] border border-black px-2 py-0.5 rounded shadow-[1px_1px_0px_0px_#000] shrink-0">
                GeoJSON aktif
              </span>
            ) : (
              <span className="text-[10px] font-black uppercase text-black bg-[#FED7AA] border border-black px-2 py-0.5 rounded shadow-[1px_1px_0px_0px_#000] shrink-0">
                Belum ada batas
              </span>
            )}
          </div>

          {/* Dropzone Upload Input */}
          <div>
            <label
              htmlFor={fileInputId}
              className="block text-xs font-black uppercase text-black mb-1.5"
            >
              Pilih file batas (.geojson atau .json)
            </label>
            <div className="relative border-2 border-dashed border-black rounded-xl p-5 text-center bg-white hover:bg-[#FFFDF5] focus-within:bg-[#FFF385] focus-within:ring-2 focus-within:ring-black transition shadow-[3px_3px_0px_0px_#000]">
              <input
                id={fileInputId}
                ref={fileInputRef}
                type="file"
                accept=".geojson,.json,application/geo+json,application/json"
                onChange={handleFileChange}
                disabled={isLoading || Boolean(successMsg)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div className="flex flex-col items-center justify-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFE600] border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                  <UploadCloud className="h-5 w-5 text-black" />
                </div>
                <div className="text-xs font-black uppercase text-black">
                  {selectedFile ? selectedFile.name : "Pilih atau seret file GeoJSON ke sini"}
                </div>
                <p className="text-[11px] text-slate-700 font-bold">
                  Mendukung Polygon dan MultiPolygon (WGS84 EPSG:4326 atau Web Mercator EPSG:3857)
                </p>
              </div>
            </div>
          </div>

          {/* File Parsing Preview Summary */}
          {parsedResult && (
            <div className="rounded-lg bg-[#E9D5FF] border-2 border-black p-3.5 space-y-2.5 shadow-[3px_3px_0px_0px_#000]">
              <div className="flex items-center justify-between text-xs font-black uppercase text-black">
                <span className="flex items-center gap-1.5">
                  <FileCheck className="h-4 w-4 text-black" />
                  GeoJSON siap diunggah
                </span>
                {parsedResult.isReprojected && (
                  <span className="bg-[#FFE600] border border-black px-2 py-0.5 rounded text-[10px] text-black flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Otomatis ke WGS84
                  </span>
                )}
              </div>

              {parsedResult.isReprojected && (
                <div className="rounded bg-[#FEF08A] border border-black p-2 text-[10px] font-bold text-slate-800">
                  Koordinat memakai satuan meter (EPSG:3857). Sistem otomatis mengubahnya ke lintang dan bujur (WGS84 / EPSG:4326) supaya cocok di peta.
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-[11px] font-bold">
                <div className="bg-white p-2 rounded border border-black">
                  <span className="text-slate-700 uppercase text-[11px] block">Jumlah fitur</span>
                  <span className="font-black text-black">{parsedResult.featureCount}</span>
                </div>
                <div className="bg-white p-2 rounded border border-black">
                  <span className="text-slate-700 uppercase text-[11px] block">Geometri</span>
                  <span className="font-black text-black">
                    {parsedResult.geometryTypes.join(", ") || "Polygon"}
                  </span>
                </div>
                <div className="bg-white p-2 rounded border border-black">
                  <span className="text-slate-700 uppercase text-[11px] block">Contoh koordinat</span>
                  <span className="font-mono text-[10px] font-bold text-black truncate block">
                    {parsedResult.sampleCoordinate
                      ? `${parsedResult.sampleCoordinate[1].toFixed(4)}, ${parsedResult.sampleCoordinate[0].toFixed(4)}`
                      : "-"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Delete Option if Boundary exists */}
          {company.hasBoundary && (
            <div className="pt-2 border-t-2 border-dashed border-black/30 flex items-center justify-between gap-2">
              {isConfirmingDelete ? (
                <>
                  <span className="text-[11px] font-bold text-black">
                    Hapus batas {company.company_code}? Batas wilayah ini akan hilang dari peta.
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsConfirmingDelete(false)}
                      disabled={isLoading}
                      className="inline-flex items-center rounded-lg border-2 border-black bg-white px-2.5 py-1 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-slate-100 transition active:shadow-none disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteBoundary}
                      disabled={isLoading || Boolean(successMsg)}
                      className="inline-flex items-center gap-1 rounded-lg border-2 border-black bg-[#FFD1D1] px-2.5 py-1 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-red-300 transition active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="h-3 w-3" />
                      Hapus
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-bold text-slate-700">
                    Hapus batas yang aktif saat ini:
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingDelete(true)}
                    disabled={isLoading || Boolean(successMsg)}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-black bg-[#FFD1D1] px-2.5 py-1 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-red-300 transition active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="h-3 w-3" />
                    Hapus batas
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      ) : null}
    </NeoModal>
  );
}
