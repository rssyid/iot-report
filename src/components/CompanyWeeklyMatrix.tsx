"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Building2,
  RefreshCw,
  Search,
  Droplets,
  CloudRain,
  Radio,
} from "lucide-react";
import ExportCopyButtons from "./ExportCopyButtons";
import InlineAlert from "./ui/InlineAlert";
import {
  exportCompanyWeeklyExcel,
  buildCompanyWeeklyClipboardData,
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

type CompanyWeeklyStat = {
  totalMm: number;
  rainyDays: number;
  avgMm: number;
};

type CompanyMatrixItem = {
  companyId: string;
  companyCode: string;
  companyName: string;
  stationCount: number;
  weeklyStats: Record<string, CompanyWeeklyStat>;
};

const decimalFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const avgFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type CompanyWeeklyMatrixProps = {
  company?: string;
  estate?: string;
  weeks?: 4 | 8 | 12;
  onCompanyChange?: (company: string) => void;
  onWeeksChange?: (weeks: 4 | 8 | 12) => void;
  refreshKey?: number;
};

export default function CompanyWeeklyMatrix({
  company: controlledCompany,
  estate: controlledEstate,
  weeks: controlledWeeks,
  onCompanyChange,
  onWeeksChange,
  refreshKey = 0,
}: CompanyWeeklyMatrixProps = {}) {
  const [internalWeeks, setInternalWeeks] = useState<4 | 8 | 12>(controlledWeeks ?? 4);
  const [internalCompany, setInternalCompany] = useState<string>(controlledCompany ?? "ALL");
  const selectedWeeksOption = controlledWeeks ?? internalWeeks;
  const activeCompany = controlledCompany ?? internalCompany;
  const activeEstate = controlledEstate ?? "ALL";

  const [weeks, setWeeks] = useState<WeekInfo[]>([]);
  const [companies, setCompanies] = useState<CompanyMatrixItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSelectWeeks = (w: 4 | 8 | 12) => {
    setInternalWeeks(w);
    onWeeksChange?.(w);
  };

  const fetchMatrixData = useCallback(async (numWeeks: 4 | 8 | 12, silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    setError(null);
    try {
      const res = await fetch(`/api/rainfall/company-weekly?weeks=${numWeeks}&_t=${Date.now()}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setWeeks(data.weeks || []);
      setCompanies(data.companies || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Matriks mingguan belum bisa dimuat (${msg}). Coba lagi sebentar lagi.`);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchMatrixData(selectedWeeksOption);
  }, [fetchMatrixData, selectedWeeksOption]);

  useEffect(() => {
    if (refreshKey > 0) {
      fetchMatrixData(selectedWeeksOption, true);
    }
  }, [refreshKey, fetchMatrixData, selectedWeeksOption]);

  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (activeCompany !== "ALL" && c.companyCode !== activeCompany) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.companyCode.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q)
      );
    });
  }, [companies, activeCompany, searchQuery]);

  // Heatmap background color harmonized with BMKG intensity bands using crisp black text contrast
  const getCellBgColor = (avgMm: number, totalMm: number) => {
    if (totalMm <= 0) return "bg-white hover:bg-[#F4F0EA]";
    if (avgMm < 20) return "bg-[#86EFAC] hover:bg-[#6EE7B7]";
    if (avgMm < 50) return "bg-[#FEF08A] hover:bg-[#FFE600]";
    if (avgMm < 100) return "bg-[#FED7AA] hover:bg-[#FDBA74]";
    if (avgMm < 150) return "bg-[#FFD1D1] hover:bg-[#FCA5A5]";
    return "bg-[#E9D5FF] hover:bg-[#D8B4FE]";
  };

  const handleExportExcel = async () => {
    await exportCompanyWeeklyExcel({ weeks, companies: filteredCompanies });
  };

  const handleCopyTable = async () => {
    const { html, tsv } = buildCompanyWeeklyClipboardData({
      weeks,
      companies: filteredCompanies,
    });
    return await copyTableToClipboard(html, tsv);
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="rounded-xl bg-[#FFFDF5] p-5 border-[3px] border-black shadow-[6px_6px_0px_0px_#000] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block bg-[#00E599] border border-black text-black text-[10px] font-black uppercase px-2 py-0.5 rounded">
              Matriks mingguan
            </span>
            <span className="text-xs font-bold text-slate-600">
              Perusahaan &times; Kalender GIS
            </span>
          </div>
          <h2 className="text-xl font-black uppercase text-black tracking-tight mt-1">
            Matriks curah hujan mingguan perusahaan
          </h2>
          <p className="text-xs font-bold text-slate-600 mt-0.5">
            Kolom diurutkan dari minggu terlama ke <strong>Minggu ini</strong> di paling kanan.
          </p>
          {(activeCompany !== "ALL" || activeEstate !== "ALL") && (
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {activeCompany !== "ALL" && (
                <button
                  type="button"
                  onClick={() => {
                    setInternalCompany("ALL");
                    onCompanyChange?.("ALL");
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-black bg-[#93C5FD] px-2 py-0.5 text-[11px] font-black uppercase text-black hover:bg-[#FFD1D1] transition"
                  title="Hapus filter perusahaan"
                >
                  <span>Perusahaan: {activeCompany}</span>
                  <span aria-hidden="true">&times;</span>
                </button>
              )}
              {activeEstate !== "ALL" && (
                <span className="inline-flex items-center rounded border border-black bg-[#F4F0EA] px-2 py-0.5 text-[11px] font-bold text-black">
                  Estate aktif ({activeEstate}) berlaku di tab Stasiun dan Harian
                </span>
              )}
            </div>
          )}
        </div>

        {/* Range Selector & Search */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Week Range Buttons (Last 4, 8, 12 weeks) */}
          <div className="flex items-center rounded-xl border-2 border-black bg-white p-1 shadow-[3px_3px_0px_0px_#000]">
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

          {/* Search Box */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600" />
            <input
              type="text"
              aria-label="Cari kode atau nama perusahaan"
              placeholder="Cari kode atau nama perusahaan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-48 sm:w-56 rounded-xl border-2 border-black bg-white pl-9 pr-3 py-2 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385] transition"
            />
          </div>

          {/* Export & Copy Buttons */}
          <ExportCopyButtons
            onExportExcel={handleExportExcel}
            onCopyTable={handleCopyTable}
            disabled={isLoading || filteredCompanies.length === 0}
          />

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => fetchMatrixData(selectedWeeksOption)}
            disabled={isLoading}
            className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-black bg-white px-3.5 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FFE600] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:opacity-50"
            title="Segarkan matriks"
          >
            <RefreshCw className={`h-4 w-4 stroke-[2.5] ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`} />
            Segarkan
          </button>
        </div>
      </div>

      {error && (
        <InlineAlert
          variant="error"
          message={error}
          action={{
            label: "Coba lagi",
            onClick: () => fetchMatrixData(selectedWeeksOption),
          }}
        />
      )}

      {/* Matrix Table Box */}
      {!error && (
      <div className="rounded-xl bg-[#FFFDF5] border-[3px] border-black shadow-[6px_6px_0px_0px_#000] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-[3px] border-black bg-[#FFE600] text-black font-black uppercase text-xs">
                {/* Fixed Left Header for Company */}
                <th className="py-4 px-4 w-60 min-w-[240px] sticky left-0 z-20 bg-[#FFE600] border-r-2 border-black shadow-[2px_0px_0px_0px_#000]">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    <span>Perusahaan</span>
                  </div>
                </th>

                {/* Week Columns from Older (left) to This Week (rightmost) */}
                {weeks.map((wk) => (
                  <th
                    key={wk.gisWeekId}
                    className={`py-3.5 px-4 min-w-[170px] border-r-2 border-black text-center ${
                      wk.isThisWeek ? "bg-[#00E599]" : "bg-[#FFE600]"
                    }`}
                  >
                    <div className="flex flex-col items-center gap-1">
                      {wk.isThisWeek && (
                        <span className="inline-block bg-[#FFE600] border border-black px-2 py-0.5 rounded text-[11px] font-black uppercase shadow-[1px_1px_0px_0px_#000] mb-0.5">
                          Minggu ini
                        </span>
                      )}
                      <span className="font-black text-xs text-black">
                        {wk.formattedName}
                      </span>
                      <span className="text-[10px] font-bold text-black/75">
                        {wk.startDate} &sim; {wk.endDate}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y-2 divide-black text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={weeks.length + 1}
                    className="py-16 text-center text-slate-600 font-black uppercase"
                  >
                    <div className="inline-flex items-center gap-2">
                      <RefreshCw className="h-5 w-5 animate-spin motion-reduce:animate-none text-black" />
                      Memuat matriks mingguan perusahaan...
                    </div>
                  </td>
                </tr>
              ) : filteredCompanies.length === 0 ? (
                <tr>
                  <td
                    colSpan={weeks.length + 1}
                    className="py-12 text-center text-slate-600 font-bold"
                  >
                    Belum ada data perusahaan yang cocok dengan pencarian. Coba kata kunci lain.
                  </td>
                </tr>
              ) : (
                filteredCompanies.map((comp, idx) => (
                  <tr
                    key={comp.companyId}
                    className="hover:bg-slate-50 transition duration-150"
                  >
                    {/* Sticky Left Column: Company Info */}
                    <td className="py-3.5 px-4 sticky left-0 z-10 bg-white border-r-2 border-black shadow-[2px_0px_0px_0px_#000]">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono font-black text-black bg-[#FFE600] border border-black px-2 py-0.5 rounded text-xs shadow-[1.5px_1.5px_0px_0px_#000]">
                            {comp.companyCode}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-slate-700 bg-slate-100 border border-black px-1.5 py-0.5 rounded">
                            <Radio className="h-3 w-3" />
                            {comp.stationCount} Stn
                          </span>
                        </div>
                        <div className="font-bold text-[11px] text-slate-800 truncate" title={comp.companyName}>
                          {comp.companyName}
                        </div>
                      </div>
                    </td>

                    {/* Weekly Value Cells */}
                    {weeks.map((wk) => {
                      const stat = comp.weeklyStats[wk.gisWeekId] || {
                        totalMm: 0,
                        rainyDays: 0,
                        avgMm: 0,
                      };

                      const cellBg = getCellBgColor(stat.avgMm, stat.totalMm);

                      return (
                        <td
                          key={wk.gisWeekId}
                          className={`py-3 px-3.5 border-r-2 border-black text-center transition ${cellBg} ${
                            wk.isThisWeek ? "ring-2 ring-inset ring-black/10" : ""
                          }`}
                        >
                          <div className="flex flex-col items-center justify-center gap-1">
                            {/* Total Rainfall */}
                            <div className="flex items-center gap-1 font-black text-sm text-black">
                              <Droplets className="h-3.5 w-3.5 text-black shrink-0" />
                              <span>{decimalFormatter.format(stat.totalMm)}</span>
                              <span className="text-[10px] font-bold text-black">mm</span>
                            </div>

                            {/* Average per Station */}
                            <div className="text-[11px] font-bold text-black bg-white/90 border border-black/40 rounded px-1.5 py-0.5 w-full text-center">
                              &Oslash; <span className="font-black text-black">{avgFormatter.format(stat.avgMm)}</span> mm/stn
                            </div>

                            {/* Rainy Days Badge */}
                            <div className="pt-0.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black text-[10px] font-black uppercase ${
                                  stat.rainyDays > 0
                                    ? "bg-[#FFE600] text-black"
                                    : "bg-white text-black"
                                }`}
                              >
                                <CloudRain className="h-3 w-3 shrink-0" />
                                {stat.rainyDays} HH
                              </span>
                            </div>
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

        {/* Legend / Info Footer */}
        <div className="p-4 border-t-2 border-black bg-[#F4F0EA] flex flex-wrap items-center justify-between gap-3 text-[11px] font-bold text-black">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-black uppercase text-black">Rata-rata per stasiun (BMKG):</span>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-black bg-white"></span>
              <span>0 mm</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-black bg-[#86EFAC]"></span>
              <span>Di bawah 20 mm (ringan)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-black bg-[#FEF08A]"></span>
              <span>20 sampai 50 mm (sedang)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-black bg-[#FED7AA]"></span>
              <span>50 sampai 100 mm (lebat)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-black bg-[#FFD1D1]"></span>
              <span>100 sampai 150 mm (sangat lebat)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-black bg-[#E9D5FF]"></span>
              <span>Di atas 150 mm (ekstrem)</span>
            </div>
          </div>

          <div className="text-[10px] text-slate-700 font-bold">
            HH = hari hujan (hujan di atas 0 mm dalam minggu itu) &bull; &Oslash; = rata-rata total mm per jumlah stasiun
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
