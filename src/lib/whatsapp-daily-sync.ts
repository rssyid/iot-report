import { and, asc, desc, eq, sql as drizzleSql } from "drizzle-orm";
import { db } from "../db";
import {
  tmasWaHourly,
  tmasWaStations,
  tmasWaSyncLogs,
} from "../db/schema";
import { hasGisCredentialsConfigured } from "./tmat-accuracy-query";
import { GisIotSession, loginGisIot } from "./tmat-accuracy-scraper";
import { ensureWhatsappDailyTables } from "./whatsapp-daily-ddl";
import {
  RawHourSlot,
  WhatsappDailyReportResponse,
  WhatsappStationConfig,
  WhatsappStationReport,
  WhatsappSyncMeta,
  buildWhatsappCaption,
  formatChartLegendDate,
  formatIndonesianDate,
  getDefaultWhatsappReportDateWib,
  parseDotNetDate,
  resolveHourlySeries,
  shiftYmdDate,
} from "./whatsapp-daily-engine";

const GIS_IOT_BASE_URL = (
  process.env.GIS_IOT_BASE_URL || "https://app.gis-div.com/iot/"
).trim();
const WEBSERVICE_BASE = `${GIS_IOT_BASE_URL.replace(/\/+$/, "")}/Service/webservice.asmx`;
const UPSTREAM_SYNC_BUDGET_MS = 15_000;
const UPSERT_CHUNK_SIZE = 200;

// Cache discovered Sync WebMethod per cold start to avoid repeated HTML/JS scraping
let cachedDiscoveredSyncOp: string | null | undefined = undefined;

interface MonthlyTmasRow {
  dateformatted?: string;
  jam?: number;
  data?: number | null;
  battery?: number | null;
  sinyal?: number | null;
}

interface UpstreamSyncResult {
  triggered: boolean;
  method: string;
  warning?: string;
}

function remainingMs(deadline: number, capMs: number): number {
  return Math.max(0, Math.min(capMs, deadline - Date.now()));
}

function formatCookieHeader(jar: Map<string, string>): string {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mapStationConfig(
  row: typeof tmasWaStations.$inferSelect
): WhatsappStationConfig {
  return {
    stationKey: row.stationKey,
    displayOrder: row.displayOrder,
    locationLabel: row.locationLabel,
    chartTitle: row.chartTitle,
    companyCode: row.companyCode,
    deviceId: row.deviceId,
    deviceName: row.deviceName,
    yMin: toNum(row.yMin, 0),
    yMax: toNum(row.yMax, 3),
    yStep: toNum(row.yStep, 0.5),
    showRightAxis: Boolean(row.showRightAxis),
    showZeroLine: Boolean(row.showZeroLine),
    maxLineValue: toNum(row.maxLineValue, 2.35),
    bandMin: toNum(row.bandMin, 2.0),
    bandMax: toNum(row.bandMax, 2.1),
    captionTemplate:
      row.captionTemplate || "Berikut Grafik Pasang Surut {location}, {date}",
    active: Boolean(row.active),
  };
}

async function callAsmxJson<T = unknown>(
  endpoint: string,
  payload: Record<string, unknown>,
  options: {
    cookies?: Map<string, string>;
    referer?: string;
    timeoutMs?: number;
    retries?: number;
  } = {}
): Promise<T> {
  const url = `${WEBSERVICE_BASE}/${endpoint.replace(/^\/+/, "")}`;
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 15_000;
  let backoff = 1000;
  let lastErr: Error | null = null;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "X-Requested-With": "XMLHttpRequest",
      };
      if (options.cookies && options.cookies.size > 0) {
        headers.Cookie = formatCookieHeader(options.cookies);
      }
      if (options.referer) {
        headers.Referer = options.referer;
      }

      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.ok) {
        const text = await res.text();
        const raw = JSON.parse(text) as { d?: unknown };
        const d = raw && typeof raw === "object" && "d" in raw ? raw.d : raw;
        if (typeof d === "string") {
          const trimmed = d.trim();
          if (!trimmed) return [] as unknown as T;
          try {
            return JSON.parse(trimmed) as T;
          } catch {
            return d as unknown as T;
          }
        }
        return d as T;
      }

      if (
        (res.status === 429 ||
          res.status === 500 ||
          res.status === 502 ||
          res.status === 503 ||
          res.status === 504) &&
        attempt < retries
      ) {
        await new Promise((r) => setTimeout(r, backoff));
        backoff *= 2;
        continue;
      }

      const errText = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} (${endpoint}): ${errText.slice(0, 150)}`);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, backoff));
        backoff *= 2;
        continue;
      }
      throw lastErr;
    }
  }

  throw lastErr ?? new Error(`Gagal memanggil ${endpoint}`);
}

/**
 * Inspect MainMenu.aspx?WM=RptTMASHolykell and its referenced JS handlers in parallel
 * to discover the Sync data endpoint, falling back to parallel scheduler calls within budget.
 */
async function discoverAndRunSyncFromSession(
  session: GisIotSession,
  deadline: number
): Promise<UpstreamSyncResult> {
  const cookieHeader = formatCookieHeader(session.cookies);
  const baseTrimmed = session.baseUrl.replace(/\/+$/, "");
  const pageUrl = `${baseTrimmed}/Content/MainMenu.aspx?WM=RptTMASHolykell`;

  if (cachedDiscoveredSyncOp === undefined) {
    let discoveredOp: string | null = null;
    const pageTimeout = remainingMs(deadline, 6_000);
    if (pageTimeout > 500) {
      try {
        const pageRes = await fetch(pageUrl, {
          headers: { Cookie: cookieHeader },
          signal: AbortSignal.timeout(pageTimeout),
        });
        if (pageRes.ok) {
          const html = await pageRes.text();
          const scriptSrcs = Array.from(
            html.matchAll(/<script[^>]*src=["']([^"']+\.js[^"']*)["'][^>]*>/gi)
          ).map((m) => m[1]);

          const candidateScripts = scriptSrcs
            .filter((s) => /tmas|holykell|rpt|sync|handler/i.test(s))
            .slice(0, 5);

          const scriptTimeout = remainingMs(deadline, 4_000);
          const scriptTexts =
            scriptTimeout > 500 && candidateScripts.length > 0
              ? await Promise.allSettled(
                  candidateScripts.map(async (src) => {
                    const jsUrl = new URL(src, pageUrl).toString();
                    const jsRes = await fetch(jsUrl, {
                      headers: { Cookie: cookieHeader },
                      signal: AbortSignal.timeout(scriptTimeout),
                    });
                    return jsRes.ok ? await jsRes.text() : "";
                  })
                )
              : [];

          const sources: string[] = [html];
          for (const res of scriptTexts) {
            if (res.status === "fulfilled" && res.value) {
              sources.push(res.value);
            }
          }

          for (const source of sources) {
            const syncBlockMatch = source.match(
              /(?:btnSync|Sync\s*data|syncData)[\s\S]{0,600}webservice\.asmx\/([A-Za-z0-9_]+)/i
            );
            if (syncBlockMatch?.[1]) {
              discoveredOp = syncBlockMatch[1];
              break;
            }
          }
        }
      } catch {
        // Proceed to scheduler fallback below
      }
    }
    cachedDiscoveredSyncOp = discoveredOp;
  }

  if (cachedDiscoveredSyncOp) {
    const opTimeout = remainingMs(deadline, 10_000);
    if (opTimeout <= 300) {
      return {
        triggered: false,
        method: "upstream_sync_timeout",
        warning:
          "Trigger Sync data upstream melewati batas waktu 15 detik. Data terbaru tetap ditarik langsung dari API GetMonthlyTMASHolykell.",
      };
    }
    try {
      await callAsmxJson(
        cachedDiscoveredSyncOp,
        {},
        {
          cookies: session.cookies,
          referer: pageUrl,
          timeoutMs: opTimeout,
          retries: 1,
        }
      );
      return {
        triggered: true,
        method: `discovered:${cachedDiscoveredSyncOp}`,
      };
    } catch {
      // Fall through to parallel scheduler endpoints
    }
  }

  const schedTimeout = remainingMs(deadline, 8_000);
  if (schedTimeout <= 300) {
    return {
      triggered: false,
      method: "upstream_sync_timeout",
      warning:
        "Trigger Sync data upstream melewati batas waktu 15 detik. Data terbaru tetap ditarik langsung dari API GetMonthlyTMASHolykell.",
    };
  }

  const ops = ["GetAWLHolykellSourceScheduler", "RefreshScheduler"];
  const results = await Promise.allSettled(
    ops.map((op) =>
      callAsmxJson(
        op,
        {},
        {
          cookies: session.cookies,
          referer: pageUrl,
          timeoutMs: schedTimeout,
          retries: 1,
        }
      )
    )
  );

  const succeeded = ops.filter((_, idx) => results[idx].status === "fulfilled");
  if (succeeded.length > 0) {
    return {
      triggered: true,
      method: succeeded.join("+"),
    };
  }

  if (Date.now() >= deadline) {
    return {
      triggered: false,
      method: "upstream_sync_timeout",
      warning:
        "Trigger Sync data upstream melewati batas waktu 15 detik. Data terbaru tetap ditarik langsung dari API GetMonthlyTMASHolykell.",
    };
  }

  return {
    triggered: false,
    method: "auth_sync_unavailable",
    warning:
      "Login GIS-IoT berhasil, namun endpoint Sync data upstream tidak merespon. Data tetap ditarik dari GetMonthlyTMASHolykell.",
  };
}

/**
 * Trigger upstream Sync data on app.gis-div.com/iot within a strict 15-second budget.
 */
export async function triggerUpstreamHolykellSync(): Promise<UpstreamSyncResult> {
  const deadline = Date.now() + UPSTREAM_SYNC_BUDGET_MS;

  if (!hasGisCredentialsConfigured()) {
    try {
      await callAsmxJson("RefreshScheduler", {}, { timeoutMs: 6_000, retries: 1 });
      return {
        triggered: true,
        method: "public:RefreshScheduler",
        warning:
          "Kredensial GIS_IOT_USERNAME dan GIS_IOT_PASSWORD belum diatur di server. Sync memakai jalur scheduler publik.",
      };
    } catch {
      return {
        triggered: false,
        method: "skipped_no_credentials",
        warning:
          "Kredensial GIS_IOT_USERNAME dan GIS_IOT_PASSWORD belum diatur di server. Tombol Sync data upstream dilewati, namun data terbaru tetap ditarik dari API.",
      };
    }
  }

  try {
    const loginPromise = loginGisIot();
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("Batas waktu login GIS-IoT 15 detik terlampaui")),
        remainingMs(deadline, UPSTREAM_SYNC_BUDGET_MS)
      )
    );
    const session = await Promise.race([loginPromise, timeoutPromise]);
    if (Date.now() >= deadline) {
      return {
        triggered: false,
        method: "upstream_sync_timeout",
        warning:
          "Trigger Sync data upstream melewati batas waktu 15 detik. Data terbaru tetap ditarik langsung dari API GetMonthlyTMASHolykell.",
      };
    }
    return await discoverAndRunSyncFromSession(session, deadline);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      triggered: false,
      method: Date.now() >= deadline ? "upstream_sync_timeout" : "auth_fallback_error",
      warning: `Sync data upstream GIS-IoT gagal (${msg}). Data tetap ditarik dari API GetMonthlyTMASHolykell.`,
    };
  }
}

/**
 * Query upstream GetLastSync timestamp for PT.THIP HOLYKELL TMAS.
 */
export async function fetchUpstreamLastSync(
  companyCode = "PT.THIP"
): Promise<Date | null> {
  try {
    const rows = await callAsmxJson<Array<{ lastSync?: string }>>(
      "GetLastSync",
      { companyCode, deviceType: "HOLYKELL", type: "TMAS" },
      { timeoutMs: 5_000, retries: 1 }
    );
    if (!Array.isArray(rows) || rows.length === 0) return null;
    let latest: Date | null = null;
    for (const r of rows) {
      const parsed = parseDotNetDate(r?.lastSync);
      if (parsed && (!latest || parsed.getTime() > latest.getTime())) {
        latest = parsed;
      }
    }
    return latest;
  } catch {
    return null;
  }
}

/**
 * Fetch hourly TMAS readings from GetMonthlyTMASHolykell and convert cm -> meter.
 */
export async function fetchMonthlyTmasHolykell(
  companyCode: string,
  deviceId: string,
  startDate: string,
  endDate: string
): Promise<MonthlyTmasRow[]> {
  const rows = await callAsmxJson<MonthlyTmasRow[]>(
    "GetMonthlyTMASHolykell",
    {
      companycode: companyCode,
      deviceid: deviceId,
      startingdate: startDate,
      endingdate: endDate,
      rainfall: "",
    },
    { timeoutMs: 20_000, retries: 3 }
  );
  return Array.isArray(rows) ? rows : [];
}

/**
 * Trigger upstream sync, fetch last 7 days of configured stations, and upsert raw_value_m
 * while preserving any existing manual_value_m edits.
 */
export async function syncWhatsappDailyData(
  reportDate: string
): Promise<WhatsappSyncMeta> {
  await ensureWhatsappDailyTables();

  const upstreamRes = await triggerUpstreamHolykellSync();
  const stations = await db
    .select()
    .from(tmasWaStations)
    .where(eq(tmasWaStations.active, true))
    .orderBy(asc(tmasWaStations.displayOrder));

  const startDate = shiftYmdDate(reportDate, -6);
  const endDate = reportDate;

  const fetchResults = await Promise.allSettled(
    stations.map(async (st) => {
      const rows = await fetchMonthlyTmasHolykell(
        st.companyCode,
        st.deviceId,
        startDate,
        endDate
      );
      return { stationKey: st.stationKey, rows };
    })
  );

  const upstreamLastSync = await fetchUpstreamLastSync("PT.THIP");

  let rowsUpserted = 0;
  const fetchErrors: string[] = [];
  const now = new Date();
  const rowsToUpsert: Array<{
    stationKey: string;
    recordDate: string;
    recordHour: number;
    rawValueM: string | null;
    battery: string | null;
    signal: string | null;
    syncedAt: Date;
    updatedAt: Date;
  }> = [];

  for (let i = 0; i < fetchResults.length; i++) {
    const res = fetchResults[i];
    const station = stations[i];
    if (res.status === "rejected") {
      fetchErrors.push(
        `${station.locationLabel}: ${
          res.reason instanceof Error ? res.reason.message : String(res.reason)
        }`
      );
      continue;
    }

    const validRows = res.value.rows.filter(
      (r) =>
        typeof r.dateformatted === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.dateformatted) &&
        typeof r.jam === "number" &&
        Number.isInteger(r.jam) &&
        r.jam >= 0 &&
        r.jam <= 23
    );

    if (validRows.length === 0) continue;

    // Deduplicate by date+hour before bulk batching upsert
    const dedup = new Map<string, MonthlyTmasRow>();
    for (const r of validRows) {
      dedup.set(`${r.dateformatted}|${r.jam}`, r);
    }

    for (const r of dedup.values()) {
      const rawCm = toNullableNum(r.data);
      const rawMeter =
        rawCm !== null ? Number((rawCm / 100).toFixed(4)).toFixed(4) : null;
      const bat = toNullableNum(r.battery);
      const sig = toNullableNum(r.sinyal);

      rowsToUpsert.push({
        stationKey: res.value.stationKey,
        recordDate: r.dateformatted!,
        recordHour: r.jam!,
        rawValueM: rawMeter,
        battery: bat !== null ? bat.toFixed(2) : null,
        signal: sig !== null ? sig.toFixed(2) : null,
        syncedAt: now,
        updatedAt: now,
      });
    }
  }

  for (let i = 0; i < rowsToUpsert.length; i += UPSERT_CHUNK_SIZE) {
    const slice = rowsToUpsert.slice(i, i + UPSERT_CHUNK_SIZE);
    await db
      .insert(tmasWaHourly)
      .values(slice)
      .onConflictDoUpdate({
        target: [
          tmasWaHourly.stationKey,
          tmasWaHourly.recordDate,
          tmasWaHourly.recordHour,
        ],
        set: {
          rawValueM: drizzleSql`EXCLUDED.raw_value_m`,
          battery: drizzleSql`EXCLUDED.battery`,
          signal: drizzleSql`EXCLUDED.signal`,
          syncedAt: now,
          updatedAt: now,
        },
      });
    rowsUpserted += slice.length;
  }

  const combinedWarnings = [upstreamRes.warning, ...fetchErrors]
    .filter(Boolean)
    .join(" | ");
  const status =
    fetchErrors.length === stations.length && stations.length > 0
      ? "failed"
      : fetchErrors.length > 0 || !upstreamRes.triggered
        ? "partial"
        : "completed";

  const [logRow] = await db
    .insert(tmasWaSyncLogs)
    .values({
      reportDate,
      upstreamSyncTriggered: upstreamRes.triggered,
      upstreamSyncMethod: upstreamRes.method,
      upstreamLastSyncAt: upstreamLastSync,
      rowsUpserted,
      status,
      warningMessage: combinedWarnings || null,
    })
    .returning();

  return {
    lastSyncLogAt: logRow.createdAt.toISOString(),
    upstreamLastSyncAt: upstreamLastSync ? upstreamLastSync.toISOString() : null,
    upstreamSyncTriggered: upstreamRes.triggered,
    upstreamSyncMethod: upstreamRes.method,
    rowsUpserted,
    status,
    warningMessage: combinedWarnings || null,
    credentialsConfigured: hasGisCredentialsConfigured(),
  };
}

/**
 * Load station configs, 24-hour resolved series, and sync metadata for a given YYYY-MM-DD date.
 */
export async function loadWhatsappDailyReport(
  reportDate: string,
  options: {
    skipLiveLastSync?: boolean;
    preloadedLastSync?: Date | null;
  } = {}
): Promise<WhatsappDailyReportResponse> {
  await ensureWhatsappDailyTables();

  const [stationRows, hourlyRows, latestLogRows, liveLastSync] = await Promise.all([
    db
      .select()
      .from(tmasWaStations)
      .where(eq(tmasWaStations.active, true))
      .orderBy(asc(tmasWaStations.displayOrder)),
    db
      .select()
      .from(tmasWaHourly)
      .where(eq(tmasWaHourly.recordDate, reportDate)),
    db
      .select()
      .from(tmasWaSyncLogs)
      .orderBy(desc(tmasWaSyncLogs.createdAt))
      .limit(1),
    options.skipLiveLastSync
      ? Promise.resolve(options.preloadedLastSync ?? null)
      : fetchUpstreamLastSync("PT.THIP").catch(() => null),
  ]);

  const hourlyByStation = new Map<string, RawHourSlot[]>();
  for (const row of hourlyRows) {
    const list = hourlyByStation.get(row.stationKey) ?? [];
    list.push({
      hour: row.recordHour,
      rawValueM: toNullableNum(row.rawValueM),
      manualValueM: toNullableNum(row.manualValueM),
      battery: toNullableNum(row.battery),
      signal: toNullableNum(row.signal),
      syncedAt: row.syncedAt ? row.syncedAt.toISOString() : null,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    });
    hourlyByStation.set(row.stationKey, list);
  }

  const stations: WhatsappStationReport[] = stationRows.map((stRow) => {
    const config = mapStationConfig(stRow);
    const slots = hourlyByStation.get(config.stationKey) ?? [];
    const resolved = resolveHourlySeries(slots, config.maxLineValue);
    return {
      config,
      points: resolved.points,
      summary: resolved.summary,
      caption: buildWhatsappCaption(
        config.captionTemplate,
        config.locationLabel,
        reportDate
      ),
    };
  });

  const latestLog = latestLogRows[0] ?? null;
  const effectiveUpstreamLastSync =
    liveLastSync ?? latestLog?.upstreamLastSyncAt ?? null;

  return {
    reportDate,
    formattedDateId: formatIndonesianDate(reportDate),
    legendDate: formatChartLegendDate(reportDate),
    defaultDate: getDefaultWhatsappReportDateWib(),
    stations,
    syncMeta: {
      lastSyncLogAt: latestLog ? latestLog.createdAt.toISOString() : null,
      upstreamLastSyncAt: effectiveUpstreamLastSync
        ? effectiveUpstreamLastSync.toISOString()
        : null,
      upstreamSyncTriggered: latestLog?.upstreamSyncTriggered ?? false,
      upstreamSyncMethod: latestLog?.upstreamSyncMethod ?? null,
      rowsUpserted: latestLog?.rowsUpserted ?? 0,
      status: latestLog?.status ?? null,
      warningMessage: latestLog?.warningMessage ?? null,
      credentialsConfigured: hasGisCredentialsConfigured(),
    },
  };
}

/**
 * Verify a stationKey exists in tmas_wa_stations.
 */
export async function findStationByKey(
  stationKey: string
): Promise<WhatsappStationConfig | null> {
  await ensureWhatsappDailyTables();
  const [row] = await db
    .select()
    .from(tmasWaStations)
    .where(and(eq(tmasWaStations.stationKey, stationKey), eq(tmasWaStations.active, true)))
    .limit(1);
  return row ? mapStationConfig(row) : null;
}
