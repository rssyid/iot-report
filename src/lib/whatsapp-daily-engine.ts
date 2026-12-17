export interface WhatsappStationConfig {
  stationKey: string;
  displayOrder: number;
  locationLabel: string;
  chartTitle: string;
  companyCode: string;
  deviceId: string;
  deviceName: string;
  yMin: number;
  yMax: number;
  yStep: number;
  showRightAxis: boolean;
  showZeroLine: boolean;
  maxLineValue: number;
  bandMin: number;
  bandMax: number;
  captionTemplate: string;
  active: boolean;
}

export interface RawHourSlot {
  hour: number;
  rawValueM: number | null;
  manualValueM: number | null;
  battery: number | null;
  signal: number | null;
  syncedAt: string | null;
  updatedAt: string | null;
}

export type HourValueSource = "sensor" | "interpolated" | "manual" | "missing";

export interface ResolvedHourPoint {
  hour: number;
  clockLabel: string;
  rawValueM: number | null;
  manualValueM: number | null;
  effectiveValueM: number | null;
  source: HourValueSource;
  battery: number | null;
  signal: number | null;
  syncedAt: string | null;
  updatedAt: string | null;
}

export type InterpolationMethod = "tidal" | "linear";

export interface TidalNeighborPoint {
  /** Hour offset relative to reportDate 00:00 (e.g. -1 = yesterday 23:00, 24 = tomorrow 00:00) */
  offsetHour: number;
  valueM: number;
}

export interface ResolvedSeriesSummary {
  sensorCount: number;
  interpolatedCount: number;
  manualCount: number;
  missingCount: number;
  hasAnyData: boolean;
  minValueM: number | null;
  minHour: number | null;
  maxValueM: number | null;
  maxHour: number | null;
  exceedsMaxLine: boolean;
  interpolationMethodUsed: InterpolationMethod;
}

export type MaxLineSource = "auto_monthly" | "manual" | "fallback";

export interface MonthlyMaxMeta {
  yearMonth: string;
  effectiveValueM: number;
  source: MaxLineSource;
  autoValueM: number | null;
  autoOccurredDate: string | null;
  autoOccurredHour: number | null;
  autoExcludingReportDateM: number | null;
  manualOverrideM: number | null;
}

export interface WhatsappStationReport {
  config: WhatsappStationConfig;
  points: ResolvedHourPoint[];
  summary: ResolvedSeriesSummary;
  monthlyMax: MonthlyMaxMeta;
  tidalNeighbors: TidalNeighborPoint[];
  caption: string;
}

export interface WhatsappSyncMeta {
  lastSyncLogAt: string | null;
  upstreamLastSyncAt: string | null;
  upstreamSyncTriggered: boolean;
  upstreamSyncMethod: string | null;
  rowsUpserted: number;
  status: string | null;
  warningMessage: string | null;
  credentialsConfigured: boolean;
}

export interface WhatsappDailyReportResponse {
  reportDate: string;
  formattedDateId: string;
  legendDate: string;
  defaultDate: string;
  stations: WhatsappStationReport[];
  syncMeta: WhatsappSyncMeta;
}

export const DEFAULT_WHATSAPP_STATIONS: WhatsappStationConfig[] = [
  {
    stationKey: "simpang_kanan",
    displayOrder: 1,
    locationLabel: "Simpang Kanan",
    chartTitle: "Posisi TMAS di POS KPP (Guest House)",
    companyCode: "PT.THIP",
    deviceId: "238453",
    deviceName: "TH-PUL-KPP-S-HK033-AWL",
    yMin: 0.0,
    yMax: 3.0,
    yStep: 0.25,
    showRightAxis: false,
    showZeroLine: false,
    maxLineValue: 2.35,
    bandMin: 2.0,
    bandMax: 2.1,
    captionTemplate: "Berikut Grafik Pasang Surut {location}, {date}",
    active: true,
  },
  {
    stationKey: "sungai_guntung",
    displayOrder: 2,
    locationLabel: "Sungai Guntung",
    chartTitle: "Posisi TMAS di OVERFLOW CENDANA",
    companyCode: "PT.THIP",
    deviceId: "901238434",
    deviceName: "TH-CEN-OVERFLOW-S-HK020-AWL",
    yMin: -0.7,
    yMax: 3.8,
    yStep: 0.5,
    showRightAxis: true,
    showZeroLine: true,
    maxLineValue: 2.85,
    bandMin: 2.45,
    bandMax: 2.6,
    captionTemplate: "Berikut Grafik Pasang Surut {location}, {date}",
    active: true,
  },
];

const ID_MONTHS = [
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

const EN_SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const ID_SHORT_MONTHS = [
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

export const BACKFILL_START_DATE = "2026-11-01";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate YYYY-MM-DD format and verify it represents a real calendar date.
 */
export function isValidYmd(value: string): boolean {
  if (!YMD_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Shift a YYYY-MM-DD date string by deltaDays using pure UTC arithmetic.
 */
export function shiftYmdDate(ymd: string, deltaDays: number): string {
  if (!isValidYmd(ymd)) {
    throw new Error(`Tanggal tidak valid: ${ymd}`);
  }
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Return signed calendar day difference (toYmd - fromYmd).
 */
export function diffYmdDays(fromYmd: string, toYmd: string): number {
  if (!isValidYmd(fromYmd) || !isValidYmd(toYmd)) {
    throw new Error(`Tanggal tidak valid: ${fromYmd} / ${toYmd}`);
  }
  const [fy, fm, fd] = fromYmd.split("-").map(Number);
  const [ty, tm, td] = toYmd.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/**
 * Return yesterday's date (H-1) in Asia/Jakarta (WIB, UTC+7) as YYYY-MM-DD.
 */
export function getDefaultWhatsappReportDateWib(now = new Date()): string {
  const wibNow = new Date(now.getTime() + WIB_OFFSET_MS);
  const yy = wibNow.getUTCFullYear();
  const mm = String(wibNow.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(wibNow.getUTCDate()).padStart(2, "0");
  return shiftYmdDate(`${yy}-${mm}-${dd}`, -1);
}

/**
 * Format YYYY-MM-DD into full Indonesian date, e.g. "16 Desember 2026".
 */
export function formatIndonesianDate(ymd: string): string {
  if (!isValidYmd(ymd)) return ymd;
  const [y, m, d] = ymd.split("-").map(Number);
  const monthName = ID_MONTHS[m - 1] ?? "";
  return `${d} ${monthName} ${y}`;
}

/**
 * Format YYYY-MM-DD into Excel series legend label, e.g. "16-Dec".
 */
export function formatChartLegendDate(ymd: string): string {
  if (!isValidYmd(ymd)) return ymd;
  const [, m, d] = ymd.split("-").map(Number);
  const shortMonth = EN_SHORT_MONTHS[m - 1] ?? "";
  return `${d}-${shortMonth}`;
}

/**
 * Build WhatsApp caption string from template, location label, and YYYY-MM-DD date.
 */
export function buildWhatsappCaption(
  template: string,
  locationLabel: string,
  ymd: string
): string {
  const safeTemplate =
    template.trim() || "Berikut Grafik Pasang Surut {location}, {date}";
  const formattedDate = formatIndonesianDate(ymd);
  return safeTemplate
    .replace(/\{location\}/gi, locationLabel)
    .replace(/\{date\}/gi, formattedDate);
}

/**
 * Return the first day of the month ("YYYY-MM-01") for a valid YYYY-MM-DD date.
 */
export function getMonthStartYmd(ymd: string): string {
  if (!isValidYmd(ymd)) {
    throw new Error(`Tanggal tidak valid: ${ymd}`);
  }
  return `${ymd.slice(0, 7)}-01`;
}

/**
 * Return "YYYY-MM" for a YYYY-MM-DD date.
 */
export function getYearMonth(ymd: string): string {
  if (!isValidYmd(ymd)) {
    throw new Error(`Tanggal tidak valid: ${ymd}`);
  }
  return ymd.slice(0, 7);
}

/**
 * Split an inclusive [startYmd, endYmd] range into calendar-month chunks.
 */
export function splitYmdIntoMonthlyChunks(
  startYmd: string,
  endYmd: string
): Array<{ start: string; end: string }> {
  if (!isValidYmd(startYmd) || !isValidYmd(endYmd) || startYmd > endYmd) {
    return [];
  }
  const chunks: Array<{ start: string; end: string }> = [];
  let [curY, curM, curD] = startYmd.split("-").map(Number);
  const [endY, endM, endD] = endYmd.split("-").map(Number);

  while (curY < endY || (curY === endY && curM <= endM)) {
    const startStr = `${curY}-${String(curM).padStart(2, "0")}-${String(
      curD
    ).padStart(2, "0")}`;
    const isEndMonth = curY === endY && curM === endM;
    const lastDayOfMonth = new Date(Date.UTC(curY, curM, 0)).getUTCDate();
    const chunkEndDay = isEndMonth ? endD : lastDayOfMonth;
    const endStr = `${curY}-${String(curM).padStart(2, "0")}-${String(
      chunkEndDay
    ).padStart(2, "0")}`;
    chunks.push({ start: startStr, end: endStr });

    if (curM === 12) {
      curY += 1;
      curM = 1;
    } else {
      curM += 1;
    }
    curD = 1;
  }

  return chunks;
}

/**
 * Resolve effective Maximal reference line:
 * manual override (for YYYY-MM) -> MTD auto monthly max -> station fallback default.
 */
export function resolveEffectiveMaxLine(params: {
  manualOverrideM: number | null;
  autoExcludingTodayM: number | null;
  todayMaxM: number | null;
  fallbackMaxM: number;
}): { effectiveValueM: number; source: MaxLineSource; autoValueM: number | null } {
  const candidates: number[] = [];
  if (
    params.autoExcludingTodayM !== null &&
    Number.isFinite(params.autoExcludingTodayM)
  ) {
    candidates.push(params.autoExcludingTodayM);
  }
  if (params.todayMaxM !== null && Number.isFinite(params.todayMaxM)) {
    candidates.push(params.todayMaxM);
  }

  const autoValueM =
    candidates.length > 0
      ? Number(Math.max(...candidates).toFixed(2))
      : null;

  if (
    params.manualOverrideM !== null &&
    Number.isFinite(params.manualOverrideM)
  ) {
    return {
      effectiveValueM: Number(params.manualOverrideM.toFixed(2)),
      source: "manual",
      autoValueM,
    };
  }

  if (autoValueM !== null) {
    return {
      effectiveValueM: autoValueM,
      source: "auto_monthly",
      autoValueM,
    };
  }

  return {
    effectiveValueM: Number(params.fallbackMaxM.toFixed(2)),
    source: "fallback",
    autoValueM: null,
  };
}

/**
 * Format short Indonesian date + hour for Maximal badge, e.g. "12 Des 17:00".
 */
export function formatShortDateHourId(
  ymd: string | null,
  hour: number | null
): string | null {
  if (!ymd || !isValidYmd(ymd)) return null;
  const [, m, d] = ymd.split("-").map(Number);
  const mon = ID_SHORT_MONTHS[m - 1] ?? "";
  const hourStr =
    hour !== null && Number.isInteger(hour) && hour >= 0 && hour <= 23
      ? ` ${String(hour).padStart(2, "0")}:00`
      : "";
  return `${d} ${mon}${hourStr}`;
}

/**
 * Parse Microsoft AJAX /Date(ms)/ or ISO timestamp strings into Date.
 */
export function parseDotNetDate(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const msMatch = /\/Date\((-?\d+)(?:[+-]\d{4})?\)\//.exec(trimmed);
  if (msMatch) {
    const ms = Number(msMatch[1]);
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Format a timestamp into readable WIB string, e.g. "17 Desember 2026 pukul 12.39.29 WIB".
 */
export function formatWibDateTimeId(
  isoOrDate: string | Date | null | undefined
): string {
  if (!isoOrDate) return "-";
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "-";
  const wib = new Date(d.getTime() + WIB_OFFSET_MS);
  const day = wib.getUTCDate();
  const month = ID_MONTHS[wib.getUTCMonth()] ?? "";
  const year = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mi = String(wib.getUTCMinutes()).padStart(2, "0");
  const ss = String(wib.getUTCSeconds()).padStart(2, "0");
  return `${day} ${month} ${year} pukul ${hh}.${mi}.${ss} WIB`;
}

/**
 * Resolve 24-hour TMAS series with precedence:
 * manualValueM -> rawValueM -> linear interpolation between nearest valid anchors.
 * Boundary hours without both left and right anchors remain missing (no extrapolation).
 */
export function resolveHourlySeries(
  rawSlots: RawHourSlot[],
  maxLineValue?: number
): { points: ResolvedHourPoint[]; summary: ResolvedSeriesSummary } {
  const byHour = new Map<number, RawHourSlot>();
  for (const slot of rawSlots) {
    if (Number.isInteger(slot.hour) && slot.hour >= 0 && slot.hour <= 23) {
      byHour.set(slot.hour, slot);
    }
  }

  const anchors: Array<{ hour: number; val: number; source: "manual" | "sensor" }> = [];
  const baseSlots = Array.from({ length: 24 }, (_, hour) => {
    const slot = byHour.get(hour);
    const rawValueM =
      slot && slot.rawValueM !== null && Number.isFinite(slot.rawValueM)
        ? Number(slot.rawValueM)
        : null;
    const manualValueM =
      slot && slot.manualValueM !== null && Number.isFinite(slot.manualValueM)
        ? Number(slot.manualValueM)
        : null;

    if (manualValueM !== null) {
      anchors.push({ hour, val: manualValueM, source: "manual" });
    } else if (rawValueM !== null) {
      anchors.push({ hour, val: rawValueM, source: "sensor" });
    }

    return {
      hour,
      clockLabel: `${String(hour).padStart(2, "0")}:00`,
      rawValueM,
      manualValueM,
      battery: slot?.battery ?? null,
      signal: slot?.signal ?? null,
      syncedAt: slot?.syncedAt ?? null,
      updatedAt: slot?.updatedAt ?? null,
    };
  });

  let sensorCount = 0;
  let interpolatedCount = 0;
  let manualCount = 0;
  let missingCount = 0;
  let minValueM: number | null = null;
  let minHour: number | null = null;
  let maxValueM: number | null = null;
  let maxHour: number | null = null;

  const points: ResolvedHourPoint[] = baseSlots.map((slot) => {
    let effectiveValueM: number | null = null;
    let source: HourValueSource = "missing";

    if (slot.manualValueM !== null) {
      effectiveValueM = Number(slot.manualValueM.toFixed(4));
      source = "manual";
      manualCount += 1;
    } else if (slot.rawValueM !== null) {
      effectiveValueM = Number(slot.rawValueM.toFixed(4));
      source = "sensor";
      sensorCount += 1;
    } else {
      let prevAnchor: { hour: number; val: number } | null = null;
      let nextAnchor: { hour: number; val: number } | null = null;
      for (const a of anchors) {
        if (a.hour < slot.hour) {
          prevAnchor = a;
        } else if (a.hour > slot.hour) {
          nextAnchor = a;
          break;
        }
      }

      if (prevAnchor && nextAnchor) {
        const span = nextAnchor.hour - prevAnchor.hour;
        const ratio = (slot.hour - prevAnchor.hour) / span;
        effectiveValueM = Number(
          (prevAnchor.val + (nextAnchor.val - prevAnchor.val) * ratio).toFixed(4)
        );
        source = "interpolated";
        interpolatedCount += 1;
      } else {
        missingCount += 1;
      }
    }

    if (effectiveValueM !== null) {
      if (minValueM === null || effectiveValueM < minValueM) {
        minValueM = effectiveValueM;
        minHour = slot.hour;
      }
      if (maxValueM === null || effectiveValueM > maxValueM) {
        maxValueM = effectiveValueM;
        maxHour = slot.hour;
      }
    }

    return {
      ...slot,
      effectiveValueM,
      source,
    };
  });

  const exceedsMaxLine =
    typeof maxLineValue === "number" &&
    Number.isFinite(maxLineValue) &&
    maxValueM !== null &&
    maxValueM > maxLineValue;

  return {
    points,
    summary: {
      sensorCount,
      interpolatedCount,
      manualCount,
      missingCount,
      hasAnyData: sensorCount + interpolatedCount + manualCount > 0,
      minValueM,
      minHour,
      maxValueM,
      maxHour,
      exceedsMaxLine,
      interpolationMethodUsed: "linear",
    },
  };
}
