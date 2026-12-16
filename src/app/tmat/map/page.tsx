"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertTriangle,
  Building2,
  Compass,
  Filter,
  Layers,
  MapPin,
  MapPinOff,
  Radio,
  RefreshCw,
  Sliders,
} from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";
import type { TmatDevice, TmatZonasiKey } from "@/components/TmatMap";

const TmatMap = dynamic(() => import("@/components/TmatMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[600px] w-full flex flex-col items-center justify-center bg-[#FFFDF5] border-[3px] border-black rounded-xl shadow-[6px_6px_0px_0px_#000] gap-3">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#86EFAC] border-2 border-black shadow-[3px_3px_0px_0px_#000]">
        <RefreshCw className="h-6 w-6 animate-spin text-black" />
      </div>
      <div className="text-sm font-black uppercase text-black">
        Memuat peta sensor TMAT...
      </div>
      <p className="text-xs text-slate-700 font-bold">
        Menyiapkan peta dan titik pantau muka air tanah gambut.
      </p>
    </div>
  ),
});

type CompanyOption = {
  company_code: string;
  company_name: string;
};

type ZonasiOption = "ALL" | TmatZonasiKey;

const ZONASI_OPTIONS: Array<{ value: ZonasiOption; label: string }> = [
  { value: "ALL", label: "Semua zona" },
  { value: "Banjir", label: "Banjir (di bawah 0 cm)" },
  { value: "Tergenang", label: "Tergenang (0 sampai 40 cm)" },
  { value: "A Tergenang", label: "A Tergenang (41 sampai 45 cm)" },
  { value: "Normal", label: "Normal (46 sampai 60 cm)" },
  { value: "A Kering", label: "A Kering (61 sampai 65 cm)" },
  { value: "Kering", label: "Kering (di atas 65 cm)" },
  { value: "Tanpa Data", label: "Belum ada data" },
];

function getTmatZoneMeta(val: number | string | null | undefined): {
  key: TmatZonasiKey;
  bg: string;
  text: string;
} {
  if (val === null || val === undefined || String(val).trim() === "") {
    return { key: "Tanpa Data", bg: "#94A3B8", text: "#000000" };
  }
  const num = Number(val);
  if (!Number.isFinite(num)) {
    return { key: "Tanpa Data", bg: "#94A3B8", text: "#000000" };
  }
  if (num < 0) return { key: "Banjir", bg: "#000000", text: "#FFFFFF" };
  if (num >= 0 && num <= 40) return { key: "Tergenang", bg: "#2563EB", text: "#FFFFFF" };
  if (num > 40 && num <= 45) return { key: "A Tergenang", bg: "#06B6D4", text: "#000000" };
  if (num > 45 && num <= 60) return { key: "Normal", bg: "#4D7C0F", text: "#FFFFFF" };
  if (num > 60 && num <= 65) return { key: "A Kering", bg: "#FFE600", text: "#000000" };
  return { key: "Kering", bg: "#DC2626", text: "#FFFFFF" };
}

function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    lat !== null &&
    lat !== undefined &&
    String(lat).trim() !== "" &&
    lng !== null &&
    lng !== undefined &&
    String(lng).trim() !== "" &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng))
  );
}

function formatLatestTimestamp(
  latestDate?: string | null,
  latestHour?: number | null
): string {
  if (!latestDate) return "-";
  const datePart = String(latestDate).slice(0, 10);
  if (latestHour === null || latestHour === undefined || !Number.isFinite(Number(latestHour))) {
    return datePart;
  }
  return `${datePart} ${String(Number(latestHour)).padStart(2, "0")}:00`;
}

export default function TmatMapPage() {
  const [devices, setDevices] = useState<TmatDevice[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<string>("ALL");
  const [selectedZonasi, setSelectedZonasi] = useState<ZonasiOption>("ALL");
  const [basemap, setBasemap] = useState<"osm" | "satellite" | "positron">("osm");
  const [showBoundary, setShowBoundary] = useState<boolean>(true);
  const [boundaryGeojson, setBoundaryGeojson] = useState<any | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);

    try {
      const [devicesRes, companiesRes] = await Promise.all([
        fetch("/api/tmat/devices"),
        fetch("/api/companies"),
      ]);

      if (!devicesRes.ok) {
        const errJson = await devicesRes.json().catch(() => ({}));
        throw new Error(
          errJson?.error || `Data sensor TMAT belum bisa dimuat (kode ${devicesRes.status}).`
        );
      }

      if (!companiesRes.ok) {
        const errJson = await companiesRes.json().catch(() => ({}));
        throw new Error(
          errJson?.error || `Daftar perusahaan belum bisa dimuat (kode ${companiesRes.status}).`
        );
      }

      const [devicesJson, companiesJson] = await Promise.all([
        devicesRes.json(),
        companiesRes.json(),
      ]);

      setDevices(Array.isArray(devicesJson?.data) ? devicesJson.data : []);
      setCompanies(Array.isArray(companiesJson?.data) ? companiesJson.data : []);
      setHasLoadedOnce(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFetchError(`Data peta TMAT belum bisa dimuat (${msg}). Coba lagi sebentar lagi.`);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Fetch company boundary GeoJSON only when a specific company is selected
  useEffect(() => {
    let cancelled = false;

    async function loadBoundary() {
      if (selectedCompany === "ALL") {
        setBoundaryGeojson(null);
        return;
      }
      try {
        const res = await fetch(
          `/api/companies/${encodeURIComponent(selectedCompany)}/boundary`
        );
        if (!res.ok) {
          if (!cancelled) setBoundaryGeojson(null);
          return;
        }
        const json = await res.json();
        if (!cancelled) {
          setBoundaryGeojson(json?.data?.boundaryGeojson || null);
        }
      } catch {
        if (!cancelled) setBoundaryGeojson(null);
      }
    }

    loadBoundary();
    return () => {
      cancelled = true;
    };
  }, [selectedCompany]);

  const companyDevices = useMemo(() => {
    if (selectedCompany === "ALL") return devices;
    return devices.filter((d) => d.companyCode === selectedCompany);
  }, [devices, selectedCompany]);

  const filteredDevices = useMemo(() => {
    if (selectedZonasi === "ALL") return companyDevices;
    return companyDevices.filter(
      (d) => getTmatZoneMeta(d.latestTmat).key === selectedZonasi
    );
  }, [companyDevices, selectedZonasi]);

  const kpi = useMemo(() => {
    const totalSensor = companyDevices.length;
    const mappedDevices = filteredDevices.filter((d) =>
      isValidCoordinate(d.latitude, d.longitude)
    ).length;
    const dryAlertCount = companyDevices.filter((d) => {
      const key = getTmatZoneMeta(d.latestTmat).key;
      return key === "A Kering" || key === "Kering";
    }).length;
    const unmappedCount = companyDevices.filter(
      (d) => !isValidCoordinate(d.latitude, d.longitude)
    ).length;

    return {
      totalSensor,
      mappedDevices,
      dryAlertCount,
      unmappedCount,
    };
  }, [companyDevices, filteredDevices]);

  return (
    <div className="min-h-screen pb-16 text-black">
      <PageHeader
        title="Peta TMAT"
        subtitle="Pantau sebaran kondisi muka air tanah gambut di peta (Holykell)"
        icon={<MapPin className="h-6 w-6 stroke-[2.5]" />}
        iconBg="#86EFAC"
        actions={
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFE600] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Segarkan
          </button>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {fetchError && (
          <InlineAlert
            variant="error"
            message={fetchError}
            action={{ label: "Coba lagi", onClick: loadData }}
          />
        )}

        {/* Controls PanelCard */}
        <PanelCard
          title="Filter dan kontrol peta TMAT"
          subtitle="Pilih perusahaan, zona gambut, jenis peta dasar, dan batas wilayah"
          icon={<Sliders className="h-4 w-4 stroke-[2.5]" />}
          headerBg="#FFFDF5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Company Selector */}
            <div>
              <label
                htmlFor="tmat-map-company"
                className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
              >
                <Building2 className="h-3.5 w-3.5" />
                Perusahaan
              </label>
              <select
                id="tmat-map-company"
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition cursor-pointer"
              >
                <option value="ALL">Semua perusahaan</option>
                {companies.map((c) => (
                  <option key={c.company_code} value={c.company_code}>
                    {c.company_code} - {c.company_name}
                  </option>
                ))}
              </select>
            </div>

            {/* Zonasi Filter */}
            <div>
              <label
                htmlFor="tmat-map-zonasi"
                className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
              >
                <Filter className="h-3.5 w-3.5" />
                Filter zona
              </label>
              <select
                id="tmat-map-zonasi"
                value={selectedZonasi}
                onChange={(e) => setSelectedZonasi(e.target.value as ZonasiOption)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition cursor-pointer"
              >
                {ZONASI_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Basemap Switcher */}
            <div>
              <div className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                Peta dasar
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "osm", label: "Peta OSM" },
                    { id: "satellite", label: "Satelit" },
                    { id: "positron", label: "Terang" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setBasemap(item.id)}
                    className={`py-2 rounded-lg border-2 border-black text-[11px] font-black uppercase transition ${
                      basemap === item.id
                        ? "bg-[#FFE600] text-black shadow-[2px_2px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                        : "bg-white text-black hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Boundary Toggle */}
            <div>
              <div className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" />
                Batas wilayah
              </div>
              <label
                title={
                  selectedCompany === "ALL"
                    ? "Pilih satu perusahaan dulu untuk menampilkan batas wilayah"
                    : "Tampilkan atau sembunyikan batas kebun"
                }
                className={`flex items-center justify-between gap-2 w-full rounded-lg border-2 border-black px-3 py-2 text-xs font-bold shadow-[3px_3px_0px_0px_#000] transition ${
                  selectedCompany === "ALL"
                    ? "bg-[#F4F0EA] text-slate-700 opacity-70 cursor-not-allowed"
                    : "bg-white text-black cursor-pointer hover:bg-[#FFFDF5]"
                }`}
              >
                <span>
                  {selectedCompany === "ALL"
                    ? "Pilih perusahaan dulu"
                    : "Tampilkan batas kebun"}
                </span>
                <input
                  type="checkbox"
                  checked={showBoundary}
                  disabled={selectedCompany === "ALL"}
                  onChange={(e) => setShowBoundary(e.target.checked)}
                  title={
                    selectedCompany === "ALL"
                      ? "Pilih satu perusahaan dulu untuk menampilkan batas wilayah"
                      : "Tampilkan atau sembunyikan batas kebun"
                  }
                  className="accent-black h-4 w-4 rounded cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>
            </div>
          </div>
        </PanelCard>

        {/* Compact 4-Card KPI Strip (DESIGN.md Ink Frame rules) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-[#93C5FD] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Total sensor
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <Radio className="h-4 w-4 text-[#93C5FD] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black leading-tight font-mono">
                {kpi.totalSensor}
              </div>
              <div className="text-[10px] font-bold mt-0.5">
                {selectedCompany === "ALL" ? "Seluruh perusahaan" : selectedCompany}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#86EFAC] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Tampil di peta
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <MapPin className="h-4 w-4 text-[#86EFAC] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black leading-tight font-mono">
                {kpi.mappedDevices}
              </div>
              <div className="text-[10px] font-bold mt-0.5">
                {selectedZonasi === "ALL"
                  ? "Sensor punya koordinat"
                  : `Filter: ${selectedZonasi}`}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#FED7AA] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                A Kering atau Kering
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <AlertTriangle className="h-4 w-4 text-[#FED7AA] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black leading-tight font-mono">
                {kpi.dryAlertCount}
              </div>
              <div className="text-[10px] font-bold mt-0.5">
                TMAT di atas 60 cm (waspada kering)
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#E9D5FF] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Belum ada koordinat
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <MapPinOff className="h-4 w-4 text-[#E9D5FF] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black leading-tight font-mono">
                {kpi.unmappedCount}
              </div>
              <div className="text-[10px] font-bold mt-0.5">
                Sensor belum punya lat/lng
              </div>
            </div>
          </div>
        </div>

        {/* Map Component */}
        {!hasLoadedOnce && isLoading ? (
          <div className="h-[600px] w-full flex flex-col items-center justify-center bg-[#FFFDF5] border-[3px] border-black rounded-xl shadow-[6px_6px_0px_0px_#000] gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#86EFAC] border-2 border-black shadow-[3px_3px_0px_0px_#000]">
              <RefreshCw className="h-6 w-6 animate-spin text-black" />
            </div>
            <div className="text-sm font-black uppercase text-black">
              Mengambil data sensor TMAT...
            </div>
          </div>
        ) : (
          <TmatMap
            devices={filteredDevices}
            boundaryGeojson={boundaryGeojson}
            selectedCompany={selectedCompany}
            basemap={basemap}
            showBoundary={showBoundary}
          />
        )}

        {/* Sensor Snapshot Table */}
        <PanelCard
          title="Daftar sensor TMAT"
          subtitle={`Menampilkan ${filteredDevices.length} perangkat (${kpi.mappedDevices} tampil di peta)`}
          icon={<Activity className="h-4 w-4 stroke-[2.5]" />}
          headerBg="#FFFDF5"
        >
          <div className="rounded-lg border-2 border-black bg-white overflow-hidden shadow-[3px_3px_0px_0px_#000]">
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b-2 border-black bg-[#FFE600] font-black uppercase text-black">
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3">Nama sensor</th>
                    <th className="py-2.5 px-3">Perusahaan</th>
                    <th className="py-2.5 px-3">Estate dan blok</th>
                    <th className="py-2.5 px-3">Koordinat</th>
                    <th className="py-2.5 px-3 text-right">TMAT (cm)</th>
                    <th className="py-2.5 px-3">Zona</th>
                    <th className="py-2.5 px-3">Pembaruan terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-bold">
                  {filteredDevices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-600 font-bold">
                        {isLoading
                          ? "Memuat daftar sensor TMAT..."
                          : "Belum ada sensor TMAT yang cocok dengan filter ini. Coba ubah filter."}
                      </td>
                    </tr>
                  ) : (
                    filteredDevices.map((d, idx) => {
                      const zone = getTmatZoneMeta(d.latestTmat);
                      const hasCoord = isValidCoordinate(d.latitude, d.longitude);
                      const hasTmat =
                        d.latestTmat !== null &&
                        d.latestTmat !== undefined &&
                        String(d.latestTmat).trim() !== "" &&
                        Number.isFinite(Number(d.latestTmat));

                      return (
                        <tr key={String(d.id)} className="hover:bg-[#FFFDF5] transition">
                          <td className="py-2.5 px-3 text-center font-mono text-[11px] text-slate-600">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-black text-black">{d.deviceName}</div>
                            <div className="font-mono text-[10px] text-slate-600">
                              {d.deviceId}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-block bg-[#93C5FD] border border-black rounded px-1.5 py-0.5 text-[10px] font-black text-black">
                              {d.companyCode}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-black">
                            {d.estate} / {d.block}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                            {hasCoord ? (
                              `${Number(d.latitude).toFixed(6)}, ${Number(d.longitude).toFixed(6)}`
                            ) : (
                              <span className="inline-block bg-[#E9D5FF] border border-black rounded px-1.5 py-0.5 text-[10px] font-black text-black">
                                Belum ada
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-sm text-black">
                            {hasTmat ? `${Number(d.latestTmat).toFixed(1)}` : "-"}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className="inline-block px-2 py-0.5 rounded border border-black text-[10px] font-black uppercase shadow-[1px_1px_0px_0px_#000]"
                              style={{ backgroundColor: zone.bg, color: zone.text }}
                            >
                              {zone.key}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                            {formatLatestTimestamp(d.latestDate, d.latestHour)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </PanelCard>
      </main>
    </div>
  );
}
