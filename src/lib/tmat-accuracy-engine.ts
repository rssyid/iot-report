export const DEFAULT_COVERAGES = [
  "Kalbar A",
  "Kalbar B",
  "Papua",
  "Region 1 Non THIP",
  "Region 1 THIP",
  "Region 2 Non THIP",
  "Region 2 THIP",
] as const;

export const CALIBRATION_THRESHOLD_CM = 3.0;
export const RAIN_MIN_MM = 1.0;
export const WATER_RISE_MIN_CM = 1.0;
export const RAIN_RESPONSE_WINDOW_HOURS = 6;
export const MANUAL_MATCH_WINDOW_HOURS = 3;
export const MANUAL_FALLBACK_WINDOW_HOURS = 6;
export const DEFAULT_DAYS_BACK = 30;
export const CHUNK_DAYS = 7;

export interface TmatDepthZone {
  min: number;
  max: number;
  color: string;
  label: string;
  border?: string;
}

export const TMAT_DEPTH_ZONES: TmatDepthZone[] = [
  { min: Number.NEGATIVE_INFINITY, max: 0, color: "#000000", label: "Banjir (< 0)" },
  { min: 0, max: 40, color: "#4672B3", label: "Tergenang (0 hingga 40)" },
  { min: 40, max: 45, color: "#00CCF5", label: "Agak tergenang (41 hingga 45)" },
  { min: 45, max: 60, color: "#55701F", label: "Normal (46 hingga 60)" },
  { min: 60, max: 65, color: "#FFFD53", label: "Agak kering (61 hingga 65)", border: "#CBD5E1" },
  { min: 65, max: Number.POSITIVE_INFINITY, color: "#FF0000", label: "Kering (> 65)" },
];

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DOTNET_DATE_RE = /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/i;

const BULAN_ID = [
  "",
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const BULAN_SINGKAT_ID = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export interface TmatAccStation {
  pieRecordId: string;
  coverage: string;
  estCode: string;
  estNewCode: string;
  estDesc: string;
  block: string;
  typeUnit: string;
  awlType: string;
  deviceId: string;
  deviceName: string;
  activeCalibrasiM: number | null;
  latestCalibStartAt: string | null;
}

export interface TmatAccCalibEvent {
  pieRecordId: string;
  pzoiotStationId: string;
  deviceId: string;
  startAt: string;
  calibrasiM: number | null;
}

export interface TmatAccIotPoint {
  pieRecordId: string;
  deviceId: string;
  recordAt: string;
  valueFinalCm: number | null;
  calibrasiFinalM: number | null;
}

export interface TmatAccManualPoint {
  sourceId: string;
  pieRecordId: string;
  measuredAt: string;
  ketinggianCm: number | null;
  kondisi: string;
  weekNum: number | null;
  monthName: string | null;
}

export interface TmatAccRainPoint {
  coverage: string;
  estCode: string;
  estNewCode: string;
  stationId: string;
  recordedAt: string;
  rainfallMm: number;
}

export interface ManualDetailRow {
  coverage: string;
  estCode: string;
  kebun: string;
  pieRecordId: string;
  block: string;
  deviceId: string;
  namaStation: string;
  waktuManual: string;
  manualCm: number;
  kondisi: string;
  week: number | null;
  month: string | null;
  waktuIoT: string | null;
  iotCm: number | null;
  jarakWaktuJam: number | null;
  keteranganMatch: string;
  selisihCm: number | null;
  absSelisihCm: number | null;
  kalibrasiSaatItuM: number | null;
  saranKalibrasiM: number | null;
  pascaKalibrasiTerakhir: "Ya" | "Tidak";
  statusTitik: string;
}

export interface RainDetailRow {
  coverage: string;
  estCode: string;
  kebun: string;
  pieRecordId: string;
  eventKe: number;
  mulaiHujan: string;
  selesaiHujan: string;
  totalHujanMm: number;
  puncakHujanMm: number;
  sumberHujan: string;
  baselineTmatCm: number | null;
  puncakNaikTmatCm: number | null;
  waktuPuncak: string | null;
  kenaikanCm: number | null;
  statusRespon: string;
}

export interface StationSummary {
  coverage: string;
  estCode: string;
  estNewCode: string;
  kebun: string;
  pieRecordId: string;
  block: string;
  jenis: string;
  awlType: string;
  deviceId: string;
  namaStation: string;
  kalibrasiAktifM: number | null;
  tanggalKalibrasiTerakhir: string | null;
  jumlahDataIoT: number;
  jumlahManual: number;
  jumlahTerpasangkan: number;
  titikMelebihi3cm: number;
  titikPascaKalMelebihi3cm: number;
  maeCm: number | null;
  rataBiasCm: number | null;
  effectiveMaeCm: number | null;
  effectiveBiasCm: number | null;
  maxSelisihAbsCm: number | null;
  selisihTerakhirCm: number | null;
  saranKalibrasiM: number | null;
  statusKalibrasi: string;
  statusHujan: string;
  jumlahEventHujan: number;
  eventDievaluasi: number;
  eventMerespon: number;
  rasioResponHujanPct: number | null;
  sumberHujan: string;
  statusKeseluruhan: string;
  diagnosis: string;
}

export interface CoverageRecap {
  coverage: string;
  totalStasiun: number;
  akuratLolos: number;
  perluKalibrasi: number;
  anomaliHujan: number;
  dataIoTKosong: number;
  belumAdaManual: number;
  totalStasiunAnomali: number;
  persenAkurat: number;
  persenAnomali: number;
}

export interface WeeklyTrendPoint {
  weekStart: string;
  weekLabel: string;
  matchedPoints: number;
  exceedPoints: number;
  avgAbsErrorCm: number | null;
  avgBiasCm: number | null;
  rainEvaluated: number;
  rainResponded: number;
  rainResponsePct: number | null;
}

export interface TmatAccuracyKpi {
  totalStasiun: number;
  akurat: number;
  perluKalibrasiUlang: number;
  anomaliResponHujan: number;
  totalAnomaliUnik: number;
}

export interface StationBundle {
  station: TmatAccStation;
  summary: StationSummary;
  iotPoints: TmatAccIotPoint[];
  manualPoints: TmatAccManualPoint[];
  calibrationEvents: TmatAccCalibEvent[];
  rainHourly: Array<{ recordedAt: string; rainfallMm: number }>;
  manualDetails: ManualDetailRow[];
  rainDetails: RainDetailRow[];
}

export function safeFloat(val: unknown): number | null {
  if (val === null || val === undefined || typeof val === "boolean") return null;
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === "string") {
    const s = val.trim().replace(",", ".");
    if (!s) return null;
    const f = Number(s);
    return Number.isFinite(f) ? f : null;
  }
  return null;
}

export function roundNum(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((val + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function toWibShiftedDate(date: Date): Date {
  return new Date(date.getTime() + WIB_OFFSET_MS);
}

export function wibDayStartUtc(dateStr: string): Date {
  return new Date(`${dateStr.trim()}T00:00:00+07:00`);
}

export function wibDayEndUtc(dateStr: string): Date {
  return new Date(`${dateStr.trim()}T23:59:59.999+07:00`);
}

export function getWibDateString(date: Date): string {
  const w = toWibShiftedDate(date);
  const y = w.getUTCFullYear();
  const m = String(w.getUTCMonth() + 1).padStart(2, "0");
  const d = String(w.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDefault30DayRangeWib(now: Date = new Date()): {
  startDate: string;
  endDate: string;
} {
  const endDate = getWibDateString(now);
  const startUtc = new Date(wibDayStartUtc(endDate).getTime() - DEFAULT_DAYS_BACK * 86400_000);
  return {
    startDate: getWibDateString(startUtc),
    endDate,
  };
}

export function parseGisDateToUtc(val: unknown): Date | null {
  if (val === null || val === undefined || typeof val === "boolean") return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return null;
    const ms = Math.abs(val) >= 1e11 ? val : val * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === "string") {
    const s = val.trim();
    if (!s) return null;

    const dotnetMatch = DOTNET_DATE_RE.exec(s);
    if (dotnetMatch) {
      const ms = Number(dotnetMatch[1]);
      if (!Number.isFinite(ms)) return null;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    if (/^-?\d{10,16}$/.test(s)) {
      const iv = Number(s);
      if (!Number.isFinite(iv)) return null;
      const ms = Math.abs(iv) >= 1e11 ? iv : iv * 1000;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const d = new Date(`${s}T00:00:00+07:00`);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    const spaceIso = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/.exec(s);
    if (spaceIso) {
      const d = new Date(`${spaceIso[1]}T${spaceIso[2]}+07:00`);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) {
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    const dmySlash = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
    if (dmySlash) {
      const d = new Date(`${dmySlash[3]}-${dmySlash[2]}-${dmySlash[1]}T00:00:00+07:00`);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    const mdyDash = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
    if (mdyDash) {
      const d = new Date(`${mdyDash[3]}-${mdyDash[1]}-${mdyDash[2]}T00:00:00+07:00`);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    const fallback = new Date(s);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  return null;
}

export function formatAngkaId(
  val: number | null | undefined,
  decimals = 2,
  signed = false
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "-";
  const rounded = roundNum(val, decimals);
  const prefix = rounded < 0 ? "-" : signed && rounded > 0 ? "+" : "";
  const formatted = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(rounded));
  return `${prefix}${formatted}`;
}

export function formatTanggalId(dateOrIso: Date | string): string {
  const dt = typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(dt.getTime())) return "-";
  const w = toWibShiftedDate(dt);
  return `${w.getUTCDate()} ${BULAN_ID[w.getUTCMonth() + 1]} ${w.getUTCFullYear()}`;
}

export function formatRentangTanggalId(
  startOrIso: Date | string,
  endOrIso: Date | string
): string {
  const startDt = typeof startOrIso === "string" ? wibDayStartUtc(startOrIso) : startOrIso;
  const endDt = typeof endOrIso === "string" ? wibDayStartUtc(endOrIso) : endOrIso;
  const sw = toWibShiftedDate(startDt);
  const ew = toWibShiftedDate(endDt);

  const sy = sw.getUTCFullYear();
  const sm = sw.getUTCMonth() + 1;
  const sd = sw.getUTCDate();
  const ey = ew.getUTCFullYear();
  const em = ew.getUTCMonth() + 1;
  const ed = ew.getUTCDate();

  if (sy === ey && sm === em && sd === ed) {
    return `${sd} ${BULAN_ID[sm]} ${sy}`;
  }
  if (sy === ey && sm === em) {
    return `${sd} sampai ${ed} ${BULAN_ID[em]} ${ey}`;
  }
  if (sy === ey) {
    return `${sd} ${BULAN_ID[sm]} sampai ${ed} ${BULAN_ID[em]} ${ey}`;
  }
  return `${sd} ${BULAN_ID[sm]} ${sy} sampai ${ed} ${BULAN_ID[em]} ${ey}`;
}

export function formatWaktuId(dateOrIso: Date | string, withWib = true): string {
  const dt = typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(dt.getTime())) return "-";
  const w = toWibShiftedDate(dt);
  const hh = String(w.getUTCHours()).padStart(2, "0");
  const mm = String(w.getUTCMinutes()).padStart(2, "0");
  return `${formatTanggalId(dt)} pukul ${hh}.${mm}${withWib ? " WIB" : ""}`;
}

export function formatWaktuTabelId(dateOrIso: Date | string | null): string {
  if (!dateOrIso) return "-";
  const dt = typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(dt.getTime())) return "-";
  const w = toWibShiftedDate(dt);
  const hh = String(w.getUTCHours()).padStart(2, "0");
  const mm = String(w.getUTCMinutes()).padStart(2, "0");
  return `${w.getUTCDate()} ${BULAN_SINGKAT_ID[w.getUTCMonth() + 1]} ${w.getUTCFullYear()} ${hh}.${mm}`;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 !== 0) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function matchNearestIoT(
  manualMs: number,
  iotPoints: Array<{ ms: number; valCm: number; row: TmatAccIotPoint }>
): {
  point: { ms: number; valCm: number; row: TmatAccIotPoint } | null;
  diffHours: number | null;
  note: string;
} {
  if (iotPoints.length === 0) {
    return { point: null, diffHours: null, note: "Tidak ada data IoT" };
  }

  let best = iotPoints[0];
  let bestDiffMs = Math.abs(iotPoints[0].ms - manualMs);

  for (let i = 1; i < iotPoints.length; i++) {
    const d = Math.abs(iotPoints[i].ms - manualMs);
    if (d < bestDiffMs) {
      bestDiffMs = d;
      best = iotPoints[i];
    }
  }

  const diffHours = bestDiffMs / 3_600_000;
  if (diffHours <= MANUAL_MATCH_WINDOW_HOURS) {
    return {
      point: best,
      diffHours,
      note: `Dekat (${MANUAL_MATCH_WINDOW_HOURS} jam atau kurang)`,
    };
  }
  if (diffHours <= MANUAL_FALLBACK_WINDOW_HOURS) {
    return {
      point: best,
      diffHours,
      note: `Rentang cadangan (${MANUAL_MATCH_WINDOW_HOURS} sampai ${MANUAL_FALLBACK_WINDOW_HOURS} jam)`,
    };
  }
  return {
    point: null,
    diffHours,
    note: `Terlalu jauh (${formatAngkaId(diffHours, 1)} jam)`,
  };
}

export function evaluateCalibration(
  station: TmatAccStation,
  iotRows: TmatAccIotPoint[],
  manualRows: TmatAccManualPoint[],
  calibHistory: TmatAccCalibEvent[]
): {
  summary: Omit<
    StationSummary,
    | "statusHujan"
    | "jumlahEventHujan"
    | "eventDievaluasi"
    | "eventMerespon"
    | "rasioResponHujanPct"
    | "sumberHujan"
    | "statusKeseluruhan"
    | "diagnosis"
  >;
  detailRows: ManualDetailRow[];
} {
  const kebun = station.estDesc || station.estNewCode || station.estCode;

  const iotParsed = iotRows
    .map((row) => ({
      ms: new Date(row.recordAt).getTime(),
      valCm: row.valueFinalCm,
      row,
    }))
    .filter((p): p is { ms: number; valCm: number; row: TmatAccIotPoint } =>
      Number.isFinite(p.ms) && p.valCm !== null
    )
    .sort((a, b) => a.ms - b.ms);

  const calibsParsed = calibHistory
    .map((c) => ({
      ms: new Date(c.startAt).getTime(),
      iso: c.startAt,
      calibrasiM: c.calibrasiM,
    }))
    .filter((c) => Number.isFinite(c.ms))
    .sort((a, b) => a.ms - b.ms);

  const latestCalib =
    calibsParsed.length > 0
      ? calibsParsed[calibsParsed.length - 1]
      : station.latestCalibStartAt
        ? {
            ms: new Date(station.latestCalibStartAt).getTime(),
            iso: station.latestCalibStartAt,
            calibrasiM: station.activeCalibrasiM,
          }
        : null;

  const activeCalibM =
    station.activeCalibrasiM !== null
      ? station.activeCalibrasiM
      : latestCalib?.calibrasiM ?? null;

  const manualsParsed = manualRows
    .map((row) => ({
      ms: new Date(row.measuredAt).getTime(),
      valCm: row.ketinggianCm,
      row,
    }))
    .filter((p): p is { ms: number; valCm: number; row: TmatAccManualPoint } =>
      Number.isFinite(p.ms) && p.valCm !== null
    )
    .sort((a, b) => a.ms - b.ms);

  const detailRows: ManualDetailRow[] = [];
  const matchedErrors: number[] = [];
  const matchedAbsErrors: number[] = [];
  const postErrors: number[] = [];
  const postAbsErrors: number[] = [];

  for (const m of manualsParsed) {
    const matched = matchNearestIoT(m.ms, iotParsed);
    const isPost = Boolean(latestCalib && m.ms >= latestCalib.ms);

    let waktuIoT: string | null = null;
    let iotCm: number | null = null;
    let selisihCm: number | null = null;
    let absSelisihCm: number | null = null;
    let calibAtPt = activeCalibM;
    let saranKalM: number | null = null;
    let statusTitik = matched.note;

    if (matched.point) {
      waktuIoT = matched.point.row.recordAt;
      iotCm = roundNum(matched.point.valCm, 2);
      selisihCm = roundNum(matched.point.valCm - m.valCm, 2);
      absSelisihCm = roundNum(Math.abs(selisihCm), 2);
      if (matched.point.row.calibrasiFinalM !== null) {
        calibAtPt = matched.point.row.calibrasiFinalM;
      }
      if (calibAtPt !== null) {
        saranKalM = roundNum(calibAtPt - selisihCm / 100.0, 4);
      }
      statusTitik =
        absSelisihCm > CALIBRATION_THRESHOLD_CM
          ? "Melebihi batas 3 cm"
          : "Lolos (3 cm atau kurang)";

      matchedErrors.push(selisihCm);
      matchedAbsErrors.push(absSelisihCm);
      if (isPost) {
        postErrors.push(selisihCm);
        postAbsErrors.push(absSelisihCm);
      }
    }

    detailRows.push({
      coverage: station.coverage,
      estCode: station.estCode,
      kebun,
      pieRecordId: station.pieRecordId,
      block: station.block,
      deviceId: station.deviceId,
      namaStation: station.deviceName,
      waktuManual: m.row.measuredAt,
      manualCm: roundNum(m.valCm, 2),
      kondisi: m.row.kondisi,
      week: m.row.weekNum,
      month: m.row.monthName,
      waktuIoT,
      iotCm,
      jarakWaktuJam: matched.diffHours !== null ? roundNum(matched.diffHours, 2) : null,
      keteranganMatch: matched.note,
      selisihCm,
      absSelisihCm,
      kalibrasiSaatItuM: calibAtPt !== null ? roundNum(calibAtPt, 4) : null,
      saranKalibrasiM: saranKalM,
      pascaKalibrasiTerakhir: isPost ? "Ya" : "Tidak",
      statusTitik,
    });
  }

  const nIoT = iotParsed.length;
  const nManual = manualsParsed.length;
  const nMatched = matchedAbsErrors.length;
  const nExceed = matchedAbsErrors.filter((e) => e > CALIBRATION_THRESHOLD_CM).length;
  const maeCm = nMatched
    ? roundNum(matchedAbsErrors.reduce((a, b) => a + b, 0) / nMatched, 2)
    : null;
  const meanBiasCm = nMatched
    ? roundNum(matchedErrors.reduce((a, b) => a + b, 0) / nMatched, 2)
    : null;
  const maxAbsErrCm = nMatched ? roundNum(Math.max(...matchedAbsErrors), 2) : null;

  const nPostMatched = postAbsErrors.length;
  const nPostExceed = postAbsErrors.filter((e) => e > CALIBRATION_THRESHOLD_CM).length;
  const postMaeCm = nPostMatched
    ? roundNum(postAbsErrors.reduce((a, b) => a + b, 0) / nPostMatched, 2)
    : null;
  const postBiasCm = nPostMatched
    ? roundNum(postErrors.reduce((a, b) => a + b, 0) / nPostMatched, 2)
    : null;

  const matchedRows = detailRows.filter((d) => d.selisihCm !== null);
  const latestDiffCm =
    matchedRows.length > 0 ? matchedRows[matchedRows.length - 1].selisihCm : null;

  let statusKalibrasi: string;
  if (nIoT === 0) {
    statusKalibrasi = "Data IoT kosong";
  } else if (nManual === 0 || nMatched === 0) {
    statusKalibrasi = "Belum ada data manual";
  } else if (nPostMatched > 0) {
    if (nPostExceed >= 1 || (postMaeCm !== null && postMaeCm > CALIBRATION_THRESHOLD_CM)) {
      statusKalibrasi = "Perlu kalibrasi ulang";
    } else if (nExceed >= 1) {
      statusKalibrasi = "Sudah dikalibrasi (lolos)";
    } else {
      statusKalibrasi = "Akurat";
    }
  } else if (nExceed >= 1 || (maeCm !== null && maeCm > CALIBRATION_THRESHOLD_CM)) {
    statusKalibrasi = "Perlu kalibrasi ulang";
  } else {
    statusKalibrasi = "Akurat";
  }

  // Keep post-calibration MAE and bias aligned with SaranKalibrasi_m and diagnosis text
  const effectiveMaeCm = nPostMatched > 0 && postMaeCm !== null ? postMaeCm : maeCm;
  const effectiveBiasCm = nPostMatched > 0 && postBiasCm !== null ? postBiasCm : meanBiasCm;
  const saranKalibrasiM =
    activeCalibM !== null && effectiveBiasCm !== null
      ? roundNum(activeCalibM - effectiveBiasCm / 100.0, 4)
      : null;

  return {
    summary: {
      coverage: station.coverage,
      estCode: station.estCode,
      estNewCode: station.estNewCode,
      kebun,
      pieRecordId: station.pieRecordId,
      block: station.block,
      jenis: station.typeUnit,
      awlType: station.awlType,
      deviceId: station.deviceId,
      namaStation: station.deviceName,
      kalibrasiAktifM: activeCalibM !== null ? roundNum(activeCalibM, 4) : null,
      tanggalKalibrasiTerakhir: latestCalib?.iso ?? null,
      jumlahDataIoT: nIoT,
      jumlahManual: nManual,
      jumlahTerpasangkan: nMatched,
      titikMelebihi3cm: nExceed,
      titikPascaKalMelebihi3cm: nPostExceed,
      maeCm,
      rataBiasCm: meanBiasCm,
      effectiveMaeCm,
      effectiveBiasCm,
      maxSelisihAbsCm: maxAbsErrCm,
      selisihTerakhirCm: latestDiffCm,
      saranKalibrasiM,
      statusKalibrasi,
    },
    detailRows,
  };
}

export function selectStationRainRows(
  station: Pick<TmatAccStation, "coverage" | "estCode" | "estNewCode">,
  rainRowsAll: TmatAccRainPoint[],
  perKebunSaja = true
): { selected: TmatAccRainPoint[]; sourceLabel: string } {
  const estCode = station.estCode.trim().toUpperCase();
  const estNew = station.estNewCode.trim().toUpperCase();
  const cov = station.coverage.trim();

  const estateRain: TmatAccRainPoint[] = [];
  const covRain: TmatAccRainPoint[] = [];

  for (const r of rainRowsAll) {
    const rEst = r.estCode.trim().toUpperCase();
    const rNew = r.estNewCode.trim().toUpperCase();
    const rCov = r.coverage.trim();

    if (estCode && (rEst === estCode || (estNew && rNew === estNew))) {
      estateRain.push(r);
    }
    if (!cov || !rCov || rCov === cov) {
      covRain.push(r);
    }
  }

  if (estateRain.length > 0) {
    return { selected: estateRain, sourceLabel: `Kebun ${estCode}` };
  }
  if (!perKebunSaja && covRain.length > 0) {
    return { selected: covRain, sourceLabel: `Data coverage ${cov}` };
  }
  return { selected: [], sourceLabel: `Belum ada data (${estCode || cov})` };
}

export function aggregateRainHourly(
  rainRows: TmatAccRainPoint[]
): {
  hourly: Array<{ ms: number; iso: string; mm: number }>;
  stationNames: string[];
} {
  const byHour = new Map<number, number[]>();
  const stationNames = new Set<string>();

  for (const r of rainRows) {
    const ms = new Date(r.recordedAt).getTime();
    if (!Number.isFinite(ms) || r.rainfallMm < 0) continue;

    // Floor to WIB hour (WIB is UTC+7, an exact integer hour offset, so UTC hour floor is identical)
    const hourMs = Math.floor(ms / 3_600_000) * 3_600_000;
    const arr = byHour.get(hourMs);
    if (arr) arr.push(r.rainfallMm);
    else byHour.set(hourMs, [r.rainfallMm]);

    if (r.stationId.trim()) stationNames.add(r.stationId.trim());
  }

  const hourly = Array.from(byHour.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([ms, vals]) => ({
      ms,
      iso: new Date(ms).toISOString(),
      mm: vals.reduce((a, b) => a + b, 0) / vals.length,
    }));

  return { hourly, stationNames: Array.from(stationNames).sort() };
}

export function evaluateRainResponse(
  station: TmatAccStation,
  iotRows: TmatAccIotPoint[],
  rainRowsAll: TmatAccRainPoint[],
  perKebunSaja = true
): {
  summary: {
    statusHujan: string;
    jumlahEventHujan: number;
    eventDievaluasi: number;
    eventMerespon: number;
    rasioResponHujanPct: number | null;
    sumberHujan: string;
  };
  rainDetails: RainDetailRow[];
} {
  const kebun = station.estDesc || station.estNewCode || station.estCode;
  const estCode = station.estCode.trim().toUpperCase();

  const iotParsed = iotRows
    .map((row) => ({
      ms: new Date(row.recordAt).getTime(),
      valCm: row.valueFinalCm,
    }))
    .filter((p): p is { ms: number; valCm: number } =>
      Number.isFinite(p.ms) && p.valCm !== null
    )
    .sort((a, b) => a.ms - b.ms);

  const { selected, sourceLabel } = selectStationRainRows(
    station,
    rainRowsAll,
    perKebunSaja
  );

  if (selected.length === 0) {
    return {
      summary: {
        statusHujan: "Tidak ada data hujan",
        jumlahEventHujan: 0,
        eventDievaluasi: 0,
        eventMerespon: 0,
        rasioResponHujanPct: null,
        sumberHujan: sourceLabel,
      },
      rainDetails: [],
    };
  }

  const { hourly, stationNames } = aggregateRainHourly(selected);
  const triggers = hourly.filter((h) => h.mm >= RAIN_MIN_MM);

  if (triggers.length === 0) {
    return {
      summary: {
        statusHujan: "Tidak ada kejadian hujan",
        jumlahEventHujan: 0,
        eventDievaluasi: 0,
        eventMerespon: 0,
        rasioResponHujanPct: null,
        sumberHujan: sourceLabel,
      },
      rainDetails: [],
    };
  }

  const events: Array<Array<{ ms: number; iso: string; mm: number }>> = [];
  for (const t of triggers) {
    const lastEv = events[events.length - 1];
    if (!lastEv || t.ms - lastEv[lastEv.length - 1].ms > 2 * 3_600_000) {
      events.push([t]);
    } else {
      lastEv.push(t);
    }
  }

  const rainDetails: RainDetailRow[] = [];
  let nEvaluated = 0;
  let nResponded = 0;
  let maxUnrespondedMm = 0;
  const stationSuffix =
    stationNames.length > 0 ? ` (${stationNames.slice(0, 2).join(", ")})` : "";

  events.forEach((ev, idx) => {
    const evStartMs = ev[0].ms;
    const evEndMs = ev[ev.length - 1].ms;
    const totalMm = roundNum(
      ev.reduce((sum, item) => sum + item.mm, 0),
      2
    );
    const peakMm = roundNum(Math.max(...ev.map((item) => item.mm)), 2);

    let baseVals = iotParsed
      .filter((p) => p.ms >= evStartMs - 3 * 3_600_000 && p.ms <= evStartMs)
      .map((p) => p.valCm);

    if (baseVals.length === 0) {
      const prior = iotParsed.filter(
        (p) => p.ms >= evStartMs - 6 * 3_600_000 && p.ms <= evStartMs
      );
      if (prior.length > 0) {
        baseVals = [prior[prior.length - 1].valCm];
      }
    }

    const winEndMs = evEndMs + RAIN_RESPONSE_WINDOW_HOURS * 3_600_000;
    let winPts = iotParsed.filter((p) => p.ms > evStartMs && p.ms <= winEndMs);
    if (winPts.length === 0) {
      winPts = iotParsed.filter((p) => p.ms >= evStartMs && p.ms <= winEndMs);
    }

    let baselineCm: number | null =
      baseVals.length > 0 ? roundNum(median(baseVals), 2) : null;
    let minDepthCm: number | null = null;
    let minIso: string | null = null;
    let kenaikanCm: number | null = null;
    let evStatus = "Data IoT tidak lengkap";

    if (baselineCm !== null && winPts.length > 0) {
      let minPt = winPts[0];
      for (let i = 1; i < winPts.length; i++) {
        if (winPts[i].valCm < minPt.valCm) {
          minPt = winPts[i];
        }
      }
      minDepthCm = roundNum(minPt.valCm, 2);
      minIso = new Date(minPt.ms).toISOString();
      kenaikanCm = roundNum(baselineCm - minDepthCm, 2);
      const responded = kenaikanCm >= WATER_RISE_MIN_CM;
      nEvaluated += 1;
      if (responded) {
        nResponded += 1;
      } else {
        maxUnrespondedMm = Math.max(maxUnrespondedMm, totalMm);
      }
      evStatus = responded ? "Merespon" : "Tidak merespon";
    }

    rainDetails.push({
      coverage: station.coverage,
      estCode,
      kebun,
      pieRecordId: station.pieRecordId,
      eventKe: idx + 1,
      mulaiHujan: ev[0].iso,
      selesaiHujan: ev[ev.length - 1].iso,
      totalHujanMm: totalMm,
      puncakHujanMm: peakMm,
      sumberHujan: `${sourceLabel}${stationSuffix}`,
      baselineTmatCm: baselineCm,
      puncakNaikTmatCm: minDepthCm,
      waktuPuncak: minIso,
      kenaikanCm,
      statusRespon: evStatus,
    });
  });

  let rainStatus: string;
  let ratioPct: number | null = null;

  if (nEvaluated === 0) {
    rainStatus = "Data IoT kurang";
  } else {
    ratioPct = roundNum((nResponded / nEvaluated) * 100.0, 1);
    if (
      (nResponded === 0 && maxUnrespondedMm >= 3.0) ||
      (nEvaluated >= 2 && nResponded / nEvaluated < 0.5)
    ) {
      rainStatus = "Anomali respon hujan";
    } else {
      rainStatus = "Normal";
    }
  }

  return {
    summary: {
      statusHujan: rainStatus,
      jumlahEventHujan: events.length,
      eventDievaluasi: nEvaluated,
      eventMerespon: nResponded,
      rasioResponHujanPct: ratioPct,
      sumberHujan: sourceLabel,
    },
    rainDetails,
  };
}

export function buildDiagnosis(
  summary: Pick<
    StationSummary,
    | "statusKalibrasi"
    | "statusHujan"
    | "kalibrasiAktifM"
    | "saranKalibrasiM"
    | "effectiveMaeCm"
    | "effectiveBiasCm"
    | "titikMelebihi3cm"
    | "titikPascaKalMelebihi3cm"
    | "eventDievaluasi"
    | "eventMerespon"
  >,
  rainDetails: RainDetailRow[]
): string {
  const sentences: string[] = [];
  const stKal = summary.statusKalibrasi;
  const stRain = summary.statusHujan;

  if (stKal === "Perlu kalibrasi ulang") {
    sentences.push("Sensor ini perlu dikalibrasi ulang.");
    if (summary.effectiveMaeCm !== null && summary.effectiveBiasCm !== null) {
      const nTitik = summary.titikPascaKalMelebihi3cm || summary.titikMelebihi3cm;
      const arah = summary.effectiveBiasCm > 0 ? "lebih dalam" : "lebih dangkal";
      sentences.push(
        `Rata-rata selisih bacaan IoT dibanding data manual mencapai ${formatAngkaId(summary.effectiveMaeCm, 2)} cm, melebihi batas 3 cm pada ${nTitik} titik terakhir.`
      );
      sentences.push(`Pembacaan IoT cenderung ${arah} daripada data manual.`);
    } else {
      sentences.push("Ada titik pengukuran mingguan yang selisihnya melewati batas 3 cm.");
    }
    if (summary.kalibrasiAktifM !== null && summary.saranKalibrasiM !== null) {
      sentences.push(
        `Setelah pemeriksaan di lapangan, ubah nilai kalibrasi dari ${formatAngkaId(summary.kalibrasiAktifM, 3)} m menjadi ${formatAngkaId(summary.saranKalibrasiM, 3)} m.`
      );
    }
  } else if (stKal === "Sudah dikalibrasi (lolos)") {
    sentences.push(
      "Sensor ini sempat menyimpang di atas 3 cm sebelum kalibrasi terakhir. Pengukuran setelah kalibrasi sudah berada dalam batas 3 cm."
    );
  } else if (stKal === "Data IoT kosong") {
    sentences.push(
      "Belum ada data bacaan sensor IoT pada rentang tanggal ini. Periksa koneksi jaringan, baterai, atau kondisi perangkat di lapangan."
    );
  } else if (stKal === "Belum ada data manual") {
    sentences.push(
      "Belum ada data pengukuran manual yang cocok waktunya untuk membandingkan akurasi sensor pada periode ini."
    );
  }

  if (stRain === "Anomali respon hujan") {
    const badEvents = rainDetails.filter((r) => r.statusRespon === "Tidak merespon");
    const maxMm = badEvents.length
      ? Math.max(...badEvents.map((r) => r.totalHujanMm))
      : 0;
    sentences.push("Sensor kurang merespon hujan.");
    sentences.push(
      `Dari ${summary.eventDievaluasi} kejadian hujan, hanya ${summary.eventMerespon} kejadian yang diikuti kenaikan muka air minimal 1 cm dalam 6 jam.`
    );
    if (maxMm > 0) {
      sentences.push(
        `Hujan hingga ${formatAngkaId(maxMm, 1)} mm tidak memicu kenaikan yang cukup.`
      );
    }
    sentences.push(
      "Periksa apakah sensor macet, tersumbat lumpur, atau pipa piezometer buntu."
    );
  }

  if (sentences.length === 0) {
    return "Sensor akurat dan merespon hujan secara normal.";
  }
  return sentences.join(" ");
}

function getWibMondayStart(isoDateTime: string): string | null {
  const dt = new Date(isoDateTime);
  if (Number.isNaN(dt.getTime())) return null;
  const w = toWibShiftedDate(dt);
  const day = w.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  const monShifted = new Date(
    Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() - diffToMon)
  );
  const y = monShifted.getUTCFullYear();
  const m = String(monShifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(monShifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatWeekShortLabel(weekStartYmd: string): string {
  const parts = weekStartYmd.split("-").map(Number);
  if (parts.length !== 3) return weekStartYmd;
  return `${parts[2]} ${BULAN_SINGKAT_ID[parts[1]]}`;
}

export function buildWeeklyTrend(
  manualDetails: ManualDetailRow[],
  rainDetails: RainDetailRow[]
): WeeklyTrendPoint[] {
  const buckets = new Map<
    string,
    {
      absErrors: number[];
      errors: number[];
      exceedPoints: number;
      rainEvaluated: number;
      rainResponded: number;
    }
  >();

  const ensureBucket = (weekStart: string) => {
    let b = buckets.get(weekStart);
    if (!b) {
      b = {
        absErrors: [],
        errors: [],
        exceedPoints: 0,
        rainEvaluated: 0,
        rainResponded: 0,
      };
      buckets.set(weekStart, b);
    }
    return b;
  };

  for (const d of manualDetails) {
    if (d.selisihCm === null || d.absSelisihCm === null) continue;
    const wk = getWibMondayStart(d.waktuManual);
    if (!wk) continue;
    const b = ensureBucket(wk);
    b.errors.push(d.selisihCm);
    b.absErrors.push(d.absSelisihCm);
    if (d.absSelisihCm > CALIBRATION_THRESHOLD_CM) {
      b.exceedPoints += 1;
    }
  }

  for (const r of rainDetails) {
    if (r.statusRespon !== "Merespon" && r.statusRespon !== "Tidak merespon") {
      continue;
    }
    const wk = getWibMondayStart(r.mulaiHujan);
    if (!wk) continue;
    const b = ensureBucket(wk);
    b.rainEvaluated += 1;
    if (r.statusRespon === "Merespon") {
      b.rainResponded += 1;
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([weekStart, b]) => {
      const n = b.absErrors.length;
      return {
        weekStart,
        weekLabel: formatWeekShortLabel(weekStart),
        matchedPoints: n,
        exceedPoints: b.exceedPoints,
        avgAbsErrorCm: n
          ? roundNum(b.absErrors.reduce((x, y) => x + y, 0) / n, 2)
          : null,
        avgBiasCm: n
          ? roundNum(b.errors.reduce((x, y) => x + y, 0) / n, 2)
          : null,
        rainEvaluated: b.rainEvaluated,
        rainResponded: b.rainResponded,
        rainResponsePct:
          b.rainEvaluated > 0
            ? roundNum((b.rainResponded / b.rainEvaluated) * 100.0, 1)
            : null,
      };
    });
}

export function analyzeDataset(params: {
  stations: TmatAccStation[];
  calibrations: TmatAccCalibEvent[];
  iotRows: TmatAccIotPoint[];
  manualRows: TmatAccManualPoint[];
  rainRows: TmatAccRainPoint[];
  perKebunSaja?: boolean;
}): {
  stationSummaries: StationSummary[];
  manualDetails: ManualDetailRow[];
  rainDetails: RainDetailRow[];
  coverageRecaps: CoverageRecap[];
  weeklyTrend: WeeklyTrendPoint[];
  anomalousIds: string[];
  kpi: TmatAccuracyKpi;
  bundlesById: Record<string, StationBundle>;
} {
  const {
    stations,
    calibrations,
    iotRows,
    manualRows,
    rainRows,
    perKebunSaja = true,
  } = params;

  const iotByStation = new Map<string, TmatAccIotPoint[]>();
  for (const r of iotRows) {
    const arr = iotByStation.get(r.pieRecordId);
    if (arr) arr.push(r);
    else iotByStation.set(r.pieRecordId, [r]);
  }

  const manualByStation = new Map<string, TmatAccManualPoint[]>();
  for (const r of manualRows) {
    const arr = manualByStation.get(r.pieRecordId);
    if (arr) arr.push(r);
    else manualByStation.set(r.pieRecordId, [r]);
  }

  const calibByStation = new Map<string, TmatAccCalibEvent[]>();
  for (const r of calibrations) {
    const arr = calibByStation.get(r.pieRecordId);
    if (arr) arr.push(r);
    else calibByStation.set(r.pieRecordId, [r]);
  }

  const stationsByCoverage = new Map<string, TmatAccStation[]>();
  for (const st of stations) {
    const arr = stationsByCoverage.get(st.coverage);
    if (arr) arr.push(st);
    else stationsByCoverage.set(st.coverage, [st]);
  }

  const rainByCoverage = new Map<string, TmatAccRainPoint[]>();
  for (const r of rainRows) {
    const arr = rainByCoverage.get(r.coverage);
    if (arr) arr.push(r);
    else rainByCoverage.set(r.coverage, [r]);
  }

  const stationSummaries: StationSummary[] = [];
  const allManualDetails: ManualDetailRow[] = [];
  const allRainDetails: RainDetailRow[] = [];
  const coverageRecaps: CoverageRecap[] = [];
  const anomalousIds: string[] = [];
  const bundlesById: Record<string, StationBundle> = {};

  const sortedCoverages = Array.from(stationsByCoverage.keys()).sort();

  for (const covName of sortedCoverages) {
    const covStations = (stationsByCoverage.get(covName) || []).sort((a, b) =>
      `${a.estCode}:${a.pieRecordId}`.localeCompare(`${b.estCode}:${b.pieRecordId}`)
    );
    const covRainPool = perKebunSaja ? rainRows : rainByCoverage.get(covName) || rainRows;

    let covTotal = 0;
    let covAkurat = 0;
    let covPerluKal = 0;
    let covAnomaliHujan = 0;
    let covTanpaIoT = 0;
    let covTanpaManual = 0;
    let covAnomaliUnik = 0;

    for (const st of covStations) {
      if (!st.pieRecordId.trim()) continue;
      covTotal += 1;

      const stIot = iotByStation.get(st.pieRecordId) || [];
      const stManual = manualByStation.get(st.pieRecordId) || [];
      const stCalib = calibByStation.get(st.pieRecordId) || [];

      const calRes = evaluateCalibration(st, stIot, stManual, stCalib);
      const rainRes = evaluateRainResponse(st, stIot, covRainPool, perKebunSaja);

      const needKal = calRes.summary.statusKalibrasi === "Perlu kalibrasi ulang";
      const needRain = rainRes.summary.statusHujan === "Anomali respon hujan";

      let overall: string;
      if (needKal && needRain) {
        overall = "Anomali kalibrasi dan respon hujan";
      } else if (needKal) {
        overall = "Perlu kalibrasi ulang";
      } else if (needRain) {
        overall = "Anomali respon hujan";
      } else if (
        calRes.summary.statusKalibrasi === "Data IoT kosong" ||
        calRes.summary.statusKalibrasi === "Belum ada data manual"
      ) {
        overall = calRes.summary.statusKalibrasi;
      } else {
        overall = "Lolos";
      }

      const merged: StationSummary = {
        ...calRes.summary,
        ...rainRes.summary,
        statusKeseluruhan: overall,
        diagnosis: buildDiagnosis(
          {
            ...calRes.summary,
            ...rainRes.summary,
          },
          rainRes.rainDetails
        ),
      };

      stationSummaries.push(merged);
      allManualDetails.push(...calRes.detailRows);
      allRainDetails.push(...rainRes.rainDetails);

      if (
        merged.statusKalibrasi === "Akurat" ||
        merged.statusKalibrasi === "Sudah dikalibrasi (lolos)"
      ) {
        covAkurat += 1;
      } else if (needKal) {
        covPerluKal += 1;
      } else if (merged.statusKalibrasi === "Data IoT kosong") {
        covTanpaIoT += 1;
      } else if (merged.statusKalibrasi === "Belum ada data manual") {
        covTanpaManual += 1;
      }

      if (needRain) covAnomaliHujan += 1;
      if (needKal || needRain) {
        covAnomaliUnik += 1;
        anomalousIds.push(st.pieRecordId);
      }

      const { selected: selectedRain } = selectStationRainRows(
        st,
        covRainPool,
        perKebunSaja
      );
      const { hourly } = aggregateRainHourly(selectedRain);

      bundlesById[st.pieRecordId] = {
        station: st,
        summary: merged,
        iotPoints: stIot,
        manualPoints: stManual,
        calibrationEvents: stCalib,
        rainHourly: hourly.map((h) => ({
          recordedAt: h.iso,
          rainfallMm: roundNum(h.mm, 2),
        })),
        manualDetails: calRes.detailRows,
        rainDetails: rainRes.rainDetails,
      };
    }

    coverageRecaps.push({
      coverage: covName,
      totalStasiun: covTotal,
      akuratLolos: covAkurat,
      perluKalibrasi: covPerluKal,
      anomaliHujan: covAnomaliHujan,
      dataIoTKosong: covTanpaIoT,
      belumAdaManual: covTanpaManual,
      totalStasiunAnomali: covAnomaliUnik,
      persenAkurat: covTotal ? roundNum((covAkurat / covTotal) * 100.0, 1) : 0,
      persenAnomali: covTotal
        ? roundNum((covAnomaliUnik / covTotal) * 100.0, 1)
        : 0,
    });
  }

  const weeklyTrend = buildWeeklyTrend(allManualDetails, allRainDetails);
  const kpi: TmatAccuracyKpi = {
    totalStasiun: stationSummaries.length,
    akurat: coverageRecaps.reduce((s, c) => s + c.akuratLolos, 0),
    perluKalibrasiUlang: coverageRecaps.reduce((s, c) => s + c.perluKalibrasi, 0),
    anomaliResponHujan: coverageRecaps.reduce((s, c) => s + c.anomaliHujan, 0),
    totalAnomaliUnik: anomalousIds.length,
  };

  return {
    stationSummaries,
    manualDetails: allManualDetails,
    rainDetails: allRainDetails,
    coverageRecaps,
    weeklyTrend,
    anomalousIds,
    kpi,
    bundlesById,
  };
}
