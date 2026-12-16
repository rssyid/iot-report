"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import dynamic from "next/dynamic";
import { format, subDays, parseISO, isValid } from "date-fns";
import {
  Map as MapIcon,
  Building2,
  Layers,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Droplets,
  CloudRain,
  Sliders,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import { MapStation, getBmkgCategory } from "@/lib/isohyet";
import DateTimelineSlider from "@/components/DateTimelineSlider";
import SearchableSelect from "@/components/SearchableSelect";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";

// Dynamic import for Leaflet map component (No SSR)
const IsohyetMap = dynamic(() => import("@/components/IsohyetMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[620px] w-full flex flex-col items-center justify-center bg-[#FFFDF5] border-[3px] border-black rounded-xl shadow-[6px_6px_0px_0px_#000] gap-3">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFE600] border-2 border-black shadow-[3px_3px_0px_0px_#000]">
        <RefreshCw className="h-6 w-6 animate-spin text-black" />
      </div>
      <div className="text-sm font-black uppercase text-black">
        Memuat Engine Peta Spasial Leaflet & GIS...
      </div>
      <p className="text-xs text-slate-700 font-bold">
        Mempersiapkan tile peta dan modul kalkulasi interpolasi kontur Isohyet.
      </p>
    </div>
  ),
});

type CompanyOption = {
  company_code: string;
  company_name: string;
  hasBoundary?: boolean;
};

export default function RainfallMapPage() {
  const formId = useId();
  const basemapGroupLabelId = `${formId}-basemap-label`;
  const layersGroupLabelId = `${formId}-layers-label`;
  const isohyetCheckboxId = `${formId}-layer-isohyet`;
  const stationsCheckboxId = `${formId}-layer-stations`;
  const boundaryCheckboxId = `${formId}-layer-boundary`;

  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<string>("PT.GAN");
  const todayIso = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [latestObservedDate, setLatestObservedDate] = useState<string>(todayIso);
  const [basemap, setBasemap] = useState<"osm" | "satellite" | "positron">("osm");

  // Playback & Animation states
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playSpeed, setPlaySpeed] = useState<number>(1500); // 1500ms default
  const [isLooping, setIsLooping] = useState<boolean>(true);

  // Layer switches
  const [showIsohyet, setShowIsohyet] = useState(true);
  const [showStations, setShowStations] = useState(true);
  const [showBoundary, setShowBoundary] = useState(true);

  // Boundary and Window Data Map
  const [boundaryGeojson, setBoundaryGeojson] = useState<any | null>(null);
  const [hasBoundaryUploaded, setHasBoundaryUploaded] = useState<boolean>(false);
  const [windowDataMap, setWindowDataMap] = useState<Record<string, MapStation[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Calculate 30-day window dates ending at anchorDate
  const dateList = useMemo(() => {
    try {
      const end = parseISO(anchorDate);
      if (!isValid(end)) return [anchorDate];
      const list: string[] = [];
      for (let i = 29; i >= 0; i--) {
        list.push(format(subDays(end, i), "yyyy-MM-dd"));
      }
      return list;
    } catch {
      return [anchorDate];
    }
  }, [anchorDate]);

  // Current index of selectedDate in dateList
  const currentIndex = useMemo(() => {
    const idx = dateList.indexOf(selectedDate);
    return idx >= 0 ? idx : dateList.length - 1;
  }, [dateList, selectedDate]);

  // Active stations for the currently selected date
  const stations = useMemo(() => {
    return windowDataMap[selectedDate] || [];
  }, [windowDataMap, selectedDate]);

  // Load Companies list and summary on mount
  useEffect(() => {
    async function initData() {
      try {
        const [cRes, sRes] = await Promise.all([
          fetch("/api/companies"),
          fetch("/api/rainfall/summary"),
        ]);
        const cJson = await cRes.json();
        const sJson = await sRes.json();

        if (sJson?.latestObservedDate) {
          setLatestObservedDate(sJson.latestObservedDate);
          setSelectedDate(sJson.latestObservedDate);
          setAnchorDate(sJson.latestObservedDate);
        }

        if (cJson.data && cJson.data.length > 0) {
          setCompanies(cJson.data);
          const preferred = cJson.data.find(
            (c: any) => c.company_code === "PT.GAN" || c.company_code === "PT.PTW"
          );
          if (preferred) {
            setSelectedCompany(preferred.company_code);
          } else {
            setSelectedCompany(cJson.data[0].company_code);
          }
        }
      } catch (err) {
        console.error("Error initializing map data:", err);
      }
    }
    initData();
  }, []);

  // Fetch 30-Day Window Data & Boundary GeoJSON
  const fetchWindowData = async () => {
    if (!selectedCompany || dateList.length === 0) return;

    setIsLoading(true);
    setError(null);

    const startDate = dateList[0];
    const endDate = dateList[dateList.length - 1];

    try {
      const hasSpecificCompany = selectedCompany && selectedCompany !== "ALL";

      // 1. Fetch Company Boundary GeoJSON only when a specific company is selected
      const boundaryPromise = hasSpecificCompany
        ? fetch(`/api/companies/${encodeURIComponent(selectedCompany)}/boundary`).then(
            async (r) => {
              if (!r.ok) return null;
              const d = await r.json();
              return d.data?.boundaryGeojson || null;
            }
          )
        : Promise.resolve(null);

      // 2. Fetch Daily Rainfall for 30-day window
      const rainfallParams = new URLSearchParams({
        startDate,
        endDate,
        limit: "10000",
      });
      if (hasSpecificCompany) {
        rainfallParams.set("companyCode", selectedCompany);
      }

      const rainfallPromise = fetch(`/api/rainfall/daily?${rainfallParams.toString()}`).then(
        async (r) => {
          const d = await r.json().catch(() => ({}));
          if (!r.ok) {
            throw new Error(d?.error || `Gagal memuat data curah hujan peta (HTTP ${r.status}).`);
          }
          return d.data || [];
        }
      );

      const [boundary, rainfallRows] = await Promise.all([
        boundaryPromise,
        rainfallPromise,
      ]);

      setBoundaryGeojson(boundary);
      setHasBoundaryUploaded(!!boundary);

      // Group rows by rainDate (YYYY-MM-DD)
      const grouped: Record<string, MapStation[]> = {};
      for (const r of rainfallRows) {
        if (r.latitude !== null && r.longitude !== null) {
          const dStr = r.rainDate;
          if (!grouped[dStr]) grouped[dStr] = [];
          grouped[dStr].push({
            stationId: r.stationId,
            companyCode: r.companyCode,
            estComplete: r.estComplete,
            estAlias: r.estAlias,
            location: r.location,
            latitude: Number(r.latitude),
            longitude: Number(r.longitude),
            rainfallMm: Number(r.rainfallMm || 0),
          });
        }
      }

      setWindowDataMap(grouped);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Gagal memuat data peta: ${msg}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWindowData();
  }, [selectedCompany, anchorDate]);

  // Auto-Play Timer Effect
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setInterval(() => {
      const nextIdx = currentIndex + 1;
      if (nextIdx >= dateList.length) {
        if (isLooping) {
          setSelectedDate(dateList[0]);
        } else {
          setIsPlaying(false);
        }
      } else {
        setSelectedDate(dateList[nextIdx]);
      }
    }, playSpeed);

    return () => clearInterval(timer);
  }, [isPlaying, currentIndex, dateList, isLooping, playSpeed]);

  // Handle Date Selection from Slider or Calendar Input
  const handleSliderIndexChange = (index: number) => {
    setIsPlaying(false);
    if (index >= 0 && index < dateList.length) {
      setSelectedDate(dateList[index]);
    }
  };

  const handleDateSelect = (newDate: string) => {
    setIsPlaying(false);
    if (dateList.includes(newDate)) {
      setSelectedDate(newDate);
    } else {
      // Out of current window: set anchor date to newDate and fetch new window
      setAnchorDate(newDate);
      setSelectedDate(newDate);
    }
  };

  // Aggregate stats for current active date
  const stats = useMemo(() => {
    if (stations.length === 0) {
      return { max: 0, min: 0, avg: 0, count: 0, wetCount: 0 };
    }
    const vals = stations.map((s) => s.rainfallMm);
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const sum = vals.reduce((a, b) => a + b, 0);
    const avg = sum / vals.length;
    const wetCount = vals.filter((v) => v > 0).length;
    return { max, min, avg, count: stations.length, wetCount };
  }, [stations]);

  const companyOptions = useMemo(
    () =>
      companies.map((c) => ({
        value: c.company_code,
        label: c.company_name,
        badge: c.company_code,
      })),
    [companies]
  );

  const currentCompanyObj = companies.find((c) => c.company_code === selectedCompany);
  const boundarySettingHref =
    selectedCompany && selectedCompany !== "ALL"
      ? `/setting/boundaries?company=${encodeURIComponent(selectedCompany)}`
      : "/setting/boundaries";

  return (
    <div className="min-h-screen pb-16 text-black">
      {/* Top Navbar */}
      <PageHeader
        title="Peta Isohyet Curah Hujan Harian"
        subtitle="Visualisasi Spasial Kontur Interpolasi IDW & Masking Batas Wilayah Perusahaan"
        icon={<MapIcon className="h-6 w-6 stroke-[2.5]" />}
        iconBg="#93C5FD"
        actions={
          <button
            type="button"
            onClick={fetchWindowData}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFE600] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Segarkan
          </button>
        }
      />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Controls & Filter Card */}
        <PanelCard
          title="Filter & Kontrol Peta Isohyet"
          subtitle="Pilih perusahaan, tipe peta basemap, dan layer spasial"
          icon={<Sliders className="h-4 w-4 stroke-[2.5]" />}
          headerBg="#FFFDF5"
          className="!overflow-visible"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Company Selector */}
            <div>
              <SearchableSelect
                label="Pilih Perusahaan"
                icon={Building2}
                options={companyOptions}
                value={selectedCompany}
                onChange={(val) => {
                  setSelectedCompany(val);
                  setIsPlaying(false);
                }}
                allOptionLabel="Semua Perusahaan"
                placeholder="Pilih perusahaan..."
              />
            </div>

            {/* Basemap Selection */}
            <div role="group" aria-labelledby={basemapGroupLabelId}>
              <div
                id={basemapGroupLabelId}
                className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
              >
                <Layers className="h-3.5 w-3.5" />
                Tipe Peta (Basemap)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBasemap("osm")}
                  className={`py-1.5 rounded-lg border-2 border-black text-[11px] font-black uppercase transition ${
                    basemap === "osm"
                      ? "bg-[#FFE600] shadow-[2px_2px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                      : "bg-white hover:bg-slate-100 shadow-none"
                  }`}
                >
                  Peta OSM
                </button>
                <button
                  type="button"
                  onClick={() => setBasemap("satellite")}
                  className={`py-1.5 rounded-lg border-2 border-black text-[11px] font-black uppercase transition ${
                    basemap === "satellite"
                      ? "bg-[#FFE600] shadow-[2px_2px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                      : "bg-white hover:bg-slate-100 shadow-none"
                  }`}
                >
                  Satelit
                </button>
                <button
                  type="button"
                  onClick={() => setBasemap("positron")}
                  className={`py-1.5 rounded-lg border-2 border-black text-[11px] font-black uppercase transition ${
                    basemap === "positron"
                      ? "bg-[#FFE600] shadow-[2px_2px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                      : "bg-white hover:bg-slate-100 shadow-none"
                  }`}
                >
                  Terang
                </button>
              </div>
            </div>

            {/* Layer Toggles */}
            <div role="group" aria-labelledby={layersGroupLabelId}>
              <div
                id={layersGroupLabelId}
                className="text-xs font-black uppercase text-black mb-1.5 flex items-center gap-1.5"
              >
                <Sliders className="h-3.5 w-3.5" />
                Layer Spasial
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold pt-0.5">
                <label
                  htmlFor={isohyetCheckboxId}
                  className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2 py-1 rounded border border-black shadow-[1px_1px_0px_0px_#000]"
                >
                  <input
                    id={isohyetCheckboxId}
                    type="checkbox"
                    checked={showIsohyet}
                    onChange={(e) => setShowIsohyet(e.target.checked)}
                    className="accent-black rounded"
                  />
                  <span>Kontur Isohyet</span>
                </label>
                <label
                  htmlFor={stationsCheckboxId}
                  className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2 py-1 rounded border border-black shadow-[1px_1px_0px_0px_#000]"
                >
                  <input
                    id={stationsCheckboxId}
                    type="checkbox"
                    checked={showStations}
                    onChange={(e) => setShowStations(e.target.checked)}
                    className="accent-black rounded"
                  />
                  <span>Stasiun</span>
                </label>
                <label
                  htmlFor={boundaryCheckboxId}
                  className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2 py-1 rounded border border-black shadow-[1px_1px_0px_0px_#000]"
                >
                  <input
                    id={boundaryCheckboxId}
                    type="checkbox"
                    checked={showBoundary}
                    onChange={(e) => setShowBoundary(e.target.checked)}
                    className="accent-black rounded"
                  />
                  <span>Batas Kebun</span>
                </label>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Date Timeline Slider Component (Play / Pause, Scrubber, Integrated Calendar) */}
        <DateTimelineSlider
          dateList={dateList}
          currentIndex={currentIndex}
          onChangeIndex={handleSliderIndexChange}
          selectedDate={selectedDate}
          onSelectDate={handleDateSelect}
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying(!isPlaying)}
          speed={playSpeed}
          onChangeSpeed={setPlaySpeed}
          isLooping={isLooping}
          onToggleLoop={() => setIsLooping(!isLooping)}
          isLoadingData={isLoading}
          latestAvailableDate={latestObservedDate}
          dataCountForActiveDate={stations.length}
        />

        {/* Boundary Missing Warning Banner */}
        {selectedCompany !== "ALL" && !hasBoundaryUploaded && !isLoading && (
          <div className="rounded-xl bg-[#FED7AA] border-[3px] border-black p-4 shadow-[4px_4px_0px_0px_#000] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-black mt-0.5" />
              <div>
                <span className="font-black uppercase text-xs text-black">
                  Batas Poligon GeoJSON Belum Diunggah untuk {selectedCompany}
                </span>
                <p className="text-xs font-bold text-slate-800 mt-0.5">
                  Visualisasi interpolasi Isohyet saat ini ditampilkan mencakup sebaran titik sensor. Agar kontur terpotong rapi mengikuti batas kebun konsesi, silakan unggah file GeoJSON di menu Setting.
                </p>
              </div>
            </div>
            <Link
              href={boundarySettingHref}
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFE600] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap self-start sm:self-center"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Upload di Setting
            </Link>
          </div>
        )}

        {/* Quick Spatial Rainfall Metrics Row (DESIGN.md Ink Frame & Categorical Pastels) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl bg-[#93C5FD] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Tertinggi ({selectedDate})
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <Droplets className="h-4 w-4 text-[#93C5FD] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black leading-tight font-mono">
                {stats.max.toFixed(1)} <span className="text-xs font-bold">mm</span>
              </div>
              <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                Kategori: {getBmkgCategory(stats.max).desc}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#86EFAC] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Rata-rata ({selectedDate})
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <CloudRain className="h-4 w-4 text-[#86EFAC] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black leading-tight font-mono">
                {stats.avg.toFixed(1)} <span className="text-xs font-bold">mm</span>
              </div>
              <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                Rata-rata seluruh sensor
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#FBCFE8] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Stasiun Berhujan
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <CheckCircle2 className="h-4 w-4 text-[#FBCFE8] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black leading-tight font-mono">
                {stats.wetCount} / {stats.count}
              </div>
              <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                {stats.count > 0 ? Math.round((stats.wetCount / stats.count) * 100) : 0}% stasiun mencatat hujan
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#FED7AA] p-4 border-[3px] border-black shadow-[5px_5px_0px_0px_#000] flex flex-col justify-between gap-2 text-black">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider">
                Batas Spasial
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black shrink-0">
                <Layers className="h-4 w-4 text-[#FED7AA] stroke-[2.5]" />
              </span>
            </div>
            <div>
              <div className="text-lg font-black leading-tight text-black truncate">
                {selectedCompany === "ALL" ? (
                  "Semua Perusahaan"
                ) : hasBoundaryUploaded ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0" /> GeoJSON Aktif
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> Belum Diunggah
                  </span>
                )}
              </div>
              <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                {selectedCompany === "ALL" ? (
                  "Pilih PT untuk masking poligon"
                ) : hasBoundaryUploaded ? (
                  <Link href={boundarySettingHref} className="underline hover:text-black">
                    Masking poligon aktif
                  </Link>
                ) : (
                  <Link
                    href={boundarySettingHref}
                    className="inline-flex items-center gap-1 underline font-black text-black"
                  >
                    Upload Batas <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Map Visualization Area */}
        <div className="space-y-2">
          {error && (
            <InlineAlert
              variant="error"
              message={error}
              action={{ label: "Coba Lagi", onClick: fetchWindowData }}
            />
          )}

          {/* Isohyet Map Component */}
          <IsohyetMap
            stations={stations}
            boundaryGeojson={boundaryGeojson}
            companyCode={selectedCompany}
            companyName={currentCompanyObj?.company_name || selectedCompany}
            selectedDate={selectedDate}
            basemap={basemap}
            showStations={showStations}
            showIsohyet={showIsohyet}
            showBoundary={showBoundary}
          />
        </div>

        {/* Station Rain Table for Selected Date */}
        <PanelCard
          title={`Daftar Stasiun & Nilai Pengamatan Curah Hujan (${selectedDate})`}
          subtitle={`Total ${stations.length} stasiun${selectedCompany !== "ALL" ? ` di ${selectedCompany}` : ""}`}
          icon={<CloudRain className="h-4 w-4 stroke-[2.5]" />}
          headerBg="#FFFDF5"
        >
          <div className="rounded-lg border-2 border-black bg-white overflow-hidden shadow-[3px_3px_0px_0px_#000]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-black bg-[#FFE600] font-black uppercase text-black">
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3">ID Stasiun</th>
                    <th className="py-2.5 px-3">Estate</th>
                    <th className="py-2.5 px-3">Lokasi Sensor</th>
                    <th className="py-2.5 px-3">Koordinat (Lat, Long)</th>
                    <th className="py-2.5 px-3 text-right">Curah Hujan (mm)</th>
                    <th className="py-2.5 px-3">Kategori BMKG</th>
                  </tr>
                </thead>
                <tbody className="divide-y border-black font-bold">
                  {stations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-700 font-bold">
                        {isLoading
                          ? "Memuat data curah hujan..."
                          : `Tidak ada data stasiun berkoordinat untuk ${
                              selectedCompany === "ALL"
                                ? "semua perusahaan"
                                : `perusahaan ${selectedCompany}`
                            } pada tanggal ${selectedDate}.`}
                      </td>
                    </tr>
                  ) : (
                    stations.map((st, i) => {
                      const cat = getBmkgCategory(st.rainfallMm);
                      return (
                        <tr key={st.stationId} className="hover:bg-[#FFFDF5] transition">
                          <td className="py-2.5 px-3 text-center text-slate-700 font-mono text-[11px]">
                            {i + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono font-black text-black bg-[#F4F0EA] border border-black px-1.5 py-0.5 rounded text-[11px]">
                              {st.stationId}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-black text-black">
                            {st.estComplete} {st.estAlias ? `(${st.estAlias})` : ""}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {st.location || "-"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                            {st.latitude.toFixed(6)}, {st.longitude.toFixed(6)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-sm">
                            {st.rainfallMm.toFixed(1)} mm
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className="inline-block px-2 py-0.5 rounded border border-black text-[11px] font-black uppercase shadow-[1px_1px_0px_0px_#000]"
                              style={{ backgroundColor: cat.color, color: cat.text }}
                            >
                              {cat.desc}
                            </span>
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
