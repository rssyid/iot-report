import { and, asc, eq, gte, inArray, lte, sql as drizzleSql } from "drizzle-orm";
import { db } from "@/db";
import { wlrWaDaily, wlrWaGraphs, wlrWaRainfall } from "@/db/schema";
import { ensureWhatsappDailyTables } from "./whatsapp-daily-ddl";
import {
  isValidYmd,
  shiftYmdDate,
} from "./whatsapp-daily-engine";
import { hasGisCredentialsConfigured } from "./tmat-accuracy-query";
import {
  buildDateRange30,
  buildWlrWhatsappText,
  calculateDiffCm,
  computeDailyAvgRainfall,
  getDefaultWlrReportDateWib,
  parseWlrStationMeasureRow,
  parseYmdInWib,
  type WlrChartStationConfig,
  type WlrDailyReportResponse,
  type WlrGraphConfig,
  type WlrGraphPayload,
  type WlrGroupSummary,
  type WlrWaTargetGroup,
} from "./wlr-daily-engine";

const WLR_BASE_URL = "https://app.gis-div.com/WLR";
const WLR_WS_URL = `${WLR_BASE_URL}/Service/webservice.asmx`;
const SYNC_TIMEOUT_MS = 28_000;

function parseAsmxPayload(json: unknown): unknown[] {
  if (!json || typeof json !== "object") return [];
  const d = (json as { d?: unknown }).d;
  if (Array.isArray(d)) return d;
  if (typeof d === "string") {
    try {
      const parsed = JSON.parse(d);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function callWlrAsmx(
  method: string,
  payload: Record<string, unknown>,
  timeoutMs = SYNC_TIMEOUT_MS
): Promise<{ ok: boolean; status: number; rows: unknown[]; rawError?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${WLR_WS_URL}/${method}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        rows: [],
        rawError: `HTTP ${res.status}`,
      };
    }
    const json = await res.json();
    return {
      ok: true,
      status: res.status,
      rows: parseAsmxPayload(json),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      rows: [],
      rawError: err instanceof Error ? err.message : "Network error",
    };
  } finally {
    clearTimeout(timer);
  }
}

function pickNumberField(row: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const v = row[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "") {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function extractWlrDateYmd(row: Record<string, unknown>): string | null {
  for (const key of [
    "measurementDateFormat",
    "measurementDate",
    "Date",
    "date",
    "dateMeasure",
    "MeasureDate",
    "Tanggal",
    "tanggal",
    "DateTime",
  ]) {
    const parsed = parseYmdInWib(row[key]);
    if (parsed) return parsed;
  }
  return null;
}

async function fetchWlrStationMeasurements(params: {
  stationIds: string[];
  startDate: string;
  endDate: string;
}): Promise<{
  readings: Array<{
    stationId: string;
    recordDate: string;
    rawLevelMdpl: number;
    tsMs: number;
  }>;
  methodUsed: string | null;
  warning: string | null;
}> {
  const { stationIds, startDate, endDate } = params;
  const readings: Array<{
    stationId: string;
    recordDate: string;
    rawLevelMdpl: number;
    tsMs: number;
  }> = [];

  let failedCount = 0;
  // Fetch stations in chunks of 6 to avoid saturating socket bandwidth on full-history payloads
  const batchSize = 6;
  for (let i = 0; i < stationIds.length; i += batchSize) {
    const batch = stationIds.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map(async (stId) => {
        const res = await callWlrAsmx("GetStationMeasure", { stationId: stId }, 22_000);
        return { stId, res };
      })
    );

    for (const item of settled) {
      if (item.status !== "fulfilled" || !item.value.res.ok) {
        failedCount += 1;
        continue;
      }
      const { stId, res } = item.value;
      for (const rawItem of res.rows) {
        if (!rawItem || typeof rawItem !== "object") continue;
        const parsed = parseWlrStationMeasureRow(
          rawItem as Record<string, unknown>,
          stId
        );
        if (!parsed) continue;
        if (parsed.recordDate < startDate || parsed.recordDate > endDate) continue;
        readings.push(parsed);
      }
    }
  }

  return {
    readings,
    methodUsed: "GetStationMeasure",
    warning:
      failedCount > 0
        ? `${failedCount} stasiun Rambu Air gagal diambil dari GetStationMeasure.`
        : readings.length === 0
          ? `Tidak ada bacaan Rambu Air dalam rentang ${startDate} s/d ${endDate}.`
          : null,
  };
}

async function fetchWlrRainfallForEstates(params: {
  estCodes: string[];
  startDate: string;
  endDate: string;
}): Promise<{
  records: Array<{ estCode: string; recordDate: string; rainMm: number }>;
  warning: string | null;
}> {
  const { estCodes, startDate, endDate } = params;
  const records: Array<{ estCode: string; recordDate: string; rainMm: number }> = [];
  let failedCount = 0;

  const settled = await Promise.allSettled(
    estCodes.map(async (estCode) => {
      const res = await callWlrAsmx(
        "getDataCurahHujan",
        { estCode, dateFrom: startDate, dateTo: endDate },
        10_000
      );
      return { estCode, res };
    })
  );

  for (const item of settled) {
    if (item.status !== "fulfilled" || !item.value.res.ok) {
      failedCount += 1;
      continue;
    }
    const { estCode, res } = item.value;
    const perDate = new Map<string, number>();
    for (const rawRow of res.rows) {
      if (!rawRow || typeof rawRow !== "object") continue;
      const row = rawRow as Record<string, unknown>;
      const ymd = extractWlrDateYmd(row);
      const rain = pickNumberField(row, ["Value", "value", "Rainfall", "rainfall"]);
      if (ymd && rain !== null && ymd >= startDate && ymd <= endDate) {
        perDate.set(ymd, Math.max(perDate.get(ymd) ?? 0, rain));
      }
    }
    for (const [recordDate, rainMm] of perDate.entries()) {
      records.push({ estCode, recordDate, rainMm });
    }
  }

  return {
    records,
    warning:
      failedCount > 0
        ? `${failedCount} ombrometer gagal diambil dari getDataCurahHujan.`
        : null,
  };
}

function rowToWlrGraphConfig(
  row: typeof wlrWaGraphs.$inferSelect
): WlrGraphConfig {
  return {
    graphKey: row.graphKey,
    regionCode: row.regionCode,
    displayOrder: row.displayOrder,
    wmAreaId: row.wmAreaId,
    wlrGraphId: row.wlrGraphId,
    title: row.title,
    waHeader: row.waHeader,
    yMin: Number(row.yMin),
    yMax: Number(row.yMax),
    yStep: Number(row.yStep),
    tmasTarget: Number(row.tmasTarget),
    noteText: row.noteText ?? "",
    rainEstates: Array.isArray(row.rainEstates) ? row.rainEstates : [],
    chartStations: Array.isArray(row.chartStations)
      ? (row.chartStations as WlrChartStationConfig[]).sort(
          (a, b) => a.displayOrder - b.displayOrder
        )
      : [],
    waGroups: Array.isArray(row.waGroups) ? (row.waGroups as WlrWaTargetGroup[]) : [],
    outletNotes: Array.isArray(row.outletNotes) ? row.outletNotes : [],
    active: row.active,
  };
}

export async function findWlrGraphByKey(
  graphKey: string
): Promise<WlrGraphConfig | null> {
  await ensureWhatsappDailyTables();
  const [row] = await db
    .select()
    .from(wlrWaGraphs)
    .where(eq(wlrWaGraphs.graphKey, graphKey))
    .limit(1);
  return row ? rowToWlrGraphConfig(row) : null;
}

export interface WlrSyncResult {
  reportDate: string;
  windowStartDate: string;
  stationRowsUpserted: number;
  rainRowsUpserted: number;
  methodUsed: string | null;
  upstreamAuthenticated: boolean;
  warnings: string[];
  syncedAt: string;
}

/**
 * Sync 30 days of WLR Rambu Air daily levels (`GetStationMeasure`) and Curah Hujan (`getDataCurahHujan`).
 * Always preserves user-entered `manual_level_mdpl` overrides on conflict.
 */
export async function syncWlrDailyData(
  reportDate: string,
  options: { regionCode?: string } = {}
): Promise<WlrSyncResult> {
  await ensureWhatsappDailyTables();
  const regionCode = options.regionCode ?? "region_1";
  const dates = buildDateRange30(reportDate, 30);
  const windowStartDate = dates[0] ?? shiftYmdDate(reportDate, -29);

  const graphRows = await db
    .select()
    .from(wlrWaGraphs)
    .where(and(eq(wlrWaGraphs.active, true), eq(wlrWaGraphs.regionCode, regionCode)))
    .orderBy(asc(wlrWaGraphs.displayOrder));

  const configs = graphRows.map(rowToWlrGraphConfig);

  const stationNameMap = new Map<string, string>();
  const estateSet = new Set<string>();

  for (const cfg of configs) {
    for (const est of cfg.rainEstates) {
      estateSet.add(est);
    }
    for (const st of cfg.chartStations) {
      stationNameMap.set(st.stationId, st.stationName);
    }
    for (const grp of cfg.waGroups) {
      for (const st of grp.stations) {
        if (!stationNameMap.has(st.stationId)) {
          stationNameMap.set(st.stationId, st.stationName);
        }
      }
    }
  }

  const uniqueStationIds = [...stationNameMap.keys()];
  const uniqueEstates = [...estateSet];
  const warnings: string[] = [];

  const [stationRes, rainfallRes] = await Promise.all([
    uniqueStationIds.length > 0
      ? fetchWlrStationMeasurements({
          stationIds: uniqueStationIds,
          startDate: windowStartDate,
          endDate: reportDate,
        })
      : Promise.resolve({ readings: [], methodUsed: null, warning: null }),
    uniqueEstates.length > 0
      ? fetchWlrRainfallForEstates({
          estCodes: uniqueEstates,
          startDate: windowStartDate,
          endDate: reportDate,
        })
      : Promise.resolve({ records: [], warning: null }),
  ]);

  if (stationRes.warning) warnings.push(stationRes.warning);
  if (rainfallRes.warning) warnings.push(rainfallRes.warning);

  const now = new Date();

  const dedupedStations = new Map<
    string,
    { stationId: string; recordDate: string; rawLevelMdpl: number; tsMs: number }
  >();
  for (const r of stationRes.readings) {
    const key = `${r.stationId}::${r.recordDate}`;
    const prev = dedupedStations.get(key);
    if (!prev || r.tsMs >= prev.tsMs) {
      dedupedStations.set(key, r);
    }
  }

  let stationRowsUpserted = 0;
  if (dedupedStations.size > 0) {
    const values = [...dedupedStations.values()].map((r) => ({
      stationId: r.stationId,
      stationName: stationNameMap.get(r.stationId) ?? "",
      recordDate: r.recordDate,
      rawLevelMdpl: r.rawLevelMdpl.toFixed(4),
      syncedAt: now,
      updatedAt: now,
    }));

    const chunkSize = 200;
    for (let i = 0; i < values.length; i += chunkSize) {
      const chunk = values.slice(i, i + chunkSize);
      await db
        .insert(wlrWaDaily)
        .values(chunk)
        .onConflictDoUpdate({
          target: [wlrWaDaily.stationId, wlrWaDaily.recordDate],
          set: {
            stationName: drizzleSql`excluded.station_name`,
            rawLevelMdpl: drizzleSql`excluded.raw_level_mdpl`,
            syncedAt: drizzleSql`excluded.synced_at`,
            updatedAt: drizzleSql`excluded.updated_at`,
          },
        });
      stationRowsUpserted += chunk.length;
    }
  }

  let rainRowsUpserted = 0;
  if (rainfallRes.records.length > 0) {
    const rainValues = rainfallRes.records.map((r) => ({
      estCode: r.estCode,
      recordDate: r.recordDate,
      rainMm: r.rainMm.toFixed(2),
      syncedAt: now,
    }));

    const chunkSize = 200;
    for (let i = 0; i < rainValues.length; i += chunkSize) {
      const chunk = rainValues.slice(i, i + chunkSize);
      await db
        .insert(wlrWaRainfall)
        .values(chunk)
        .onConflictDoUpdate({
          target: [wlrWaRainfall.estCode, wlrWaRainfall.recordDate],
          set: {
            rainMm: drizzleSql`excluded.rain_mm`,
            syncedAt: drizzleSql`excluded.synced_at`,
          },
        });
      rainRowsUpserted += chunk.length;
    }
  }

  return {
    reportDate,
    windowStartDate,
    stationRowsUpserted,
    rainRowsUpserted,
    methodUsed: stationRes.methodUsed,
    upstreamAuthenticated: true,
    warnings,
    syncedAt: now.toISOString(),
  };
}

/**
 * Load all active WLR graphs for a region and assemble 30-day series, avg rainfall,
 * WA comparison summaries (Kemaren vs Hari ini + Selisih cm), and ready-to-copy WhatsApp text.
 */
export async function loadWlrDailyReport(
  rawReportDate?: string,
  options: { regionCode?: string } = {}
): Promise<WlrDailyReportResponse> {
  await ensureWhatsappDailyTables();
  const regionCode = options.regionCode ?? "region_1";
  const reportDate =
    rawReportDate && isValidYmd(rawReportDate)
      ? rawReportDate
      : getDefaultWlrReportDateWib();
  const dates = buildDateRange30(reportDate, 30);
  const windowStartDate = dates[0] ?? shiftYmdDate(reportDate, -29);
  const yesterdayDate = shiftYmdDate(reportDate, -1);

  const graphRows = await db
    .select()
    .from(wlrWaGraphs)
    .where(and(eq(wlrWaGraphs.active, true), eq(wlrWaGraphs.regionCode, regionCode)))
    .orderBy(asc(wlrWaGraphs.displayOrder));

  const configs = graphRows.map(rowToWlrGraphConfig);

  const stationIdSet = new Set<string>();
  const estateSet = new Set<string>();
  for (const cfg of configs) {
    for (const st of cfg.chartStations) stationIdSet.add(st.stationId);
    for (const grp of cfg.waGroups) {
      for (const st of grp.stations) stationIdSet.add(st.stationId);
    }
    for (const est of cfg.rainEstates) estateSet.add(est);
  }

  const allStationIds = [...stationIdSet];
  const allEstates = [...estateSet];

  const [dailyRows, rainRows] = await Promise.all([
    allStationIds.length > 0
      ? db
          .select()
          .from(wlrWaDaily)
          .where(
            and(
              inArray(wlrWaDaily.stationId, allStationIds),
              gte(wlrWaDaily.recordDate, windowStartDate),
              lte(wlrWaDaily.recordDate, reportDate)
            )
          )
      : Promise.resolve([]),
    allEstates.length > 0
      ? db
          .select()
          .from(wlrWaRainfall)
          .where(
            and(
              inArray(wlrWaRainfall.estCode, allEstates),
              gte(wlrWaRainfall.recordDate, windowStartDate),
              lte(wlrWaRainfall.recordDate, reportDate)
            )
          )
      : Promise.resolve([]),
  ]);

  const dailyByKey = new Map<
    string,
    {
      raw: number | null;
      manual: number | null;
      effective: number | null;
      syncedAt: Date | null;
    }
  >();
  let latestSyncMs = 0;

  for (const row of dailyRows) {
    const raw =
      row.rawLevelMdpl !== null ? Number(row.rawLevelMdpl) : null;
    const manual =
      row.manualLevelMdpl !== null ? Number(row.manualLevelMdpl) : null;
    const effective =
      manual !== null && Number.isFinite(manual)
        ? manual
        : raw !== null && Number.isFinite(raw)
          ? raw
          : null;
    dailyByKey.set(`${row.stationId}::${row.recordDate}`, {
      raw,
      manual,
      effective,
      syncedAt: row.syncedAt,
    });
    if (row.syncedAt && row.syncedAt.getTime() > latestSyncMs) {
      latestSyncMs = row.syncedAt.getTime();
    }
  }

  const rainByKey = new Map<string, number>();
  for (const row of rainRows) {
    rainByKey.set(`${row.estCode}::${row.recordDate}`, Number(row.rainMm));
    if (row.syncedAt && row.syncedAt.getTime() > latestSyncMs) {
      latestSyncMs = row.syncedAt.getTime();
    }
  }

  const lastSyncedAt =
    latestSyncMs > 0 ? new Date(latestSyncMs).toISOString() : null;

  const graphs: WlrGraphPayload[] = configs.map((config) => {
    const seriesByStation: Record<string, (number | null)[]> = {};
    for (const st of config.chartStations) {
      seriesByStation[st.stationId] = dates.map(
        (d) => dailyByKey.get(`${st.stationId}::${d}`)?.effective ?? null
      );
    }

    const { values: avgRainfallByDate, counts: rainfallEstateCounts } =
      computeDailyAvgRainfall(config.rainEstates, dates, rainByKey);

    const waSummaryGroups: WlrGroupSummary[] = config.waGroups.map((grp) => ({
      targetLabel: grp.targetLabel,
      targetMdpl: grp.targetMdpl,
      stations: grp.stations.map((st) => {
        const yEntry = dailyByKey.get(`${st.stationId}::${yesterdayDate}`);
        const tEntry = dailyByKey.get(`${st.stationId}::${reportDate}`);
        const yesterdayMdpl = yEntry?.effective ?? null;
        const todayMdpl = tEntry?.effective ?? null;
        const diff = calculateDiffCm(yesterdayMdpl, todayMdpl);
        return {
          label: st.label,
          stationId: st.stationId,
          stationName: st.stationName,
          yesterdayMdpl,
          todayMdpl,
          rawYesterdayMdpl: yEntry?.raw ?? null,
          rawTodayMdpl: tEntry?.raw ?? null,
          manualYesterdayMdpl: yEntry?.manual ?? null,
          manualTodayMdpl: tEntry?.manual ?? null,
          diffCm: diff.diffCm,
          diffFormatted: diff.formatted,
        };
      }),
    }));

    const whatsappText = buildWlrWhatsappText(config, waSummaryGroups);

    return {
      config,
      dates,
      todayDate: reportDate,
      yesterdayDate,
      seriesByStation,
      avgRainfallByDate,
      rainfallEstateCounts,
      waSummaryGroups,
      whatsappText,
      lastSyncedAt,
    };
  });

  return {
    regionCode,
    reportDate,
    yesterdayDate,
    windowStartDate,
    graphs,
    hasCredentials: hasGisCredentialsConfigured(),
    lastSyncedAt,
  };
}
