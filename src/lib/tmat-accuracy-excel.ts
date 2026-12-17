import ExcelJS from "exceljs";
import { downloadExcelWorkbook } from "./export-utils";
import {
  CoverageRecap,
  ManualDetailRow,
  RainDetailRow,
  StationSummary,
  toWibShiftedDate,
} from "./tmat-accuracy-engine";

export interface TmatAccuracyExcelInput {
  meta: {
    coverage: string;
    periodeId: string;
    generatedAt: string;
  };
  stationSummaries: StationSummary[];
  manualDetails: ManualDetailRow[];
  rainDetails: RainDetailRow[];
  coverageRecaps: CoverageRecap[];
}

function toExcelWibDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const w = toWibShiftedDate(dt);
  return new Date(
    Date.UTC(
      w.getUTCFullYear(),
      w.getUTCMonth(),
      w.getUTCDate(),
      w.getUTCHours(),
      w.getUTCMinutes(),
      w.getUTCSeconds()
    )
  );
}

function styleAccuracySheet(
  ws: ExcelJS.Worksheet,
  headers: string[],
  rows: Array<Array<string | number | Date | null | undefined>>,
  statusColIdx?: number
) {
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
  };

  const headerRow = ws.addRow(headers);
  headerRow.height = 28;
  for (let colIdx = 1; colIdx <= headers.length; colIdx++) {
    const cell = headerRow.getCell(colIdx);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A5F" },
    };
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = thinBorder;
  }

  for (const rowVals of rows) {
    const row = ws.addRow(rowVals.map((v) => (v === undefined ? null : v)));
    for (let colIdx = 1; colIdx <= headers.length; colIdx++) {
      const cell = row.getCell(colIdx);
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF111827" } };
      cell.border = thinBorder;

      const val = cell.value;
      if (val instanceof Date) {
        cell.numFmt = "yyyy-mm-dd hh.mm";
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (typeof val === "number") {
        cell.alignment = { horizontal: "right", vertical: "middle" };
      } else {
        cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      }

      if (statusColIdx && colIdx === statusColIdx && typeof val === "string") {
        const vLow = val.toLowerCase();
        if (
          vLow.includes("tidak merespon") ||
          vLow.includes("perlu kalibrasi") ||
          vLow.includes("anomali") ||
          vLow.includes("melebihi")
        ) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFEE2E2" },
          };
          cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF991B1B" } };
        } else if (
          vLow.includes("kosong") ||
          vLow.includes("belum") ||
          vLow.includes("kurang") ||
          vLow.includes("tidak lengkap") ||
          vLow.includes("terlalu jauh") ||
          vLow.includes("tidak ada data")
        ) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFEF3C7" },
          };
          cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF92400E" } };
        } else if (
          vLow.includes("lolos") ||
          vLow.includes("normal") ||
          vLow.includes("akurat") ||
          vLow.includes("merespon")
        ) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFDCFCE7" },
          };
          cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF166534" } };
        }
      }
    }
  }

  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(rows.length + 1, 1), column: headers.length },
  };

  for (let colIdx = 1; colIdx <= headers.length; colIdx++) {
    let maxLen = String(headers[colIdx - 1]).length;
    const limit = Math.min(rows.length, 200);
    for (let rIdx = 0; rIdx < limit; rIdx++) {
      const v = rows[rIdx][colIdx - 1];
      if (v !== null && v !== undefined) {
        const str =
          v instanceof Date ? "2026-12-16 14.22" : String(v).split("\n")[0] || "";
        maxLen = Math.max(maxLen, Math.min(str.length, 52));
      }
    }
    ws.getColumn(colIdx).width = Math.min(Math.max(maxLen + 4, 12), 54);
  }
}

export async function exportTmatAccuracyExcel(
  data: TmatAccuracyExcelInput,
  fileName: string
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "IoT Portal";
  wb.created = new Date();

  // Sheet 1: Ringkasan stasiun
  const ws1 = wb.addWorksheet("Ringkasan stasiun");
  const h1 = [
    "Coverage",
    "EstCode",
    "Kebun",
    "Piezometer ID",
    "Block",
    "Jenis",
    "ID perangkat",
    "Nama stasiun",
    "Kalibrasi aktif (m)",
    "Kalibrasi terakhir",
    "Jumlah data IoT",
    "Jumlah data manual",
    "Jumlah terpasangkan",
    "Titik melebihi 3 cm",
    "Rata-rata selisih (cm)",
    "Rata-rata bias (cm)",
    "Selisih terbesar (cm)",
    "Selisih terakhir (cm)",
    "Saran kalibrasi (m)",
    "Status kalibrasi",
    "Kejadian hujan",
    "Kejadian dievaluasi",
    "Kejadian merespon",
    "Rasio respon (%)",
    "Status respon hujan",
    "Status keseluruhan",
    "Diagnosis teknis",
  ];
  const r1 = data.stationSummaries.map((s) => [
    s.coverage,
    s.estCode,
    s.kebun,
    s.pieRecordId,
    s.block,
    s.jenis,
    s.deviceId,
    s.namaStation,
    s.kalibrasiAktifM,
    toExcelWibDate(s.tanggalKalibrasiTerakhir),
    s.jumlahDataIoT,
    s.jumlahManual,
    s.jumlahTerpasangkan,
    s.titikMelebihi3cm,
    s.maeCm,
    s.rataBiasCm,
    s.maxSelisihAbsCm,
    s.selisihTerakhirCm,
    s.saranKalibrasiM,
    s.statusKalibrasi,
    s.jumlahEventHujan,
    s.eventDievaluasi,
    s.eventMerespon,
    s.rasioResponHujanPct,
    s.statusHujan,
    s.statusKeseluruhan,
    s.diagnosis,
  ]);
  styleAccuracySheet(ws1, h1, r1, 26);

  // Sheet 2: Detail pengukuran mingguan
  const ws2 = wb.addWorksheet("Detail pengukuran mingguan");
  const h2 = [
    "Coverage",
    "EstCode",
    "Kebun",
    "Piezometer ID",
    "Block",
    "ID perangkat",
    "Waktu manual (WIB)",
    "Manual (cm)",
    "Kondisi",
    "Minggu",
    "Bulan",
    "Waktu IoT terdekat (WIB)",
    "IoT (cm)",
    "Jarak waktu (jam)",
    "Kecocokan waktu",
    "Selisih IoT dibanding manual (cm)",
    "Selisih mutlak (cm)",
    "Kalibrasi saat itu (m)",
    "Saran kalibrasi titik (m)",
    "Setelah kalibrasi terakhir",
    "Status titik",
  ];
  const r2 = data.manualDetails.map((d) => [
    d.coverage,
    d.estCode,
    d.kebun,
    d.pieRecordId,
    d.block,
    d.deviceId,
    toExcelWibDate(d.waktuManual),
    d.manualCm,
    d.kondisi,
    d.week,
    d.month,
    toExcelWibDate(d.waktuIoT),
    d.iotCm,
    d.jarakWaktuJam,
    d.keteranganMatch,
    d.selisihCm,
    d.absSelisihCm,
    d.kalibrasiSaatItuM,
    d.saranKalibrasiM,
    d.pascaKalibrasiTerakhir,
    d.statusTitik,
  ]);
  styleAccuracySheet(ws2, h2, r2, 21);

  // Sheet 3: Evaluasi respon hujan
  const ws3 = wb.addWorksheet("Evaluasi respon hujan");
  const h3 = [
    "Coverage",
    "EstCode",
    "Kebun",
    "Piezometer ID",
    "Kejadian ke",
    "Mulai hujan (WIB)",
    "Selesai hujan (WIB)",
    "Total hujan (mm)",
    "Puncak hujan (mm per jam)",
    "Sumber data hujan",
    "TMAT awal (cm)",
    "TMAT terdangkal 6 jam (cm)",
    "Waktu puncak naik (WIB)",
    "Kenaikan muka air (cm)",
    "Status respon",
  ];
  const r3 = data.rainDetails.map((d) => [
    d.coverage,
    d.estCode,
    d.kebun,
    d.pieRecordId,
    d.eventKe,
    toExcelWibDate(d.mulaiHujan),
    toExcelWibDate(d.selesaiHujan),
    d.totalHujanMm,
    d.puncakHujanMm,
    d.sumberHujan,
    d.baselineTmatCm,
    d.puncakNaikTmatCm,
    toExcelWibDate(d.waktuPuncak),
    d.kenaikanCm,
    d.statusRespon,
  ]);
  styleAccuracySheet(ws3, h3, r3, 15);

  // Sheet 4: Rekap per coverage
  const ws4 = wb.addWorksheet("Rekap per coverage");
  const h4 = [
    "Coverage",
    "Total stasiun",
    "Akurat",
    "Perlu kalibrasi ulang",
    "Anomali respon hujan",
    "Data IoT kosong",
    "Belum ada data manual",
    "Total stasiun anomali",
    "Persentase akurat (%)",
    "Persentase anomali (%)",
  ];
  const r4: Array<Array<string | number>> = data.coverageRecaps.map((c) => [
    c.coverage,
    c.totalStasiun,
    c.akuratLolos,
    c.perluKalibrasi,
    c.anomaliHujan,
    c.dataIoTKosong,
    c.belumAdaManual,
    c.totalStasiunAnomali,
    c.persenAkurat,
    c.persenAnomali,
  ]);
  if (data.coverageRecaps.length > 1) {
    const tot = data.coverageRecaps.reduce((s, c) => s + c.totalStasiun, 0);
    const ak = data.coverageRecaps.reduce((s, c) => s + c.akuratLolos, 0);
    const pk = data.coverageRecaps.reduce((s, c) => s + c.perluKalibrasi, 0);
    const ah = data.coverageRecaps.reduce((s, c) => s + c.anomaliHujan, 0);
    const ti = data.coverageRecaps.reduce((s, c) => s + c.dataIoTKosong, 0);
    const tm = data.coverageRecaps.reduce((s, c) => s + c.belumAdaManual, 0);
    const ta = data.coverageRecaps.reduce((s, c) => s + c.totalStasiunAnomali, 0);
    r4.push([
      "Total",
      tot,
      ak,
      pk,
      ah,
      ti,
      tm,
      ta,
      tot ? Math.round((ak / tot) * 1000) / 10 : 0,
      tot ? Math.round((ta / tot) * 1000) / 10 : 0,
    ]);
  }
  styleAccuracySheet(ws4, h4, r4);

  const metaRow = r4.length + 3;
  ws4.getCell(metaRow, 1).value = "Periode analisis";
  ws4.getCell(metaRow, 1).font = { name: "Calibri", size: 10, bold: true };
  ws4.getCell(metaRow, 2).value = data.meta.periodeId;

  ws4.getCell(metaRow + 1, 1).value = "Dibuat pada";
  ws4.getCell(metaRow + 1, 1).font = { name: "Calibri", size: 10, bold: true };
  ws4.getCell(metaRow + 1, 2).value = data.meta.generatedAt;

  ws4.getCell(metaRow + 2, 1).value = "Batas penilaian";
  ws4.getCell(metaRow + 2, 1).font = { name: "Calibri", size: 10, bold: true };
  ws4.getCell(metaRow + 2, 2).value =
    "Toleransi selisih kalibrasi 3 cm; respon hujan minimal naik 1 cm dalam 6 jam setelah hujan minimal 1 mm";

  await downloadExcelWorkbook(wb, fileName);
}
