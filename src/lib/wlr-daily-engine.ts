import { isValidYmd, shiftYmdDate } from "./whatsapp-daily-engine";

export interface RegionRegistryEntry {
  code: string;
  label: string;
  shortLabel: string;
  companyCode: string;
  wmAreaId: number;
}

export const REGION_REGISTRY: RegionRegistryEntry[] = [
  {
    code: "region_1",
    label: "Region 1 (THIP Pulau A)",
    shortLabel: "Region 1",
    companyCode: "PT.THIP",
    wmAreaId: 1,
  },
];

export interface WlrChartStationConfig {
  stationId: string;
  stationName: string;
  color: string;
  displayOrder: number;
  symbol?: "circle" | "triangle" | string;
}

export interface WlrWaStationRef {
  label: string;
  stationId: string;
  stationName: string;
}

export interface WlrWaTargetGroup {
  targetLabel: string;
  targetMdpl: number;
  stations: WlrWaStationRef[];
}

export interface WlrGraphConfig {
  graphKey: string;
  regionCode: string;
  displayOrder: number;
  wmAreaId: number;
  wlrGraphId: number;
  title: string;
  waHeader: string;
  yMin: number;
  yMax: number;
  yStep: number;
  tmasTarget: number;
  noteText: string;
  rainEstates: string[];
  chartStations: WlrChartStationConfig[];
  waGroups: WlrWaTargetGroup[];
  outletNotes: string[];
  active: boolean;
}

export interface WlrDailyReading {
  stationId: string;
  stationName: string;
  recordDate: string;
  rawLevelMdpl: number | null;
  manualLevelMdpl: number | null;
  effectiveLevelMdpl: number | null;
  syncedAt: string | null;
  updatedAt: string | null;
}

export interface WlrStationDaySummary {
  label: string;
  stationId: string;
  stationName: string;
  yesterdayMdpl: number | null;
  todayMdpl: number | null;
  rawYesterdayMdpl: number | null;
  rawTodayMdpl: number | null;
  manualYesterdayMdpl: number | null;
  manualTodayMdpl: number | null;
  diffCm: number | null;
  diffFormatted: string;
}

export interface WlrGroupSummary {
  targetLabel: string;
  targetMdpl: number;
  stations: WlrStationDaySummary[];
}

export interface WlrGraphPayload {
  config: WlrGraphConfig;
  dates: string[];
  todayDate: string;
  yesterdayDate: string;
  seriesByStation: Record<string, (number | null)[]>;
  avgRainfallByDate: (number | null)[];
  rainfallEstateCounts: number[];
  waSummaryGroups: WlrGroupSummary[];
  whatsappText: string;
  lastSyncedAt: string | null;
}

export interface WlrDailyReportResponse {
  regionCode: string;
  reportDate: string;
  yesterdayDate: string;
  windowStartDate: string;
  graphs: WlrGraphPayload[];
  hasCredentials: boolean;
  lastSyncedAt: string | null;
}

export const DEFAULT_WLR_GRAPHS: WlrGraphConfig[] = [
  {
    graphKey: "kut2_kut1",
    regionCode: "region_1",
    displayOrder: 1,
    wmAreaId: 1,
    wlrGraphId: 6,
    title: "Flow Utama - KUT2 / KUT1 (12,920 Ha.)",
    waHeader: "Berikut Laporan WLP KUT2/KUT1",
    yMin: 4.6,
    yMax: 6.4,
    yStep: 0.2,
    tmasTarget: 5.55,
    noteText: "Rambu air sepanjang KUT2 / KUT1",
    rainEstates: ["MER", "RAM", "KEP", "SUN", "SEN"],
    chartStations: [
      { stationId: "RSRAM-1369-147", stationName: "RA 02-5703A", color: "#0BEAF2", displayOrder: 1, symbol: "circle" },
      { stationId: "RSMER-1367-207", stationName: "RA 01-7203", color: "#008000", displayOrder: 2, symbol: "circle" },
      { stationId: "RSKEP-1421-277", stationName: "RA 03-4303", color: "#000000", displayOrder: 3, symbol: "triangle" },
      { stationId: "RSSEN-1361-419", stationName: "RA 09-18", color: "#FF0000", displayOrder: 4, symbol: "circle" },
      { stationId: "RSSUN-1381-149", stationName: "RA 06-3003", color: "#29DDC2", displayOrder: 5, symbol: "circle" },
      { stationId: "RSKEP-1365-151", stationName: "RA 03-5003", color: "#F59DB9", displayOrder: 6, symbol: "circle" },
    ],
    waGroups: [
      {
        targetLabel: "Target level",
        targetMdpl: 5.55,
        stations: [
          { label: "Meranti", stationId: "RSMER-1367-207", stationName: "RA 01-7203" },
          { label: "Kempas", stationId: "RSKEP-1421-277", stationName: "RA 03-4303" },
          { label: "Sungkai", stationId: "RSSUN-1381-149", stationName: "RA 06-3003" },
          { label: "Sentigi", stationId: "RSSEN-1361-419", stationName: "RA 09-18" },
        ],
      },
    ],
    outletNotes: [
      "Sentigi : Pintu air KSU terbuka 2 pintu",
      "Sentigi : Weir beton 1 terbuka",
      "Sentigi : Siphon Gravitasi tidak aktif",
      "Ramin : Weir HDPE 60-02 terbuka",
      "Ramin : Weir Besi terbuka",
    ],
    active: true,
  },
  {
    graphKey: "kut3_kut4",
    regionCode: "region_1",
    displayOrder: 2,
    wmAreaId: 1,
    wlrGraphId: 110,
    title: "Flow Utama - KUT3 / KUT4 (11,820 Ha.)",
    waHeader: "Berikut Laporan WLP KUT3/KUT4",
    yMin: 2.5,
    yMax: 3.8,
    yStep: 0.2,
    tmasTarget: 2.81,
    noteText: "",
    rainEstates: ["PUL", "CEN", "TEB", "NAS", "MHO"],
    chartStations: [
      { stationId: "RSNAS-1407-323", stationName: "RA 07-5209A", color: "#FF0000", displayOrder: 1, symbol: "circle" },
      { stationId: "RSCEN-1545-342", stationName: "RA 11-OVERFLOW", color: "#5DA667", displayOrder: 2, symbol: "circle" },
      { stationId: "RSCEN-1385-046", stationName: "RA 11-0922", color: "#32E9FE", displayOrder: 3, symbol: "circle" },
      { stationId: "RSMHO-1374-055", stationName: "RA 08-3209", color: "#BF7810", displayOrder: 4, symbol: "circle" },
      { stationId: "RSPUL-1377-095", stationName: "RA 10-2915", color: "#000000", displayOrder: 5, symbol: "triangle" },
      { stationId: "RSTEB-1371-143", stationName: "RA 05-5808", color: "#0000FF", displayOrder: 6, symbol: "circle" },
    ],
    waGroups: [
      {
        targetLabel: "Target level KUT3",
        targetMdpl: 3.01,
        stations: [
          { label: "Tembusu", stationId: "RSTEB-1371-143", stationName: "RA 05-5808" },
          { label: "Nagasari", stationId: "RSNAS-1407-323", stationName: "RA 07-5209A" },
          { label: "Mahoni", stationId: "RSMHO-1374-055", stationName: "RA 08-3209" },
        ],
      },
      {
        targetLabel: "Target level KUT4",
        targetMdpl: 2.81,
        stations: [
          { label: "Pulai", stationId: "RSPUL-1377-095", stationName: "RA 10-2915" },
        ],
      },
    ],
    outletNotes: [
      "Pulai : Pintu air KCB 14 tertutup",
      "Pulai : Syphon Grav aktif 9 unit",
      "Pulai : Weir HDPE Seraya tertutup",
      "Nagasari : Gorong2 (45/46-09) terbuka",
      "Cendana : Overflow terbuka 13 pintu",
    ],
    active: true,
  },
];

/**
 * Default WLP date is today's date in WIB (Asia/Jakarta), which is +1 day from Pasang Surut TMAS default.
 */
export function getDefaultWlrReportDateWib(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Build an ordered array of N (default 30) YYYY-MM-DD dates ending on `endDate`.
 */
export function buildDateRange30(endDate: string, length = 30): string[] {
  if (!isValidYmd(endDate) || length <= 0) return [];
  const dates: string[] = [];
  for (let offset = -(length - 1); offset <= 0; offset += 1) {
    dates.push(shiftYmdDate(endDate, offset));
  }
  return dates;
}

/**
 * Format DD-Mon for X-axis ticks (e.g., 2026-12-17 -> 17-Dec).
 */
const SHORT_MONTHS_EN = [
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
] as const;

export function formatShortWlrDateLabel(ymd: string): { dayMonth: string; year: string } {
  const [y, m, d] = ymd.split("-");
  const monthIdx = Number(m) - 1;
  const mon = SHORT_MONTHS_EN[monthIdx] ?? m;
  return {
    dayMonth: `${d}-${mon}`,
    year: y,
  };
}

/**
 * Compute daily level difference in centimeters: Math.round((today - yesterday) * 100).
 */
export function calculateDiffCm(
  yesterdayMdpl: number | null,
  todayMdpl: number | null
): { diffCm: number | null; formatted: string } {
  if (
    yesterdayMdpl === null ||
    todayMdpl === null ||
    !Number.isFinite(yesterdayMdpl) ||
    !Number.isFinite(todayMdpl)
  ) {
    return { diffCm: null, formatted: "(-)" };
  }
  const diffCm = Math.round((todayMdpl - yesterdayMdpl) * 100);
  if (diffCm > 0) return { diffCm, formatted: `(+${diffCm} cm)` };
  if (diffCm < 0) return { diffCm, formatted: `(${diffCm} cm)` };
  return { diffCm: 0, formatted: "(0 cm)" };
}

export function formatMdpl(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  return `${value.toFixed(2)} Mdpl`;
}

/**
 * Average rainfall across configured estates for each date in `dates`.
 */
export function computeDailyAvgRainfall(
  rainEstates: string[],
  dates: string[],
  rainfallByEstateDate: Map<string, number>
): { values: (number | null)[]; counts: number[] } {
  if (rainEstates.length === 0) {
    return {
      values: dates.map(() => null),
      counts: dates.map(() => 0),
    };
  }

  const values: (number | null)[] = [];
  const counts: number[] = [];

  for (const d of dates) {
    let sum = 0;
    let presentCount = 0;
    for (const est of rainEstates) {
      const val = rainfallByEstateDate.get(`${est}::${d}`);
      if (typeof val === "number" && Number.isFinite(val)) {
        sum += val;
        presentCount += 1;
      }
    }
    counts.push(presentCount);
    if (presentCount === 0) {
      values.push(0);
    } else {
      values.push(Number((sum / rainEstates.length).toFixed(2)));
    }
  }

  return { values, counts };
}

/**
 * Build WhatsApp-ready plain text matching the field operator format for WLP Flow Utama reports.
 */
export function buildWlrWhatsappText(
  config: WlrGraphConfig,
  summaryGroups: WlrGroupSummary[]
): string {
  const lines: string[] = [config.waHeader.trim(), ""];

  summaryGroups.forEach((group, groupIdx) => {
    lines.push(`${group.targetLabel} : ${group.targetMdpl.toFixed(2)} Mdpl`);
    group.stations.forEach((st, stIdx) => {
      lines.push(st.label);
      lines.push(`Kemaren : ${formatMdpl(st.yesterdayMdpl)}`);
      lines.push(`Hari ini : ${formatMdpl(st.todayMdpl)}`);
      lines.push(`Selisih : ${st.diffFormatted}`);
      const isLastStationInGroup = stIdx === group.stations.length - 1;
      const isLastGroup = groupIdx === summaryGroups.length - 1;
      if (!isLastStationInGroup || !isLastGroup) {
        lines.push("");
      }
    });
  });

  const cleanNotes = config.outletNotes
    .map((n) => n.trim())
    .filter((n) => n.length > 0);
  if (cleanNotes.length > 0) {
    lines.push("");
    for (const note of cleanNotes) {
      lines.push(note);
    }
  }

  return lines.join("\n");
}
