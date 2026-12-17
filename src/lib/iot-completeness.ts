import ExcelJS from "exceljs";
import {
  borderMediumRight,
  borderThin,
  downloadExcelWorkbook,
} from "./export-utils";
import {
  sortRows,
  type SortState,
  type SortValueType,
} from "./tmat-accuracy-table";

export type CompletenessStatus = "complete" | "high" | "low" | "empty";
export type HourlySlotState = "filled" | "null_value" | "missing";
export type CompletenessDisplayMode = "hours" | "percent";
export type CompletenessStandardSortKey =
  | "companyCode"
  | "estate"
  | "deviceName"
  | "totalFilledHours"
  | "completenessPct";
export type CompletenessDateSortKey = `date:${string}`;
export type CompletenessSortKey =
  | CompletenessStandardSortKey
  | CompletenessDateSortKey;
export type EmptyDayFilter = "" | "has_empty" | "no_empty" | "has_full";

export const COMPLETENESS_SORT_TYPES: Record<
  CompletenessStandardSortKey,
  SortValueType
> = {
  companyCode: "text",
  estate: "text",
  deviceName: "text",
  totalFilledHours: "number",
  completenessPct: "number",
};

export interface CompletenessDateColumn {
  date: string;
  day: string;
  monthName: string;
  year: number;
  gisWeekId: number;
  weekShortName: string;
  weekStartDate: string;
  weekEndDate: string;
  isEndOfWeek: boolean;
  isTodayWib: boolean;
}

export interface CompletenessMonthGroup {
  monthName: string;
  year: number;
  colSpan: number;
}

export interface CompletenessWeekGroup {
  gisWeekId: number;
  weekShortName: string;
  startDate: string;
  endDate: string;
  colSpan: number;
}

export interface CompletenessDeviceRow {
  id: string;
  companyCode: string;
  deviceId: string;
  deviceName: string;
  estate: string;
  block: string;
  active: boolean;
  dailyCounts: Record<string, number>;
  totalFilledHours: number;
  expectedHours: number;
  completenessPct: number;
  fullDaysCount: number;
  emptyDaysCount: number;
  status: CompletenessStatus;
}

export interface CompletenessDailyTotal {
  date: string;
  filledHours: number;
  expectedHours: number;
  completenessPct: number;
  fullDevicesCount: number;
  emptyDevicesCount: number;
}

export interface CompletenessSummary {
  totalDevices: number;
  totalDays: number;
  totalExpectedHours: number;
  totalFilledHours: number;
  overallCompletenessPct: number;
  devicesFullCount: number;
  devicesIncompleteCount: number;
  devicesEmptyCount: number;
  latestDataDate: string | null;
  latestDataHour: number | null;
}

export interface CompletenessFilterOptions {
  companies: string[];
  estatesByCompany: Record<string, string[]>;
  allEstates: string[];
}

export interface CompletenessMatrixResponse {
  meta: {
    startDate: string;
    endDate: string;
    companyCode: string;
    estate: string;
    includeInactive: boolean;
    todayWib: string;
    maxDaysLimit: number;
  };
  summary: CompletenessSummary;
  dates: CompletenessDateColumn[];
  monthGroups: CompletenessMonthGroup[];
  weekGroups: CompletenessWeekGroup[];
  dailyTotals: Record<string, CompletenessDailyTotal>;
  devices: CompletenessDeviceRow[];
  filterOptions: CompletenessFilterOptions;
}

export interface HourlySlotDetail {
  hour: number;
  timeLabel: string;
  state: HourlySlotState;
  tmatValue: number | null;
  battery: number | null;
  signal: number | null;
  chRainfall: number | null;
}

export interface CompletenessDetailResponse {
  device: {
    id: string;
    companyCode: string;
    deviceId: string;
    deviceName: string;
    estate: string;
    block: string;
    active: boolean;
  };
  date: string;
  dateLabelId: string;
  isTodayWib: boolean;
  filledHours: number;
  nullValueHours: number;
  missingHours: number;
  incompleteHours: number;
  completenessPct: number;
  missingHourRanges: string[];
  slots: HourlySlotDetail[];
}

export interface CompletenessWeekRowInput {
  gisWeekId: number | string;
  weekName?: string;
  formattedName: string;
  startDate: string;
  endDate: string;
}

export interface CompletenessDeviceInput {
  id: string;
  companyCode: string;
  deviceId: string;
  deviceName: string;
  estate: string;
  block: string;
  active: boolean;
}

export interface CompletenessDailyCountInput {
  deviceId: string;
  recordDate: string;
  filledHours: number;
}

export interface BuildCompletenessMatrixInput {
  startDate: string;
  endDate: string;
  companyCode: string;
  estate: string;
  includeInactive: boolean;
  todayWib: string;
  devices: CompletenessDeviceInput[];
  dailyCounts: CompletenessDailyCountInput[];
  weeksRows: CompletenessWeekRowInput[];
  filterOptions: CompletenessFilterOptions;
  latestDataDate?: string | null;
  latestDataHour?: number | null;
}

export interface RawHourlyRowInput {
  recordHour: number;
  tmatValue: number | string | null | undefined;
  battery?: number | string | null | undefined;
  signal?: number | string | null | undefined;
  chRainfall?: number | string | null | undefined;
}

// shortcut: batas 90 hari per query langsung ke tmat_hourly, naikkan dengan tabel rekap harian jika perlu rentang tahunan
export const MAX_COMPLETENESS_DAYS = 90;
export const DEFAULT_COMPLETENESS_DAYS = 14;
export const HOURS_PER_DAY = 24;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MS_PER_DAY = 86_400_000;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const INDONESIAN_MONTHS = [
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
] as const;

const STATUS_COLORS: Record<CompletenessStatus, { hex: string; argb: string }> = {
  complete: { hex: "#86EFAC", argb: "FF86EFAC" },
  high: { hex: "#FEF08A", argb: "FFFEF08A" },
  low: { hex: "#FED7AA", argb: "FFFED7AA" },
  empty: { hex: "#FFD1D1", argb: "FFFFD1D1" },
};

function parseYmdToUtcMs(ymd: string): number {
  const m = YMD_RE.exec(ymd.trim());
  if (!m) {
    throw new Error(`Format tanggal tidak valid: ${ymd}`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Tanggal kalender tidak valid: ${ymd}`);
  }
  return ms;
}

function formatUtcMsToYmd(ms: number): string {
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidYmdDate(ymd: string): boolean {
  const m = YMD_RE.exec(ymd.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function getInclusiveDaysCount(startDate: string, endDate: string): number {
  const startMs = parseYmdToUtcMs(startDate);
  const endMs = parseYmdToUtcMs(endDate);
  return Math.floor((endMs - startMs) / MS_PER_DAY) + 1;
}

export function getWibTodayDateString(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  return formatUtcMsToYmd(
    Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate())
  );
}

export function getDefaultCompletenessRangeWib(
  days: number = DEFAULT_COMPLETENESS_DAYS,
  now: Date = new Date()
): { startDate: string; endDate: string } {
  const safeDays = Math.max(1, Math.min(MAX_COMPLETENESS_DAYS, Math.floor(days)));
  const endDate = getWibTodayDateString(now);
  const endMs = parseYmdToUtcMs(endDate);
  const startMs = endMs - (safeDays - 1) * MS_PER_DAY;
  return {
    startDate: formatUtcMsToYmd(startMs),
    endDate,
  };
}

export function formatTanggalIndonesia(ymd: string): string {
  if (!isValidYmdDate(ymd)) return ymd;
  const [, yearStr, monthStr, dayStr] = YMD_RE.exec(ymd.trim())!;
  const monthIdx = Number(monthStr) - 1;
  const dayNum = Number(dayStr);
  return `${dayNum} ${INDONESIAN_MONTHS[monthIdx]} ${yearStr}`;
}

export function formatAngkaId(val: number, decimals?: number): string {
  if (!Number.isFinite(val)) return "-";
  if (decimals !== undefined) {
    const factor = Math.pow(10, decimals);
    const rounded = Math.round((val + Number.EPSILON) * factor) / factor;
    const normalized = Object.is(rounded, -0) ? 0 : rounded;
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(normalized);
  }
  const normalized = Object.is(val, -0) ? 0 : val;
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(normalized);
}

export function classifyDayCompleteness(filledHours: number): CompletenessStatus {
  if (filledHours >= HOURS_PER_DAY) return "complete";
  if (filledHours >= 18) return "high";
  if (filledHours >= 1) return "low";
  return "empty";
}

export function classifyDeviceCompleteness(
  filledHours: number,
  expectedHours: number
): CompletenessStatus {
  if (expectedHours > 0 && filledHours >= expectedHours) return "complete";
  if (filledHours <= 0) return "empty";
  if (expectedHours > 0 && filledHours * 100 >= expectedHours * 75) return "high";
  return "low";
}

export function buildCalendarColumns(
  startDate: string,
  endDate: string,
  weeksRows: CompletenessWeekRowInput[],
  todayWib: string
): {
  dates: CompletenessDateColumn[];
  monthGroups: CompletenessMonthGroup[];
  weekGroups: CompletenessWeekGroup[];
} {
  const startMs = parseYmdToUtcMs(startDate);
  const endMs = parseYmdToUtcMs(endDate);
  if (startMs > endMs) {
    throw new Error("Tanggal mulai harus sama dengan atau sebelum tanggal selesai.");
  }

  const totalDays = Math.floor((endMs - startMs) / MS_PER_DAY) + 1;
  const dates: CompletenessDateColumn[] = [];

  for (let i = 0; i < totalDays; i++) {
    const curMs = startMs + i * MS_PER_DAY;
    const d = new Date(curMs);
    const dateStr = formatUtcMsToYmd(curMs);
    const monthIdx = d.getUTCMonth();
    const year = d.getUTCFullYear();
    const day = String(d.getUTCDate()).padStart(2, "0");

    const matchingWeek = weeksRows.find(
      (w) => dateStr >= w.startDate && dateStr <= w.endDate
    );

    let gisWeekId = 0;
    let weekShortName = "W?";
    let weekStartDate = dateStr;
    let weekEndDate = dateStr;
    let isEndOfWeek = i === totalDays - 1;

    if (matchingWeek) {
      gisWeekId = Number(matchingWeek.gisWeekId);
      weekStartDate = matchingWeek.startDate;
      weekEndDate = matchingWeek.endDate;
      weekShortName = matchingWeek.formattedName.replace(/\s*\d{4},\s*/, " ").trim();
      isEndOfWeek = dateStr === matchingWeek.endDate || i === totalDays - 1;
    }

    dates.push({
      date: dateStr,
      day,
      monthName: INDONESIAN_MONTHS[monthIdx],
      year,
      gisWeekId,
      weekShortName,
      weekStartDate,
      weekEndDate,
      isEndOfWeek,
      isTodayWib: dateStr === todayWib,
    });
  }

  const monthGroups: CompletenessMonthGroup[] = [];
  for (const d of dates) {
    const last = monthGroups[monthGroups.length - 1];
    if (last && last.monthName === d.monthName && last.year === d.year) {
      last.colSpan += 1;
    } else {
      monthGroups.push({
        monthName: d.monthName,
        year: d.year,
        colSpan: 1,
      });
    }
  }

  const weekGroups: CompletenessWeekGroup[] = [];
  for (const d of dates) {
    const last = weekGroups[weekGroups.length - 1];
    if (last && last.gisWeekId === d.gisWeekId) {
      last.colSpan += 1;
    } else {
      weekGroups.push({
        gisWeekId: d.gisWeekId,
        weekShortName: d.weekShortName,
        startDate: d.weekStartDate,
        endDate: d.weekEndDate,
        colSpan: 1,
      });
    }
  }

  return { dates, monthGroups, weekGroups };
}

function roundPct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function buildCompletenessMatrix(
  input: BuildCompletenessMatrixInput
): CompletenessMatrixResponse {
  const { dates, monthGroups, weekGroups } = buildCalendarColumns(
    input.startDate,
    input.endDate,
    input.weeksRows,
    input.todayWib
  );

  const countMap = new Map<string, Map<string, number>>();
  for (const row of input.dailyCounts) {
    let devMap = countMap.get(row.deviceId);
    if (!devMap) {
      devMap = new Map<string, number>();
      countMap.set(row.deviceId, devMap);
    }
    const clamped = Math.max(
      0,
      Math.min(HOURS_PER_DAY, Math.round(Number(row.filledHours) || 0))
    );
    devMap.set(row.recordDate, clamped);
  }

  const totalDays = dates.length;
  const expectedHoursPerDevice = totalDays * HOURS_PER_DAY;

  const devices: CompletenessDeviceRow[] = input.devices.map((dev) => {
    const devMap = countMap.get(dev.id);
    const dailyCounts: Record<string, number> = {};
    let totalFilledHours = 0;
    let fullDaysCount = 0;
    let emptyDaysCount = 0;

    for (const d of dates) {
      const count = devMap?.get(d.date) ?? 0;
      dailyCounts[d.date] = count;
      totalFilledHours += count;
      if (count >= HOURS_PER_DAY) fullDaysCount += 1;
      if (count === 0) emptyDaysCount += 1;
    }

    const completenessPct = roundPct(totalFilledHours, expectedHoursPerDevice);
    const status = classifyDeviceCompleteness(
      totalFilledHours,
      expectedHoursPerDevice
    );

    return {
      id: dev.id,
      companyCode: dev.companyCode,
      deviceId: dev.deviceId,
      deviceName: dev.deviceName,
      estate: dev.estate,
      block: dev.block,
      active: dev.active,
      dailyCounts,
      totalFilledHours,
      expectedHours: expectedHoursPerDevice,
      completenessPct,
      fullDaysCount,
      emptyDaysCount,
      status,
    };
  });

  const dailyTotals: Record<string, CompletenessDailyTotal> = {};
  const deviceCount = devices.length;
  const expectedPerDayAll = deviceCount * HOURS_PER_DAY;

  for (const d of dates) {
    let filledHours = 0;
    let fullDevicesCount = 0;
    let emptyDevicesCount = 0;

    for (const dev of devices) {
      const val = dev.dailyCounts[d.date] ?? 0;
      filledHours += val;
      if (val >= HOURS_PER_DAY) fullDevicesCount += 1;
      if (val === 0) emptyDevicesCount += 1;
    }

    dailyTotals[d.date] = {
      date: d.date,
      filledHours,
      expectedHours: expectedPerDayAll,
      completenessPct: roundPct(filledHours, expectedPerDayAll),
      fullDevicesCount,
      emptyDevicesCount,
    };
  }

  let totalFilledHours = 0;
  let devicesFullCount = 0;
  let devicesIncompleteCount = 0;
  let devicesEmptyCount = 0;

  for (const dev of devices) {
    totalFilledHours += dev.totalFilledHours;
    if (dev.status === "complete") {
      devicesFullCount += 1;
    } else if (dev.status === "empty") {
      devicesEmptyCount += 1;
    } else {
      devicesIncompleteCount += 1;
    }
  }

  const totalExpectedHours = deviceCount * expectedHoursPerDevice;

  return {
    meta: {
      startDate: input.startDate,
      endDate: input.endDate,
      companyCode: input.companyCode,
      estate: input.estate,
      includeInactive: input.includeInactive,
      todayWib: input.todayWib,
      maxDaysLimit: MAX_COMPLETENESS_DAYS,
    },
    summary: {
      totalDevices: deviceCount,
      totalDays,
      totalExpectedHours,
      totalFilledHours,
      overallCompletenessPct: roundPct(totalFilledHours, totalExpectedHours),
      devicesFullCount,
      devicesIncompleteCount,
      devicesEmptyCount,
      latestDataDate: input.latestDataDate ?? null,
      latestDataHour: input.latestDataHour ?? null,
    },
    dates,
    monthGroups,
    weekGroups,
    dailyTotals,
    devices,
    filterOptions: input.filterOptions,
  };
}

function formatHourDot(hour: number): string {
  return `${String(hour).padStart(2, "0")}.00`;
}

export function formatMissingHourRanges(hours: number[]): string[] {
  const uniqueSorted = Array.from(
    new Set(
      hours.filter((h) => Number.isInteger(h) && h >= 0 && h < HOURS_PER_DAY)
    )
  ).sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return [];

  const ranges: string[] = [];
  let rangeStart = uniqueSorted[0];
  let rangeEnd = uniqueSorted[0];

  for (let i = 1; i < uniqueSorted.length; i++) {
    const cur = uniqueSorted[i];
    if (cur === rangeEnd + 1) {
      rangeEnd = cur;
    } else {
      ranges.push(
        rangeEnd > rangeStart
          ? `${formatHourDot(rangeStart)} sampai ${formatHourDot(rangeEnd)}`
          : formatHourDot(rangeStart)
      );
      rangeStart = cur;
      rangeEnd = cur;
    }
  }

  ranges.push(
    rangeEnd > rangeStart
      ? `${formatHourDot(rangeStart)} sampai ${formatHourDot(rangeEnd)}`
      : formatHourDot(rangeStart)
  );

  return ranges;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = typeof val === "number" ? val : Number(val);
  return Number.isFinite(num) ? num : null;
}

export function buildHourlyDetailSlots(rawRows: RawHourlyRowInput[]): {
  slots: HourlySlotDetail[];
  filledHours: number;
  nullValueHours: number;
  missingHours: number;
  incompleteHours: number;
  completenessPct: number;
  missingHourRanges: string[];
} {
  const byHour = new Map<number, RawHourlyRowInput>();
  for (const row of rawRows) {
    if (
      !Number.isInteger(row.recordHour) ||
      row.recordHour < 0 ||
      row.recordHour >= HOURS_PER_DAY
    ) {
      continue;
    }
    const existing = byHour.get(row.recordHour);
    const incomingVal = toNullableNumber(row.tmatValue);
    if (!existing || incomingVal !== null) {
      byHour.set(row.recordHour, row);
    }
  }

  const slots: HourlySlotDetail[] = [];
  let filledHours = 0;
  let nullValueHours = 0;
  const incompleteHoursList: number[] = [];

  for (let hour = 0; hour < HOURS_PER_DAY; hour++) {
    const timeLabel = formatHourDot(hour);
    const row = byHour.get(hour);
    if (!row) {
      slots.push({
        hour,
        timeLabel,
        state: "missing",
        tmatValue: null,
        battery: null,
        signal: null,
        chRainfall: null,
      });
      incompleteHoursList.push(hour);
      continue;
    }

    const tmatValue = toNullableNumber(row.tmatValue);
    const state: HourlySlotState = tmatValue !== null ? "filled" : "null_value";
    if (state === "filled") {
      filledHours += 1;
    } else {
      nullValueHours += 1;
      incompleteHoursList.push(hour);
    }

    slots.push({
      hour,
      timeLabel,
      state,
      tmatValue,
      battery: toNullableNumber(row.battery),
      signal: toNullableNumber(row.signal),
      chRainfall: toNullableNumber(row.chRainfall),
    });
  }

  const missingHours = HOURS_PER_DAY - filledHours - nullValueHours;
  const incompleteHours = HOURS_PER_DAY - filledHours;

  return {
    slots,
    filledHours,
    nullValueHours,
    missingHours,
    incompleteHours,
    completenessPct: roundPct(filledHours, HOURS_PER_DAY),
    missingHourRanges: formatMissingHourRanges(incompleteHoursList),
  };
}

interface VisibleDailyFooterStat {
  avgHours: number;
  pct: number;
}

function computeVisibleSummaryStats(
  dates: CompletenessDateColumn[],
  visibleDevices: CompletenessDeviceRow[]
): {
  dailyStats: Record<string, VisibleDailyFooterStat>;
  totalFilledHours: number;
  totalExpectedHours: number;
  overallPct: number;
} {
  const dailyStats: Record<string, VisibleDailyFooterStat> = {};
  const count = visibleDevices.length;

  for (const d of dates) {
    let daySum = 0;
    for (const dev of visibleDevices) {
      daySum += dev.dailyCounts[d.date] ?? 0;
    }
    dailyStats[d.date] = {
      avgHours: count > 0 ? Math.round((daySum / count) * 10) / 10 : 0,
      pct: roundPct(daySum, count * HOURS_PER_DAY),
    };
  }

  let totalFilledHours = 0;
  let totalExpectedHours = 0;
  for (const dev of visibleDevices) {
    totalFilledHours += dev.totalFilledHours;
    totalExpectedHours += dev.expectedHours;
  }

  return {
    dailyStats,
    totalFilledHours,
    totalExpectedHours,
    overallPct: roundPct(totalFilledHours, totalExpectedHours),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatCellDisplay(
  filledHours: number,
  displayMode: CompletenessDisplayMode
): string {
  if (displayMode === "percent") {
    const pct = roundPct(filledHours, HOURS_PER_DAY);
    return `${formatAngkaId(pct, 0)}%`;
  }
  return String(filledHours);
}

export async function exportCompletenessExcel(
  data: CompletenessMatrixResponse,
  visibleDevices: CompletenessDeviceRow[],
  displayMode: CompletenessDisplayMode
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "IoT Portal";
  wb.created = new Date();

  const ws = wb.addWorksheet("Kelengkapan IoT", {
    views: [{ showGridLines: true }],
  });

  const numDays = data.dates.length;
  const fixedLeftCols = 3;
  const totalHoursCol = fixedLeftCols + numDays + 1;
  const pctCol = fixedLeftCols + numDays + 2;

  ws.addRow(["Laporan kelengkapan data TMAT per jam"]);
  ws.addRow([
    `Periode: ${formatTanggalIndonesia(data.meta.startDate)} sampai ${formatTanggalIndonesia(data.meta.endDate)} (Target 24 jam per hari, 00.00 sampai 23.00 WIB)`,
  ]);
  ws.addRow([]);

  ws.getCell("A1").font = { name: "Arial", size: 13, bold: true };
  ws.getCell("A2").font = { name: "Arial", size: 10, italic: true };

  // Row 4: Month headers
  const r4: string[] = ["Perusahaan", "Estate / Blok", "Perangkat"];
  for (const mg of data.monthGroups) {
    r4.push(`${mg.monthName} ${mg.year}`);
    for (let i = 1; i < mg.colSpan; i++) r4.push("");
  }
  r4.push("Total jam", "Kelengkapan");
  ws.addRow(r4);

  // Row 5: GIS Week headers
  const r5: string[] = ["", "", ""];
  for (const wg of data.weekGroups) {
    r5.push(wg.weekShortName);
    for (let i = 1; i < wg.colSpan; i++) r5.push("");
  }
  r5.push("", "");
  ws.addRow(r5);

  // Row 6: Day headers
  const r6: string[] = ["", "", ""];
  for (const d of data.dates) {
    r6.push(d.day);
  }
  r6.push("", "");
  ws.addRow(r6);

  // Merge fixed columns
  ws.mergeCells(4, 1, 6, 1);
  ws.mergeCells(4, 2, 6, 2);
  ws.mergeCells(4, 3, 6, 3);
  ws.mergeCells(4, totalHoursCol, 6, totalHoursCol);
  ws.mergeCells(4, pctCol, 6, pctCol);

  // Merge month and week colspans
  let curCol = fixedLeftCols + 1;
  for (const mg of data.monthGroups) {
    if (mg.colSpan > 1) {
      ws.mergeCells(4, curCol, 4, curCol + mg.colSpan - 1);
    }
    curCol += mg.colSpan;
  }

  curCol = fixedLeftCols + 1;
  for (const wg of data.weekGroups) {
    if (wg.colSpan > 1) {
      ws.mergeCells(5, curCol, 5, curCol + wg.colSpan - 1);
    }
    curCol += wg.colSpan;
  }

  // Style header rows 4-6
  for (let r = 4; r <= 6; r++) {
    const row = ws.getRow(r);
    row.height = 20;
    for (let c = 1; c <= pctCol; c++) {
      const cell = row.getCell(c);
      cell.font = { name: "Arial", size: 9, bold: true };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

      if (r === 4) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFCBD5E1" },
        };
      } else if (r === 5) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFEF08A" },
        };
      } else {
        const isToday =
          c > fixedLeftCols &&
          c <= fixedLeftCols + numDays &&
          data.dates[c - fixedLeftCols - 1]?.isTodayWib;
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: isToday ? "FFFFE600" : "FFF8FAFC" },
        };
      }

      const isEndOfWeek =
        c > fixedLeftCols &&
        c <= fixedLeftCols + numDays &&
        data.dates[c - fixedLeftCols - 1]?.isEndOfWeek;
      const baseBorder =
        isEndOfWeek || c === fixedLeftCols || c === pctCol
          ? borderMediumRight
          : borderThin;
      cell.border = {
        ...baseBorder,
        bottom: { style: r === 6 ? "medium" : "thin", color: { argb: "FF000000" } },
      };
    }
  }

  // Device rows
  for (const dev of visibleDevices) {
    const rowVals: Array<string | number> = [
      dev.companyCode,
      `${dev.estate} / ${dev.block}`,
      `${dev.deviceName} (${dev.deviceId})`,
    ];

    for (const d of data.dates) {
      const count = dev.dailyCounts[d.date] ?? 0;
      rowVals.push(
        displayMode === "percent" ? count / HOURS_PER_DAY : count
      );
    }

    rowVals.push(dev.totalFilledHours);
    rowVals.push(dev.completenessPct / 100);

    const addedRow = ws.addRow(rowVals);
    addedRow.height = 19;

    for (let c = 1; c <= pctCol; c++) {
      const cell = addedRow.getCell(c);
      cell.font = { name: "Arial", size: 9 };

      if (c <= fixedLeftCols) {
        cell.alignment = {
          vertical: "middle",
          horizontal: c === 1 ? "center" : "left",
        };
        if (c === 1) {
          cell.font = { name: "Arial", size: 9, bold: true };
        }
        cell.border = c === fixedLeftCols ? borderMediumRight : borderThin;
      } else if (c <= fixedLeftCols + numDays) {
        const dateIdx = c - fixedLeftCols - 1;
        const d = data.dates[dateIdx];
        const count = dev.dailyCounts[d.date] ?? 0;
        const status = classifyDayCompleteness(count);

        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: STATUS_COLORS[status].argb },
        };
        cell.numFmt = displayMode === "percent" ? "0%" : "0";
        cell.border = d.isEndOfWeek ? borderMediumRight : borderThin;
      } else if (c === totalHoursCol) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.font = { name: "Arial", size: 9, bold: true };
        cell.numFmt = "#,##0";
        cell.border = borderThin;
      } else {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.font = { name: "Arial", size: 9, bold: true };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: STATUS_COLORS[dev.status].argb },
        };
        cell.numFmt = "0.0%";
        cell.border = borderMediumRight;
      }
    }
  }

  // Footer summary row
  const visibleSummary = computeVisibleSummaryStats(data.dates, visibleDevices);
  const footerVals: Array<string | number> = ["Rata-rata harian", "", ""];
  for (const d of data.dates) {
    const stat = visibleSummary.dailyStats[d.date];
    footerVals.push(
      displayMode === "percent" ? stat.pct / 100 : stat.avgHours
    );
  }
  footerVals.push(visibleSummary.totalFilledHours);
  footerVals.push(visibleSummary.overallPct / 100);

  const footerRow = ws.addRow(footerVals);
  footerRow.height = 20;
  ws.mergeCells(footerRow.number, 1, footerRow.number, fixedLeftCols);

  for (let c = 1; c <= pctCol; c++) {
    const cell = footerRow.getCell(c);
    cell.font = { name: "Arial", size: 9, bold: true };
    cell.alignment = {
      vertical: "middle",
      horizontal: c <= fixedLeftCols ? "left" : "center",
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF1F5F9" },
    };

    const isEndOfWeek =
      c > fixedLeftCols &&
      c <= fixedLeftCols + numDays &&
      data.dates[c - fixedLeftCols - 1]?.isEndOfWeek;
    const baseBorder =
      isEndOfWeek || c === fixedLeftCols || c === pctCol
        ? borderMediumRight
        : borderThin;
    cell.border = {
      ...baseBorder,
      top: { style: "medium", color: { argb: "FF000000" } },
      bottom: { style: "medium", color: { argb: "FF000000" } },
    };

    if (c > fixedLeftCols && c <= fixedLeftCols + numDays) {
      cell.numFmt = displayMode === "percent" ? "0.0%" : "0.0";
    } else if (c === totalHoursCol) {
      cell.numFmt = "#,##0";
    } else if (c === pctCol) {
      cell.numFmt = "0.0%";
    }
  }

  // Column widths
  ws.getColumn(1).width = 14;
  ws.getColumn(2).width = 18;
  ws.getColumn(3).width = 28;
  for (let c = fixedLeftCols + 1; c <= fixedLeftCols + numDays; c++) {
    ws.getColumn(c).width = displayMode === "percent" ? 7.5 : 5.5;
  }
  ws.getColumn(totalHoursCol).width = 11;
  ws.getColumn(pctCol).width = 13;

  const fileName = `Kelengkapan_Data_IoT_${data.meta.startDate}_sampai_${data.meta.endDate}.xlsx`;
  await downloadExcelWorkbook(wb, fileName);
}

export function buildCompletenessClipboardData(
  data: CompletenessMatrixResponse,
  visibleDevices: CompletenessDeviceRow[],
  displayMode: CompletenessDisplayMode
): { html: string; tsv: string } {
  const tsvLines: string[] = [];

  // TSV Header Row 1: Months
  const r1: string[] = ["Perusahaan", "Estate / Blok", "Perangkat"];
  for (const mg of data.monthGroups) {
    r1.push(`${mg.monthName} ${mg.year}`);
    for (let i = 1; i < mg.colSpan; i++) r1.push("");
  }
  r1.push("Total jam", "Kelengkapan");
  tsvLines.push(r1.join("\t"));

  // TSV Header Row 2: Weeks
  const r2: string[] = ["", "", ""];
  for (const wg of data.weekGroups) {
    r2.push(wg.weekShortName);
    for (let i = 1; i < wg.colSpan; i++) r2.push("");
  }
  r2.push("", "");
  tsvLines.push(r2.join("\t"));

  // TSV Header Row 3: Days
  const r3: string[] = ["", "", ""];
  for (const d of data.dates) {
    r3.push(d.day);
  }
  r3.push("", "");
  tsvLines.push(r3.join("\t"));

  // TSV Data rows
  for (const dev of visibleDevices) {
    const line: string[] = [
      dev.companyCode,
      `${dev.estate} / ${dev.block}`,
      `${dev.deviceName} (${dev.deviceId})`,
    ];
    for (const d of data.dates) {
      const count = dev.dailyCounts[d.date] ?? 0;
      line.push(formatCellDisplay(count, displayMode));
    }
    line.push(String(dev.totalFilledHours));
    line.push(`${formatAngkaId(dev.completenessPct, 1)}%`);
    tsvLines.push(line.join("\t"));
  }

  // TSV Footer row
  const visibleSummary = computeVisibleSummaryStats(data.dates, visibleDevices);
  const footerLine: string[] = ["Rata-rata harian", "", ""];
  for (const d of data.dates) {
    const stat = visibleSummary.dailyStats[d.date];
    footerLine.push(
      displayMode === "percent"
        ? `${formatAngkaId(stat.pct, 1)}%`
        : formatAngkaId(stat.avgHours, 1)
    );
  }
  footerLine.push(String(visibleSummary.totalFilledHours));
  footerLine.push(`${formatAngkaId(visibleSummary.overallPct, 1)}%`);
  tsvLines.push(footerLine.join("\t"));

  // HTML Table
  let html = `<table border="1" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:11px;color:#000000;">`;
  html += `<thead>`;
  html += `<tr style="background:#CBD5E1;font-weight:bold;text-align:center;">`;
  html += `<th rowspan="3">Perusahaan</th><th rowspan="3">Estate / Blok</th><th rowspan="3">Perangkat</th>`;
  for (const mg of data.monthGroups) {
    html += `<th colspan="${mg.colSpan}">${escapeHtml(`${mg.monthName} ${mg.year}`)}</th>`;
  }
  html += `<th rowspan="3">Total jam</th><th rowspan="3">Kelengkapan</th></tr>`;

  html += `<tr style="background:#FEF08A;font-weight:bold;text-align:center;">`;
  for (const wg of data.weekGroups) {
    html += `<th colspan="${wg.colSpan}">${escapeHtml(wg.weekShortName)}</th>`;
  }
  html += `</tr>`;

  html += `<tr style="background:#F8FAFC;font-weight:bold;text-align:center;">`;
  for (const d of data.dates) {
    const bg = d.isTodayWib ? "#FFE600" : "#F8FAFC";
    html += `<th style="background:${bg};">${escapeHtml(d.day)}</th>`;
  }
  html += `</tr></thead><tbody>`;

  for (const dev of visibleDevices) {
    html += `<tr>`;
    html += `<td style="font-weight:bold;text-align:center;">${escapeHtml(dev.companyCode)}</td>`;
    html += `<td>${escapeHtml(`${dev.estate} / ${dev.block}`)}</td>`;
    html += `<td>${escapeHtml(`${dev.deviceName} (${dev.deviceId})`)}</td>`;
    for (const d of data.dates) {
      const count = dev.dailyCounts[d.date] ?? 0;
      const status = classifyDayCompleteness(count);
      const bg = STATUS_COLORS[status].hex;
      html += `<td style="background:${bg};text-align:center;">${escapeHtml(
        formatCellDisplay(count, displayMode)
      )}</td>`;
    }
    const devBg = STATUS_COLORS[dev.status].hex;
    html += `<td style="font-weight:bold;text-align:center;">${dev.totalFilledHours}</td>`;
    html += `<td style="background:${devBg};font-weight:bold;text-align:center;">${escapeHtml(
      `${formatAngkaId(dev.completenessPct, 1)}%`
    )}</td>`;
    html += `</tr>`;
  }

  html += `</tbody><tfoot><tr style="background:#F1F5F9;font-weight:bold;">`;
  html += `<td colspan="3">Rata-rata harian</td>`;
  for (const d of data.dates) {
    const stat = visibleSummary.dailyStats[d.date];
    const text =
      displayMode === "percent"
        ? `${formatAngkaId(stat.pct, 1)}%`
        : formatAngkaId(stat.avgHours, 1);
    html += `<td style="text-align:center;">${escapeHtml(text)}</td>`;
  }
  html += `<td style="text-align:center;">${visibleSummary.totalFilledHours}</td>`;
  html += `<td style="text-align:center;">${escapeHtml(
    `${formatAngkaId(visibleSummary.overallPct, 1)}%`
  )}</td>`;
  html += `</tr></tfoot></table>`;

  return { html, tsv: tsvLines.join("\n") };
}

const idCollator = new Intl.Collator("id-ID", {
  numeric: true,
  sensitivity: "base",
});

export function matchesEmptyDayFilter(
  row: CompletenessDeviceRow,
  filter: EmptyDayFilter
): boolean {
  if (filter === "") return true;
  if (filter === "has_empty") return row.emptyDaysCount > 0;
  if (filter === "no_empty") return row.emptyDaysCount === 0;
  return row.fullDaysCount > 0;
}

export function sortCompletenessDevices(
  rows: readonly CompletenessDeviceRow[],
  sort: SortState<CompletenessSortKey> | null
): CompletenessDeviceRow[] {
  if (!sort) return [...rows];

  const factor = sort.dir === "asc" ? 1 : -1;

  if (sort.key.startsWith("date:")) {
    const dateStr = sort.key.slice(5);
    return [...rows].sort((a, b) => {
      const valA = a.dailyCounts[dateStr] ?? 0;
      const valB = b.dailyCounts[dateStr] ?? 0;
      if (valA !== valB) {
        return (valA - valB) * factor;
      }
      const cmpCompany = idCollator.compare(a.companyCode, b.companyCode);
      if (cmpCompany !== 0) return cmpCompany;
      const cmpEstate = idCollator.compare(a.estate, b.estate);
      if (cmpEstate !== 0) return cmpEstate;
      return idCollator.compare(a.deviceName, b.deviceName);
    });
  }

  if (sort.key === "estate") {
    return [...rows].sort((a, b) => {
      const cmpEstate = idCollator.compare(a.estate, b.estate) * factor;
      if (cmpEstate !== 0) return cmpEstate;
      return idCollator.compare(a.block, b.block) * factor;
    });
  }

  return sortRows(
    rows,
    sort as SortState<CompletenessStandardSortKey>,
    COMPLETENESS_SORT_TYPES
  );
}
