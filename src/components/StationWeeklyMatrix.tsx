"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Radio,
  RefreshCw,
  Search,
  Droplets,
  CloudRain,
  Building2,
  MapPin,
  Sparkles,
} from "lucide-react";
import SearchableSelect, { SelectOption } from "./SearchableSelect";
import ExportCopyButtons from "./ExportCopyButtons";
import InlineAlert from "./ui/InlineAlert";
import {
  exportStationWeeklyExcel,
  buildStationWeeklyClipboardData,
} from "@/lib/excel-generators";
import { copyTableToClipboard } from "@/lib/export-utils";

type WeekInfo = {
  gisWeekId: number;
  weekName: string;
  formattedName: string;
  startDate: string;
  endDate: string;
  isThisWeek: boolean;
};

type StationWeeklyStat = {
  totalMm: number;
  rainyDays: number;
};

type StationMatrixItem = {
  stationDbId: string;
  stationId: string;
  location: string;
  companyId: string;
  companyCode: string;
  companyName: string;
  estateId: string;
  estCode: string;
  estComplete: string;
  displayOrder: number;
  weeklyStats: Record<string, StationWeeklyStat>;
};

type EstateItem = {
  id: string;
  estCode: string;
  estAlias: string | null;
  estComplete: string;
  wilayah: string | null;
  displayOrder: number;
};

type CompanyItem = {
  id: string;
  company_code: string;
  company_name: string;
  region: string | null;
  estate_count: number;
  station_count: number;
  estates: EstateItem[];
};

type StationWeeklyMatrixProps = {
  companies: CompanyItem[];
  company?: string;
  estate?: string;
  weeks?: 4 | 8 | 12;
  onCompanyChange?: (company: string) => void;
  onEstateChange?: (estate: string) => void;
  onWeeksChange?: (weeks: 4 | 8 | 12) => void;
  refreshKey?: number;
};

export default function StationWeeklyMatrix({
  companies,
  company: controlledCompany,
  estate: controlledEstate,
  weeks: controlledWeeks,
  onCompanyChange,
  onEstateChange,
  onWeeksChange,
  refreshKey = 0,
}: StationWeeklyMatrixProps) {
  const [internalWeeks, setInternalWeeks] = useState<4 | 8 | 12>(controlledWeeks ?? 4);
  const [internalCompany, setInternalCompany] = useState<string>(controlledCompany ?? "ALL");
  const [internalEstate, setInternalEstate] = useState<string>(controlledEstate ?? "ALL");
  const selectedWeeksOption = controlledWeeks ?? internalWeeks;
  const selectedCompany = controlledCompany ?? internalCompany;
  const selectedEstate = controlledEstate ?? internalEstate;

  const [searchQuery, setSearchQuery] = useState("");

  const [weeks, setWeeks] = useState<WeekInfo[]>([]);
  const [stations, setStations] = useState<StationMatrixItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSelectWeeks = (w: 4 | 8 | 12) => {
    setInternalWeeks(w);
    onWeeksChange?.(w);
  };

  const handleSelectCompany = (val: string) => {
    setInternalCompany(val);
    setInternalEstate("ALL");
    onCompanyChange?.(val);
    onEstateChange?.("ALL");
  };

  const handleSelectEstate = (val: string) => {
    setInternalEstate(val);
    onEstateChange?.(val);
  };

  // Build Company Options
  const companyOptions: SelectOption[] = useMemo(() => {
    return [
      {
        value: "ALL",
        label: "Semua perusahaan",
        badge: `${companies.length} PT`,
      },
      ...companies.map((c) => ({
        value: c.company_code,
        label: `${c.company_code} - ${c.company_name}`,
        subLabel: `${c.estate_count} estate · ${c.station_count} stasiun`,
        badge: c.company_code,
      })),
    ];
  }, [companies]);

  // Build Estate Options based on selected Company
  const estateOptions: SelectOption[] = useMemo(() => {
    let availableEstates: EstateItem[] = [];
    if (selectedCompany === "ALL") {
      availableEstates = companies.flatMap((c) => c.estates);
    } else {
      const comp = companies.find((c) => c.company_code === selectedCompany);
      availableEstates = comp ? comp.estates : [];
    }
    const sorted = [...availableEstates].sort(
      (a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999)
    );
    return [
      {
        value: "ALL",
        label: "Semua estate",
        badge: `${sorted.length} est`,
      },
      ...sorted.map((e) => ({
        value: e.estCode,
        label: `${e.estCode} - ${e.estComplete}`,
        subLabel: e.wilayah ? `Wilayah: ${e.wilayah}` : undefined,
        badge: e.estAlias || e.estCode,
      })),
    ];
  }, [companies, selectedCompany]);

  // Fetch Matrix Data
  const fetchMatrixData = useCallback(
    async (
      numWeeks: 4 | 8 | 12,
      compFilter: string,
      estFilter: string,
      silent = false
    ) => {
      if (!silent) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const params = new URLSearchParams({
          weeks: String(numWeeks),
          company: compFilter,
          estate: estFilter,
          _t: String(Date.now()),
        });
        const res = await fetch(`/api/rainfall/station-weekly?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setWeeks(data.weeks || []);
        setStations(data.stations || []);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Matriks mingguan stasiun belum bisa dimuat (${msg}). Coba lagi sebentar lagi.`);
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    fetchMatrixData(selectedWeeksOption, selectedCompany, selectedEstate);
  }, [fetchMatrixData, selectedWeeksOption, selectedCompany, selectedEstate]);

  useEffect(() => {
    if (refreshKey > 0) {
      fetchMatrixData(selectedWeeksOption, selectedCompany, selectedEstate, true);
    }
  }, [refreshKey, fetchMatrixData, selectedWeeksOption, selectedCompany, selectedEstate]);

  // Filter stations based on real-time search input
  const filteredStations = useMemo(() => {
    if (!searchQuery.trim()) return stations;
    const q = searchQuery.toLowerCase();
    return stations.filter(
      (stn) =>
        stn.stationId.toLowerCase().includes(q) ||
        stn.location.toLowerCase().includes(q) ||
        stn.companyCode.toLowerCase().includes(q) ||
        stn.companyName.toLowerCase().includes(q) ||
        (stn.estCode && stn.estCode.toLowerCase().includes(q)) ||
        (stn.estComplete && stn.estComplete.toLowerCase().includes(q))
    );
  }, [stations, searchQuery]);

  // Heatmap background color harmonized with BMKG intensity bands using crisp black text contrast
  const getCellBgColor = (totalMm: number) => {
    if (totalMm <= 0) return "bg-white hover:bg-[#F4F0EA]";
    if (totalMm < 20) return "bg-[#86EFAC] hover:bg-[#6EE7B7]";
    if (totalMm < 50) return "bg-[#FEF08A] hover:bg-[#FFE600]";
    if (totalMm < 100) return "bg-[#FED7AA] hover:bg-[#FDBA74]";
    if (totalMm < 150) return "bg-[#FFD1D1] hover:bg-[#FCA5A5]";
    return "bg-[#E9D5FF] hover:bg-[#D8B4FE]";
  };

  const numberFormatter = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  const handleExportExcel = async () => {
    await exportStationWeeklyExcel({
      weeks,
      stations: filteredStations,
    });
  };

  const handleCopyTable = async () => {
    const { html, tsv } = buildStationWeeklyClipboardData({
      weeks,
      stations: filteredStations,
    });
    return await copyTableToClipboard(html, tsv);
  };

  return (
    <div className="space-y-4">
      {/* Top Filter & Controls Bar */}
      <div className="rounded-xl bg-[#FFFDF5] p-5 border-[3px] border-black shadow-[6px_6px_0px_0px_#000] space-y-4">
        {/* Header Title & Subtitle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block bg-[#00E599] border border-black text-black text-[10px] font-black uppercase px-2 py-0.5 rounded">
                Matriks mingguan
              </span>
              <span className="text-xs font-bold text-slate-600">
                Stasiun curah hujan &times; Kalender GIS
              </span>
            </div>
            <h2 className="text-xl font-black uppercase text-black tracking-tight mt-1">
              Matriks curah hujan mingguan per stasiun
            </h2>
            <p className="text-xs font-bold text-slate-600 mt-0.5">
              Baris diurutkan menurut perusahaan dan urutan estate. Kolom paling kanan adalah <strong>Minggu ini</strong>.
            </p>
          </div>

          {/* Week Range Toggle Buttons */}
          <div className="flex items-center self-start md:self-auto rounded-xl border-2 border-black bg-white p-1 shadow-[3px_3px_0px_0px_#000]">
            {([4, 8, 12] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => handleSelectWeeks(w)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition ${
                  selectedWeeksOption === w
                    ? "bg-[#FFE600] text-black border border-black shadow-[1.5px_1.5px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                    : "text-slate-700 hover:text-black hover:bg-slate-100"
                }`}
              >
                {w} minggu terakhir
              </button>
            ))}
          </div>
        </div>

        {/* Filters Row: Company, Estate, Search & Actions */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pt-3 border-t border-black">
          {/* Inputs Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 flex-1">
            <SearchableSelect
              label="Filter perusahaan"
              icon={Building2}
              options={companyOptions}
              value={selectedCompany}
              onChange={handleSelectCompany}
              placeholder="Pilih perusahaan..."
              allOptionLabel="Semua perusahaan"
            />

            <SearchableSelect
              label="Filter estate"
              icon={MapPin}
              options={estateOptions}
              value={selectedEstate}
              onChange={handleSelectEstate}
              placeholder="Pilih estate..."
              allOptionLabel="Semua estate"
            />

            <div className="flex flex-col">
              <span className="text-[10px] font-black uppercase tracking-wider text-black mb-1">
                Cari stasiun
              </span>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600" />
                <input
                  type="text"
                  aria-label="Cari ID stasiun atau lokasi"
                  placeholder="ID stasiun atau lokasi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border-2 border-black bg-white pl-9 pr-3 py-2 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] transition"
                />
              </div>
            </div>
          </div>

          {/* Action Buttons Section */}
          <div className="flex items-center gap-2 flex-wrap shrink-0 pb-0.5">
            <ExportCopyButtons
              onExportExcel={handleExportExcel}
              onCopyTable={handleCopyTable}
              disabled={isLoading || filteredStations.length === 0}
            />

            <button
              type="button"
              onClick={() =>
                fetchMatrixData(selectedWeeksOption, selectedCompany, selectedEstate)
              }
              disabled={isLoading}
              title="Segarkan matriks"
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-black bg-white px-3.5 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFE600] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`} />
              Segarkan
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <InlineAlert
          variant="error"
          message={error}
          action={{
            label: "Coba lagi",
            onClick: () =>
              fetchMatrixData(selectedWeeksOption, selectedCompany, selectedEstate),
          }}
        />
      )}

      {/* Main Table Matrix */}
      {!error && (
      <div className="rounded-xl bg-[#FFFDF5] border-[3px] border-black shadow-[6px_6px_0px_0px_#000] overflow-hidden">
        {/* Table Top Status Bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b-2 border-black bg-white">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-black" />
            <span className="text-xs font-black uppercase text-black">
              Daftar stasiun ({filteredStations.length}{" "}
              {filteredStations.length !== stations.length
                ? `dari ${stations.length}`
                : ""})
            </span>
          </div>
          <div className="text-[11px] font-black uppercase text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md border border-black">
            Rentang: {weeks.length} minggu ({weeks[0]?.formattedName || "..."} &rarr;{" "}
            {weeks[weeks.length - 1]?.formattedName || "..."})
          </div>
        </div>

        {/* Scrollable Matrix Table */}
        <div className="overflow-x-auto max-h-[700px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-20 bg-white">
              <tr className="border-b-[3px] border-black">
                {/* Sticky Station Header */}
                <th
                  scope="col"
                  className="sticky left-0 z-30 bg-[#FFE600] px-4 py-3.5 text-xs font-black uppercase tracking-wider text-black border-r-[3px] border-black min-w-[280px] shadow-[2px_0px_0px_0px_#000]"
                >
                  <div className="flex items-center gap-1.5">
                    <Radio className="h-4 w-4" />
                    <span>Stasiun dan lokasi</span>
                  </div>
                </th>

                {/* Week Columns */}
                {weeks.map((w) => (
                  <th
                    key={w.gisWeekId}
                    scope="col"
                    className={`px-3 py-2 text-center border-r-2 border-black min-w-[130px] ${
                      w.isThisWeek ? "bg-[#FFE600]" : "bg-white"
                    }`}
                  >
                    <div className="flex flex-col items-center">
                      {w.isThisWeek && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mb-1 rounded bg-black text-[#FFE600] text-[11px] font-black uppercase tracking-widest shadow-[1px_1px_0px_0px_#000]">
                          <Sparkles className="h-2.5 w-2.5" />
                          Minggu ini
                        </span>
                      )}
                      <span className="text-xs font-black text-black">
                        {w.formattedName}
                      </span>
                      <span className="text-[10px] font-bold text-slate-600 mt-0.5">
                        {w.startDate.slice(5)} sampai {w.endDate.slice(5)}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y-2 divide-black bg-white">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={weeks.length + 1}
                    className="p-12 text-center text-xs font-black uppercase text-black"
                  >
                    <div className="inline-flex flex-col items-center gap-2">
                      <RefreshCw className="h-6 w-6 animate-spin motion-reduce:animate-none" />
                      <span>Memuat data matriks stasiun...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredStations.length === 0 ? (
                <tr>
                  <td
                    colSpan={weeks.length + 1}
                    className="p-12 text-center text-xs font-black uppercase text-slate-600"
                  >
                    Belum ada stasiun yang cocok dengan filter atau pencarian. Coba ubah kata kunci.
                  </td>
                </tr>
              ) : (
                filteredStations.map((stn) => (
                  <tr
                    key={stn.stationDbId}
                    className="hover:bg-slate-50 transition"
                  >
                    {/* Sticky Station Identity Cell */}
                    <td className="sticky left-0 z-10 bg-[#FFFDF5] px-4 py-3 border-r-[3px] border-black shadow-[2px_0px_0px_0px_#000]">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-black text-white text-[10px] font-black uppercase tracking-wider">
                            {stn.companyCode}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#00E599] border border-black text-black text-[10px] font-black uppercase">
                            {stn.estCode}
                          </span>
                          {stn.location && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                              {stn.location}
                            </span>
                          )}
                        </div>

                        <div className="font-black text-xs text-black tracking-tight">
                          {stn.stationId}
                        </div>

                        <div className="text-[10px] font-bold text-slate-600 truncate">
                          {stn.estComplete || stn.companyName}
                        </div>
                      </div>
                    </td>

                    {/* Week Data Cells */}
                    {weeks.map((w) => {
                      const stat = stn.weeklyStats[w.gisWeekId] || {
                        totalMm: 0,
                        rainyDays: 0,
                      };
                      const bgClass = getCellBgColor(stat.totalMm);

                      return (
                        <td
                          key={w.gisWeekId}
                          className={`px-2 py-2.5 text-center border-r-2 border-black transition ${bgClass}`}
                        >
                          <div className="flex flex-col items-center justify-center gap-1">
                            {/* Total Rainfall */}
                            <div className="flex items-center gap-1">
                              <Droplets className="h-3 w-3 text-black shrink-0" />
                              <span className="text-xs font-black text-black">
                                {numberFormatter.format(stat.totalMm)}{" "}
                                <span className="text-[10px] font-bold text-black">
                                  mm
                                </span>
                              </span>
                            </div>

                            {/* Rainy Days Badge */}
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-black uppercase border border-black text-black ${
                                stat.rainyDays > 0 ? "bg-[#FFE600]" : "bg-white"
                              }`}
                            >
                              <CloudRain className="h-2.5 w-2.5" />
                              {stat.rainyDays} HH
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Legend Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t-2 border-black bg-[#F4F0EA] text-xs font-bold text-black">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-black uppercase text-[11px]">
              Keterangan warna peta panas (BMKG):
            </span>
            <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold text-black">
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-black bg-white">
                0 mm (kering)
              </span>
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-black bg-[#86EFAC]">
                Di bawah 20 mm (ringan)
              </span>
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-black bg-[#FEF08A]">
                20 sampai 50 mm (sedang)
              </span>
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-black bg-[#FED7AA]">
                50 sampai 100 mm (lebat)
              </span>
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-black bg-[#FFD1D1]">
                100 sampai 150 mm (sangat lebat)
              </span>
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-black bg-[#E9D5FF]">
                Di atas 150 mm (ekstrem)
              </span>
            </div>
          </div>

          <div className="text-[11px] font-black uppercase text-black">
            HH = hari hujan (di atas 0 mm per hari)
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
