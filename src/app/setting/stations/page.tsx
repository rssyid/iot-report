"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  MapPin,
  Search,
  ExternalLink,
  Edit3,
  AlertCircle,
  RefreshCw,
  Upload,
} from "lucide-react";
import EditStationModal, { StationItem } from "@/components/EditStationModal";
import SettingNavTabs from "@/components/SettingNavTabs";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import InlineAlert from "@/components/ui/InlineAlert";
import NeoModal from "@/components/ui/NeoModal";

type CompanyOption = {
  company_code: string;
  company_name: string;
};

interface ParsedCsvValidRow {
  lineNumber: number;
  station: StationItem;
  stationId: string;
  latitude: number;
  longitude: number;
  location?: string;
}

interface ParsedCsvInvalidRow {
  lineNumber: number;
  stationId: string;
  reason: string;
}

interface CsvParseResult {
  headerError: string | null;
  totalDataRows: number;
  validRows: ParsedCsvValidRow[];
  invalidRows: ParsedCsvInvalidRow[];
}

function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField !== "" || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export default function SettingStationsPage() {
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [stations, setStations] = useState<StationItem[]>([]);
  const [isStationsLoading, setIsStationsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [editingStation, setEditingStation] = useState<StationItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "MAPPED" | "UNMAPPED">("ALL");

  // CSV Bulk Import state
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [isImportingCsv, setIsImportingCsv] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    variant: "success" | "warning" | "error";
    title: string;
    message: string;
  } | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);
  const importAbortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  const loadData = async () => {
    setIsStationsLoading(true);
    setFetchError(null);
    try {
      const [cRes, sRes] = await Promise.all([
        fetch(`/api/companies?_t=${Date.now()}`, { cache: "no-store" }),
        fetch(`/api/stations?_t=${Date.now()}`, { cache: "no-store" }),
      ]);
      if (!cRes.ok || !sRes.ok) {
        const failedStatus = !cRes.ok ? cRes.status : sRes.status;
        throw new Error(`Data stasiun curah hujan belum bisa dimuat (kode ${failedStatus}). Coba lagi sebentar lagi.`);
      }
      const cJson = await cRes.json();
      const sJson = await sRes.json();

      if (cJson.data) setCompanies(cJson.data);
      if (sJson.data) setStations(sJson.data);
    } catch (err) {
      console.error("Error loading station data:", err);
      setFetchError(
        err instanceof Error ? err.message : "Data stasiun curah hujan belum bisa dimuat. Coba lagi sebentar lagi."
      );
    } finally {
      setIsStationsLoading(false);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    loadData();
    return () => {
      isMountedRef.current = false;
      importAbortControllerRef.current?.abort();
    };
  }, []);

  const filteredStations = useMemo(() => {
    return stations.filter((st) => {
      if (selectedCompanyFilter !== "ALL" && st.companyCode !== selectedCompanyFilter) {
        return false;
      }

      const hasCoords =
        st.latitude !== null &&
        st.longitude !== null &&
        st.latitude !== "" &&
        st.longitude !== "";

      if (statusFilter === "MAPPED" && !hasCoords) return false;
      if (statusFilter === "UNMAPPED" && hasCoords) return false;

      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        const matchId = st.stationId.toLowerCase().includes(q);
        const matchCompany = st.companyCode.toLowerCase().includes(q);
        const matchEstate =
          st.estComplete.toLowerCase().includes(q) ||
          (st.estAlias && st.estAlias.toLowerCase().includes(q));
        const matchLocation = st.location ? st.location.toLowerCase().includes(q) : false;
        return matchId || matchCompany || matchEstate || matchLocation;
      }

      return true;
    });
  }, [stations, selectedCompanyFilter, statusFilter, searchQuery]);

  const mappedCount = useMemo(() => {
    return stations.filter(
      (s) => s.latitude !== null && s.longitude !== null && s.latitude !== "" && s.longitude !== ""
    ).length;
  }, [stations]);

  const handleEditClick = (station: StationItem) => {
    setEditingStation(station);
    setIsEditModalOpen(true);
  };

  const handleStationUpdated = (updatedStation: StationItem) => {
    setStations((prev) =>
      prev.map((s) => (s.id === updatedStation.id ? updatedStation : s))
    );
  };

  const stationLookup = useMemo(() => {
    const exact = new Map<string, StationItem>();
    const lower = new Map<string, StationItem>();
    for (const st of stations) {
      const key = st.stationId.trim();
      exact.set(key, st);
      lower.set(key.toLowerCase(), st);
    }
    return { exact, lower };
  }, [stations]);

  const parsedCsv = useMemo<CsvParseResult>(() => {
    if (!csvText.trim()) {
      return { headerError: null, totalDataRows: 0, validRows: [], invalidRows: [] };
    }

    const rows = parseCsvRows(csvText);
    if (rows.length === 0) {
      return { headerError: null, totalDataRows: 0, validRows: [], invalidRows: [] };
    }

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const stationIdIdx = headers.findIndex(
      (h) => h === "station_id" || h === "stationid"
    );
    const latIdx = headers.findIndex((h) => h === "lat" || h === "latitude");
    const lngIdx = headers.findIndex(
      (h) => h === "lng" || h === "lon" || h === "longitude"
    );
    const locationIdx = headers.findIndex((h) => h === "location");

    const missingCols: string[] = [];
    if (stationIdIdx === -1) missingCols.push("station_id");
    if (latIdx === -1) missingCols.push("latitude");
    if (lngIdx === -1) missingCols.push("longitude");

    if (missingCols.length > 0) {
      return {
        headerError: `Baris pertama CSV harus punya kolom: ${missingCols.join(", ")} (kolom location opsional).`,
        totalDataRows: 0,
        validRows: [],
        invalidRows: [],
      };
    }

    const dataRows = rows.slice(1);
    const validRows: ParsedCsvValidRow[] = [];
    const invalidRows: ParsedCsvInvalidRow[] = [];

    dataRows.forEach((cols, idx) => {
      const lineNumber = idx + 2;
      const rawStationId = (cols[stationIdIdx] ?? "").trim();
      const rawLat = (cols[latIdx] ?? "").trim();
      const rawLng = (cols[lngIdx] ?? "").trim();
      const rawLocation = locationIdx !== -1 ? (cols[locationIdx] ?? "").trim() : undefined;

      if (!rawStationId) {
        invalidRows.push({
          lineNumber,
          stationId: "-",
          reason: "Kolom station_id kosong.",
        });
        return;
      }

      const matched =
        stationLookup.exact.get(rawStationId) ||
        stationLookup.lower.get(rawStationId.toLowerCase());
      if (!matched) {
        invalidRows.push({
          lineNumber,
          stationId: rawStationId,
          reason: `ID stasiun "${rawStationId}" belum ada di daftar stasiun.`,
        });
        return;
      }

      if (rawLat === "" || rawLng === "") {
        invalidRows.push({
          lineNumber,
          stationId: rawStationId,
          reason: "Lintang dan bujur harus diisi.",
        });
        return;
      }

      const latNum = Number(rawLat);
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        invalidRows.push({
          lineNumber,
          stationId: rawStationId,
          reason: `Lintang "${rawLat}" tidak sesuai (harus -90 hingga 90).`,
        });
        return;
      }

      const lngNum = Number(rawLng);
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        invalidRows.push({
          lineNumber,
          stationId: rawStationId,
          reason: `Bujur "${rawLng}" tidak sesuai (harus -180 hingga 180).`,
        });
        return;
      }

      validRows.push({
        lineNumber,
        station: matched,
        stationId: matched.stationId,
        latitude: latNum,
        longitude: lngNum,
        location: rawLocation && rawLocation !== "" ? rawLocation : undefined,
      });
    });

    return {
      headerError: null,
      totalDataRows: dataRows.length,
      validRows,
      invalidRows,
    };
  }, [csvText, stationLookup]);

  const openCsvModal = () => {
    setCsvText("");
    setImportProgress(null);
    setImportSummary(null);
    if (csvFileInputRef.current) {
      csvFileInputRef.current.value = "";
    }
    setIsCsvModalOpen(true);
  };

  const closeCsvModal = () => {
    if (isImportingCsv) return;
    setIsCsvModalOpen(false);
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportSummary(null);
    setImportProgress(null);
    try {
      const content = await file.text();
      setCsvText(content);
    } catch {
      setImportSummary({
        variant: "error",
        title: "File tidak bisa dibaca",
        message: "File CSV belum bisa dibaca. Coba pilih ulang atau tempel teks CSV di bawah.",
      });
    }
  };

  const handleCancelImport = () => {
    if (importAbortControllerRef.current) {
      importAbortControllerRef.current.abort();
      setImportProgress("Menghentikan impor...");
    }
  };

  const handleBulkImport = async () => {
    if (parsedCsv.validRows.length === 0 || isImportingCsv) return;

    const controller = new AbortController();
    importAbortControllerRef.current = controller;
    setIsImportingCsv(true);
    setImportSummary(null);
    const rowsToImport = parsedCsv.validRows;
    let successCount = 0;
    const failedItems: string[] = [];
    let wasAborted = false;

    for (let i = 0; i < rowsToImport.length; i++) {
      if (controller.signal.aborted) {
        wasAborted = true;
        break;
      }

      const row = rowsToImport[i];
      setImportProgress(
        `Mengimpor ${i + 1} / ${rowsToImport.length}: ${row.stationId}...`
      );
      try {
        const payload: { latitude: number; longitude: number; location?: string } = {
          latitude: row.latitude,
          longitude: row.longitude,
        };
        if (row.location !== undefined) {
          payload.location = row.location;
        }

        const res = await fetch(`/api/stations/${row.station.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          failedItems.push(
            `${row.stationId} (${json.error || `HTTP ${res.status}`})`
          );
        } else {
          successCount++;
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          wasAborted = true;
          break;
        }
        failedItems.push(
          `${row.stationId} (${err instanceof Error ? err.message : "Gangguan jaringan"})`
        );
      }
    }

    if (importAbortControllerRef.current === controller) {
      importAbortControllerRef.current = null;
    }

    if (!isMountedRef.current) return;

    setImportProgress(null);
    await loadData();
    if (!isMountedRef.current) return;
    setIsImportingCsv(false);

    if (wasAborted || controller.signal.aborted) {
      setImportSummary({
        variant: "warning",
        title: "Impor CSV dihentikan",
        message: `Proses impor dihentikan. ${successCount} stasiun sudah diperbarui${
          failedItems.length > 0 ? `, ${failedItems.length} gagal` : ""
        }.`,
      });
    } else if (failedItems.length === 0) {
      setImportSummary({
        variant: "success",
        title: "Impor CSV selesai",
        message: `Koordinat untuk ${successCount} stasiun sudah diperbarui.`,
      });
    } else if (successCount > 0) {
      setImportSummary({
        variant: "warning",
        title: "Sebagian data masuk",
        message: `${successCount} stasiun masuk, ${failedItems.length} gagal: ${failedItems.slice(0, 3).join("; ")}${failedItems.length > 3 ? "..." : ""}`,
      });
    } else {
      setImportSummary({
        variant: "error",
        title: "Impor CSV gagal",
        message: `Semua ${failedItems.length} baris belum bisa disimpan: ${failedItems.slice(0, 3).join("; ")}${failedItems.length > 3 ? "..." : ""}`,
      });
    }
  };

  return (
    <div className="min-h-screen pb-16 text-black">
      {/* Top Navbar */}
      <PageHeader
        title="Koordinat stasiun curah hujan"
        subtitle="Isi lintang, bujur, dan lokasi sensor supaya tampil di peta"
        icon={<MapPin className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#FFE600"
        actions={
          <>
            <button
              type="button"
              onClick={loadData}
              disabled={isStationsLoading}
              aria-label="Segarkan data stasiun curah hujan"
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFE600] hover:translate-x-[1px] hover:translate-y-[1px] active:shadow-none transition disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isStationsLoading ? "animate-spin motion-reduce:animate-none" : ""
                }`}
              />
              Segarkan
            </button>
            <button
              type="button"
              onClick={openCsvModal}
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-3 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:translate-x-[1px] hover:translate-y-[1px] active:shadow-none transition"
            >
              <Upload className="h-3.5 w-3.5 stroke-[2.5]" />
              Impor CSV
            </button>
          </>
        }
      />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Navigation Tabs */}
        <SettingNavTabs />

        {fetchError && (
          <InlineAlert
            variant="error"
            title="Data belum bisa dimuat"
            message={fetchError}
            action={{ label: "Coba lagi", onClick: loadData }}
            onDismiss={() => setFetchError(null)}
          />
        )}

        {/* Station GPS Coordinates Management Section */}
        <PanelCard noPadding>
          <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-black pb-5">
            <div>
              <span className="inline-block bg-[#E9D5FF] border-2 border-black text-black text-[11px] font-black uppercase px-2.5 py-1 rounded shadow-[2px_2px_0px_0px_#000] mb-2">
                Lokasi sensor
              </span>
              <h2 className="text-2xl font-black uppercase text-black tracking-tight flex items-center gap-2">
                <MapPin className="h-6 w-6" />
                Atur koordinat stasiun
              </h2>
              <p className="text-xs font-bold text-slate-700 max-w-xl mt-1">
                Isi lintang dan bujur tiap stasiun curah hujan supaya titiknya muncul di <strong>Peta curah hujan</strong>.
              </p>
            </div>

            {/* Quick GPS Status Counter */}
            <div className="flex items-center gap-2">
              <div className="rounded-xl border-2 border-black bg-[#86EFAC] px-4 py-2 text-center shadow-[3px_3px_0px_0px_#000]">
                <div className="text-[10px] font-black uppercase">Sudah ada koordinat</div>
                <div className="text-lg font-black text-black">
                  {mappedCount} / {stations.length}
                </div>
              </div>
              <div className="rounded-xl border-2 border-black bg-[#FFD1D1] px-4 py-2 text-center shadow-[3px_3px_0px_0px_#000]">
                <div className="text-[10px] font-black uppercase">Belum diatur</div>
                <div className="text-lg font-black text-black">
                  {stations.length - mappedCount}
                </div>
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Search Box */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600" />
              <input
                type="text"
                aria-label="Cari stasiun curah hujan"
                placeholder="Cari ID stasiun, estate, perusahaan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white pl-9 pr-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition"
              />
            </div>

            {/* Company Filter Dropdown */}
            <div>
              <select
                aria-label="Filter perusahaan stasiun"
                value={selectedCompanyFilter}
                onChange={(e) => setSelectedCompanyFilter(e.target.value)}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition cursor-pointer"
              >
                <option value="ALL">Semua perusahaan ({companies.length})</option>
                {companies.map((c) => (
                  <option key={c.company_code} value={c.company_code}>
                    {c.company_code} - {c.company_name}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div>
              <select
                aria-label="Filter status koordinat stasiun"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "ALL" | "MAPPED" | "UNMAPPED")}
                className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] transition cursor-pointer"
              >
                <option value="ALL">Semua status koordinat ({stations.length})</option>
                <option value="MAPPED">Sudah punya koordinat ({mappedCount})</option>
                <option value="UNMAPPED">Belum ada koordinat ({stations.length - mappedCount})</option>
              </select>
            </div>
          </div>

          {/* Stations Table */}
          <div className="rounded-xl border-[3px] border-black bg-white overflow-hidden shadow-[4px_4px_0px_0px_#000]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-[3px] border-black bg-[#FFE600] font-black uppercase text-black">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">ID stasiun</th>
                    <th className="py-3 px-4">Perusahaan</th>
                    <th className="py-3 px-4">Estate</th>
                    <th className="py-3 px-4">Lokasi sensor</th>
                    <th className="py-3 px-4">Koordinat GPS (lat, long)</th>
                    <th className="py-3 px-4 text-center w-32">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-black font-bold">
                  {isStationsLoading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-600">
                        <div className="inline-flex items-center gap-2 font-black uppercase text-xs">
                          <RefreshCw className="h-4 w-4 animate-spin motion-reduce:animate-none text-black" />
                          Memuat data stasiun curah hujan...
                        </div>
                      </td>
                    </tr>
                  ) : filteredStations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-600 font-bold">
                        Belum ada stasiun yang cocok. Coba ubah kata pencarian atau filter.
                      </td>
                    </tr>
                  ) : (
                    filteredStations.map((st, index) => {
                      const hasCoords =
                        st.latitude !== null &&
                        st.longitude !== null &&
                        st.latitude !== "" &&
                        st.longitude !== "";

                      return (
                        <tr
                          key={st.id}
                          className="hover:bg-[#FFFDF5] transition duration-150"
                        >
                          <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-600">
                            {index + 1}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono font-black text-black bg-[#F4F0EA] border border-black px-2 py-0.5 rounded text-[11px] shadow-[1px_1px_0px_0px_#000]">
                              {st.stationId}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-black text-black">
                            {st.companyCode}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <span className="inline-block text-[10px] font-black bg-[#FFE600] border border-black px-1.5 py-0.5 rounded shadow-[1px_1px_0px_0px_#000]">
                                #{st.displayOrder}
                              </span>
                              <span className="font-black text-black">
                                {st.estComplete}
                              </span>
                              <span className="text-[11px] text-slate-600 font-bold">
                                ({st.estAlias || st.estCode})
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {st.location ? (
                              <span className="text-black font-bold">{st.location}</span>
                            ) : (
                              <span className="text-slate-600 italic font-normal text-[11px]">Belum diisi</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {hasCoords ? (
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#86EFAC] border-2 border-black px-2 py-0.5 text-[11px] font-mono font-black text-black shadow-[1.5px_1.5px_0px_0px_#000]">
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  {Number(st.latitude).toFixed(5)}, {Number(st.longitude).toFixed(5)}
                                </span>
                                <a
                                  href={`https://www.google.com/maps?q=${st.latitude},${st.longitude}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Lihat di Google Maps"
                                  className="p-1 rounded border border-black bg-white hover:bg-[#FFE600] transition shadow-[1px_1px_0px_0px_#000]"
                                >
                                  <ExternalLink className="h-3 w-3 text-black" />
                                </a>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#FED7AA] border-2 border-black px-2 py-0.5 text-[10px] font-black text-black uppercase shadow-[1.5px_1.5px_0px_0px_#000]">
                                <AlertCircle className="h-3 w-3" />
                                Belum diatur
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              aria-label={`Ubah koordinat stasiun ${st.stationId}`}
                              onClick={() => handleEditClick(st)}
                              className="inline-flex items-center gap-1 rounded-lg border-2 border-black bg-white px-2.5 py-1 text-[11px] font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFE600] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"
                            >
                              <Edit3 className="h-3 w-3" />
                              Ubah
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {/* Table Footer Summary */}
            <div className="flex items-center justify-between border-t-2 border-black bg-[#F4F0EA] px-4 py-2.5 text-[11px] font-black uppercase text-slate-700">
              <div>
                Menampilkan {filteredStations.length} dari {stations.length} stasiun
              </div>
              <div>
                {mappedCount} berkoordinat ({stations.length > 0 ? Math.round((mappedCount / stations.length) * 100) : 0}%)
              </div>
            </div>
          </div>
          </div>
        </PanelCard>
      </main>

      {/* Edit Station GPS Modal */}
      <EditStationModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingStation(null);
        }}
        onSuccess={handleStationUpdated}
        station={editingStation}
      />

      {/* Bulk CSV Import Modal */}
      <NeoModal
        isOpen={isCsvModalOpen}
        onClose={closeCsvModal}
        title="Impor koordinat stasiun (CSV)"
        icon={<Upload className="h-5 w-5 stroke-[2.5]" />}
        headerBg="#FFE600"
        maxWidth="xl"
        disableClose={isImportingCsv}
        footer={
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold text-slate-700">
              {importProgress || "Format: station_id,latitude,longitude[,location]"}
            </span>
            <div className="flex items-center gap-2">
              {isImportingCsv && (
                <button
                  type="button"
                  onClick={handleCancelImport}
                  className="rounded-lg border-2 border-black bg-[#FFD1D1] px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
                >
                  Hentikan
                </button>
              )}
              <button
                type="button"
                onClick={closeCsvModal}
                disabled={isImportingCsv}
                className="rounded-lg border-2 border-black bg-white px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFE600] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => void handleBulkImport()}
                disabled={isImportingCsv || parsedCsv.validRows.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:pointer-events-none disabled:opacity-50 transition-all"
              >
                <Upload className="h-3.5 w-3.5 stroke-[2.5]" />
                {isImportingCsv
                  ? "Mengimpor..."
                  : `Impor ${parsedCsv.validRows.length} stasiun`}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {importSummary && (
            <InlineAlert
              variant={importSummary.variant}
              title={importSummary.title}
              message={importSummary.message}
              onDismiss={() => setImportSummary(null)}
            />
          )}

          {importProgress && (
            <div className="rounded-lg border-2 border-black bg-[#FFF385] px-3 py-2 font-black text-black flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none shrink-0" />
              <span>{importProgress}</span>
            </div>
          )}

          {/* File Upload */}
          <div className="space-y-1.5">
            <label className="block text-xs font-black uppercase text-black">
              Unggah file CSV
            </label>
            <input
              ref={csvFileInputRef}
              type="file"
              accept=".csv,text/csv"
              aria-label="Pilih file CSV koordinat stasiun"
              disabled={isImportingCsv}
              onChange={(e) => void handleCsvFileChange(e)}
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black file:mr-3 file:rounded file:border-2 file:border-black file:bg-[#FFE600] file:px-2.5 file:py-1 file:text-[11px] file:font-black file:uppercase file:text-black cursor-pointer disabled:opacity-50"
            />
          </div>

          {/* Paste CSV Text */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-black uppercase text-black">
                Atau tempel teks CSV
              </label>
              <span className="text-[10px] font-bold text-slate-700 font-mono">
                station_id,latitude,longitude[,location]
              </span>
            </div>
            <textarea
              rows={6}
              aria-label="Tempel teks CSV koordinat stasiun"
              disabled={isImportingCsv}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setImportSummary(null);
              }}
              placeholder={
                "station_id,latitude,longitude,location\nST001,-0.3128456,103.1458921,Afdeling 01"
              }
              className="w-full rounded-lg border-2 border-black bg-white p-3 font-mono text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] disabled:opacity-50"
            />
          </div>

          {/* Preview Validation */}
          {csvText.trim() !== "" && (
            <div className="space-y-2.5">
              {parsedCsv.headerError ? (
                <InlineAlert
                  variant="error"
                  title="Header CSV belum sesuai"
                  message={parsedCsv.headerError}
                />
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg border-2 border-black bg-[#F4F0EA] px-3 py-2 text-center">
                      <div className="text-[10px] font-black uppercase text-slate-700">
                        Total baris
                      </div>
                      <div className="text-base font-black font-mono text-black">
                        {parsedCsv.totalDataRows}
                      </div>
                    </div>
                    <div className="rounded-lg border-2 border-black bg-[#86EFAC] px-3 py-2 text-center">
                      <div className="text-[10px] font-black uppercase text-black">
                        Siap diimpor
                      </div>
                      <div className="text-base font-black font-mono text-black">
                        {parsedCsv.validRows.length}
                      </div>
                    </div>
                    <div className="rounded-lg border-2 border-black bg-[#FFD1D1] px-3 py-2 text-center">
                      <div className="text-[10px] font-black uppercase text-black">
                        Perlu diperbaiki
                      </div>
                      <div className="text-base font-black font-mono text-black">
                        {parsedCsv.invalidRows.length}
                      </div>
                    </div>
                  </div>

                  {parsedCsv.invalidRows.length > 0 && (
                    <div className="rounded-lg border-2 border-black bg-[#FFD1D1]/60 p-3 space-y-1 max-h-36 overflow-y-auto">
                      <div className="text-[11px] font-black uppercase text-black">
                        Baris bermasalah ({parsedCsv.invalidRows.length}):
                      </div>
                      <ul className="space-y-1 text-[11px] font-bold text-black">
                        {parsedCsv.invalidRows.map((row) => (
                          <li key={`${row.lineNumber}-${row.stationId}`} className="font-mono">
                            Baris {row.lineNumber} ({row.stationId}): {row.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </NeoModal>
    </div>
  );
}
