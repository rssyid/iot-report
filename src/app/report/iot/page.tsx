"use client";

import React, { useState, useEffect, useMemo, useRef, useId } from "react";
import {
  FileText,
  Save,
  Plus,
  Trash2,
  Download,
  RefreshCw,
  Sliders,
  SlidersHorizontal,
  Radio,
  CloudRain,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Layers,
  Info,
  Building2,
  Eye,
  EyeOff,
  Columns,
} from "lucide-react";
import ExcelJS from "exceljs";
import { PageHeader } from "@/components/ui/PageHeader";
import { PanelCard } from "@/components/ui/PanelCard";
import { NeoModal } from "@/components/ui/NeoModal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InlineAlert } from "@/components/ui/InlineAlert";

interface WeekColumn {
  id: number;
  month: number;
  year: number;
  week: number;
  startDate: string;
  endDate: string;
  weekName: string;
  formattedName: string;
  tuesdayDate: string;
}

interface BlockWeeklyData {
  weekId: number;
  weekNum: number;
  month: number;
  year: number;
  weekLabel: string;
  monthName: string;
  ch: number | null;
  tmat: number | null;
}

interface SelisihMingguan {
  diffVal: number | null;
  diffSymbol: string;
  diffLabel: string;
  category: "cepat" | "lambat" | "normal" | "nodata";
}

interface ReportBlockItem {
  id: string;
  no: number;
  companyCode: string;
  displayOrder: number;
  wilayah: number;
  estate: string;
  block: string;
  statusTanam: string;
  idl: string;
  tglSurvey: string | null;
  rainStationId: string | null;
  tmatDeviceId: string | null;
  pic: string;
  rekomendasi: string;
  targetPlan: string;
  progressLastWeek: string;
  progressThisWeek: string;
  weeklyData: BlockWeeklyData[];
  selisihMingguan: SelisihMingguan;
}

// Color classification for TMAT (Gambar 3)
function getTmatColor(val: number | null): { bg: string; text: string; label: string } {
  if (val === null || isNaN(val)) {
    return { bg: "#94A3B8", text: "#000000", label: "no data" };
  }
  if (val < 0) {
    return { bg: "#000000", text: "#FFFFFF", label: "Banjir (<0)" };
  }
  if (val >= 0 && val <= 40) {
    return { bg: "#2563EB", text: "#FFFFFF", label: "Tergenang (0-40)" };
  }
  if (val > 40 && val <= 45) {
    return { bg: "#06B6D4", text: "#000000", label: "A Tergenang (41-45)" };
  }
  if (val > 45 && val <= 60) {
    return { bg: "#4D7C0F", text: "#FFFFFF", label: "Normal (46-60)" };
  }
  if (val > 60 && val <= 65) {
    return { bg: "#FFE600", text: "#000000", label: "A Kering (61-65)" };
  }
  // val > 65
  return { bg: "#DC2626", text: "#FFFFFF", label: "Kering (>65)" };
}

// Color classification for Selisih Mingguan (Gambar 2)
function getDiffColor(category: string): { bg: string; text: string } {
  if (category === "cepat") {
    // Merah: Terlalu Cepat
    return { bg: "#DC2626", text: "#FFFFFF" };
  }
  if (category === "lambat") {
    // Kuning: Terlalu Lambat
    return { bg: "#FFE600", text: "#000000" };
  }
  if (category === "normal") {
    // Hijau: Normal
    return { bg: "#22C55E", text: "#000000" };
  }
  return { bg: "#CBD5E1", text: "#334155" };
}

export default function ReportIotPage() {
  const [companyCode, setCompanyCode] = useState("PT.THIP");
  const [weeksCount, setWeeksCount] = useState<number>(4);
  const [companies, setCompanies] = useState<Array<{ code: string; name: string }>>([]);
  const [weeks, setWeeks] = useState<WeekColumn[]>([]);
  const [blocks, setBlocks] = useState<ReportBlockItem[]>([]);
  const [availableStations, setAvailableStations] = useState<Array<{ id: string; stationId: string; estate: string; location: string | null }>>([]);
  const [availableDevices, setAvailableDevices] = useState<Array<{ id: string; deviceId: string; deviceName: string; estate: string; block: string }>>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const addFormId = useId();
  const editFormId = useId();
  const [pendingAction, setPendingAction] = useState<
    | { type: "company"; value: string }
    | { type: "weeks"; value: number }
    | { type: "refresh" }
    | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; blockName: string } | null>(null);
  const [isDeletingBlock, setIsDeletingBlock] = useState(false);

  // Column Visibility States for Screenshot & Custom View (WIL, STATUS TANAM, IDL)
  const [showWil, setShowWil] = useState(true);
  const [showStatusTanam, setShowStatusTanam] = useState(true);
  const [showIdl, setShowIdl] = useState(true);

  // Modal Add Block
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newWilayah, setNewWilayah] = useState(1);
  const [newEstate, setNewEstate] = useState("");
  const [newBlock, setNewBlock] = useState("");
  const [newStatusTanam, setNewStatusTanam] = useState("Muda");
  const [newIdl, setNewIdl] = useState("Sudah");
  const [newTglSurvey, setNewTglSurvey] = useState("");
  const [newRainStationId, setNewRainStationId] = useState("");
  const [newTmatDeviceId, setNewTmatDeviceId] = useState("");
  const [newPic, setNewPic] = useState("");
  const [newRekomendasi, setNewRekomendasi] = useState("");
  const [newTargetPlan, setNewTargetPlan] = useState("");
  const [newProgressLast, setNewProgressLast] = useState("0");
  const [newProgressThis, setNewProgressThis] = useState("0");

  // Modal Edit Block & Sensors
  const [editingBlock, setEditingBlock] = useState<ReportBlockItem | null>(null);
  const [editWilayah, setEditWilayah] = useState(1);
  const [editEstate, setEditEstate] = useState("");
  const [editBlock, setEditBlock] = useState("");
  const [editStatusTanam, setEditStatusTanam] = useState("Muda");
  const [editIdl, setEditIdl] = useState("Sudah");
  const [editTglSurvey, setEditTglSurvey] = useState("");
  const [editRainStationId, setEditRainStationId] = useState("");
  const [editTmatDeviceId, setEditTmatDeviceId] = useState("");
  const [editPic, setEditPic] = useState("");
  const [isUpdatingBlock, setIsUpdatingBlock] = useState(false);

  // Group stations and devices by estate
  const groupedStations = useMemo(() => {
    const groups: Record<string, Array<{ id: string; stationId: string; estate: string; location: string | null }>> = {};
    for (const s of availableStations) {
      const est = s.estate || "Lainnya";
      if (!groups[est]) groups[est] = [];
      groups[est].push(s);
    }
    return groups;
  }, [availableStations]);

  const groupedDevices = useMemo(() => {
    const groups: Record<string, Array<{ id: string; deviceId: string; deviceName: string; estate: string; block: string }>> = {};
    for (const d of availableDevices) {
      const est = d.estate || "Lainnya";
      if (!groups[est]) groups[est] = [];
      groups[est].push(d);
    }
    return groups;
  }, [availableDevices]);

  const handleOpenEditModal = (b: ReportBlockItem) => {
    setModalError(null);
    setEditingBlock(b);
    setEditWilayah(b.wilayah);
    setEditEstate(b.estate);
    setEditBlock(b.block);
    setEditStatusTanam(b.statusTanam);
    setEditIdl(b.idl);
    setEditTglSurvey(b.tglSurvey ? b.tglSurvey.split("T")[0] : "");
    setEditRainStationId(b.rainStationId || "");
    setEditTmatDeviceId(b.tmatDeviceId || "");
    setEditPic(b.pic || "");
  };

  const handleSaveEditBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBlock) return;
    setIsUpdatingBlock(true);
    setModalError(null);

    const targetId = editingBlock.id;
    const currentBlock = blocks.find((b) => b.id === targetId) ?? editingBlock;

    try {
      const res = await fetch("/api/report/iot", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blocks: [
            {
              id: targetId,
              wilayah: editWilayah,
              estate: editEstate,
              block: editBlock,
              statusTanam: editStatusTanam,
              idl: editIdl,
              tglSurvey: editTglSurvey || null,
              rainStationId: editRainStationId || null,
              tmatDeviceId: editTmatDeviceId || null,
              pic: editPic,
              rekomendasi: currentBlock.rekomendasi,
              targetPlan: currentBlock.targetPlan,
              progressLastWeek: currentBlock.progressLastWeek,
              progressThisWeek: currentBlock.progressThisWeek,
            },
          ],
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Pengaturan blok belum bisa disimpan. Coba lagi.");

      const refreshRes = await fetch(
        `/api/report/iot?companyCode=${companyCode}&weeksCount=${weeksCount}&_t=${Date.now()}`
      );
      const refreshJson = await refreshRes.json();
      if (!refreshRes.ok) {
        throw new Error(refreshJson.error || "Data blok yang baru diubah belum bisa dimuat ulang. Coba segarkan halaman.");
      }

      if (refreshJson.weeks) setWeeks(refreshJson.weeks);
      if (Array.isArray(refreshJson.blocks)) {
        const updatedBlock = (refreshJson.blocks as ReportBlockItem[]).find(
          (b) => b.id === targetId
        );
        if (updatedBlock) {
          setBlocks((prev) =>
            prev.map((b) => (b.id === targetId ? updatedBlock : b))
          );
        }
      }
      if (refreshJson.availableStations) setAvailableStations(refreshJson.availableStations);
      if (refreshJson.availableDevices) setAvailableDevices(refreshJson.availableDevices);

      setEditingBlock(null);
      setSaveSuccessMsg(`Pengaturan blok ${editEstate} ${editBlock} sudah diperbarui. Nilai mingguan sudah dihitung ulang.`);
      setTimeout(() => setSaveSuccessMsg(null), 4000);
    } catch (err: any) {
      setModalError(err?.message || "Pengaturan blok belum bisa disimpan. Coba lagi.");
    } finally {
      setIsUpdatingBlock(false);
    }
  };

  // Fetch report data
  const loadReportData = async () => {
    setIsLoading(true);
    setSaveSuccessMsg(null);
    setFetchError(null);
    try {
      const url = `/api/report/iot?companyCode=${companyCode}&weeksCount=${weeksCount}&_t=${Date.now()}`;
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Data laporan belum bisa dimuat. Coba lagi sebentar lagi.");

      if (json.weeks) setWeeks(json.weeks);
      if (json.blocks) setBlocks(json.blocks);
      if (json.companies) setCompanies(json.companies);
      if (json.availableStations) setAvailableStations(json.availableStations);
      if (json.availableDevices) setAvailableDevices(json.availableDevices);
      setHasUnsavedChanges(false);
    } catch (err: any) {
      setFetchError(err?.message || "Data laporan belum bisa dimuat. Periksa koneksi, lalu coba lagi.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReportData();
  }, [companyCode, weeksCount]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const executePendingAction = (
    action: { type: "company"; value: string } | { type: "weeks"; value: number } | { type: "refresh" }
  ) => {
    if (action.type === "company") {
      setCompanyCode(action.value);
    } else if (action.type === "weeks") {
      setWeeksCount(action.value);
    } else {
      void loadReportData();
    }
  };

  const handleRefreshClick = () => {
    if (hasUnsavedChanges) {
      setPendingAction({ type: "refresh" });
      return;
    }
    void loadReportData();
  };

  const handleCompanyChange = (nextCode: string) => {
    if (nextCode === companyCode) return;
    if (hasUnsavedChanges) {
      setPendingAction({ type: "company", value: nextCode });
      return;
    }
    setCompanyCode(nextCode);
  };

  const handleWeeksCountChange = (num: number) => {
    if (num === weeksCount) return;
    if (hasUnsavedChanges) {
      setPendingAction({ type: "weeks", value: num });
      return;
    }
    setWeeksCount(num);
  };

  // Handle inline changes in table
  const handleBlockFieldChange = (blockId: string, field: keyof ReportBlockItem, value: any) => {
    let finalVal = value;
    if (field === "progressLastWeek" || field === "progressThisWeek") {
      if (String(value).trim() === "100") finalVal = "Done";
    }

    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, [field]: finalVal } : b))
    );
    setHasUnsavedChanges(true);
  };

  // Save inline changes to database
  const handleSaveChanges = async (): Promise<boolean> => {
    setIsSaving(true);
    setSaveSuccessMsg(null);
    setActionError(null);

    try {
      const res = await fetch("/api/report/iot", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blocks: blocks.map((b) => ({
            id: b.id,
            wilayah: b.wilayah,
            estate: b.estate,
            block: b.block,
            statusTanam: b.statusTanam,
            idl: b.idl,
            tglSurvey: b.tglSurvey,
            rainStationId: b.rainStationId,
            tmatDeviceId: b.tmatDeviceId,
            pic: b.pic,
            rekomendasi: b.rekomendasi,
            targetPlan: b.targetPlan,
            progressLastWeek: b.progressLastWeek,
            progressThisWeek: b.progressThisWeek,
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Perubahan laporan belum bisa disimpan. Coba lagi.");

      setHasUnsavedChanges(false);
      setSaveSuccessMsg("Perubahan laporan sudah disimpan.");
      setTimeout(() => setSaveSuccessMsg(null), 3000);
      return true;
    } catch (err: any) {
      setActionError(err?.message || "Perubahan laporan belum bisa disimpan. Coba lagi.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveRef = useRef(handleSaveChanges);
  handleSaveRef.current = handleSaveChanges;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (hasUnsavedChanges && !isSaving) {
          void handleSaveRef.current();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasUnsavedChanges, isSaving]);

  // Add Block
  const handleAddBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setModalError(null);

    try {
      const res = await fetch("/api/report/iot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyCode,
          wilayah: newWilayah,
          estate: newEstate,
          block: newBlock,
          statusTanam: newStatusTanam,
          idl: newIdl,
          tglSurvey: newTglSurvey || null,
          rainStationId: newRainStationId || null,
          tmatDeviceId: newTmatDeviceId || null,
          pic: newPic,
          rekomendasi: newRekomendasi,
          targetPlan: newTargetPlan,
          progressLastWeek: newProgressLast === "100" ? "Done" : newProgressLast,
          progressThisWeek: newProgressThis === "100" ? "Done" : newProgressThis,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Blok baru belum bisa ditambahkan. Coba lagi.");

      const refreshRes = await fetch(
        `/api/report/iot?companyCode=${companyCode}&weeksCount=${weeksCount}&_t=${Date.now()}`
      );
      const refreshJson = await refreshRes.json();
      if (!refreshRes.ok) {
        throw new Error(refreshJson.error || "Data blok baru belum bisa dimuat. Coba segarkan halaman.");
      }

      if (refreshJson.weeks) setWeeks(refreshJson.weeks);
      if (Array.isArray(refreshJson.blocks)) {
        const fetchedBlocks = refreshJson.blocks as ReportBlockItem[];
        setBlocks((prev) => {
          const existingIds = new Set(prev.map((b) => b.id));
          const addedBlocks = fetchedBlocks.filter((b) => !existingIds.has(b.id));
          return addedBlocks.length > 0 ? [...prev, ...addedBlocks] : prev;
        });
      }
      if (refreshJson.availableStations) setAvailableStations(refreshJson.availableStations);
      if (refreshJson.availableDevices) setAvailableDevices(refreshJson.availableDevices);

      setIsAddModalOpen(false);
    } catch (err: any) {
      setModalError(err?.message || "Blok baru belum bisa ditambahkan. Coba lagi.");
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Block
  const handleDeleteBlock = (id: string, blockName: string) => {
    setActionError(null);
    setDeleteTarget({ id, blockName });
  };

  const confirmDeleteBlock = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setIsDeletingBlock(true);
    setActionError(null);

    try {
      const res = await fetch(`/api/report/iot?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Blok belum bisa dihapus. Coba lagi.");
      setBlocks((prev) => prev.filter((b) => b.id !== id));
      setDeleteTarget(null);
    } catch (err: any) {
      setActionError(err?.message || "Blok belum bisa dihapus. Coba lagi.");
      setDeleteTarget(null);
    } finally {
      setIsDeletingBlock(false);
    }
  };

  // Group weeks by Month for table header (e.g. Sep: [W1, W2, W3, W4])
  const groupedMonths = useMemo(() => {
    const groups: Array<{ monthName: string; year: number; weeks: WeekColumn[] }> = [];

    weeks.forEach((w) => {
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
      const mName = monthNames[w.month - 1];

      const existing = groups.find((g) => g.monthName === mName && g.year === w.year);
      if (existing) {
        existing.weeks.push(w);
      } else {
        groups.push({
          monthName: mName,
          year: w.year,
          weeks: [w],
        });
      }
    });

    return groups;
  }, [weeks]);

  // Export Excel with complete cell merging and column width formatting
  const handleExportExcel = async () => {
    if (blocks.length === 0) return;
    setIsExporting(true);
    setActionError(null);

    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "IoT Plantation Dashboard";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet(`Laporan IoT ${companyCode}`, {
        views: [{ showGridLines: true }],
      });

      // Build dynamic column definitions based on visibility (showWil, showStatusTanam, showIdl)
      interface ColDef {
        key: string;
        header1: string;
        header2?: string;
        width: number;
        align: "center" | "left" | "right";
        valign?: "top" | "middle";
        wrapText?: boolean;
        isRowSpan?: boolean;
      }

      const colDefs: ColDef[] = [];

      // 1. Initial Fixed Columns
      colDefs.push({ key: "no", header1: "No", width: 6, align: "center", isRowSpan: true });
      if (showWil) {
        colDefs.push({ key: "wil", header1: "Wil", width: 7, align: "center", isRowSpan: true });
      }
      colDefs.push({ key: "estate", header1: "Estate", width: 10, align: "center", isRowSpan: true });
      colDefs.push({ key: "block", header1: "Block", width: 10, align: "center", isRowSpan: true });
      if (showStatusTanam) {
        colDefs.push({ key: "statusTanam", header1: "Status Tanam", width: 14, align: "center", isRowSpan: true });
      }
      if (showIdl) {
        colDefs.push({ key: "idl", header1: "IDL", width: 9, align: "center", isRowSpan: true });
      }
      colDefs.push({ key: "tglSurvey", header1: "Tgl survey", width: 13, align: "center", isRowSpan: true });

      const fixedColCount = colDefs.length;

      // 2. Weekly Columns
      weeks.forEach((w) => {
        colDefs.push({
          key: `w_${w.id}_ch`,
          header1: "",
          header2: `W${w.week} CH`,
          width: 10,
          align: "center",
        });
        colDefs.push({
          key: `w_${w.id}_tmat`,
          header1: "",
          header2: `W${w.week} TMAT`,
          width: 11,
          align: "center",
        });
      });

      // 3. Post-weekly Columns
      colDefs.push({
        key: "selisih",
        header1: "Selisih Mingguan (cm)",
        width: 16,
        align: "center",
        isRowSpan: true,
      });
      colDefs.push({
        key: "pic",
        header1: "PIC",
        width: 18,
        align: "left",
        isRowSpan: true,
      });
      colDefs.push({
        key: "rekomendasi",
        header1: "Rekomendasi",
        width: 36,
        align: "left",
        valign: "top",
        wrapText: true,
        isRowSpan: true,
      });
      colDefs.push({
        key: "targetPlan",
        header1: "Target Plan",
        width: 36,
        align: "left",
        valign: "top",
        wrapText: true,
        isRowSpan: true,
      });
      colDefs.push({
        key: "progressLast",
        header1: "Progress Perbaikan",
        header2: "Last Week",
        width: 11,
        align: "center",
      });
      colDefs.push({
        key: "progressThis",
        header1: "",
        header2: "This Week",
        width: 11,
        align: "center",
      });

      const totalCols = colDefs.length;

      // Title rows
      const rTitle = sheet.addRow([`LAPORAN MONITORING MUKA AIR TANAH (TMAT) & CURAH HUJAN`]);
      rTitle.font = { bold: true, size: 12 };
      rTitle.alignment = { horizontal: "left", vertical: "middle" };

      const rSub = sheet.addRow([`Company: ${companyCode} | Periode: ${weeksCount} Minggu Terakhir`]);
      rSub.font = { bold: true, size: 10, color: { argb: "FF475569" } };
      rSub.alignment = { horizontal: "left", vertical: "middle" };

      sheet.addRow([]);

      // Row 4: Top Level Header and Row 5: Subheader
      const headerRow1Data: string[] = [];
      const headerRow2Data: string[] = [];

      colDefs.forEach((col) => {
        headerRow1Data.push(col.header1);
        headerRow2Data.push(col.header2 || "");
      });

      // Populate Month headers in Header 1
      let currentWeekColIndex = fixedColCount;
      groupedMonths.forEach((gm) => {
        const monthColsSpan = gm.weeks.length * 2;
        headerRow1Data[currentWeekColIndex] = `${gm.monthName} ${gm.year}`;
        currentWeekColIndex += monthColsSpan;
      });

      const r1 = sheet.addRow(headerRow1Data);
      const r2 = sheet.addRow(headerRow2Data);

      r1.height = 24;
      r2.height = 22;

      // Merge Cells for Headers (Row 4 & Row 5)
      colDefs.forEach((col, idx) => {
        const colNum = idx + 1;
        if (col.isRowSpan) {
          sheet.mergeCells(4, colNum, 5, colNum);
        }
      });

      let mColStart = fixedColCount + 1;
      groupedMonths.forEach((gm) => {
        const span = gm.weeks.length * 2;
        const mColEnd = mColStart + span - 1;
        if (mColEnd > mColStart) {
          sheet.mergeCells(4, mColStart, 4, mColEnd);
        }
        mColStart += span;
      });

      const progressColStart = totalCols - 1;
      const progressColEnd = totalCols;
      sheet.mergeCells(4, progressColStart, 4, progressColEnd);

      // Styling headers (Dark Red #990000 matching web)
      [r1, r2].forEach((row) => {
        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF990000" }, // Marun #990000
          };
          cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
          cell.border = {
            top: { style: "thin", color: { argb: "FF000000" } },
            left: { style: "thin", color: { argb: "FF000000" } },
            bottom: { style: "thin", color: { argb: "FF000000" } },
            right: { style: "thin", color: { argb: "FF000000" } },
          };
        });
      });

      // Add Data Rows (Row 6 onwards)
      blocks.forEach((b, idx) => {
        const rowData: any[] = [];

        rowData.push(idx + 1);
        if (showWil) rowData.push(b.wilayah);
        rowData.push(b.estate);
        rowData.push(b.block);
        if (showStatusTanam) rowData.push(b.statusTanam);
        if (showIdl) rowData.push(b.idl);
        rowData.push(b.tglSurvey ? b.tglSurvey.split("T")[0] : "-");

        // Weekly values
        b.weeklyData.forEach((w) => {
          rowData.push(w.ch !== null ? w.ch : "-");
          rowData.push(w.tmat !== null ? w.tmat : "no data");
        });

        rowData.push(b.selisihMingguan.diffLabel);
        rowData.push(b.pic || "-");
        rowData.push(b.rekomendasi || "-");
        rowData.push(b.targetPlan || "-");
        rowData.push(b.progressLastWeek);
        rowData.push(b.progressThisWeek);

        const dataRow = sheet.addRow(rowData);
        dataRow.height = 26;

        dataRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const colDef = colDefs[colNumber - 1];
          cell.font = { size: 9 };
          cell.border = {
            top: { style: "thin", color: { argb: "FFD1D5DB" } },
            left: { style: "thin", color: { argb: "FFD1D5DB" } },
            bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
            right: { style: "thin", color: { argb: "FFD1D5DB" } },
          };

          cell.alignment = {
            horizontal: colDef ? colDef.align : "center",
            vertical: colDef && colDef.valign ? colDef.valign : "middle",
            wrapText: colDef ? !!colDef.wrapText : false,
          };

          // Weekly TMAT cell coloring
          if (colNumber > fixedColCount && colNumber <= fixedColCount + weeks.length * 2) {
            const weekOffset = colNumber - fixedColCount - 1;
            if (weekOffset % 2 === 1) {
              const weekIdx = Math.floor(weekOffset / 2);
              const tVal = b.weeklyData[weekIdx]?.tmat;
              const col = getTmatColor(tVal);
              cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF" + col.bg.replace("#", "") },
              };
              cell.font = {
                color: { argb: col.text === "#FFFFFF" ? "FFFFFFFF" : "FF000000" },
                bold: true,
                size: 9,
              };
            }
          }

          // Selisih Mingguan color
          const selisihColNum = fixedColCount + weeks.length * 2 + 1;
          if (colNumber === selisihColNum) {
            const diffCol = getDiffColor(b.selisihMingguan.category);
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FF" + diffCol.bg.replace("#", "") },
            };
            cell.font = {
              color: { argb: diffCol.text === "#FFFFFF" ? "FFFFFFFF" : "FF000000" },
              bold: true,
              size: 9,
            };
          }
        });
      });

      // Apply Column Widths
      colDefs.forEach((col, idx) => {
        sheet.getColumn(idx + 1).width = col.width;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Laporan_IoT_${companyCode}_${weeksCount}Minggu.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export error:", err);
      setActionError("Gagal mengunduh Excel");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen max-w-[100vw] overflow-x-clip">
      <PageHeader
        title="Laporan IoT"
        subtitle="Pantau tinggi muka air tanah dan curah hujan tiap blok setiap minggu, lalu catat kemajuan perbaikannya."
        icon={<FileText className="h-5 w-5" />}
        iconBg="#FBCFE8"
        actions={
          <>
            <button
              type="button"
              onClick={handleRefreshClick}
              disabled={isLoading}
              className="px-3 py-2 border-2 border-black rounded-xl bg-white hover:bg-[#FFE600] font-black text-xs text-black shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none flex items-center gap-1.5 disabled:opacity-50 transition"
              title="Muat ulang data dari database"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting || blocks.length === 0}
              className="px-3.5 py-2 border-2 border-black rounded-xl bg-[#00E599] hover:bg-emerald-300 text-black font-black text-xs uppercase shadow-[2.5px_2.5px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none flex items-center gap-1.5 disabled:opacity-50 transition"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Unduh Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setIsAddModalOpen(true);
              }}
              className="px-4 py-2 border-2 border-black rounded-xl bg-white hover:bg-[#FFE600] text-black font-black text-xs uppercase shadow-[2.5px_2.5px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none flex items-center gap-1.5 transition"
            >
              <Plus className="h-4 w-4 stroke-[3]" />
              <span>Tambah blok pantauan</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSaveChanges()}
              disabled={isSaving || !hasUnsavedChanges}
              className={`px-5 py-2 border-2 rounded-xl font-black text-xs uppercase flex items-center gap-1.5 transition ${
                hasUnsavedChanges
                  ? "border-black bg-[#FFE600] text-black hover:bg-yellow-300 shadow-[3px_3px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none"
                  : "bg-slate-100 text-slate-700 border-black/60 shadow-none cursor-not-allowed"
              }`}
            >
              <Save className="h-4 w-4 stroke-[2.5]" />
              <span>{isSaving ? "Menyimpan..." : "Simpan perubahan"}</span>
            </button>
          </>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Save Success Alert */}
        {saveSuccessMsg && (
          <div className="max-w-7xl mx-auto">
            <InlineAlert
              variant="success"
              message={saveSuccessMsg}
              onDismiss={() => setSaveSuccessMsg(null)}
            />
          </div>
        )}

        {/* Fetch Error Alert */}
        {fetchError && (
          <div className="max-w-7xl mx-auto">
            <InlineAlert
              variant="error"
              title="Data laporan belum bisa dimuat"
              message={fetchError}
              action={{ label: "Coba lagi", onClick: () => void loadReportData() }}
              onDismiss={() => setFetchError(null)}
            />
          </div>
        )}

        {/* Action Error Banner */}
        {actionError && (
          <div className="max-w-7xl mx-auto">
            <InlineAlert
              variant="error"
              message={actionError}
              onDismiss={() => setActionError(null)}
            />
          </div>
        )}

        {/* Filter & Control Bar */}
        <PanelCard noPadding className="max-w-7xl mx-auto">
          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            {/* Company Selector */}
            <div className="flex items-center gap-3">
              <label htmlFor="report-company-select" className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-slate-700" />
                Perusahaan:
              </label>
              <select
                id="report-company-select"
                aria-label="Pilih perusahaan"
                value={companyCode}
                onChange={(e) => handleCompanyChange(e.target.value)}
                className="bg-white border-2 border-black rounded-xl px-3.5 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] focus:bg-[#FFF385]"
              >
                {companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Weeks Count Toggle */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase text-slate-700 mr-1 flex items-center gap-1">
                <Sliders className="h-3.5 w-3.5" />
                Rentang mingguan:
              </span>
              {[4, 8, 12].map((num) => (
                <button
                  type="button"
                  key={num}
                  onClick={() => handleWeeksCountChange(num)}
                  className={`px-3 py-1.5 rounded-lg border-2 border-black text-xs font-black uppercase transition ${
                    weeksCount === num
                      ? "bg-[#FFE600] text-black shadow-[2px_2px_0px_0px_#000]"
                      : "bg-white text-black hover:bg-[#F4F0EA] shadow-[1px_1px_0px_0px_#000]"
                  }`}
                >
                  {num} minggu
                </button>
              ))}
            </div>

            {/* Column Visibility Selector (Hide / Show WIL, STATUS TANAM, IDL) */}
            <div className="flex items-center gap-1.5 flex-wrap bg-[#F4F0EA] border-2 border-black rounded-xl p-1.5 px-3 shadow-[2px_2px_0px_0px_#000]">
              <span className="text-[11px] font-black uppercase text-slate-700 flex items-center gap-1 mr-1">
                <Columns className="h-3.5 w-3.5 text-black" />
                Kolom:
              </span>
              <button
                type="button"
                aria-pressed={showWil}
                onClick={() => setShowWil((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border-2 text-[11px] font-black uppercase transition flex items-center gap-1 ${
                  showWil
                    ? "bg-[#00E599] text-black border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                    : "bg-slate-100 text-slate-700 border-black/60 line-through shadow-none"
                }`}
                title={showWil ? "Sembunyikan kolom WIL" : "Tampilkan kolom WIL"}
              >
                {showWil ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-slate-700" />}
                WIL
              </button>

              <button
                type="button"
                aria-pressed={showStatusTanam}
                onClick={() => setShowStatusTanam((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border-2 text-[11px] font-black uppercase transition flex items-center gap-1 ${
                  showStatusTanam
                    ? "bg-[#00E599] text-black border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                    : "bg-slate-100 text-slate-700 border-black/60 line-through shadow-none"
                }`}
                title={showStatusTanam ? "Sembunyikan kolom STATUS TANAM" : "Tampilkan kolom STATUS TANAM"}
              >
                {showStatusTanam ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-slate-700" />}
                STATUS TANAM
              </button>

              <button
                type="button"
                aria-pressed={showIdl}
                onClick={() => setShowIdl((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border-2 text-[11px] font-black uppercase transition flex items-center gap-1 ${
                  showIdl
                    ? "bg-[#00E599] text-black border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                    : "bg-slate-100 text-slate-700 border-black/60 line-through shadow-none"
                }`}
                title={showIdl ? "Sembunyikan kolom IDL" : "Tampilkan kolom IDL"}
              >
                {showIdl ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-slate-700" />}
                IDL
              </button>
            </div>

            {/* Unsaved status badge */}
            <div aria-live="polite">
              {hasUnsavedChanges ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-black bg-[#FFF385] text-black text-[11px] font-black">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Perubahan belum disimpan
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-black bg-[#86EFAC] text-black text-[11px] font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Semua perubahan tersimpan
                </span>
              )}
            </div>
          </div>
        </PanelCard>

        {/* Legends Cards (Gambar 2 & Gambar 3) */}
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Legend 1: Range Warna TMAT (Gambar 3) */}
          <PanelCard noPadding>
            <div className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-tight text-black flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-black" />
                  Warna status TMAT (kedalaman air tanah):
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded border border-black bg-[#000000] text-white font-mono">
                  Banjir (&lt;0)
                </span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#2563EB] text-white font-mono">
                  Tergenang (0-40)
                </span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#06B6D4] text-black font-mono">
                  A Tergenang (41-45)
                </span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#4D7C0F] text-white font-mono">
                  Normal (46-60)
                </span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#FFE600] text-black font-mono">
                  A Kering (61-65)
                </span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#DC2626] text-white font-mono">
                  Kering (&gt;65)
                </span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#94A3B8] text-black font-mono">
                  no data
                </span>
              </div>
            </div>
          </PanelCard>

          {/* Legend 2: Kriteria Penurunan / Selisih Mingguan (Gambar 2) */}
          <PanelCard noPadding>
            <div className="p-4 space-y-2">
              <span className="text-xs font-black uppercase tracking-tight text-black flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 text-black" />
                Aturan warna selisih mingguan (minggu ini dan lalu):
              </span>
              <div className="grid grid-cols-3 gap-2 text-[10px] font-bold">
                <div className="p-1.5 rounded border border-black bg-[#DC2626] text-white text-center">
                  <span className="block font-black">Terlalu cepat (merah)</span>
                  <span>TMAT di atas 45 cm dan turun di atas 7 cm</span>
                </div>
                <div className="p-1.5 rounded border border-black bg-[#FFE600] text-black text-center">
                  <span className="block font-black">Terlalu lambat (kuning)</span>
                  <span>TMAT hingga 45 cm dan turun 1 sampai 7 cm</span>
                </div>
                <div className="p-1.5 rounded border border-black bg-[#22C55E] text-black text-center">
                  <span className="block font-black">Normal (hijau)</span>
                  <span>Perubahan seimbang</span>
                </div>
              </div>
            </div>
          </PanelCard>
        </div>

        {/* Main Report Table (Gambar 1 style) */}
        <PanelCard noPadding className="w-full">
          <div className="overflow-x-auto max-h-[750px]">
            <table className="w-full text-left text-xs border-collapse border-spacing-0">
              {/* Table Header with 2 Levels (Field Survey Ledger) */}
              <thead className="sticky top-0 z-30 bg-[#CBD5E1] text-black font-black text-[11px] uppercase tracking-tight select-none">
                {/* Level 1 Header */}
                <tr className="border-b border-black">
                  <th rowSpan={2} className="py-2.5 px-2 text-center border-r border-black bg-[#CBD5E1] w-10">
                    No
                  </th>
                  {showWil && (
                    <th rowSpan={2} className="py-2.5 px-2 text-center border-r border-black bg-[#CBD5E1] w-12">
                      Wil
                    </th>
                  )}
                  <th rowSpan={2} className="sticky left-0 z-30 bg-[#F4F0EA] min-w-[72px] w-[72px] py-2.5 px-2 text-center border-r border-black">
                    Estate
                  </th>
                  <th rowSpan={2} className="sticky left-[72px] z-30 bg-[#F4F0EA] min-w-[116px] py-2.5 px-3 text-center border-r-[3px] border-black">
                    Block
                  </th>
                  {showStatusTanam && (
                    <th
                      rowSpan={2}
                      className="py-2.5 px-2.5 text-center border-r border-black bg-[#CBD5E1] w-20 cursor-help"
                      title="TM = Tanaman Menghasilkan, TBM = Tanaman Belum Menghasilkan"
                    >
                      Status Tanam
                    </th>
                  )}
                  {showIdl && (
                    <th
                      rowSpan={2}
                      className="py-2.5 px-2 text-center border-r border-black bg-[#CBD5E1] w-14 cursor-help"
                      title="Izin Definitif Lahan"
                    >
                      IDL
                    </th>
                  )}
                  <th rowSpan={2} className="py-2.5 px-3 text-center border-r border-black bg-[#FEF08A] w-24">
                    Tgl survey
                  </th>

                  {/* Grouped Month Headers */}
                  {groupedMonths.map((gm, i) => (
                    <th
                      key={i}
                      colSpan={gm.weeks.length * 2}
                      className="py-1.5 px-2 text-center border-r border-black bg-[#CBD5E1]"
                    >
                      {gm.monthName} {gm.year}
                    </th>
                  ))}

                  <th rowSpan={2} className="py-2.5 px-3 text-center border-r border-black w-24 bg-[#CBD5E1]">
                    Selisih Mingguan (cm)
                  </th>

                  <th rowSpan={2} className="py-2.5 px-3 text-center border-r border-black bg-[#CBD5E1] w-28">
                    PIC
                  </th>
                  <th rowSpan={2} className="py-2.5 px-4 text-center border-r border-black bg-[#CBD5E1] min-w-[200px]">
                    Rekomendasi
                  </th>
                  <th rowSpan={2} className="py-2.5 px-4 text-center border-r border-black bg-[#CBD5E1] min-w-[200px]">
                    Target Plan
                  </th>
                  <th colSpan={2} className="py-1.5 px-3 text-center border-r border-black bg-[#CBD5E1]">
                    Progress Perbaikan
                  </th>
                  <th rowSpan={2} className="py-2.5 px-2 text-center bg-[#CBD5E1] w-24">
                    Aksi
                  </th>
                </tr>

                {/* Level 2 Header: Weeks & Subheaders */}
                <tr className="border-b border-black">
                  {weeks.map((w) => (
                    <React.Fragment key={w.id}>
                      <th className="py-1.5 px-2 text-center border-r border-black font-mono text-[10px] w-12 bg-[#FEF08A] text-black">
                        W{w.week} <br />
                        <span className="text-[11px] font-black text-black">CH</span>
                      </th>
                      <th
                        className="py-1.5 px-2 text-center border-r border-black font-mono text-[10px] w-14 bg-[#FEF08A] text-black cursor-help"
                        title="Tinggi Muka Air Tanah dalam cm, sampel Selasa 07:00 WIB"
                      >
                        W{w.week} <br />
                        <span className="text-[11px] font-black text-black">TMAT</span>
                      </th>
                    </React.Fragment>
                  ))}

                  <th className="py-1.5 px-2 text-center border-r border-black text-[10px] w-16 bg-[#F4F0EA] text-black">
                    Last Week
                  </th>
                  <th className="py-1.5 px-2 text-center border-r border-black text-[10px] w-16 bg-[#F4F0EA] text-black">
                    This Week
                  </th>
                </tr>
              </thead>

              {/* Table Body */}
              <tbody className="divide-y divide-black/20 font-bold text-slate-900">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={12 + (showWil ? 1 : 0) + (showStatusTanam ? 1 : 0) + (showIdl ? 1 : 0) + weeks.length * 2}
                      className="py-16 text-center text-slate-700"
                    >
                      <RefreshCw className="h-7 w-7 animate-spin motion-reduce:animate-none mx-auto mb-2 text-black" />
                      <span className="text-xs font-black">Menghitung dan memuat data telemetri laporan...</span>
                    </td>
                  </tr>
                ) : blocks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12 + (showWil ? 1 : 0) + (showStatusTanam ? 1 : 0) + (showIdl ? 1 : 0) + weeks.length * 2}
                      className="py-16 text-center text-slate-700"
                    >
                      Belum ada blok pantauan untuk {companyCode}. Klik tombol <strong>&quot;Tambah Blok Pantauan&quot;</strong> di atas.
                    </td>
                  </tr>
                ) : (
                  blocks.map((b) => {
                    const selColor = getDiffColor(b.selisihMingguan.category);

                    return (
                      <tr key={b.id} className="hover:bg-amber-50/30 transition">
                        {/* No */}
                        <td className="py-2.5 px-2 text-center border-r border-slate-200 text-slate-700 text-[11px]">
                          {b.no}
                        </td>

                        {/* Wilayah */}
                        {showWil && (
                          <td className="py-2.5 px-2 text-center border-r border-slate-200">
                            <input
                              type="number"
                              aria-label={`Wilayah ${b.estate} ${b.block}`}
                              value={b.wilayah}
                              onChange={(e) => handleBlockFieldChange(b.id, "wilayah", Number(e.target.value))}
                              className="w-8 text-center bg-transparent rounded px-1 border-b border-transparent hover:border-black focus:border-black focus:bg-[#FFF385]"
                            />
                          </td>
                        )}

                        {/* Estate */}
                        <td className="sticky left-0 z-20 bg-[#FFFDF5] min-w-[72px] w-[72px] py-2.5 px-2 text-center border-r border-slate-200 font-mono font-black text-blue-900">
                          {b.estate}
                        </td>

                        {/* Block */}
                        <td className="sticky left-[72px] z-20 bg-[#FFFDF5] min-w-[116px] py-2.5 px-3 text-center border-r-[3px] border-black font-mono font-black text-black">
                          <div className="mx-auto flex flex-col items-center gap-1">
                            <span className="font-mono font-black">{b.block}</span>
                            <span className="text-[11px] font-sans font-black flex items-center gap-1">
                              <span
                                className={`px-1.5 py-0.5 rounded border border-black leading-none ${
                                  b.rainStationId
                                    ? "bg-[#BAE6FD] text-black"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                                title={b.rainStationId ? "Stasiun Curah Hujan terhubung" : "Belum ada stasiun CH"}
                              >
                                CH
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded border border-black leading-none ${
                                  b.tmatDeviceId
                                    ? "bg-[#86EFAC] text-black"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                                title={b.tmatDeviceId ? "Sensor TMAT terhubung" : "Belum ada sensor TMAT"}
                              >
                                TMAT
                              </span>
                            </span>
                          </div>
                        </td>

                        {/* Status Tanam */}
                        {showStatusTanam && (
                          <td className="py-2.5 px-2 border-r border-slate-200 text-center">
                            <select
                              aria-label={`Status Tanam ${b.estate} ${b.block}`}
                              value={b.statusTanam}
                              onChange={(e) => handleBlockFieldChange(b.id, "statusTanam", e.target.value)}
                              className="bg-transparent rounded text-[11px] font-bold text-center border-b border-transparent hover:border-black focus:bg-[#FFF385] cursor-pointer"
                            >
                              <option value="Muda">Muda</option>
                              <option value="Rehab">Rehab</option>
                              <option value="TM">TM</option>
                              <option value="TBM">TBM</option>
                              <option value="Tua">Tua</option>
                            </select>
                          </td>
                        )}

                        {/* IDL */}
                        {showIdl && (
                          <td className="py-2.5 px-2 border-r border-slate-200 text-center">
                            <select
                              aria-label={`IDL ${b.estate} ${b.block}`}
                              value={b.idl}
                              onChange={(e) => handleBlockFieldChange(b.id, "idl", e.target.value)}
                              className={`bg-transparent rounded text-[11px] font-black text-center border-b border-transparent hover:border-black focus:bg-[#FFF385] cursor-pointer ${
                                b.idl === "Sudah" ? "text-emerald-800" : "text-amber-800"
                              }`}
                            >
                              <option value="Sudah">Sudah</option>
                              <option value="Belum">Belum</option>
                            </select>
                          </td>
                        )}

                        {/* Tgl Survey */}
                        <td className="py-2.5 px-2 border-r border-black text-center font-mono text-[11px] text-slate-700">
                          <input
                            type="date"
                            aria-label={`Tanggal survey ${b.estate} ${b.block}`}
                            value={b.tglSurvey ? b.tglSurvey.split("T")[0] : ""}
                            onChange={(e) => handleBlockFieldChange(b.id, "tglSurvey", e.target.value)}
                            className="w-24 text-[10px] font-mono text-center bg-transparent rounded border-b border-transparent hover:border-black focus:bg-[#FFF385]"
                          />
                        </td>

                        {/* Dynamic Weekly CH and TMAT columns */}
                        {b.weeklyData.map((w, wIdx) => {
                          const tColor = getTmatColor(w.tmat);
                          return (
                            <React.Fragment key={wIdx}>
                              {/* CH (Rainfall) */}
                              <td className="py-2.5 px-2 text-center border-r border-slate-200 font-mono text-[11px] bg-slate-50/50">
                                {w.ch !== null ? w.ch : "-"}
                              </td>

                              {/* TMAT (Colored according to Gambar 3) */}
                              <td
                                className="py-2.5 px-2 text-center border-r border-slate-300 font-mono text-[11px] font-black transition-colors"
                                style={{
                                  backgroundColor: tColor.bg,
                                  color: tColor.text,
                                }}
                                title={`TMAT: ${w.tmat !== null ? `${w.tmat} cm` : "no data"} (${tColor.label})`}
                              >
                                {w.tmat !== null ? w.tmat : "no data"}
                              </td>
                            </React.Fragment>
                          );
                        })}

                        {/* Selisih Mingguan (Gambar 2 color & arrow) */}
                        <td
                          className="py-2.5 px-3 text-center border-r border-black font-black font-mono text-[11px]"
                          style={{
                            backgroundColor: selColor.bg,
                            color: selColor.text,
                          }}
                          title={`Selisih: ${b.selisihMingguan.diffLabel} (${b.selisihMingguan.category})`}
                        >
                          {b.selisihMingguan.diffLabel}
                        </td>

                        {/* PIC (Inline Edit) */}
                        <td className="py-2.5 px-3 border-r border-slate-200">
                          <input
                            type="text"
                            aria-label={`PIC ${b.estate} ${b.block}`}
                            value={b.pic}
                            onChange={(e) => handleBlockFieldChange(b.id, "pic", e.target.value)}
                            placeholder="Nama PIC..."
                            className="w-full text-xs font-bold bg-transparent rounded px-1 border-b border-transparent hover:border-black focus:border-black focus:bg-[#FFF385]"
                          />
                        </td>

                        {/* Rekomendasi (Inline Edit Multi-line) */}
                        <td className="py-2 px-3 border-r border-slate-200 align-top">
                          <textarea
                            rows={2}
                            aria-label={`Rekomendasi ${b.estate} ${b.block}`}
                            value={b.rekomendasi}
                            onChange={(e) => handleBlockFieldChange(b.id, "rekomendasi", e.target.value)}
                            placeholder="1. Tindakan..."
                            className="w-full text-[11px] font-bold bg-transparent border border-transparent hover:border-slate-300 focus:border-black focus:bg-[#FFF385] rounded p-1 resize-y"
                          />
                        </td>

                        {/* Target Plan (Inline Edit Multi-line) */}
                        <td className="py-2 px-3 border-r border-slate-200 align-top">
                          <textarea
                            rows={2}
                            aria-label={`Target Plan ${b.estate} ${b.block}`}
                            value={b.targetPlan}
                            onChange={(e) => handleBlockFieldChange(b.id, "targetPlan", e.target.value)}
                            placeholder="1. Target..."
                            className="w-full text-[11px] font-bold bg-transparent border border-transparent hover:border-slate-300 focus:border-black focus:bg-[#FFF385] rounded p-1 resize-y"
                          />
                        </td>

                        {/* Progress Last Week */}
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center">
                          <input
                            type="text"
                            aria-label={`Progress minggu lalu ${b.estate} ${b.block}`}
                            value={b.progressLastWeek}
                            onChange={(e) => handleBlockFieldChange(b.id, "progressLastWeek", e.target.value)}
                            placeholder="0-100% (100 = Done)"
                            title="0-100% (100 = Done)"
                            className="w-24 text-center text-xs font-black bg-transparent rounded border-b border-transparent hover:border-black focus:bg-[#FFF385] placeholder:text-[10px] placeholder:font-normal placeholder:text-slate-500"
                          />
                        </td>

                        {/* Progress This Week */}
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center">
                          <input
                            type="text"
                            aria-label={`Progress minggu ini ${b.estate} ${b.block}`}
                            value={b.progressThisWeek}
                            onChange={(e) => handleBlockFieldChange(b.id, "progressThisWeek", e.target.value)}
                            placeholder="0-100% (100 = Done)"
                            title="0-100% (100 = Done)"
                            className="w-24 text-center text-xs font-black bg-transparent rounded border-b border-transparent hover:border-black focus:bg-[#FFF385] placeholder:text-[10px] placeholder:font-normal placeholder:text-slate-500"
                          />
                        </td>

                        {/* Actions: Edit & Delete */}
                        <td className="py-2.5 px-2 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(b)}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] text-black shadow-[2px_2px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
                              title="Edit Blok, Stasiun CH & Sensor TMAT"
                              aria-label={`Edit blok ${b.estate} ${b.block}`}
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBlock(b.id, `${b.estate} - ${b.block}`)}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border-2 border-black bg-white hover:bg-[#FFD1D1] text-black shadow-[2px_2px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
                              title="Hapus baris blok ini"
                              aria-label={`Hapus blok ${b.estate} ${b.block}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer info */}
          <div className="p-3 bg-[#F4F0EA] border-t border-black flex flex-wrap items-center justify-between text-xs font-bold text-slate-700">
            <span>Menampilkan {blocks.length} blok pantauan ({companyCode})</span>
            <span className="text-[11px] text-slate-600">
              Nilai TMAT dibaca setiap Selasa pukul 07.00 WIB atau jam terdekat. Nilai CH adalah total curah hujan mingguan (mm).
            </span>
          </div>
        </PanelCard>
      </div>

      {/* Modal Add Block */}
      <NeoModal
        isOpen={isAddModalOpen}
        onClose={() => {
          if (!isSaving) {
            setModalError(null);
            setIsAddModalOpen(false);
          }
        }}
        title={`Tambah blok pantauan baru (${companyCode})`}
        icon={<Plus className="h-5 w-5" />}
        headerBg="#86EFAC"
        maxWidth="xl"
        disableClose={isSaving}
      >
        <form onSubmit={handleAddBlockSubmit} className="space-y-4">
          {modalError && (
            <InlineAlert
              variant="error"
              message={modalError}
              onDismiss={() => setModalError(null)}
            />
          )}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor={`${addFormId}-wilayah`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                Wilayah *
              </label>
              <input
                id={`${addFormId}-wilayah`}
                type="number"
                required
                value={newWilayah}
                onChange={(e) => setNewWilayah(Number(e.target.value))}
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
              />
            </div>
            <div>
              <label htmlFor={`${addFormId}-estate`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                Estate *
              </label>
              <input
                id={`${addFormId}-estate`}
                type="text"
                required
                placeholder="MER / KEP"
                value={newEstate}
                onChange={(e) => setNewEstate(e.target.value.toUpperCase())}
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold uppercase focus:bg-[#FFF385]"
              />
            </div>
            <div>
              <label htmlFor={`${addFormId}-block`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                Blok *
              </label>
              <input
                id={`${addFormId}-block`}
                type="text"
                required
                placeholder="7103"
                value={newBlock}
                onChange={(e) => setNewBlock(e.target.value.toUpperCase())}
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold uppercase focus:bg-[#FFF385]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor={`${addFormId}-status-tanam`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                Status tanam
              </label>
              <select
                id={`${addFormId}-status-tanam`}
                value={newStatusTanam}
                onChange={(e) => setNewStatusTanam(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
              >
                <option value="Muda">Muda</option>
                <option value="Rehab">Rehab</option>
                <option value="TM">TM</option>
                <option value="TBM">TBM</option>
                <option value="Tua">Tua</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${addFormId}-idl`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                IDL
              </label>
              <select
                id={`${addFormId}-idl`}
                value={newIdl}
                onChange={(e) => setNewIdl(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
              >
                <option value="Sudah">Sudah</option>
                <option value="Belum">Belum</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${addFormId}-tgl-survey`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                Tanggal survei
              </label>
              <input
                id={`${addFormId}-tgl-survey`}
                type="date"
                value={newTglSurvey}
                onChange={(e) => setNewTglSurvey(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
              />
            </div>
          </div>

          {/* Station & Device Selection */}
          <div className="p-3 bg-[#F4F0EA] border-2 border-black rounded-xl space-y-3">
            <span className="text-[11px] font-black uppercase text-slate-800 block">
              Hubungkan sensor IoT (curah hujan dan TMAT)
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${addFormId}-rain-station`} className="block text-[10px] font-bold uppercase text-slate-700 mb-1">
                  Stasiun ombrometer (CH)
                </label>
                <select
                  id={`${addFormId}-rain-station`}
                  value={newRainStationId}
                  onChange={(e) => setNewRainStationId(e.target.value)}
                  className="w-full px-2.5 py-1.5 border-2 border-black rounded-lg text-xs font-bold bg-white focus:bg-[#FFF385]"
                >
                  <option value="">-- Tanpa stasiun curah hujan --</option>
                  {Object.entries(groupedStations).map(([estateName, sList]) => (
                    <optgroup key={estateName} label={`Estate atau wilayah: ${estateName}`}>
                      {sList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.stationId} {s.location ? `(${s.location})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor={`${addFormId}-tmat-device`} className="block text-[10px] font-bold uppercase text-slate-700 mb-1">
                  Sensor piezometer (TMAT)
                </label>
                <select
                  id={`${addFormId}-tmat-device`}
                  value={newTmatDeviceId}
                  onChange={(e) => setNewTmatDeviceId(e.target.value)}
                  className="w-full px-2.5 py-1.5 border-2 border-black rounded-lg text-xs font-bold bg-white focus:bg-[#FFF385]"
                >
                  <option value="">-- Tanpa sensor TMAT --</option>
                  {Object.entries(groupedDevices).map(([estateName, dList]) => (
                    <optgroup key={estateName} label={`Estate: ${estateName}`}>
                      {dList.map((d) => (
                        <option key={d.id} value={d.id}>
                          ID: {d.deviceId} | {d.estate}-{d.block} ({d.deviceName})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${addFormId}-pic`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                PIC *
              </label>
              <input
                id={`${addFormId}-pic`}
                type="text"
                required
                value={newPic}
                onChange={(e) => setNewPic(e.target.value)}
                placeholder="Nama PIC"
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor={`${addFormId}-last-week`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  Minggu lalu
                </label>
                <input
                  id={`${addFormId}-last-week`}
                  type="text"
                  value={newProgressLast}
                  onChange={(e) => setNewProgressLast(e.target.value)}
                  placeholder="0 sampai 100% (100 = selesai)"
                  className="w-full px-2 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold text-center focus:bg-[#FFF385]"
                />
              </div>
              <div>
                <label htmlFor={`${addFormId}-this-week`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  Minggu ini
                </label>
                <input
                  id={`${addFormId}-this-week`}
                  type="text"
                  value={newProgressThis}
                  onChange={(e) => setNewProgressThis(e.target.value)}
                  placeholder="0 sampai 100% (100 = selesai)"
                  className="w-full px-2 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold text-center focus:bg-[#FFF385]"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor={`${addFormId}-rekomendasi`} className="block text-xs font-black uppercase text-slate-700 mb-1">
              Rekomendasi
            </label>
            <textarea
              id={`${addFormId}-rekomendasi`}
              rows={2}
              value={newRekomendasi}
              onChange={(e) => setNewRekomendasi(e.target.value)}
              placeholder="1. Tundung Weir&#10;2. Reverse pumping"
              className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
            />
          </div>

          <div>
            <label htmlFor={`${addFormId}-target-plan`} className="block text-xs font-black uppercase text-slate-700 mb-1">
              Rencana target
            </label>
            <textarea
              id={`${addFormId}-target-plan`}
              rows={2}
              value={newTargetPlan}
              onChange={(e) => setNewTargetPlan(e.target.value)}
              placeholder="1. Selesai W1 Feb 26&#10;2. Dalam pengerjaan"
              className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/20">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setModalError(null);
                setIsAddModalOpen(false);
              }}
              className="px-4 py-2 border-2 border-black rounded-xl bg-white hover:bg-[#FFE600] font-bold text-xs text-black disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 border-2 border-black rounded-xl bg-[#00E599] text-black font-black text-xs uppercase shadow-[2px_2px_0px_0px_#000] hover:bg-emerald-300 disabled:opacity-50"
            >
              {isSaving ? "Menyimpan..." : "Tambahkan blok"}
            </button>
          </div>
        </form>
      </NeoModal>

      {/* Modal Edit Block & Sensors */}
      <NeoModal
        isOpen={Boolean(editingBlock)}
        onClose={() => {
          if (!isUpdatingBlock) {
            setModalError(null);
            setEditingBlock(null);
          }
        }}
        title={
          editingBlock
            ? `Ubah pengaturan blok dan sensor IoT (${editingBlock.estate} ${editingBlock.block} | Wilayah ${editingBlock.wilayah})`
            : "Ubah pengaturan blok dan sensor IoT"
        }
        icon={<SlidersHorizontal className="h-5 w-5" />}
        headerBg="#FFE600"
        maxWidth="2xl"
        disableClose={isUpdatingBlock}
      >
        {editingBlock && (
          <form onSubmit={handleSaveEditBlock} className="space-y-4">
            {modalError && (
              <InlineAlert
                variant="error"
                message={modalError}
                onDismiss={() => setModalError(null)}
              />
            )}
            {/* Recalculation notice */}
            <div className="p-3 bg-[#FFF385]/70 border-2 border-black rounded-xl text-xs font-bold text-black flex items-start gap-2.5">
              <Info className="h-4 w-4 text-black shrink-0 mt-0.5" />
              <span>
                Kalau kamu mengganti stasiun curah hujan atau sensor TMAT, semua nilai mingguan (W1 sampai {weeks.length > 0 ? `W${weeks[weeks.length - 1].week}` : "akhir"}) pada baris ini akan dihitung ulang.
              </span>
            </div>

            {/* Basic Block Info */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor={`${editFormId}-wilayah`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  Wilayah *
                </label>
                <input
                  id={`${editFormId}-wilayah`}
                  type="number"
                  required
                  min={1}
                  max={9}
                  value={editWilayah}
                  onChange={(e) => setEditWilayah(Number(e.target.value))}
                  className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
                />
              </div>
              <div>
                <label htmlFor={`${editFormId}-estate`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  Estate *
                </label>
                <input
                  id={`${editFormId}-estate`}
                  type="text"
                  required
                  value={editEstate}
                  onChange={(e) => setEditEstate(e.target.value)}
                  placeholder="misalnya MERANTI"
                  className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold uppercase focus:bg-[#FFF385]"
                />
              </div>
              <div>
                <label htmlFor={`${editFormId}-block`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  Blok *
                </label>
                <input
                  id={`${editFormId}-block`}
                  type="text"
                  required
                  value={editBlock}
                  onChange={(e) => setEditBlock(e.target.value)}
                  placeholder="misalnya 7103"
                  className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold uppercase focus:bg-[#FFF385]"
                />
              </div>
            </div>

            {/* Status Tanam, IDL, Survey */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor={`${editFormId}-status-tanam`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  Status tanam
                </label>
                <select
                  id={`${editFormId}-status-tanam`}
                  value={editStatusTanam}
                  onChange={(e) => setEditStatusTanam(e.target.value)}
                  className="w-full px-3 py-1.5 border-2 border-black rounded-xl text-xs font-bold bg-white focus:bg-[#FFF385]"
                >
                  <option value="Muda">Muda</option>
                  <option value="Rehab">Rehab</option>
                  <option value="TM">TM</option>
                  <option value="TBM">TBM</option>
                  <option value="Tua">Tua</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${editFormId}-idl`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  IDL
                </label>
                <select
                  id={`${editFormId}-idl`}
                  value={editIdl}
                  onChange={(e) => setEditIdl(e.target.value)}
                  className="w-full px-3 py-1.5 border-2 border-black rounded-xl text-xs font-bold bg-white focus:bg-[#FFF385]"
                >
                  <option value="Sudah">Sudah</option>
                  <option value="Belum">Belum</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${editFormId}-tgl-survey`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                  Tanggal survei
                </label>
                <input
                  id={`${editFormId}-tgl-survey`}
                  type="date"
                  value={editTglSurvey}
                  onChange={(e) => setEditTglSurvey(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
                />
              </div>
            </div>

            {/* Station & Device Selection (Grouped by Estate) */}
            <div className="p-3.5 bg-[#F4F0EA] border-2 border-black rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-slate-800 flex items-center gap-1.5">
                  <Radio className="h-4 w-4 text-blue-700" />
                  Hubungkan stasiun dan sensor IoT
                </span>
                <span className="text-[10px] font-bold text-slate-700">
                  Dikelompokkan per estate
                </span>
              </div>

              <div className="space-y-3">
                {/* Curah Hujan Station */}
                <div>
                  <label htmlFor={`${editFormId}-rain-station`} className="block text-[11px] font-black uppercase text-slate-700 mb-1 flex items-center gap-1.5">
                    <CloudRain className="h-3.5 w-3.5 text-sky-700" />
                    Stasiun ombrometer (curah hujan mingguan):
                  </label>
                  <select
                    id={`${editFormId}-rain-station`}
                    value={editRainStationId}
                    onChange={(e) => setEditRainStationId(e.target.value)}
                    className="w-full px-3 py-2 border-2 border-black rounded-xl text-xs font-bold bg-white focus:bg-[#FFF385]"
                  >
                    <option value="">-- Tanpa stasiun curah hujan --</option>
                    {Object.entries(groupedStations).map(([estateName, sList]) => (
                      <optgroup key={estateName} label={`Estate atau wilayah: ${estateName}`}>
                        {sList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.stationId} {s.location ? `(${s.location})` : ""}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-[10px] font-semibold text-slate-600 mt-1">
                    Data CH mingguan dijumlahkan otomatis (mm) dari stasiun ini.
                  </p>
                </div>

                {/* TMAT Sensor Device */}
                <div>
                  <label htmlFor={`${editFormId}-tmat-device`} className="block text-[11px] font-black uppercase text-slate-700 mb-1 flex items-center gap-1.5">
                    <Radio className="h-3.5 w-3.5 text-emerald-700" />
                    Sensor piezometer (TMAT tiap Selasa 07.00 WIB):
                  </label>
                  <select
                    id={`${editFormId}-tmat-device`}
                    value={editTmatDeviceId}
                    onChange={(e) => setEditTmatDeviceId(e.target.value)}
                    className="w-full px-3 py-2 border-2 border-black rounded-xl text-xs font-bold bg-white focus:bg-[#FFF385]"
                  >
                    <option value="">-- Tanpa sensor TMAT --</option>
                    {Object.entries(groupedDevices).map(([estateName, dList]) => (
                      <optgroup key={estateName} label={`Estate: ${estateName}`}>
                        {dList.map((d) => (
                          <option key={d.id} value={d.id}>
                            ID: {d.deviceId} | {d.estate}-{d.block} ({d.deviceName})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-[10px] font-semibold text-slate-600 mt-1">
                    Data TMAT diambil dari sensor ini setiap Selasa pukul 07.00 WIB atau jam terdekat, lalu selisih mingguannya dihitung otomatis.
                  </p>
                </div>
              </div>
            </div>

            {/* PIC */}
            <div>
              <label htmlFor={`${editFormId}-pic`} className="block text-xs font-black uppercase text-slate-700 mb-1">
                PIC *
              </label>
              <input
                id={`${editFormId}-pic`}
                type="text"
                required
                value={editPic}
                onChange={(e) => setEditPic(e.target.value)}
                placeholder="Nama PIC"
                className="w-full px-3 py-1.5 bg-white border-2 border-black rounded-xl text-xs font-bold focus:bg-[#FFF385]"
              />
            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/20">
              <button
                type="button"
                disabled={isUpdatingBlock}
                onClick={() => {
                  setModalError(null);
                  setEditingBlock(null);
                }}
                className="px-4 py-2 border-2 border-black rounded-xl bg-white hover:bg-[#FFE600] font-bold text-xs text-black disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isUpdatingBlock}
                className="px-5 py-2 border-2 border-black rounded-xl bg-[#00E599] text-black font-black text-xs uppercase shadow-[2px_2px_0px_0px_#000] hover:bg-emerald-300 disabled:opacity-50 flex items-center gap-1.5"
              >
                {isUpdatingBlock ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                    Menghitung ulang...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    Simpan dan hitung ulang
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </NeoModal>

      {/* Modal Unsaved Changes Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        title="Perubahan belum disimpan"
        message="Kamu mengubah tabel tetapi belum menyimpannya. Simpan perubahan dulu, atau buang perubahan?"
        cancelLabel="Batal"
        secondaryAction={{
          label: "Buang perubahan",
          variant: "danger",
          onClick: () => {
            if (!pendingAction) return;
            const action = pendingAction;
            setHasUnsavedChanges(false);
            setPendingAction(null);
            executePendingAction(action);
          },
        }}
        confirmLabel={isSaving ? "Menyimpan..." : "Simpan dulu"}
        confirmVariant="primary"
        isLoading={isSaving}
        onConfirm={async () => {
          if (!pendingAction) return;
          const action = pendingAction;
          const saved = await handleSaveChanges();
          setPendingAction(null);
          if (saved) {
            executePendingAction(action);
          }
        }}
      />

      {/* Modal Delete Block Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus blok pantauan"
        message={
          deleteTarget ? (
            <>
              Hapus blok <span className="font-black">{deleteTarget.blockName}</span> dari laporan{" "}
              <span className="font-black">{companyCode}</span>? Baris ini akan hilang dari laporan dan tidak bisa dikembalikan.
            </>
          ) : (
            ""
          )
        }
        cancelLabel="Batal"
        confirmLabel={isDeletingBlock ? "Menghapus..." : "Hapus blok"}
        confirmVariant="danger"
        isLoading={isDeletingBlock}
        onConfirm={confirmDeleteBlock}
      />
    </div>
  );
}
