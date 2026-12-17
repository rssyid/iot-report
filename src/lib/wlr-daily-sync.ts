import { and, asc, eq, gte, inArray, lte, sql as drizzleSql } from "drizzle-orm";
import { db } from "@/db";
import { wlrWaDaily, wlrWaGraphs, wlrWaRainfall } from "@/db/schema";
import { ensureWhatsappDailyTables } from "./whatsapp-daily-ddl";
import {
  isValidYmd,
  parseDotNetDate,
  shiftYmdDate,
} from "./whatsapp-daily-engine";
import { hasGisCredentialsConfigured } from "./tmat-accuracy-query";
import {
  buildDateRange30,
  buildWlrWhatsappText,
  calculateDiffCm,
  computeDailyAvgRainfall,
  getDefaultWlrReportDateWib,
  type WlrChartStationConfig,
  type WlrDailyReportResponse,
  type WlrGraphConfig,
  type WlrGraphPayload,
  type WlrGroupSummary,
  type WlrWaTargetGroup,
} from "./wlr-daily-engine";

const WLR_BASE_URL = "https://app.gis-div.com/WLR";
const WLR_LOGIN_URL = `${WLR_BASE_URL}/Default.aspx`;
const WLR_PAGE_URL = `${WLR_BASE_URL}/Content/WLR.aspx`;
const WLR_WS_URL = `${WLR_BASE_URL}/Service/webservice.asmx`;
const SYNC_BUDGET_MS = 15_000;

interface CookieJar {
  [name: string]: string;
}

function updateCookieJar(jar: CookieJar, res: Response): void {
  const headers = res.headers as unknown as {
    getSetCookie?: () => string[];
    get?: (k: string) => string | null;
  };
  const setCookies =
    typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  if (setCookies.length === 0) {
    const raw = res.headers.get("set-cookie");
    if (raw) {
      for (const part of raw.split(/,(?=[^;]+=[^;]+)/)) {
        const pair = part.split(";")[0]?.trim();
        if (!pair) continue;
        const eqIdx = pair.indexOf("=");
        if (eqIdx > 0) {
          jar[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
        }
      }
    }
    return;
  }
  for (const cookie of setCookies) {
    const pair = cookie.split(";")[0]?.trim();
    if (!pair) continue;
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      jar[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
    }
  }
}

function serializeCookieJar(jar: CookieJar): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function fetchWithCookies(
  url: string,
  jar: CookieJar,
  options: RequestInit & { maxRedirects?: number; timeoutMs?: number } = {}
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = url;
  const maxRedirects = options.maxRedirects ?? 6;
  const timeoutMs = options.timeoutMs ?? 8_000;
  let method = (options.method ?? "GET").toUpperCase();
  let body = options.body;

  for (let i = 0; i <= maxRedirects; i += 1) {
    const cookieHeader = serializeCookieJar(jar);
    const headers = new Headers(options.headers);
    if (cookieHeader) {
      headers.set("Cookie", cookieHeader);
    }
    headers.set("User-Agent", "Mozilla/5.0 (compatible; IoTReportWlr/1.0)");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(currentUrl, {
        ...options,
        method,
        body: method === "GET" || method === "HEAD" ? undefined : body,
        headers,
        redirect: "manual",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    updateCookieJar(jar, res);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return { response: res, finalUrl: currentUrl };
      currentUrl = new URL(location, currentUrl).toString();
      if (res.status === 302 || res.status === 303 || res.status === 301) {
        method = "GET";
        body = undefined;
      }
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error(`Terlalu banyak pengalihan URL saat mengakses ${url}`);
}

function extractHiddenFields(html: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const inputRegex = /<input\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = inputRegex.exec(html)) !== null) {
    const tag = match[0];
    if (!/type\s*=\s*["']?hidden["']?/i.test(tag)) continue;
    const nameMatch = /name\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (!nameMatch) continue;
    const valMatch = /value\s*=\s*["']([^"']*)["']/i.exec(tag);
    fields[nameMatch[1]] = valMatch ? valMatch[1] : "";
  }
  return fields;
}

function extractSubmitValue(html: string, name: string): string | null {
  const regex = new RegExp(`<input\\b[^>]*name=["']${name}["'][^>]*>`, "i");
  const tag = regex.exec(html)?.[0];
  if (!tag) return null;
  const valMatch = /value\s*=\s*["']([^"']*)["']/i.exec(tag);
  return valMatch ? valMatch[1] : null;
}

/**
 * Authenticate with the GIS WLR ASP.NET WebForms portal using GIS_IOT_USERNAME/PASSWORD.
 */
async function loginGisWlr(): Promise<{ jar: CookieJar; wlrHtml: string }> {
  const username = process.env.GIS_IOT_USERNAME;
  const password = process.env.GIS_IOT_PASSWORD;
  if (!username || !password) {
    throw new Error(
      "Kredensial GIS belum dikonfigurasi (GIS_IOT_USERNAME / GIS_IOT_PASSWORD)."
    );
  }

  const jar: CookieJar = {};
  const { response: loginPageRes } = await fetchWithCookies(WLR_LOGIN_URL, jar, {
    method: "GET",
    timeoutMs: 7_000,
  });
  const loginHtml = await loginPageRes.text();
  const hiddenFields = extractHiddenFields(loginHtml);
  const btnValue = extractSubmitValue(loginHtml, "btnLogin") ?? "Login";

  const form = new URLSearchParams();
  for (const [key, val] of Object.entries(hiddenFields)) {
    form.set(key, val);
  }
  form.set("txtBoxUsername", username);
  form.set("txtBoxPassword", password);
  form.set("btnLogin", btnValue);

  const { response: postRes, finalUrl } = await fetchWithCookies(
    WLR_LOGIN_URL,
    jar,
    {
      method: "POST",
      body: form.toString(),
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Referer: WLR_LOGIN_URL,
        Origin: "https://app.gis-div.com",
      },
      timeoutMs: 7_000,
    }
  );
  const postHtml = await postRes.text();

  if (
    finalUrl.toLowerCase().includes("default.aspx") &&
    /txtBoxPassword/i.test(postHtml)
  ) {
    throw new Error("Login ke portal WLR GIS gagal. Periksa kredensial GIS.");
  }

  const { response: wlrRes, finalUrl: wlrFinalUrl } = await fetchWithCookies(
    WLR_PAGE_URL,
    jar,
    { method: "GET", timeoutMs: 7_000 }
  );
  const wlrHtml = await wlrRes.text();
  if (
    wlrFinalUrl.toLowerCase().includes("default.aspx") &&
    /txtBoxPassword/i.test(wlrHtml)
  ) {
    throw new Error("Sesi WLR tidak diterima oleh server GIS.");
  }

  return { jar, wlrHtml };
}

function parseYmdInWib(dateInput: unknown): string | null {
  if (typeof dateInput !== "string" && typeof dateInput !== "number") return null;
  const raw = String(dateInput).trim();
  if (!raw) return null;

  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const candidate = raw.slice(0, 10);
    return isValidYmd(candidate) ? candidate : null;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{2})[/-](\d{2})[/-](\d{4})/.exec(raw);
  if (dmy) {
    const candidate = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    return isValidYmd(candidate) ? candidate : null;
  }

  const dt = parseDotNetDate(raw);
  if (!dt) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!year || !month || !day) return null;
  const ymd = `${year}-${month}-${day}`;
  return isValidYmd(ymd) ? ymd : null;
}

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
  jar?: CookieJar,
  timeoutMs = 6_000
): Promise<{ ok: boolean; status: number; rows: unknown[]; rawError?: string }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    Accept: "application/json",
    Referer: WLR_PAGE_URL,
    Origin: "https://app.gis-div.com",
  };
  if (jar) {
    const cookieStr = serializeCookieJar(jar);
    if (cookieStr) headers.Cookie = cookieStr;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${WLR_WS_URL}/${method}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (jar) updateCookieJar(jar, res);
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

function pickStringField(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const v = row[key];
    if (typeof v === "string" && v.trim() !== "") return v.trim();
  }
  return null;
}

function extractMeasurementDateMs(row: Record<string, unknown>): number {
  const candidates = [
    row.CreatedDate,
    row.DateTime,
    row.dateMeasure,
    row.MeasureDate,
    row.Date,
    row.date,
    row.tgl,
    row.Tgl,
  ];
  for (const c of candidates) {
    if (typeof c !== "string" && typeof c !== "number") continue;
    const dt = parseDotNetDate(String(c));
    if (dt) return dt.getTime();
  }
  return 0;
}

function extractWlrLevelMdpl(row: Record<string, unknown>): number | null {
  return pickNumberField(row, [
    "Value",
    "value",
    "Level",
    "level",
    "WaterLevel",
    "waterLevel",
    "Ketinggian",
    "ketinggian",
    "Tmas",
    "tmas",
    "TMAS",
    "Measure",
    "measure",
    "Avg",
    "avg",
    "nilai",
    "Nilai",
    "y",
  ]);
}

function extractWlrDateYmd(row: Record<string, unknown>): string | null {
  for (const key of [
    "Date",
    "date",
    "dateMeasure",
    "MeasureDate",
    "Tanggal",
    "tanggal",
    "tgl",
    "Tgl",
    "DateTime",
    "label",
  ]) {
    const parsed = parseYmdInWib(row[key]);
    if (parsed) return parsed;
  }
  return null;
}

function extractWlrStationId(
  row: Record<string, unknown>,
  fallbackStationId?: string
): string | null {
  return (
    pickStringField(row, [
      "Station_ID",
      "stationId",
      "station_id",
      "StationId",
      "StationID",
      "stationID",
      "idStation",
      "id_station",
    ]) ??
    fallbackStationId ??
    null
  );
}

/**
 * Attempt to detect preferred measurement endpoint/date format from WLR frontend scripts.
 */
async function detectWlrScriptHints(
  wlrHtml: string,
  jar: CookieJar
): Promise<string> {
  const scriptSrcs = [...wlrHtml.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
    .map((m) => m[1])
    .filter((src) => /wlr|graph|chart|script|custom/i.test(src) && !/jquery|bootstrap|highcharts|select2|moment/i.test(src))
    .slice(0, 4);

  let combined = wlrHtml;
  for (const src of scriptSrcs) {
    try {
      const absUrl = new URL(src, WLR_PAGE_URL).toString();
      const { response } = await fetchWithCookies(absUrl, jar, {
        method: "GET",
        timeoutMs: 3_000,
      });
      if (response.ok) {
        combined += "\n" + (await response.text());
      }
    } catch {
      // Ignore optional script read failure
    }
  }
  return combined;
}

async function fetchWlrStationMeasurements(params: {
  jar: CookieJar;
  wlrHtml: string;
  wmAreaId: number;
  stationIds: string[];
  startDate: string;
  endDate: string;
  deadlineMs: number;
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
  const { jar, wlrHtml, wmAreaId, stationIds, startDate, endDate, deadlineMs } = params;
  const stationSet = new Set(stationIds);
  const hintSource = await detectWlrScriptHints(wlrHtml, jar);

  // Format candidates: ISO YYYY-MM-DD, US MM/DD/YYYY
  const [sy, sm, sd] = startDate.split("-");
  const [ey, em, ed] = endDate.split("-");
  const slashStart = `${sm}/${sd}/${sy}`;
  const slashEnd = `${em}/${ed}/${ey}`;
  const prefersSlash = /MM\/DD\/YYYY|MM-DD-YYYY/i.test(hintSource);

  const datePairs = prefersSlash
    ? [
        { d1: slashStart, d2: slashEnd },
        { d1: startDate, d2: endDate },
      ]
    : [
        { d1: startDate, d2: endDate },
        { d1: slashStart, d2: slashEnd },
      ];

  const readings: Array<{
    stationId: string;
    recordDate: string;
    rawLevelMdpl: number;
    tsMs: number;
  }> = [];

  const joined = stationIds.join(",");

  // Strategy 1: Batch call via GetStationMeasureArray2 or getValueMesureGraphTmas
  const batchCandidates: Array<{
    method: string;
    buildPayload: (d1: string, d2: string) => Record<string, unknown>;
  }> = /getValueMesureGraphTmas/i.test(hintSource)
    ? [
        {
          method: "getValueMesureGraphTmas",
          buildPayload: (d1, d2) => ({
            idWmArea: String(wmAreaId),
            stationSelected: joined,
            dateParam: d1,
            dateParam2: d2,
          }),
        },
        {
          method: "GetStationMeasureArray2",
          buildPayload: (d1, d2) => ({
            stationSelected: joined,
            dateParam: d1,
            dateParam2: d2,
          }),
        },
      ]
    : [
        {
          method: "GetStationMeasureArray2",
          buildPayload: (d1, d2) => ({
            stationSelected: joined,
            dateParam: d1,
            dateParam2: d2,
          }),
        },
        {
          method: "getValueMesureGraphTmas",
          buildPayload: (d1, d2) => ({
            idWmArea: String(wmAreaId),
            stationSelected: joined,
            dateParam: d1,
            dateParam2: d2,
          }),
        },
        {
          method: "GetStationMeasureArray",
          buildPayload: (d1, d2) => ({
            stationSelected: joined,
            dateParam: d1,
            dateParam2: d2,
          }),
        },
      ];

  let methodUsed: string | null = null;
  let lastError: string | null = null;

  for (const cand of batchCandidates) {
    for (const pair of datePairs) {
      if (Date.now() > deadlineMs) break;
      const res = await callWlrAsmx(
        cand.method,
        cand.buildPayload(pair.d1, pair.d2),
        jar,
        5_000
      );
      if (res.ok && res.rows.length > 0) {
        methodUsed = cand.method;
        for (const item of res.rows) {
          if (!item || typeof item !== "object") continue;
          const row = item as Record<string, unknown>;
          const stId = extractWlrStationId(row);
          const ymd = extractWlrDateYmd(row);
          const val = extractWlrLevelMdpl(row);
          if (stId && stationSet.has(stId) && ymd && val !== null) {
            readings.push({
              stationId: stId,
              recordDate: ymd,
              rawLevelMdpl: val,
              tsMs: extractMeasurementDateMs(row),
            });
          }
        }
        if (readings.length > 0) {
          return { readings, methodUsed, warning: null };
        }
      } else if (!res.ok) {
        lastError = `${cand.method}: ${res.rawError ?? "failed"}`;
      }
    }
  }

  // Strategy 2: Per-station fallback via GetStationMeasureArray2 / GetStationMeasure in parallel chunks
  if (Date.now() < deadlineMs) {
    const remainingMs = Math.max(2_000, deadlineMs - Date.now());
    const perTimeout = Math.min(4_000, remainingMs);
    const settled = await Promise.allSettled(
      stationIds.map(async (stId) => {
        const res = await callWlrAsmx(
          "GetStationMeasureArray2",
          {
            stationSelected: stId,
            dateParam: startDate,
            dateParam2: endDate,
          },
          jar,
          perTimeout
        );
        if (res.ok && res.rows.length > 0) {
          return { method: "GetStationMeasureArray2(single)", stId, rows: res.rows };
        }
        const fallback = await callWlrAsmx(
          "GetStationMeasure",
          { stationId: stId },
          jar,
          perTimeout
        );
        if (fallback.ok && fallback.rows.length > 0) {
          return { method: "GetStationMeasure(single)", stId, rows: fallback.rows };
        }
        return null;
      })
    );

    for (const entry of settled) {
      if (entry.status !== "fulfilled" || !entry.value) continue;
      methodUsed = entry.value.method;
      for (const item of entry.value.rows) {
        if (!item || typeof item !== "object") continue;
        const row = item as Record<string, unknown>;
        const stId = extractWlrStationId(row, entry.value.stId) ?? entry.value.stId;
        const ymd = extractWlrDateYmd(row);
        const val = extractWlrLevelMdpl(row);
        if (stId && stationSet.has(stId) && ymd && val !== null) {
          readings.push({
            stationId: stId,
            recordDate: ymd,
            rawLevelMdpl: val,
            tsMs: extractMeasurementDateMs(row),
          });
        }
      }
    }
  }

  return {
    readings,
    methodUsed,
    warning:
      readings.length === 0
        ? `Data pengukuran Rambu Air WLR belum berhasil ditarik (${lastError ?? "respons kosong"}).`
        : null,
  };
}

async function fetchWlrRainfallForEstates(params: {
  estCodes: string[];
  startDate: string;
  endDate: string;
  timeoutMs?: number;
}): Promise<{
  records: Array<{ estCode: string; recordDate: string; rainMm: number }>;
  warning: string | null;
}> {
  const { estCodes, startDate, endDate, timeoutMs = 5_000 } = params;
  const records: Array<{ estCode: string; recordDate: string; rainMm: number }> = [];
  let failedCount = 0;

  const settled = await Promise.allSettled(
    estCodes.map(async (estCode) => {
      const res = await callWlrAsmx(
        "getDataCurahHujan",
        { estCode, dateFrom: startDate, dateTo: endDate },
        undefined,
        timeoutMs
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
      if (ymd && rain !== null) {
        // Take max/sum safely if multiple sources exist for same estate+date (usually 1 record per day)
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
 * Sync 30 days of WLR Rambu Air daily levels and Curah Hujan for all active graphs in the region.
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
  const deadlineMs = Date.now() + SYNC_BUDGET_MS;

  const graphRows = await db
    .select()
    .from(wlrWaGraphs)
    .where(and(eq(wlrWaGraphs.active, true), eq(wlrWaGraphs.regionCode, regionCode)))
    .orderBy(asc(wlrWaGraphs.displayOrder));

  const configs = graphRows.map(rowToWlrGraphConfig);

  const stationNameMap = new Map<string, string>();
  const estateSet = new Set<string>();
  let wmAreaId = 1;

  for (const cfg of configs) {
    wmAreaId = cfg.wmAreaId || wmAreaId;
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

  // Fetch rainfall in parallel with WLR portal login + station measurements
  const rainfallPromise = fetchWlrRainfallForEstates({
    estCodes: uniqueEstates,
    startDate: windowStartDate,
    endDate: reportDate,
    timeoutMs: 6_000,
  });

  let upstreamAuthenticated = false;
  let methodUsed: string | null = null;
  let stationReadings: Array<{
    stationId: string;
    recordDate: string;
    rawLevelMdpl: number;
    tsMs: number;
  }> = [];

  if (hasGisCredentialsConfigured() && uniqueStationIds.length > 0) {
    try {
      const { jar, wlrHtml } = await loginGisWlr();
      upstreamAuthenticated = true;
      const stationRes = await fetchWlrStationMeasurements({
        jar,
        wlrHtml,
        wmAreaId,
        stationIds: uniqueStationIds,
        startDate: windowStartDate,
        endDate: reportDate,
        deadlineMs,
      });
      stationReadings = stationRes.readings;
      methodUsed = stationRes.methodUsed;
      if (stationRes.warning) {
        warnings.push(stationRes.warning);
      }
    } catch (err) {
      warnings.push(
        err instanceof Error
          ? err.message
          : "Gagal mengautentikasi ke portal WLR GIS."
      );
    }
  } else if (!hasGisCredentialsConfigured()) {
    warnings.push(
      "Kredensial GIS belum disetel; hanya curah hujan publik yang dapat ditarik, nilai Rambu Air tetap memakai data DB/koreksi manual."
    );
  }

  const rainfallRes = await rainfallPromise;
  if (rainfallRes.warning) {
    warnings.push(rainfallRes.warning);
  }

  const now = new Date();

  // Deduplicate station readings by (stationId, recordDate), keeping latest timestamp
  const dedupedStations = new Map<
    string,
    { stationId: string; recordDate: string; rawLevelMdpl: number; tsMs: number }
  >();
  for (const r of stationReadings) {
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
    methodUsed,
    upstreamAuthenticated,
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
